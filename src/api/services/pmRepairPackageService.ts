import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { readPm12, selectPm12Session, type Pm12Session, type OperationsDefect } from '../pm12'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { crewTaskService } from './crewTaskService'

export type EvidenceRef = { fileId: string; sourceId: string }
export type PlanItem = { defectId: string; method: string; feasible: boolean; checkIds: string[] }
export type PlanInput = { routeId: string; items: PlanItem[]; fastTrackResultIds: string[]; previousRevisionId?: string }
type Versioned = { version: string; etag: string }
export type PmRepairPlan = PlanInput & Versioned & {
  packageId: string; planRevisionId: string; state: string; kind: 'NORMAL' | 'FAST_TRACK_ONLY'
  defects: { defectId: string; code: string; severity?: string; point?: { latitude: number; longitude: number } | null; photoFileIds: string[] }[]
  fastTrackSummary: { resultId: string; evidenceRefs?: EvidenceRef[] }[]
  evidenceRefs: EvidenceRef[]
  comments: { planRevisionId: string; defectId: string; reason: string }[]
  withdrawal?: { reason?: string } | null
}
type Timing = { dueAt?: string; receivedAt?: string; workLate?: boolean; syncLate?: boolean; lateReason?: string | null }
export type ExecutionRow = {
  defectId: string; attemptId?: string | null; round: number; state: string; version?: string
  canReview?: boolean; inherited?: boolean; reason?: string | null; distanceM?: number | null; gpsStatus?: string | null
  beforeFileIds?: string[]; afterFileIds?: string[]; evidenceRefs?: EvidenceRef[]; timing?: Timing
}
export type PmRepairExecution = Versioned & {
  packageId: string; planRevisionId: string; taskId: string; round: number; state: string
  normalReviewReady: boolean; canConfirm: boolean; routeReleased: boolean
  rows: ExecutionRow[]; history: ExecutionRow[]; rounds: { round: number; dueAt?: string; submittedAt?: string }[]
  acceptedCount: number; total: number; currentRoundReceivedCount: number; currentRoundRequiredCount: number
  dueAt?: string; submittedAt?: string | null; nextEndsAt?: string | null; timing?: Timing | null
}
export type ReviewDecision = 'ACCEPT' | 'REWORK' | 'VERIFY_AGAIN'
type ReviewInput = { decision: ReviewDecision; reason?: string; nextEndsAt?: string }
type DispatchInput = { planRevisionId: string; expectedRevisionId: string; crewId: string; endsAt: string }
type WithdrawalInput = { planRevisionId: string; reason: string }
export type PmRepairCommand<B> = { body: B; etag?: string; key: string }

const root = (project: string) => '/projects/' + encodeURIComponent(project)
const packages = (project: string) => root(project) + '/repair-packages'
const packagePath = (project: string, id: string) => packages(project) + '/' + encodeURIComponent(id)
export const repairId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)

function requirePm(session: Pm12Session) {
  const current = selectPm12Session(useAuthStore.getState())
  if (!current || current[0] !== session[0] || current[1] !== session[1] || current[2] !== 'PROJECT_MANAGER' ||
      session[2] !== current[2]) throw new Error('Phiên Quản lý dự án đã thay đổi.')
}

function withVersion<T extends { version: string }>(data: T, header: unknown): T & Versioned {
  const etag = verifiedVersionEtag(header, data.version)
  if (!etag) throw new Error('ETag và phiên bản trả về không khớp.')
  return { ...data, etag }
}

export function reviewVersion(execution: PmRepairExecution, row: ExecutionRow) {
  if (execution.state !== 'DISPATCHED' || !execution.normalReviewReady || !row.canReview ||
      row.inherited || row.round !== execution.round || !repairId(row.attemptId) || !row.version ||
      !execution.rows.some(current => current.attemptId === row.attemptId && current.version === row.version)) return null
  return verifiedVersionEtag('"' + row.version + '"', row.version)
}

export function reviewBody(decision: ReviewDecision, reason: string, nextEndsAt?: string): ReviewInput {
  const message = reason.trim()
  if ((decision !== 'ACCEPT' && !message) || message.length > 2000) throw new Error('Nhập lý do từ 1 đến 2.000 ký tự.')
  return { decision, ...(message && { reason: message }), ...(nextEndsAt && { nextEndsAt }) }
}

export function proposalBody(input: PlanInput, previous?: PmRepairPlan): PlanInput {
  const items = input.items.map(row => ({ ...row, method: row.method.trim() }))
  const defects = new Set(items.map(row => row.defectId))
  if (!repairId(input.routeId) || (!items.length && !input.fastTrackResultIds.length) || defects.size !== items.length ||
      items.some(row => !repairId(row.defectId) || !row.method || row.method.length > 2000 || !row.feasible ||
        !row.checkIds?.length || row.checkIds.some(check => !check.trim()) ||
        new Set(row.checkIds.map(check => check.trim())).size !== row.checkIds.length) ||
      input.fastTrackResultIds.some(id => !repairId(id)) ||
      new Set(input.fastTrackResultIds).size !== input.fastTrackResultIds.length) {
    throw new Error('Chọn kết quả hợp lệ và xác nhận phương án khả thi cho từng lỗi.')
  }
  if (previous && (previous.state !== 'RETURNED' || previous.kind !== 'NORMAL' || previous.routeId !== input.routeId ||
      items.length !== previous.items.length || previous.items.some(row => !defects.has(row.defectId)) ||
      input.fastTrackResultIds.length !== previous.fastTrackResultIds.length ||
      previous.fastTrackResultIds.some(id => !input.fastTrackResultIds.includes(id)))) {
    throw new Error('Trình lại đầy đủ các dòng của bản bị trả.')
  }
  return { routeId: input.routeId, items, fastTrackResultIds: input.fastTrackResultIds,
    ...(previous && { previousRevisionId: previous.planRevisionId }) }
}

async function post<B extends object, T>(session: Pm12Session, path: string, command: PmRepairCommand<B>) {
  requirePm(session)
  const config = {
    webEpoch: session[0],
    headers: { 'Idempotency-Key': command.key, ...(command.etag && { 'If-Match': command.etag }) },
  }
  const { data } = await apiClient.post<T>(path, command.body, config)
  requirePm(session)
  return data
}

export function pmRepairProblem(error: unknown) {
  const response = isAxiosError(error) ? error.response : undefined
  const problem = response?.data as { code?: string; detail?: string; title?: string; correlationId?: string } | undefined
  const status = response?.status
  return {
    correlationId: problem?.correlationId,
    uncertain: isAxiosError(error) && (status == null || status === 408 || status === 429 || status >= 500 || /idempotenc/i.test(problem?.code ?? '')),
    message: [status === 422 && problem?.code === 'plan_invalid'
      ? 'Kế hoạch chưa hợp lệ. Kiểm tra vị trí lỗi trên tuyến, phương án và các mục đối chiếu.'
      : status === 412 ? 'Phiên bản đã thay đổi. Kiểm tra bản mới trước khi gửi lại.'
      : problem?.detail || problem?.title || (error instanceof Error ? error.message : 'Không thể hoàn tất thao tác.'),
    status, problem?.code].filter(Boolean).join(' · '),
  }
}

export function planAnchorIssue(row: OperationsDefect, project: string, route: string) {
  if (row.projectId !== project || !row.routeIds?.includes(route) || !row.roadSectionVersionId)
    return 'Lỗi không thuộc phiên bản tuyến đã chọn.'
  if (row.status !== 'VERIFIED') return 'Lỗi chưa được xác minh hoặc đã thay đổi trạng thái.'
  if (row.typeCode === 'REPAIR_PATCH') return 'Không thể lập phương án cho vết vá.'
  const point = row.coordinates
  if (!point || point.length !== 2 || !point.every(Number.isFinite) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90)
    return 'Thiếu tọa độ hợp lệ của điểm lỗi. Cần xác minh vị trí tại hiện trường trước khi trình.'
  return null
}

export const pmRepairPackageService = {
  async checkPlanAnchors(session: Pm12Session, project: string, body: PlanInput) {
    const missing = new Set(body.items.map(item => item.defectId))
    const seen = new Set<string>()
    let cursor: string | undefined
    while (missing.size) {
      requirePm(session)
      const page = await readPm12('SearchOperationsDefects', {
        projectId: project, routeId: body.routeId, status: 'VERIFIED', limit: 100, cursor,
      })
      requirePm(session)
      for (const row of page.items ?? []) {
        if (!row.defectId || !missing.has(row.defectId)) continue
        const issue = planAnchorIssue(row, project, body.routeId)
        if (issue) throw new Error(issue)
        missing.delete(row.defectId)
      }
      if (!missing.size) return
      if (!page.nextCursor || seen.has(page.nextCursor))
        throw new Error('Không xác minh được đầy đủ điểm lỗi trên tuyến. Tải lại danh sách trước khi trình.')
      cursor = page.nextCursor
      seen.add(cursor)
    }
  },
  async plan(session: Pm12Session, project: string, id: string, signal?: AbortSignal): Promise<PmRepairPlan> {
    requirePm(session)
    const { data, headers } = await apiClient.get<Omit<PmRepairPlan, 'etag'>>(packagePath(project, id), { signal })
    requirePm(session)
    if (data?.packageId !== id || !repairId(data.planRevisionId) || !repairId(data.routeId) ||
        !['NORMAL', 'FAST_TRACK_ONLY'].includes(data.kind) ||
        ![data.items, data.defects, data.fastTrackResultIds, data.fastTrackSummary, data.comments, data.evidenceRefs].every(Array.isArray)) {
      throw new Error('Chi tiết kế hoạch không khớp hợp đồng W26.')
    }
    return withVersion(data, headers.etag)
  },
  async execution(session: Pm12Session, project: string, id: string, signal?: AbortSignal): Promise<PmRepairExecution> {
    requirePm(session)
    const { data, headers } = await apiClient.get<Omit<PmRepairExecution, 'etag'>>(packagePath(project, id) + '/execution', { signal })
    requirePm(session)
    if (data?.packageId !== id || !repairId(data.planRevisionId) || !repairId(data.taskId) ||
        ![data.rows, data.history, data.rounds].every(Array.isArray)) throw new Error('Chi tiết thi công không khớp hợp đồng W29.')
    return withVersion(data, headers.etag)
  },
  async dispatchContext(session: Pm12Session, project: string, route: string, signal?: AbortSignal) {
    requirePm(session)
    const [policy, tasks, routes] = await Promise.all([
      crewTaskService.policy(project, signal),
      apiClient.get<{ items: unknown[]; heldByTaskId: string | null }>(root(project) + '/crew-tasks', {
        params: { routeId: route, limit: 1 }, signal,
      }),
      readPm12('SearchOperationsRoutes', { projectId: project, search: route, limit: 25 }, signal),
    ])
    requirePm(session)
    const scope = routes.items?.find(row => row.routeId === route && row.projectId === project)
    if (!Array.isArray(tasks.data?.items) || !('heldByTaskId' in tasks.data) || typeof scope?.locked !== 'boolean') {
      throw new Error('Chưa xác minh được khóa tuyến.')
    }
    return { revision: policy.ready ? policy.current?.revisionId : undefined,
      locked: scope.locked || !!tasks.data.heldByTaskId, holder: tasks.data.heldByTaskId || scope.heldByTaskId }
  },
  propose: (session: Pm12Session, project: string, command: PmRepairCommand<PlanInput>) =>
    post<PlanInput, { packageId: string; planRevisionId: string }>(session, packages(project) + '/submissions', command),
  dispatch: (session: Pm12Session, project: string, id: string, command: PmRepairCommand<DispatchInput>) =>
    post<DispatchInput, { taskId: string; packageId: string; state: string }>(session, packagePath(project, id) + '/dispatch', command),
  withdraw: (session: Pm12Session, project: string, id: string, command: PmRepairCommand<WithdrawalInput>) =>
    post<WithdrawalInput, unknown>(session, packagePath(project, id) + '/withdraw', command),
  review: (session: Pm12Session, project: string, id: string, attempt: string, command: PmRepairCommand<ReviewInput>) =>
    post<ReviewInput, unknown>(session, packagePath(project, id) + '/attempts/' + encodeURIComponent(attempt) + '/review', command),
  async image(session: Pm12Session, project: string, ref: EvidenceRef, signal: AbortSignal) {
    requirePm(session)
    const path = root(project) + '/evidence/' + encodeURIComponent(ref.fileId)
    const { data } = await apiClient.get<{ contentUrl: string; mediaType: string }>(path, { params: { sourceId: ref.sourceId }, signal })
    const url = new URL(data.contentUrl, 'https://roadguard.invalid')
    if (!data.contentUrl.startsWith('/api/v1/') || url.pathname !== '/api/v1' + path + '/content' ||
        url.searchParams.get('sourceId') !== ref.sourceId || !url.searchParams.get('proof')) {
      throw new Error('Liên kết ảnh không khớp nguồn bằng chứng.')
    }
    const result = await apiClient.get<Blob>(path + '/content' + url.search, { responseType: 'blob', signal })
    requirePm(session)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(result.data.type) || result.data.type !== data.mediaType) {
      throw new Error('Máy chủ trả ảnh sai định dạng.')
    }
    return result.data
  },
}
