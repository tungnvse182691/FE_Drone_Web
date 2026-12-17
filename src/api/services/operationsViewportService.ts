import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { CanceledError } from 'axios'
import { apiClient } from '../client'
import { readPm12, selectPm12Session, type OperationsDefect, type Pm12Session } from '../pm12'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { isMapPosition, type MapPosition, type RouteWidth } from '../../pages/(pm)/alignment/operationsMapGeometry'
import { isInViewport, mapUuid, type ViewportBounds } from '../../utils/operationsViewport'

export type MapPinStatus = 'VERIFIED' | 'RESOLVED' | 'CLOSED'

type ScopedRecord = { projectId: string }
type Page<T> = { items: T[]; nextCursor?: string | null }
export type ViewportPin = ScopedRecord & { defectId: string; defectCode?: string | null; coordinates: MapPosition }
export type ViewportRoute = ScopedRecord & {
  routeId: string
  geometryVersion: string
  centerline: MapPosition[]
  sections: RouteWidth[]
  sourceCurrent?: boolean
}
type Scope = { revision?: number; bounds?: ViewportBounds | null; projectId?: string; routeId?: string; status?: MapPinStatus }

function canReadMaps(session: Pm12Session) {
  return session[2] === RoleCode.PROJECT_MANAGER || session[2] === RoleCode.SUPERVISOR
}

async function scopedGet<T>(session: Pm12Session, path: string, params: URLSearchParams, signal: AbortSignal) {
  const isCurrent = () => {
    const current = selectPm12Session(useAuthStore.getState())
    return canReadMaps(session) && current && session.every((value, index) => value === current[index])
  }
  const controller = new AbortController()
  const assertScope = () => {
    if (controller.signal.aborted || signal.aborted || !isCurrent()) {
      throw new CanceledError('Phạm vi bản đồ đã thay đổi.')
    }
  }
  const abort = () => controller.abort()
  assertScope()
  const unsubscribe = useAuthStore.subscribe(() => { if (!isCurrent()) abort() })
  signal.addEventListener('abort', abort, { once: true })
  try {
    const { data } = await apiClient.get<T>(path, { params, signal: controller.signal })
    assertScope()
    return data
  } finally {
    unsubscribe()
    signal.removeEventListener('abort', abort)
  }
}

function viewportQuery<T extends ScopedRecord>(
  session: Pm12Session, path: string, { bounds, projectId, routeId, status, revision }: Scope, validate: (item: T) => boolean,
) {
  const project = projectId?.toLowerCase()
  const route = routeId?.toLowerCase()
  return infiniteQueryOptions({
    queryKey: ['operations-viewport', ...session, path, bounds ?? null, project, route, status, revision],
    enabled: canReadMaps(session) && !!bounds && (project === undefined || mapUuid.test(project)) &&
      (route === undefined || mapUuid.test(route)),
    retry: false,
    gcTime: 0,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: Page<T>, _pages, _cursor, cursors) =>
      last.nextCursor && !cursors.includes(last.nextCursor) ? last.nextCursor : undefined,
    queryFn: async ({ signal, pageParam }): Promise<Page<T>> => {
      if (!bounds) throw new Error('Vùng bản đồ chưa hợp lệ.')
      const params = new URLSearchParams({ bbox: bounds.join(','), limit: '25' })
      if (project) params.append('projectIds', project)
      if (route) params.append('routeIds', route)
      if (status) params.set('status', status)
      if (pageParam) params.set('cursor', pageParam)
      const page = await scopedGet<Page<T>>(session, '/projects/operations/' + path, params, signal)
      if (!Array.isArray(page?.items) || (page.nextCursor != null && typeof page.nextCursor !== 'string') ||
        page.items.some(item => !item || typeof item.projectId !== 'string' || !mapUuid.test(item.projectId) ||
          (project !== undefined && item.projectId.toLowerCase() !== project) || !validate(item))) {
        throw new Error('Máy chủ trả dữ liệu ngoài phạm vi hoặc sai định dạng bản đồ.')
      }
      return page
    },
  })
}

export function viewportPinsQuery(session: Pm12Session, scope: Omit<Scope, 'routeId'>) {
  return viewportQuery<ViewportPin>(session, 'defect-pins', scope,
    pin => typeof pin.defectId === 'string' && mapUuid.test(pin.defectId) &&
      !!scope.bounds && isInViewport(pin.coordinates, scope.bounds))
}

export function viewportRoutesQuery(session: Pm12Session, scope: Omit<Scope, 'status'>) {
  return viewportQuery<ViewportRoute>(session, 'route-geometries', scope,
    item => typeof item.routeId === 'string' && mapUuid.test(item.routeId) &&
      (!scope.routeId || item.routeId.toLowerCase() === scope.routeId.toLowerCase()) &&
      typeof item.geometryVersion === 'string' && !!item.geometryVersion &&
      Array.isArray(item.centerline) && item.centerline.length >= 2 && item.centerline.every(isMapPosition))
}

type DensityResponse = {
  geometryVersion: string
  distinctCount: number
  points: { defectId: string; weight: number; point: { longitude: number; latitude: number } | null }[]
}

export function versionedDensityQuery(session: Pm12Session, projectId: string, routeId: string,
  geometryVersion: string, from: string, to: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/
  const enabled = canReadMaps(session) && mapUuid.test(projectId) && mapUuid.test(routeId) &&
    !!geometryVersion && date.test(from) && date.test(to) && from < to
  return queryOptions({
    queryKey: ['operations-map-density', ...session, projectId, routeId, geometryVersion, from, to],
    enabled,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!enabled) throw new Error('Phạm vi mật độ chưa hợp lệ.')
      const data = await scopedGet<DensityResponse>(session, `/projects/${projectId}/routes/${routeId}/density`,
        new URLSearchParams({ from, to }), signal)
      if (data?.geometryVersion !== geometryVersion) {
        throw new Error('Phiên bản mật độ không khớp hình học tuyến. Hãy tải lại tuyến.')
      }
      if (!Number.isInteger(data.distinctCount) || data.distinctCount < 0 || !Array.isArray(data.points)) {
        throw new Error('Máy chủ chưa trả dữ liệu mật độ hợp lệ.')
      }
      const points = new Map<string, { position: MapPosition; weight: number }>()
      for (const row of data.points) {
        if (!row?.point) continue
        const position = [row.point.longitude, row.point.latitude]
        if (!mapUuid.test(row.defectId) || !isMapPosition(position) || !Number.isFinite(row.weight) || row.weight <= 0) {
          throw new Error('Máy chủ trả điểm mật độ không hợp lệ.')
        }
        points.set(row.defectId.toLowerCase(), { position, weight: row.weight })
      }
      return { count: data.distinctCount, points: [...points.values()] }
    },
  })
}

type FilteredDensityScope = {
  projectId: string
  routeId: string
  roadSectionId?: string
  typeCode?: string
  severity?: string
  status?: string
  search?: string
  from: string
  to: string
}

export function filteredDensityQuery(session: Pm12Session, enabled: boolean, scope: FilteredDensityScope) {
  const { projectId, routeId, from, to } = scope
  const valid = enabled && canReadMaps(session) && mapUuid.test(projectId) && mapUuid.test(routeId) &&
    /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from < to
  return queryOptions({
    queryKey: ['operations-map-filtered-density', ...session, scope],
    enabled: valid,
    retry: false,
    queryFn: async ({ signal }) => {
      const endpoint = 'SearchOperationsDefects'
      const assertScope = () => {
        const current = selectPm12Session(useAuthStore.getState())
        if (!valid || signal.aborted || !current || !session.every((value, index) => value === current[index])) {
          throw new CanceledError('Phạm vi mật độ đã thay đổi.')
        }
      }
      const defects = new Map<string, OperationsDefect & { defectId: string }>()
      const cursors = new Set<string>()
      let cursor: string | undefined
      do {
        assertScope()
        const page = await readPm12(endpoint, {
          ...scope, cursor, limit: 100, from: from + 'T00:00:00+07:00', to: to + 'T00:00:00+07:00',
        }, signal)
        for (const row of page.items ?? []) {
          if (row.defectId && row.projectId?.toLowerCase() === projectId.toLowerCase()) {
            defects.set(row.defectId.toLowerCase(), { ...row, defectId: row.defectId })
          }
        }
        cursor = page.nextCursor ?? undefined
        if (cursor) {
          if (cursors.has(cursor)) throw new Error('Máy chủ lặp lại con trỏ danh sách lỗi.')
          cursors.add(cursor)
        }
      } while (cursor)
      assertScope()
      const records = [...defects.values()]
      return {
        records,
        count: records.length,
        points: records.flatMap(row => isMapPosition(row.coordinates) ? [{ position: row.coordinates, weight: 1 }] : []),
      }
    },
  })
}
