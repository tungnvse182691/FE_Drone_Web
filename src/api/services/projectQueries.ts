import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { apiClient } from '../client'
import { mapBackendProjectToHub, projectService } from './projectService'
import { readProjectCatalog } from './projectCatalog'
import { readProjectWorkPackage } from './projectServerFacts'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { RoleCode } from '../../types/enums'
import type { HubProject } from '../../types/domain'

export interface ProjectOverviewRouteDto {
  roadSectionId: string
  routeVersionId: string
  versionNo: number
  sourceSrid?: number
  crsProfileRevisionId?: string | null
  lengthMeters?: number | null
}

export interface ProjectOverviewWarrantyDto {
  id: string
  roadSectionId?: string | null
  handoverDate?: string
  startDate?: string
  endDate?: string
  status?: string | null
}

export interface ProjectOverviewDto {
  projectId: string
  name?: string | null
  locality?: string | null
  engineeringUtmSrid?: number | null
  routes?: ProjectOverviewRouteDto[] | null
  totalLengthMeters?: number | null
  lengthAvailability?: string | null
  warranties?: ProjectOverviewWarrantyDto[] | null
  openDefects?: { definitionVersion?: string | null; includedStatuses?: string[] | null; value?: number | null; availability?: string | null; unknownCount?: number } | null
  version?: string | null
}

function isIsoDate(value?: string): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

function hasValidDateSpan(start?: string, end?: string): boolean {
  return isIsoDate(start) && isIsoDate(end) && end >= start
}

/**
 * Hợp nhất dữ liệu từ GET /projects/overviews vào HubProject cơ sở mà KHÔNG gọi thêm N+1 request.
 * Tuyệt đối không bịa 0 khi UNAVAILABLE và không chọn bừa bảo hành cấp tuyến cho cấp dự án.
 */
export function applyProjectOverviewToHub(base: HubProject, ov?: ProjectOverviewDto | null, nowMs = Date.now()): HubProject {
  if (!ov) return base

  const lengthKm =
    ov.lengthAvailability === 'AVAILABLE' && typeof ov.totalLengthMeters === 'number' && Number.isFinite(ov.totalLengthMeters)
      ? ov.totalLengthMeters / 1000
      : ov.lengthAvailability === 'UNAVAILABLE'
        ? Number.NaN
        : base.length_km

  const openDefects =
    ov.openDefects?.availability === 'AVAILABLE' && typeof ov.openDefects.value === 'number' && Number.isFinite(ov.openDefects.value)
      ? ov.openDefects.value
      : Number.NaN

  const locality = typeof ov.locality === 'string' && ov.locality.trim() ? ov.locality.trim() : base.region
  const name = base.name && base.name !== 'Chưa cập nhật' ? base.name : (typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim() : base.name)

  let stationingText = base.stationing_text
  let kmlStatus = base.kml_status
  if (Array.isArray(ov.routes)) {
    if (ov.routes.length > 0) {
      stationingText = `${ov.routes.length} tuyến đã khai báo`
      kmlStatus = `${ov.routes.length} tim tuyến`
    } else {
      stationingText = 'Chưa có tim tuyến'
      kmlStatus = 'Chưa có tim tuyến'
    }
  }

  let handoverDate = base.handover_date
  let warrantyStartDate = base.warranty_start_date
  let warrantyEndDate = base.warranty_end_date
  let warrantyDataMissing = true
  let warrantyReadError: string | undefined = base.warranty_read_error
  let warrantyMessage = base.warranty_message
  let warrantyPassedPercent = Number.NaN
  let daysRemaining = Number.NaN

  if (Array.isArray(ov.warranties)) {
    const projectWarranties = ov.warranties.filter((w) => w && (w.roadSectionId === null || w.roadSectionId === undefined))
    if (projectWarranties.length > 1) {
      warrantyReadError = undefined
      warrantyMessage = 'Nhiều hồ sơ bảo hành cấp dự án; chưa có quy tắc chọn bản hiển thị.'
    } else if (projectWarranties.length === 0) {
      warrantyReadError = undefined
      warrantyMessage = ov.warranties.length
        ? 'Chưa có hồ sơ bảo hành cấp dự án; không gộp thời hạn các tuyến.'
        : 'Chưa có hồ sơ bảo hành'
    } else {
      const w = projectWarranties[0]
      if (!w.id || !hasValidDateSpan(w.startDate, w.endDate) || !hasValidDateSpan(w.handoverDate, w.endDate)) {
        warrantyReadError = 'Hồ sơ bảo hành thiếu ID hoặc thời hạn hợp lệ.'
        warrantyMessage = ''
      } else {
        handoverDate = w.handoverDate
        warrantyStartDate = w.startDate
        warrantyEndDate = w.endDate
        warrantyDataMissing = false
        warrantyReadError = undefined
        warrantyMessage = ''
        const start = Date.parse(w.startDate!)
        const end = Date.parse(w.endDate!)
        daysRemaining = Math.max(0, Math.ceil((end - nowMs) / 86400000))
        warrantyPassedPercent =
          end === start ? (nowMs >= end ? 100 : 0) : Math.max(0, Math.min(100, Math.round(((nowMs - start) / (end - start)) * 100)))
      }
    }
  }

  return {
    ...base,
    name,
    region: locality,
    engineering_utm_srid: ov.engineeringUtmSrid ?? base.engineering_utm_srid,
    length_km: lengthKm,
    open_defects: openDefects,
    stationing_text: stationingText,
    kml_status: kmlStatus,
    handover_date: handoverDate,
    warranty_start_date: warrantyStartDate,
    warranty_end_date: warrantyEndDate,
    warranty_data_missing: warrantyDataMissing,
    warranty_read_error: warrantyReadError,
    warranty_message: warrantyMessage,
    warranty_passed_percent: warrantyPassedPercent,
    days_remaining: daysRemaining,
  }
}

export async function fetchProjectOverviewsBatch(
  projectIds: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, ProjectOverviewDto>> {
  const overviews: Record<string, ProjectOverviewDto> = {}
  for (let i = 0; i < projectIds.length; i += 100) {
    const res = await apiClient.get<ProjectOverviewDto[]>('/projects/overviews', {
      params: { ids: projectIds.slice(i, i + 100) },
      paramsSerializer: { indexes: null },
      signal,
    })
    if (!Array.isArray(res.data)) throw new Error('Tổng quan dự án trả sai contract.')
    for (const o of res.data) {
      if (o?.projectId) overviews[o.projectId] = o
    }
  }
  return overviews
}

export const projectCatalogQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: ['project-catalog', epoch, id, role] as const,
  enabled: !!id,
  queryFn: async ({ signal }) => {
    const catalog = await readProjectCatalog(signal)
    return catalog.items.map((item) => mapBackendProjectToHub(item))
  },
})

export const projectMembersQuery = (
  actor: readonly [number, string | undefined, string | undefined],
  projectId: string,
  includeHistory = false,
) => {
  const readHistory = includeHistory && actor[2] === RoleCode.SUPERVISOR
  return queryOptions({
    queryKey: ['project-members', ...actor, projectId, readHistory] as const,
    queryFn: ({ signal }) => projectService.fetchProjectMembers(projectId, readHistory, signal),
  })
}

export const projectContactsQuery = (
  actor: readonly [number, string | undefined, string | undefined],
  projectId: string,
) => queryOptions({
  queryKey: ['project-member-contacts', ...actor, projectId] as const,
  queryFn: ({ signal }) => projectService.fetchMemberContacts(projectId, signal),
})

export async function fetchProjectFallbackDescriptions(
  projectIds: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const descriptions: Record<string, string> = {}
  await mapConcurrent(projectIds, 4, async (projectId) => {
    signal?.throwIfAborted()
    try {
      const wp = await readProjectWorkPackage(projectId, signal)
      if (
        typeof wp?.projectId === 'string' &&
        wp.projectId.toLowerCase() === projectId.toLowerCase() &&
        typeof wp.description === 'string' &&
        wp.description.trim()
      ) {
        descriptions[projectId] = wp.description.trim()
      }
    } catch {
      // Fallback đọc work-package.description là best-effort; không làm lỗi danh mục dự án.
    }
  })
  return descriptions
}

export const projectFallbackDescriptionsQuery = (
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  projectIds: readonly string[],
) =>
  queryOptions({
    queryKey: ['project-fallback-descriptions', epoch, id, role, [...projectIds].sort()] as const,
    enabled: !!id && projectIds.length > 0,
    staleTime: 60_000,
    queryFn: ({ signal }) => fetchProjectFallbackDescriptions(projectIds, signal),
  })

export const projectOverviewsQuery = (
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  projectIds: readonly string[],
) =>
  queryOptions({
    queryKey: ['project-overviews', epoch, id, role, [...projectIds].sort()] as const,
    enabled: !!id && projectIds.length > 0,
    staleTime: 60_000,
    queryFn: ({ signal }) => fetchProjectOverviewsBatch(projectIds, signal),
  })

export const projectListKey = (epoch: number, id?: string, role?: string) =>
  ['project-list', epoch, id, role] as const

export const projectListQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: projectListKey(epoch, id, role),
  queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
  enabled: !!id,
})

export function refreshProjectFacts(
  client: QueryClient,
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  projectId: string,
) {
  for (const queryKey of [
    projectListKey(epoch, id, role),
    ['project-detail', epoch, id, role, projectId],
    ['project-work-package', epoch, projectId],
    ['project-warranty-bundle', epoch, projectId],
    ['project-geometry-submission', epoch, projectId],
  ]) {
    void client.cancelQueries({ queryKey, exact: true })
    void client.invalidateQueries({ queryKey, exact: queryKey[0] !== 'project-list' })
  }
  void client.invalidateQueries({ queryKey: ['project-overviews', epoch, id, role] })
  void client.invalidateQueries({ queryKey: ['project-fallback-descriptions', epoch, id, role] })
  void client.invalidateQueries({ queryKey: ['project-catalog', epoch, id, role] })
}
