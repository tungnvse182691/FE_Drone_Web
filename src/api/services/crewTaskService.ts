import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { readPm12 } from '../pm12'
import type { ReporterVerificationTarget } from './verificationCaseService'

interface Page<T> { items: T[]; nextCursor: string | null }
export interface RouteReservation {
  routeId: string; locked: boolean; heldByTaskId: string | null
  sections: { code: string; name: string }[]; holds: { taskId: string }[]
}
export interface CrewTaskRow {
  taskId: string; routeId: string; kind: string; state: string
  crewName: string | null; dueAt: string; priority: string
}
export interface CrewDefect {
  defectId: string; code: string; canAssignMeasurement: boolean; version: string
  measurementBlockReason: string | null; state: string
  point: { latitude: number; longitude: number } | null
}
export interface CrewTaskDetail {
  taskId: string; projectId: string; routeId: string; kind: string; state: string
  crewId: string | null; revisionId: string | null; assignmentId: string | null
  endsAt: string; actions: string[]; transferCount: number; overdue: boolean
  verificationTargets?: unknown
  defects: Pick<CrewDefect, 'defectId' | 'code' | 'point'>[]
  heldByTaskId: string | null; routeReleased: boolean; pendingCount: number
  history: { action?: string; occurredAt?: string; crewId?: string }[]; packageId?: string | null
  incidents?: CrewIncident[]
}
export interface CrewIncident {
  incidentId: string; state: string; reason: string; beforeLockProven: boolean
  defectId: string | null; localDefectId: string | null; code: string | null
  history?: { state: string; at: string; detail?: { evidence?: { fileId: string }[] } }[]
  version: string; actions: string[]; conditionEvidence: { fileId: string }[]
}
export interface CrewResultRow {
  resultId: string; taskId: string; defectId: string | null; code: string; kind: string; state: string
}
export interface CrewResult extends CrewResultRow {
  version: string; canReview: boolean; severity: string | null; pointId: string | null; revisionId: string | null
  measurements: { lengthMm?: number; widthMm?: number; depthMm?: number; volumeM3?: string; checklist?: Record<string, boolean | null> } | null
  point: { latitude: number; longitude: number; accuracyMeters: number; capturedAt: string } | null
  before: { fileId: string; capture: { capturedAt: string } }[]
  after: { fileId: string; capturedAt: string }[]
  timing: { dueAt: string; receivedAt: string; workLate: boolean; syncLate: boolean }
}
export interface CrewIssue { section: string; field: string; reason: string; defectId?: string }
interface CrewPolicy { ready: boolean; missingCodes: string[]; current: { revisionId: string; revisionNo: number } | null }
type Receipt = Pick<CrewTaskDetail, 'taskId' | 'projectId' | 'routeId' | 'state' | 'assignmentId' | 'crewId' | 'revisionId'>
export type ReviewDecision = 'ACCEPT' | 'VERIFY_AGAIN' | 'TO_NORMAL'
export interface CreateCrewTask {
  kind: 'MEASURE' | 'FIELD'; routeId: string; defectIds: string[]
  verificationTargets: ReporterVerificationTarget[] | { sourceResultId: string; pointId: string }[]; endsAt: string
}
export interface DispatchCrewPackage {
  planRevisionId: string; crewId: string; expectedRevisionId: string; endsAt: string
}
interface CrewPackage {
  packageId: string; routeId: string; state: string; planRevisionId: string
  items: { defectId: string; method: string; feasible: boolean }[]
  fastTrackResultIds: string[]
}
export interface AssignCrewTask { crewId: string; expectedRevisionId: string }
export interface ReviewCrewResult { decision: ReviewDecision; reason: string; severity?: string }
export interface CrewCommand<B> { body: B; key: string; etag?: string }

export function crewProblem(error: unknown) {
  const response = isAxiosError(error) ? error.response : undefined
  const data = response?.data as {
    code?: string; detail?: string; title?: string; heldByTaskId?: string; correlationId?: string
    issues?: CrewIssue[]; errors?: Record<string, string[]>
  } | undefined
  const status = response?.status
  const message = status === 412 ? 'Dữ liệu đã thay đổi. Kiểm tra bản mới trước khi gửi lại.'
    : data?.detail || data?.title || (error instanceof Error ? error.message : 'Thao tác chưa hoàn tất.')
  return {
    status, code: data?.code, holder: data?.heldByTaskId, issues: data?.issues ?? [],
    message: [message, data?.code, ...Object.entries(data?.errors ?? {}).map(([field, errors]) => field + ' · ' + errors.join(', ')), data?.correlationId].filter(Boolean).join(' · '),
    uncertain: status == null || status === 408 || status === 429 || status >= 500 || data?.code === 'idempotency_in_progress',
  }
}

const project = (id: string) => '/projects/' + encodeURIComponent(id)
const task = (id: string) => '/crew-tasks/' + encodeURIComponent(id)

async function page<T>(id: string, path: string, params: object, signal?: AbortSignal) {
  const { data } = await apiClient.get<Page<T>>(project(id) + path, { params: { limit: 25, ...params }, signal })
  if (!Array.isArray(data?.items)) throw new Error('Máy chủ trả danh sách hiện trường không hợp lệ.')
  return data
}
async function allPages<T>(read: (cursor?: string) => Promise<Page<T>>, finished?: (item: T) => boolean) {
  const items: T[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const data = await read(cursor)
    items.push(...data.items)
    if (finished && data.items.some(finished)) break
    cursor = data.nextCursor ?? undefined
    if (cursor && seen.has(cursor)) throw new Error('Máy chủ trả lại cùng con trỏ phân trang.')
    if (cursor) seen.add(cursor)
  } while (cursor)
  return items
}

export function resultETag(version: string) {
  const unquoted = version.startsWith('"') && version.endsWith('"') ? version.slice(1, -1) : version
  if (!unquoted || /["\r\n]/.test(unquoted)) throw new Error('Thiếu phiên bản hợp lệ để hậu kiểm.')
  return '"' + unquoted + '"'
}

async function post<T>(id: string, path: string, command: CrewCommand<object>) {
  const { data } = await apiClient.post<T>(project(id) + path, command.body, {
    headers: { 'Idempotency-Key': command.key, ...(command.etag ? { 'If-Match': command.etag } : {}) },
  })
  return data
}

export const crewTaskService = {
  routes: (id: string, signal?: AbortSignal) => allPages<RouteReservation>(async cursor => {
    const data = await readPm12('SearchOperationsRoutes', { projectId: id, cursor, limit: 25 }, signal)
    return {
      nextCursor: data.nextCursor ?? null,
      items: (data.items ?? []).map(row => {
        if (!row.routeId || row.projectId !== id || typeof row.locked !== 'boolean') throw new Error('Thông tin khóa tuyến không hợp lệ.')
        return { routeId: row.routeId, locked: row.locked, heldByTaskId: row.heldByTaskId ?? null,
          sections: (row.sections ?? []).map(section => ({ code: section.code ?? '', name: section.name ?? '' })),
          holds: (row.holds ?? []).flatMap(hold => hold.taskId ? [{ taskId: hold.taskId }] : []) }
      }),
    }
  }),
  tasks: async (id: string, params: { cursor?: string; search?: string; state?: string }, signal?: AbortSignal): Promise<Page<CrewTaskRow>> => {
    const data = await readPm12('SearchOperationsTasks', { projectId: id, ...params, limit: 25 }, signal)
    return {
      nextCursor: data.nextCursor ?? null,
      items: (data.items ?? []).map(row => {
        if (!row.taskId || !row.routeId || row.projectId !== id) throw new Error('Công việc không khớp dự án.')
        return { taskId: row.taskId, routeId: row.routeId, kind: row.kind ?? '', state: row.state ?? '',
          crewName: row.crewName ?? null, dueAt: row.dueAt ?? '', priority: row.priority ?? '' }
      }),
    }
  },
  defects: (id: string, routeId: string, cursor?: string, signal?: AbortSignal) =>
    page<CrewDefect>(id, '/defects/worklist', { routeId, cursor }, signal),
  policy: async (id: string, signal?: AbortSignal) =>
    (await apiClient.get<CrewPolicy>(project(id) + '/fast-track-policies/current', { signal })).data,
  route: async (id: string, routeId: string, signal?: AbortSignal) =>
    (await apiClient.get<{ routeId: string; sourceCurrent?: boolean }>(project(id) + '/routes/' + encodeURIComponent(routeId), { signal })).data,
  crews: (id: string, routeId: string, signal?: AbortSignal) =>
    allPages(async cursor => {
      const data = await readPm12('W40', { projectId: id, routeId, role: 'CREW', cursor, limit: 25 }, signal)
      const items = (data.items ?? []).map(row => {
        if (!row.userId) throw new Error('Danh sách đội thiếu mã người dùng.')
        return { userId: row.userId, displayName: row.displayName ?? null }
      })
      return { items, nextCursor: data.nextCursor ?? null }
    }),
  detail: async (id: string, taskId: string, signal?: AbortSignal) => {
    const { data, headers } = await apiClient.get<CrewTaskDetail>(project(id) + task(taskId), { signal })
    if (data?.projectId !== id || data.taskId !== taskId) throw new Error('Chi tiết nhiệm vụ không khớp dự án.')
    return { task: data, etag: typeof headers.etag === 'string' ? headers.etag : undefined }
  },
  packages: (id: string, signal?: AbortSignal) =>
    allPages(async cursor => {
      const data = await readPm12('SearchOperationsPackages', { projectId: id, state: 'APPROVED', cursor, limit: 25 }, signal)
      const items = (data.items ?? []).map(row => {
        if (!row.packageId || row.projectId !== id) throw new Error('Gói sửa chữa không khớp dự án.')
        return { packageId: row.packageId, defectIds: row.defectIds ?? [] }
      })
      return { items, nextCursor: data.nextCursor ?? null }
    }),
  package: async (id: string, packageId: string, signal?: AbortSignal) => {
    const { data, headers } = await apiClient.get<CrewPackage>(project(id) + '/repair-packages/' + encodeURIComponent(packageId), { signal })
    if (data?.packageId !== packageId) throw new Error('Chi tiết không khớp gói sửa chữa.')
    return { data, etag: typeof headers.etag === 'string' ? headers.etag : undefined }
  },
  dispatch: (id: string, packageId: string, command: CrewCommand<DispatchCrewPackage>) =>
    post<Receipt & { packageId: string }>(id, '/repair-packages/' + encodeURIComponent(packageId) + '/dispatch', command),
  create: (id: string, command: CrewCommand<CreateCrewTask>) =>
    post<{ taskId: string; state: string; version: string }>(id, '/crew-tasks', command),
  assign: (id: string, taskId: string, command: CrewCommand<AssignCrewTask>) => post<Receipt>(id, task(taskId) + '/assign', command),
  reassign: (id: string, taskId: string, command: CrewCommand<{ newCrewId: string; contactConfirmed: true }>) =>
    post<Receipt>(id, task(taskId) + '/reassign', command),
  extend: (id: string, taskId: string, command: CrewCommand<{ endsAt: string; reason: string }>) =>
    post<Receipt>(id, task(taskId) + '/deadline', command),
  resultList: async (id: string, params: { kind?: 'FAST_TRACK'; taskId?: string; cursor?: string }, signal?: AbortSignal): Promise<Page<CrewResultRow>> => {
    const data = await readPm12('SearchOperationsResults', { projectId: id, ...params, limit: 25 }, signal)
    return {
      nextCursor: data.nextCursor ?? null,
      items: (data.items ?? []).map(row => {
        if (!row.resultId || !row.taskId || row.projectId !== id) throw new Error('Kết quả không khớp dự án.')
        return { resultId: row.resultId, taskId: row.taskId, defectId: row.defectId ?? null, code: row.code ?? '',
          kind: row.kind ?? '', state: row.state ?? '' }
      }),
    }
  },
  result: async (id: string, taskId: string, resultId: string, signal?: AbortSignal) => {
    const matches = (row: CrewResult) => row.resultId === resultId && row.taskId === taskId
    const rows = await allPages(cursor => page<CrewResult>(id, '/results', { taskId, cursor }, signal), matches)
    const row = rows.find(matches)
    if (!row) throw new Error('Kết quả không còn khả dụng trong nhiệm vụ này.')
    return row
  },
  review: (id: string, resultId: string, command: CrewCommand<ReviewCrewResult>) =>
    post<{ resultId: string; state: string; sourceResultId?: string; pointId?: string }>(id, '/results/' + encodeURIComponent(resultId) + '/review', command),
  incident: (id: string, taskId: string, incidentId: string, action: 'request-verification' | 'conclude', command: CrewCommand<{ reason: string; decision?: string; severity?: string }>) =>
    post<CrewIncident>(id, task(taskId) + '/incidents/' + encodeURIComponent(incidentId) + '/' + action, command),
  evidence: async (id: string, taskId: string, fileId: string, signal?: AbortSignal) => {
    const path = project(id) + task(taskId) + '/evidence/' + encodeURIComponent(fileId)
    const { data } = await apiClient.get<{ contentUrl: string }>(path, { signal })
    const base = new URL(apiClient.defaults.baseURL || '/api/v1', window.location.origin)
    const url = new URL(data.contentUrl, base.origin)
    if (url.origin !== base.origin || url.username || url.password || url.pathname !== base.pathname.replace(/\/$/, '') + path + '/content') {
      throw new Error('Đường dẫn bằng chứng không hợp lệ.')
    }
    const response = await apiClient.get<Blob>(url.href, { responseType: 'blob', signal })
    if (!/^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(response.data.type)) throw new Error('Không thể hiển thị định dạng ảnh này.')
    return response.data
  },
}

export async function confirmCrewOffer(
  projectId: string, taskId: string, routeId: string, command: CrewCommand<AssignCrewTask>, receipt: Receipt,
) {
  if (receipt?.taskId !== taskId || receipt.projectId !== projectId || receipt.routeId !== routeId
    || receipt.state !== 'OFFERED' || !receipt.assignmentId || receipt.crewId !== command.body.crewId
    || receipt.revisionId !== command.body.expectedRevisionId) throw new Error('Máy chủ chưa xác nhận giao đúng nhiệm vụ.')
  const current = (await crewTaskService.detail(projectId, taskId)).task
  if (current.assignmentId !== receipt.assignmentId) throw new Error('Phân công hiện tại đã thay đổi. Hãy mở lại nhiệm vụ.')
}
