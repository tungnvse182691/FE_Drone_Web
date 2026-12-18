import { apiClient } from '../client'
import { parseProblemDetails } from '../problemDetails'

export interface ProjectRouteSelectionDto {
  roadSectionId: string
  roadSectionVersionId: string
  segmentSetId: string
  reverseSection: boolean
}

export interface ProjectRouteCandidate {
  roadSectionId: string
  roadSectionVersionId: string | null
  segmentSetId: string | null
  code: string
  name: string
  lengthMeters: number | null
  widthsLabel: string
  startPoint: [number, number] | null
  endPoint: [number, number] | null
  warnings: string[]
  routeIds: string[]
  ready: boolean
}

export interface ProjectRouteWriteReceipt {
  routeId: string
  geometryVersion: string | null
  etag: string | null
}

export interface ProjectRouteW39Detail {
  routeId: string
  geometryVersion: string | null
  centerline: [number, number][]
  sections: Array<{
    roadSectionId?: string
    roadSectionVersionId?: string
    segmentSetId?: string
    sectionId?: string
    fromM?: number
    toM?: number
    widthM?: number
    reverseSection?: boolean
  }>
  sourceCurrent: boolean | null
  etag: string | null
}

export interface RouteSetupErrorInfo {
  status?: number
  code?: string
  conflict: boolean
  ordinal?: number
  message: string
}

const projectBase = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`

function asPoint(raw: unknown): [number, number] | null {
  if (Array.isArray(raw) && raw.length >= 2 && Number.isFinite(Number(raw[0])) && Number.isFinite(Number(raw[1]))) {
    return [Number(raw[0]), Number(raw[1])]
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    const lng = Number(obj.longitude ?? obj.lng ?? obj.x)
    const lat = Number(obj.latitude ?? obj.lat ?? obj.y)
    if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat]
  }
  return null
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(item => (typeof item === 'string' ? item : item && typeof item === 'object' ? String((item as Record<string, unknown>).message ?? (item as Record<string, unknown>).code ?? '') : ''))
    .filter(Boolean)
}

function readHeader(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') return null
  const record = headers as Record<string, unknown>
  const value = record[name] ?? record[name.toLowerCase()] ?? record[name.toUpperCase()]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function normalizeRouteCandidate(raw: Record<string, unknown>): ProjectRouteCandidate {
  const roadSectionId = String(raw.roadSectionId ?? raw.sectionId ?? '')
  const roadSectionVersionId = typeof raw.roadSectionVersionId === 'string' && raw.roadSectionVersionId.trim()
    ? raw.roadSectionVersionId.trim()
    : typeof raw.routeVersionId === 'string' && raw.routeVersionId.trim()
      ? raw.routeVersionId.trim()
      : null
  const segmentSetId = typeof raw.segmentSetId === 'string' && raw.segmentSetId.trim() ? raw.segmentSetId.trim() : null
  const code = typeof raw.roadSectionCode === 'string' ? raw.roadSectionCode
    : typeof raw.code === 'string' ? raw.code : ''
  const name = typeof raw.roadSectionName === 'string' ? raw.roadSectionName
    : typeof raw.name === 'string' ? raw.name : code || 'Đoạn đường'
  const lengthRaw = raw.lengthM ?? raw.lengthMeters ?? raw.totalLengthMeters
  const lengthMeters = typeof lengthRaw === 'number' && Number.isFinite(lengthRaw) ? lengthRaw : null
  const widthProfile = Array.isArray(raw.widthProfile)
    ? raw.widthProfile
        .map(row => (row && typeof row === 'object' ? Number((row as Record<string, unknown>).widthM ?? (row as Record<string, unknown>).widthMeters) : Number.NaN))
        .filter(Number.isFinite)
    : []
  const widthsLabel = [...new Set(widthProfile)].map(w => `${w.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} m`).join(' / ')
  const endpoints = Array.isArray(raw.endpoints) ? raw.endpoints : null
  const startPoint = asPoint(raw.startPoint ?? raw.startCoordinates ?? endpoints?.[0])
  const endPoint = asPoint(raw.endPoint ?? raw.endCoordinates ?? endpoints?.[1])
  const warnings = asStringArray(raw.warnings)
  const routeIds = Array.isArray(raw.routeIds) ? raw.routeIds.filter((id): id is string => typeof id === 'string' && !!id) : []
  const ready = Boolean(roadSectionId && roadSectionVersionId && segmentSetId && (raw.eligible ?? true))

  return {
    roadSectionId,
    roadSectionVersionId,
    segmentSetId,
    code,
    name,
    lengthMeters,
    widthsLabel,
    startPoint,
    endPoint,
    warnings,
    routeIds,
    ready,
  }
}

export function buildRouteSetupPayload(sections: ProjectRouteSelectionDto[]): { sections: ProjectRouteSelectionDto[] } {
  return {
    sections: sections.map(row => ({
      roadSectionId: row.roadSectionId.trim(),
      roadSectionVersionId: row.roadSectionVersionId.trim(),
      segmentSetId: row.segmentSetId.trim(),
      reverseSection: Boolean(row.reverseSection),
    })),
  }
}

export function parseRouteSetupError(error: unknown): RouteSetupErrorInfo {
  const problem = parseProblemDetails(error)
  const responseStatus = (error as { response?: { status?: number } })?.response?.status
  const status = typeof responseStatus === 'number' ? responseStatus : (typeof problem?.status === 'number' ? problem.status : undefined)
  const code = typeof problem?.code === 'string' ? problem.code : undefined
  const detailMessage = typeof problem?.detail === 'string' && problem.detail.trim()
    ? problem.detail.trim()
    : typeof problem?.title === 'string' && problem.title.trim()
      ? problem.title.trim()
      : error instanceof Error ? error.message : ''
  const responseData = (error as { response?: { data?: Record<string, unknown> } })?.response?.data
  const rawOrdinal = responseData?.ordinal ?? (responseData?.extensions as Record<string, unknown> | undefined)?.ordinal
  const ordinal = typeof rawOrdinal === 'number' && Number.isFinite(rawOrdinal) ? rawOrdinal : undefined

  if (status === 503 && code === 'route_setup_schema_unavailable') {
    return {
      status,
      code,
      conflict: false,
      message: 'Máy chủ chưa sẵn sàng dữ liệu thiết lập tuyến. Vui lòng thử lại sau hoặc báo kỹ thuật.',
    }
  }
  if (status === 409 || status === 412) {
    return {
      status,
      code,
      conflict: true,
      message: 'Phiên bản tuyến hoặc nguồn phân đoạn đã thay đổi. Nháp của bạn vẫn được giữ — hãy tải lại dữ liệu mới trước khi xác nhận gửi lại.',
    }
  }
  if (status === 422) {
    const lineHint = ordinal !== undefined ? ` (kiểm tra dòng thứ ${ordinal + 1})` : ''
    return {
      status,
      code,
      conflict: false,
      ordinal,
      message: `${detailMessage || 'Danh sách đoạn chọn chưa hợp lệ để nối thành tuyến liên tục'}${lineHint}.`,
    }
  }
  if (status === 403) {
    return {
      status,
      code,
      conflict: false,
      message: 'Tài khoản không có quyền thiết lập hoặc cập nhật tuyến trong dự án này.',
    }
  }
  return {
    status,
    code,
    conflict: false,
    message: detailMessage || 'Không thể xử lý yêu cầu thiết lập tuyến. Vui lòng thử lại.',
  }
}

export const projectRouteSetupService = {
  /** RouteSources (ListRouteCandidates): GET /api/v1/projects/{projectId}/route-candidates */
  async listCandidates(projectId: string, signal?: AbortSignal): Promise<ProjectRouteCandidate[]> {
    const items: ProjectRouteCandidate[] = []
    const seenCursors = new Set<string>()
    let cursor: string | undefined

    for (let page = 0; page < 50; page++) {
      const { data } = await apiClient.get<{ items?: Record<string, unknown>[]; nextCursor?: string | null }>(
        `${projectBase(projectId)}/route-candidates`,
        { params: { limit: 100, ...(cursor ? { cursor } : {}) }, signal },
      )
      for (const raw of data?.items ?? []) {
        items.push(normalizeRouteCandidate(raw))
      }
      const next = typeof data?.nextCursor === 'string' && data.nextCursor.trim() ? data.nextCursor.trim() : undefined
      if (!next || seenCursors.has(next)) break
      seenCursors.add(next)
      cursor = next
    }
    return items
  },

  /** W39: GET /api/v1/projects/{projectId}/routes/{routeId} with ETag for ReplaceProjectRoute */
  async readRoute(projectId: string, routeId: string, signal?: AbortSignal): Promise<ProjectRouteW39Detail> {
    const response = await apiClient.get<Record<string, unknown>>(
      `${projectBase(projectId)}/routes/${encodeURIComponent(routeId)}`,
      { signal },
    )
    const data = response.data ?? {}
    return {
      routeId: String(data.routeId ?? routeId),
      geometryVersion: typeof data.geometryVersion === 'string' ? data.geometryVersion : null,
      centerline: Array.isArray(data.centerline) ? (data.centerline as [number, number][]) : [],
      sections: Array.isArray(data.sections) ? (data.sections as ProjectRouteW39Detail['sections']) : [],
      sourceCurrent: typeof data.sourceCurrent === 'boolean' ? data.sourceCurrent : null,
      etag: readHeader(response.headers, 'etag'),
    }
  },

  /** RouteCreate (CreateProjectRoute): POST /api/v1/projects/{projectId}/routes */
  async createRoute(
    projectId: string,
    sections: ProjectRouteSelectionDto[],
    idempotencyKey: string,
    signal?: AbortSignal,
  ): Promise<{ receipt: ProjectRouteWriteReceipt; route: ProjectRouteW39Detail }> {
    const response = await apiClient.post<{ routeId?: string; geometryVersion?: string | null }>(
      `${projectBase(projectId)}/routes`,
      buildRouteSetupPayload(sections),
      { headers: { 'Idempotency-Key': idempotencyKey }, signal },
    )
    const routeId = String(response.data?.routeId ?? '')
    if (!routeId) {
      throw new Error('Máy chủ không trả về mã tuyến sau khi tạo.')
    }
    const receipt: ProjectRouteWriteReceipt = {
      routeId,
      geometryVersion: typeof response.data?.geometryVersion === 'string' ? response.data.geometryVersion : null,
      etag: readHeader(response.headers, 'etag'),
    }
    const route = await this.readRoute(projectId, routeId, signal)
    return { receipt, route }
  },

  /** RouteReplace (ReplaceProjectRoute): PUT /api/v1/projects/{projectId}/routes/{routeId} */
  async replaceRoute(
    projectId: string,
    routeId: string,
    sections: ProjectRouteSelectionDto[],
    ifMatch: string,
    idempotencyKey: string,
    signal?: AbortSignal,
  ): Promise<{ receipt: ProjectRouteWriteReceipt; route: ProjectRouteW39Detail }> {
    if (!ifMatch.trim()) {
      throw new Error('Thiếu phiên bản tuyến (ETag) từ W39. Vui lòng tải lại tuyến trước khi cập nhật.')
    }
    const response = await apiClient.put<{ routeId?: string; geometryVersion?: string | null }>(
      `${projectBase(projectId)}/routes/${encodeURIComponent(routeId)}`,
      buildRouteSetupPayload(sections),
      { headers: { 'Idempotency-Key': idempotencyKey, 'If-Match': ifMatch }, signal },
    )
    const receipt: ProjectRouteWriteReceipt = {
      routeId: String(response.data?.routeId ?? routeId),
      geometryVersion: typeof response.data?.geometryVersion === 'string' ? response.data.geometryVersion : null,
      etag: readHeader(response.headers, 'etag'),
    }
    const route = await this.readRoute(projectId, receipt.routeId, signal)
    return { receipt, route }
  },
}
