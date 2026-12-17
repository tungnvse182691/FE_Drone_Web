import { apiClient } from '../client'
import { refreshPackageReportProgress } from './packageReportReadback'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

type Point = { latitude: number; longitude: number }
type Timing = { workLate?: boolean; syncLate?: boolean; lateReason?: string }
export type PackageEvidence = { fileId: string; sourceId: string }
export type PackageHead = {
  packageId: string
  planRevisionId: string
  state: string
  kind: 'NORMAL' | 'FAST_TRACK_ONLY'
  version: string
}
export type PackagePlan = PackageHead & {
  routeId: string
  canConfirm: boolean
  items: { defectId: string; method: string; feasible: boolean; checkIds: string[] }[]
  defects: { defectId: string; code: string; point?: Point; severity: string; photoFileIds: string[] }[]
  fastTrackResultIds: string[]
  fastTrackSummary: { resultId: string; defectId?: string; point?: Point; state: string; evidenceRefs: PackageEvidence[] }[]
  evidenceRefs: PackageEvidence[]
  comments: { planRevisionId: string; defectId: string; reason: string }[]
  closedAt?: string
}
type ExecutionItem = {
  defectId: string
  attemptId?: string
  kind: string
  round: number
  inherited: boolean
  state: string
  reason?: string
  beforeFileIds: string[]
  afterFileIds: string[]
  evidenceRefs: PackageEvidence[]
  timing?: Timing
  gpsStatus?: string
  distanceM?: number
}
export type PackageExecution = {
  packageId: string
  planRevisionId: string
  state: string
  round: number
  version: string
  canConfirm: boolean
  routeReleased: boolean
  nextEndsAt?: string
  rows: ExecutionItem[]
  history: ExecutionItem[]
  rounds: { round: number; dueAt: string; nextDueAt?: string; submittedAt?: string; timing?: Timing }[]
  acceptedCount: number
  total: number
}
export type Versioned<T> = { data: T; etag: string }
type Review = { defectId: string; decision: 'PASS' | 'RETURN'; reason?: string }
type Action = 'decision' | 'final-confirmation'
type Command = {
  action: Action
  etag: string
  body: { planRevisionId: string; items?: Review[]; round?: number }
  state: string
  routeReleased?: boolean
}
type Receipt = Pick<PackageHead, 'packageId' | 'state' | 'version'> & { planRevisionId?: string; routeReleased?: boolean; round?: number }
type Pending = { command: Command; key: string; received: boolean; receipt?: Receipt }

function segment(id: string) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) throw new Error('Mã hồ sơ không hợp lệ.')
  return id
}

const root = (project: string) => `/projects/${segment(project)}/repair-packages`
const path = (project: string, id: string) => `${root(project)}/${segment(id)}`
export const submissionKey = (scope: string, project: string) => ['sup-package-submissions', scope, project]
export const packageKey = (scope: string, project: string, id: string) => ['sup-package', scope, project, id]

function etag(header: unknown, version: unknown): string {
  const tag = verifiedVersionEtag(header, version)
  if (!tag || header !== tag) throw new Error('Phiên bản hồ sơ và ETag không khớp.')
  return tag
}

function supervisorScope() {
  const { authEpoch, user, isAuthenticated, status, mustChangePassword } = useAuthStore.getState()
  if (!isAuthenticated || status === 'logging-out' || mustChangePassword || user?.role !== RoleCode.SUPERVISOR) {
    throw new Error('Cần quyền Giám sát.')
  }
  return { authEpoch, userId: user.id }
}

export function planDecision(plan: Versioned<PackagePlan>, decisions: Review[]): Command {
  const { data } = plan
  const roster = new Set(data.items.map(item => item.defectId))
  if (data.kind !== 'NORMAL' || data.state !== 'SUBMITTED' || !roster.size || roster.size !== data.items.length ||
      decisions.length !== roster.size || new Set(decisions.map(item => item.defectId)).size !== roster.size ||
      decisions.some(item => !roster.has(item.defectId))) {
    throw new Error('Cần chấm đúng một lần cho mỗi lỗi sửa thường trong bản trình hiện hành.')
  }
  const items = decisions.map(({ defectId, decision, reason }): Review => {
    if (decision === 'PASS') return { defectId, decision }
    const trimmed = reason?.trim() ?? ''
    if (decision !== 'RETURN' || !trimmed || trimmed.length > 2000) throw new Error('Mỗi lỗi trả lại cần lý do từ 1 đến 2.000 ký tự.')
    return { defectId, decision, reason: trimmed }
  })
  return {
    action: 'decision', etag: plan.etag, body: { planRevisionId: data.planRevisionId, items },
    state: items.some(item => item.decision === 'RETURN') ? 'RETURNED' : 'APPROVED',
  }
}

export function finalConfirmation(plan: Versioned<PackagePlan>, execution?: Versioned<PackageExecution>): Command {
  const { data } = plan
  const body: Command['body'] = { planRevisionId: data.planRevisionId }
  if (data.kind === 'FAST_TRACK_ONLY' && data.state === 'SUBMITTED' && data.canConfirm) {
    return { action: 'final-confirmation', etag: plan.etag, body, state: 'CLOSED', routeReleased: false }
  }
  if (data.kind === 'NORMAL' && data.state === 'DISPATCHED' && execution?.data.canConfirm &&
      execution.data.state === data.state && execution.data.packageId === data.packageId &&
      execution.data.planRevisionId === data.planRevisionId && execution.etag === plan.etag &&
      Number.isInteger(execution.data.round) && execution.data.round > 0) {
    return {
      action: 'final-confirmation', etag: execution.etag,
      body: { ...body, round: execution.data.round }, state: 'CLOSED', routeReleased: true,
    }
  }
  throw new Error('Hồ sơ hiện hành chưa đủ điều kiện xác nhận cuối.')
}

const inFlight = new Set<string>()
function journalId(project: string, id: string, action: Action) {
  return 'rg_sup_package_' + JSON.stringify([supervisorScope().userId, project, id, action])
}

function readPending(key: string): Pending | undefined {
  const raw = sessionStorage.getItem(key)
  return raw ? JSON.parse(raw) as Pending : undefined
}

export const supervisorPackageService = {
  async list(project: string, cursor: string | null, signal?: AbortSignal) {
    const { data } = await apiClient.get<{ items: PackageHead[]; nextCursor?: string | null }>(root(project) + '/submissions', {
      params: { cursor: cursor ?? undefined, limit: 25 }, signal,
    })
    if (!Array.isArray(data?.items) || (cursor !== null && data.nextCursor === cursor) || data.items.some(row => !row.packageId || !row.planRevisionId || !row.version ||
        !['NORMAL', 'FAST_TRACK_ONLY'].includes(row.kind)) || (data.nextCursor != null && typeof data.nextCursor !== 'string')) {
      throw new Error('Danh sách bản trình thiếu dữ liệu định danh.')
    }
    return data
  },
  async plan(project: string, id: string, signal?: AbortSignal): Promise<Versioned<PackagePlan>> {
    const { data, headers } = await apiClient.get<PackagePlan>(path(project, id), { signal })
    if (data?.packageId !== id || !data.planRevisionId || !data.routeId || !Array.isArray(data.items) ||
        !Array.isArray(data.fastTrackResultIds) || !Array.isArray(data.fastTrackSummary) || !Array.isArray(data.defects) ||
        !Array.isArray(data.comments) || !Array.isArray(data.evidenceRefs) ||
        !['NORMAL', 'FAST_TRACK_ONLY'].includes(data.kind) || (data.kind === 'NORMAL') !== (data.items.length > 0)) {
      throw new Error('Chi tiết bản trình thiếu dữ liệu hoặc không khớp mã đợt.')
    }
    return { data, etag: etag(headers.etag, data.version) }
  },
  async execution(project: string, id: string, signal?: AbortSignal): Promise<Versioned<PackageExecution>> {
    const { data, headers } = await apiClient.get<PackageExecution>(path(project, id) + '/execution', { signal })
    if (data?.packageId !== id || !data.planRevisionId || !Array.isArray(data.rows) ||
        !Array.isArray(data.history) || !Array.isArray(data.rounds)) {
      throw new Error('Chi tiết thi công thiếu dữ liệu hoặc không khớp mã đợt.')
    }
    return { data, etag: etag(headers.etag, data.version) }
  },
  async evidence(project: string, { fileId, sourceId }: PackageEvidence, signal: AbortSignal) {
    const previewPath = `/projects/${segment(project)}/evidence/${segment(fileId)}`
    const { data } = await apiClient.get<{ contentUrl: string; mediaType: string }>(previewPath, { params: { sourceId: segment(sourceId) }, signal })
    if (typeof data?.contentUrl !== 'string') throw new Error('Thiếu liên kết ảnh bằng chứng.')
    const url = new URL(data.contentUrl, 'https://roadguard.invalid')
    if (!data.contentUrl.startsWith('/api/v1/') || url.pathname !== '/api/v1' + previewPath + '/content' ||
        url.searchParams.get('sourceId') !== sourceId || !url.searchParams.get('proof')) {
      throw new Error('Liên kết ảnh không khớp nguồn bằng chứng.')
    }
    const { data: image } = await apiClient.get<Blob>(url.pathname.slice('/api/v1'.length) + url.search, { responseType: 'blob', signal })
    const type = image.type.split(';')[0]
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type) || data.mediaType !== type) {
      throw new Error('Nội dung bằng chứng không khớp định dạng ảnh.')
    }
    return image
  },
  pending(project: string, id: string, action: Action) {
    return readPending(journalId(project, id, action))
  },
  async submit(project: string, id: string, action: Action, next?: Command) {
    const session = supervisorScope()
    const identity = journalId(project, id, action)
    const existing = readPending(identity)
    if (inFlight.has(identity)) throw new Error('Đang đối soát lệnh của đợt này.')
    if (!existing && next?.action !== action) throw new Error('Cần chọn quyết định trước khi gửi.')
    const entry = existing ?? { command: next!, key: crypto.randomUUID(), received: false }
    if (entry.command.action !== action || !entry.key || !entry.command.etag || !entry.command.body.planRevisionId) {
      throw new Error('Lệnh đang chờ thiếu thông tin để đối soát.')
    }
    const { command, key } = entry
    const useExecution = command.body.round !== undefined
    const assertSession = () => {
      const current = supervisorScope()
      if (current.authEpoch !== session.authEpoch || current.userId !== session.userId) {
        throw new Error('Phiên Giám sát đã thay đổi.')
      }
    }
    inFlight.add(identity)
    try {
      if (!existing) sessionStorage.setItem(identity, JSON.stringify(entry))
      if (!entry.received) {
        if (existing) {
          await this.plan(project, id)
          assertSession()
          if (useExecution) await this.execution(project, id)
        }
        assertSession()
        const { data, headers } = await apiClient.post<Receipt>(path(project, id) + '/' + action, command.body, {
          headers: { 'If-Match': command.etag, 'Idempotency-Key': key },
          transformRequest: [(body: unknown) => { assertSession(); return JSON.stringify(body) }],
        })
        entry.received = true
        sessionStorage.setItem(identity, JSON.stringify(entry))
        if (data?.packageId === id && data.state === command.state &&
            (action === 'decision' ? data.planRevisionId === command.body.planRevisionId
              : data.routeReleased === command.routeReleased && (data.round ?? undefined) === command.body.round)) {
          etag(headers.etag, data.version)
          entry.receipt = data
          sessionStorage.setItem(identity, JSON.stringify(entry))
        }
      }
      assertSession()
      const plan = await this.plan(project, id)
      assertSession()
      const execution = useExecution ? await this.execution(project, id) : undefined
      const receipt = entry.receipt
      if (!receipt || plan.data.planRevisionId !== command.body.planRevisionId ||
          plan.data.state !== receipt.state || plan.data.version !== receipt.version ||
          (execution && (execution.data.planRevisionId !== plan.data.planRevisionId ||
            execution.data.state !== receipt.state || execution.data.version !== receipt.version || execution.data.round !== command.body.round ||
            execution.data.routeReleased !== command.routeReleased))) {
        throw new Error('Đã nhận phản hồi ghi nhưng chưa đối soát được trạng thái. Chỉ thử đọc lại.')
      }
      assertSession()
      if (action === 'final-confirmation') {
        await refreshPackageReportProgress(project, id, [session.authEpoch, session.userId, RoleCode.SUPERVISOR])
      } else {
        await this.list(project, null)
      }
      assertSession()
      sessionStorage.removeItem(identity)
      return plan.data.state
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status
      const code = (error as { response?: { data?: { code?: string } } }).response?.data?.code
      if (!entry.received && status && status < 500 && status !== 408 && status !== 429 &&
          !/idempotenc/i.test(code ?? '') && (!existing || status === 412 || status === 422 ||
            code === 'plan_revision_conflict' || code === 'package_incomplete')) sessionStorage.removeItem(identity)
      throw error
    } finally {
      inFlight.delete(identity)
    }
  },
}
