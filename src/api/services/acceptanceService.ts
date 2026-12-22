import { mapConcurrent } from '../../utils/mapConcurrent'
import { verifiedVersionEtag } from '../versionEtag'
import { apiClient } from '../client'
import { webQueryClient } from '../queryClient'
import { taskAssigneeDisplayName } from './taskAssigneeService'
import { useAuthStore } from '../../store/authStore'
import { projectMembersQuery } from './projectQueries'
import { repairWorkflowService, type RepairItem } from './repairWorkflowService'
import { triageGeometryService } from './triageGeometryService'
import { fieldEvidenceFileId, fieldEvidenceReference, fieldTaskReadService } from './fieldTaskReadService'
import { workflowCollection } from './workflowCollection'
import type { PackageRow } from './proposalReadModel'
import type { FieldHistory, FieldSubmission } from './fieldTaskReadService'
import type { CaseItem, PendingStep, PhotoRef, SubmissionMeasurement } from '../../pages/(sup)/evidence-closeout/types'
import { STEP_LABEL, repairStateLabel, beErrorText } from '../../pages/(sup)/evidence-closeout/acceptanceLabels'
import {
  classifyExecutionPattern,
  resolveAttemptExecutionTime,
  type ExecutionPatternInfo,
  type ResolvedAttemptExecutionTime,
} from './acceptanceExecutionTime'

export interface AcceptanceRecord {
  id: string
  package_id: string
  package_code: string
  item_id: string
  item_code: string
  defect_title: string
  chainage: string
  lane: string
  crew_name: string
  completion_date: string
  status: 'PENDING_INSPECTION' | 'PASSED' | 'REJECTED'
  before_photo: string
  after_photo: string
  measurement_evidence: string
  inspector_name?: string
  inspector_notes?: string
  inspected_at?: string
}

/** Một hạng mục trong gói (đọc từ BE) phục vụ thẻ danh sách. */
export interface AcceptancePackageItem {
  id: string
  code: string
  mode: string
  state: string
  step: PendingStep
  step_label: string
  task_id: string | null
  task_code?: string | null
  crew_name?: string | null
  execution_pattern?: ExecutionPatternInfo | null
}

export interface AcceptancePackage {
  id: string
  code: string
  case_code: string
  title: string
  project_id: string
  project_name: string
  chainage_display: string
  contractor_name: string
  total_items: number
  accepted_items: number
  pending_items: number
  rework_items: number
  technical_scope: string
  status: 'PENDING_INSPECTION' | 'PASSED' | 'REWORK_REQUIRED'
  is_closed?: boolean
  status_label: string
  sla_display: string
  completion_date: string
  items?: AcceptancePackageItem[]
  cancelled_items?: number
  pending_step_label?: string
}

interface AcceptancePackageRead {
  pkg: AcceptancePackage
  items: RepairItem[]
}

/**
 * DTO chuẩn Backend Spec 17_10: RepairAttemptReviewInput
 * Endpoint: POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/attempts/reviews
 * Quy tắc bất biến: PM review decision bắt buộc là "ACCEPT" hoặc "SUPPLEMENT", tuyệt đối không dùng wire "REWORK".
 * DTO chỉ có fieldSubmissionId, decision, reason (không có evidenceIds/notes/directives).
 */
export type OfflineReviewBasis = 'NORMAL_OFFLINE_EVIDENCE_V1' | 'FT_SIGNED_EVIDENCE_REVIEW_V1' | 'FT_RECONCILED_EVIDENCE_REVIEW_V2'
export type OfflineReviewInput = { basis: OfflineReviewBasis; acknowledgements: boolean[] }
type OfflineAcknowledgements = {
  evidenceReviewed: true
  originalTimeUnverifiedAcknowledged: true
  afterEvidenceConfirmed: true
}
type OfflineSnapshot = { basis: OfflineReviewBasis; reviewId?: string; submissionId?: string; attemptId?: string; originalTimeVerified?: boolean; executionTimeCompliance?: string }
type OfflinePreflight = { eligible?: boolean; missingReasons?: string[]; currentDecision?: OfflineSnapshot | null }
type RepairExecutionEvent = {
  claimedAt?: string | null
  serverReceivedAt?: string | null
  verifiedOriginalAt?: string | null
  timeProvenance?: string | null
  sync?: { state: string; durableAcknowledgment: boolean } | null
}
export type RepairExecutionTime = {
  bindingId?: string | null
  taskId?: string | null
  assignmentId?: string | null
  start?: RepairExecutionEvent | null
  finish?: RepairExecutionEvent | null
  attempt?: {
    attemptId?: string | null
    effectiveSubmissionId?: string | null
    startedAt?: string | null
    finishedAt?: string | null
    timeProvenance?: string | null
  } | null
  missingReasons?: string[]
  normalOfflineReview?: OfflinePreflight | null
  fastTrack?: {
    supportedWorkflow?: string | null
    timeReadiness?: string | null
    originalVerifiedStart?: string | null
    executionExpiresAt?: string | null
    assessmentSource?: string | null
    signedAssessmentAdmissionId?: string | null
    timeReconciliation?: { eventPattern?: string; status?: string; startSource?: string; finishSource?: string; timingExceptionRequired?: boolean } | null
    offlineReview?: OfflinePreflight | null
    reconciledReview?: OfflinePreflight | null
  } | null
}

export function offlineReviewOptions(mode: string, time?: RepairExecutionTime | null): [OfflineReviewBasis, OfflinePreflight | null | undefined][] {
  if (mode === 'Normal') return [['NORMAL_OFFLINE_EVIDENCE_V1', time?.normalOfflineReview]]
  if (mode === 'FastTrack') return [
    ['FT_SIGNED_EVIDENCE_REVIEW_V1', time?.fastTrack?.offlineReview],
    ['FT_RECONCILED_EVIDENCE_REVIEW_V2', time?.fastTrack?.reconciledReview],
  ]
  return []
}

export function buildRepairReviewInput(
  fieldSubmissionId: string, mode: string, executionTime: RepairExecutionTime | null | undefined,
  decision: 'ACCEPT' | 'SUPPLEMENT', notes?: string, offline?: OfflineReviewInput,
): RepairAttemptReviewInput {
  const reason = notes?.trim() ?? ''
  if (reason.length > 2000) throw new Error('Lý do tối đa 2.000 ký tự.')
  if (!reason) throw new Error(decision === 'SUPPLEMENT' ? 'Cần nhập nội dung yêu cầu bổ sung.' : 'Cần nhập lý do chấp nhận hồ sơ.')
  const body: RepairAttemptReviewInput = { fieldSubmissionId, decision, ...(reason ? { reason } : {}) }
  if (!offline) return body
  const { basis, acknowledgements } = offline
  const preflight = offlineReviewOptions(mode, executionTime).find(([candidate]) => candidate === basis)?.[1]
  if (decision !== 'ACCEPT' || preflight?.eligible !== true) {
    throw new AcceptanceStaleError('Hồ sơ hiện hành chưa đủ điều kiện thẩm định Offline theo căn cứ đã chọn.')
  }
  if ((reason.match(/[\p{L}\p{Nd}]/gu)?.length ?? 0) < 10) throw new Error('Lý do cần ít nhất 10 ký tự chữ hoặc số.')
  const normal = basis === 'NORMAL_OFFLINE_EVIDENCE_V1'
  const reconciled = basis === 'FT_RECONCILED_EVIDENCE_REVIEW_V2'
  const count = normal ? 3 : reconciled ? 5 : 4
  if (acknowledgements.length !== count || !Array.from(acknowledgements).every(value => value === true)) {
    throw new Error('Vui lòng hoàn thành từng xác nhận bắt buộc.')
  }
  const common = { evidenceReviewed: true, originalTimeUnverifiedAcknowledged: true, afterEvidenceConfirmed: true } as const
  if (normal) body.normalOfflineAcceptance = { basis, ...common }
  else body.fastTrackOfflineAcceptance = { basis, ...common, authorizationWindowReviewed: true, ...(reconciled ? { timingExceptionAcknowledged: true } : {}) }
  return body
}

export interface RepairAttemptReviewInput {
  normalOfflineAcceptance?: OfflineAcknowledgements & { basis: 'NORMAL_OFFLINE_EVIDENCE_V1' }
  fastTrackOfflineAcceptance?: OfflineAcknowledgements & {
    basis: 'FT_SIGNED_EVIDENCE_REVIEW_V1' | 'FT_RECONCILED_EVIDENCE_REVIEW_V2'
    authorizationWindowReviewed: true
    timingExceptionAcknowledged?: true
  }
  fieldSubmissionId: string
  decision: 'ACCEPT' | 'SUPPLEMENT'
  reason?: string // maxLength: 2000 ký tự
}

// 100% DỮ LIỆU THẬT CSDL BACKEND DOCKER - KHÔNG DÙNG MOCK DATA
export const INITIAL_ACCEPTANCE_PACKAGES: AcceptancePackage[] = []
export const INITIAL_ACCEPTANCE_RECORDS: AcceptanceRecord[] = []

/** Dữ liệu đã đổi so với bản đang xem (item/bản nộp hiện hành khác): UI phải tải lại trước khi thao tác tiếp. */
export class AcceptanceStaleError extends Error {
  constructor(message: string) { super(message); this.name = 'AcceptanceStaleError' }
}
/** Chuỗi thao tác nhiều bước (Fast Track): nói rõ bước đã xong và bước lỗi để đối soát. */
export class AcceptanceStepError extends Error {
  completed: string[]
  failedStep: string
  cause: unknown
  constructor(completed: string[], failedStep: string, cause: unknown) {
    super(`Đã hoàn tất: ${completed.length ? completed.join('; ') : 'chưa có bước nào'}. Bước lỗi: ${failedStep} — ${beErrorText(cause)}. Hạng mục chưa được đánh dấu đóng; bấm tải lại để đối soát trạng thái thật.`)
    this.name = 'AcceptanceStepError'
    this.completed = completed
    this.failedStep = failedStep
    this.cause = cause
  }
}

let inMemoryPackages: AcceptancePackage[] = []
// Metadata BE của từng hạng mục (phục vụ thao tác ghi): projectId, packageId.
const itemMeta = new Map<string, { projectId: string; packageId: string }>()

if (typeof (useAuthStore as { subscribe?: unknown } | undefined)?.subscribe === 'function') {
  useAuthStore.subscribe((state, previous) => {
    if (
      state.authEpoch !== previous.authEpoch ||
      state.user?.id !== previous.user?.id ||
      state.user?.role !== previous.user?.role ||
      !state.isAuthenticated
    ) {
      inMemoryPackages = []
      itemMeta.clear()
    }
  })
}

const ACCEPTANCE_STATES = ['Submitted', 'Reviewed', 'CorrectionRequired', 'Confirmed']
const STATE_STATUS: Record<string, CaseItem['status']> = {
  Submitted: 'PENDING_INSPECTION',
  Reviewed: 'PENDING_INSPECTION',
  CorrectionRequired: 'REWORK_REQUIRED',
  Confirmed: 'ACCEPTED',
  Cancelled: 'CANCELLED',
}
const short = (id: unknown) => String(id ?? '').slice(0, 8).toUpperCase()
const idemKey = () => crypto.randomUUID()
const quoted = (v: unknown) => { const s = String(v ?? ''); return s.startsWith('"') ? s : `"${s}"` }

/** Bước đang chờ theo RepairItemState + trạng thái task (SupplementRequired = PM đã yêu cầu bổ sung, item vẫn Submitted). */
export function pendingStepOf(state: string, mode: string, taskStatus?: string | null): PendingStep {
  switch (state) {
    case 'Submitted': return String(taskStatus || '').toUpperCase().replace(/_/g, '') === 'SUPPLEMENTREQUIRED' ? 'SUPPLEMENT' : 'PM_REVIEW'
    case 'Reviewed': return mode === 'FastTrack' ? 'PM_CONFIRM' : 'SUP_CONFIRM'
    case 'CorrectionRequired': return 'CORRECTION'
    case 'Confirmed': return 'ACCEPTED'
    default: return 'CANCELLED'
  }
}

async function itemEtag(projectId: string, packageId: string, itemId: string): Promise<{ etag: string; state: string; mode: string; executionTime?: RepairExecutionTime | null }> {
  const res = await apiClient.get<any>(`/projects/${projectId}/repair-packages/${packageId}/items/${itemId}`)
  const { id, version, state, mode } = res.data ?? {}
  const etag = typeof version === 'string' ? verifiedVersionEtag(res.headers?.etag, quoted(version).slice(1, -1)) : null
  if (id !== itemId || !etag || !/^"[A-Za-z0-9+/]{11}="$/.test(etag) || !state || !mode) {
    throw new AcceptanceStaleError('Chưa xác minh được phiên bản hạng mục.')
  }
  return { etag, state, mode, executionTime: res.data?.executionTime }
}

interface Head { currentBinding: boolean; canConfirm: boolean; itemId: string; projectId: string; packageId: string; taskId: string | null; submissionId: string | null; etag: string; state: string; mode: string; taskStatus: string | null; executionTime?: RepairExecutionTime | null }
export function currentRepairIntake(history: Pick<RepairLineageHistory, 'item' | 'intakeSubmissions'>, taskId: string) {
  if (history.item?.currentBinding?.taskId !== taskId || !Array.isArray(history.intakeSubmissions)) return null
  const links = history.intakeSubmissions.filter(link => link.effective === true && link.taskId === taskId)
  return links.length === 1 && links[0].submissionId ? links[0] : null
}

function hasCurrentRepairAccept(history: RepairLineageHistory, taskId: string, submission: FieldSubmission | null) {
  const intake = currentRepairIntake(history, taskId)
  if (!intake || !submission || intake.submissionId !== submission.id) return false
  const reviews = (history.attemptReviews ?? []).filter(review =>
    review.current === true && review.decision === 'ACCEPT' && review.submissionId === submission.id &&
    !!intake.attemptId && review.attemptId === intake.attemptId)
  if (reviews.length !== 1) return false
  const projection = submission.currentRepair
  return projection === undefined || !!projection && projection.reviewDecision === 'ACCEPT' &&
    projection.reviewId === reviews[0].id && projection.attemptId === reviews[0].attemptId
}

async function readEffectiveRepairSubmission(projectId: string, packageId: string, itemId: string, taskId: string, history: any, signal?: AbortSignal) {
  const links = (Array.isArray(history?.intakeSubmissions) ? history.intakeSubmissions : [])
    .filter((link: { effective?: boolean; taskId?: string }) => link.effective === true && link.taskId === taskId)
  if (links.length === 0) return null
  if (links.length !== 1 || !links[0].submissionId) throw new AcceptanceStaleError('Chưa xác minh được bản nộp hiện hành của hạng mục.')
  const submission = await fieldTaskReadService.submission(projectId, taskId, links[0].submissionId, signal, { packageId, itemId })
  if (submission.currentRepair !== undefined && (!submission.currentRepair ||
      submission.currentRepair.itemId !== itemId || !submission.currentRepair.isEffectiveSubmission ||
      submission.currentRepair.effectiveSubmissionId !== submission.id ||
      links[0].attemptId && submission.currentRepair.attemptId !== links[0].attemptId)) {
    throw new AcceptanceStaleError('Bản nộp hiện hành đã đổi. Hãy đọc lại hồ sơ.')
  }
  return submission
}
/** Đọc lại đầu hồ sơ hiện hành từ BE ngay trước khi ghi: item (state/version), task, bản nộp mới nhất. */
function closeoutSession() {
  const { authEpoch, user } = useAuthStore.getState()
  return () => {
    const state = useAuthStore.getState()
    if (!user || !state.isAuthenticated || state.mustChangePassword ||
        state.authEpoch !== authEpoch || state.user?.id !== user.id || state.user.role !== user.role) {
      throw new Error('Phiên đã thay đổi. Tiến độ đối soát vẫn được giữ.')
    }
  }
}

async function readHead(itemId: string, meta = itemMeta.get(itemId)): Promise<Head> {
  if (!meta) throw new AcceptanceStaleError('Thiếu thông tin BE của hạng mục; hãy tải lại trang.')
  const assertSession = closeoutSession()
  assertSession()
  const it = await itemEtag(meta.projectId, meta.packageId, itemId)
  assertSession()
  const hist = await apiClient.get<any>(`/projects/${meta.projectId}/repair-packages/${meta.packageId}/items/${itemId}/history`)
  assertSession()
  if (hist.data?.item?.id !== itemId || quoted(hist.data.item.version ?? '') !== it.etag) {
    throw new AcceptanceStaleError('Hồ sơ và lịch sử chưa cùng phiên bản. Hãy đọc lại hồ sơ.')
  }
  const attempts: any[] = hist.data?.attempts || []
  const taskId: string | null = hist.data?.item?.currentBinding?.taskId ?? attempts[attempts.length - 1]?.taskId ?? null
  let submissionId: string | null = null
  let taskStatus: string | null = null
  let canConfirm = false
  if (taskId) {
    const submission = await readEffectiveRepairSubmission(meta.projectId, meta.packageId, itemId, taskId, hist.data)
    assertSession()
    submissionId = submission?.id ?? null
    canConfirm = hasCurrentRepairAccept(hist.data, taskId, submission)
    taskStatus = submission?.currentRepair?.reviewDecision === 'SUPPLEMENT' ? 'SupplementRequired' : null
  }
  return { itemId, ...meta, currentBinding: !!taskId && hist.data?.item?.currentBinding?.taskId === taskId, canConfirm, taskId, submissionId, etag: it.etag, state: it.state, mode: it.mode, taskStatus, executionTime: it.executionTime }
}

export interface ReviewExpect { submissionId?: string | null; version?: string | null }
function assertFresh(h: Head, expect?: ReviewExpect) {
  if (expect?.submissionId && h.submissionId !== expect.submissionId)
    throw new AcceptanceStaleError('Bản nộp hiện hành đã đổi (có bản nộp mới hơn). Đã tải lại; hãy đối chiếu bản mới trước khi thao tác.')
  if (expect?.version && quoted(expect.version) !== h.etag)
    throw new AcceptanceStaleError('Hạng mục đã thay đổi phiên bản so với bản đang xem. Đã tải lại; hãy xem lại trước khi thao tác.')
}

type CloseoutBody = RepairAttemptReviewInput | { reason: string }
type CloseoutCommand = { path: string; body: CloseoutBody; etag: string; key: string; role?: string; rejected?: { status: number; code: string }; receipt?: { reviewId?: string; itemId?: string; submissionId?: string; decision?: string; id?: string; effectiveDecisionId?: string } }
const closeoutBusy = new Set<string>()
const closeoutKey = (h: Pick<Head, 'projectId' | 'packageId' | 'itemId'>) =>
  `rg_closeout_${useAuthStore.getState().user?.id}_${h.projectId}_${h.packageId}_${h.itemId}`

function pendingCloseout(h: Pick<Head, 'projectId' | 'packageId' | 'itemId'>): CloseoutCommand | null {
  const raw = sessionStorage.getItem(closeoutKey(h))
  return raw ? JSON.parse(raw) as CloseoutCommand : null
}

const closeoutReviewRejections: Readonly<Record<string, string>> = {
  submission_lineage_conflict: 'Bản nộp hiện hành đã thay đổi.',
  formal_intake_source_conflict: 'Nguồn bản nộp đã thay đổi.',
  repair_review_after_evidence_required: 'Hồ sơ còn thiếu ảnh sau sửa chữa.',
  repair_review_source_insufficient: 'Hồ sơ chưa đủ căn cứ để chấp nhận.',
  repair_review_evidence_source_conflict: 'Bằng chứng không còn khớp bản nộp.',
}
const closeoutFinalRejections: Readonly<Record<string, string>> = {
  accepted_review_source_conflict: 'Đánh giá chấp nhận không còn hiệu lực.',
  supervisor_final_clock_source_conflict: 'Không xác minh được thời hạn xác nhận của Giám sát.',
  final_confirmation_source_conflict: 'Căn cứ xác nhận cuối đã thay đổi.',
}

// Limit rejections to codes produced by the closeout command after the receipt lookup.
function closeoutRejectionMessage(status: number, code: string, review: boolean): string | undefined {
  if ((status === 409 || status === 412) && code === 'concurrency_conflict') return 'Phiên bản hạng mục đã thay đổi.'
  if (status === 400 && code === 'validation_error') return 'Dữ liệu lệnh nghiệm thu không hợp lệ.'
  if (status !== 409) return undefined
  if (code === 'invalid_state_transition') return 'Trạng thái hồ sơ không còn cho phép thao tác này.'
  const messages = review ? closeoutReviewRejections : closeoutFinalRejections
  return Object.prototype.hasOwnProperty.call(messages, code) ? messages[code] : undefined
}

async function sendCloseout(h: Pick<Head, 'projectId' | 'packageId' | 'itemId'>, command: CloseoutCommand) {
  const auth = useAuthStore.getState(), actor = auth.user
  const base = `/projects/${h.projectId}/repair-packages/${h.packageId}/items/${h.itemId}`
  const review = 'decision' in command.body ? command.body : null
  if (!actor || (review ? actor.role !== 'PROJECT_MANAGER' : !['PROJECT_MANAGER', 'SUPERVISOR'].includes(actor.role)) ||
      !command.key || !command.etag || (review
        ? !command.path.startsWith(base + '/tasks/') || !command.path.endsWith('/attempts/reviews')
        : command.path !== base + '/final-confirmation')) throw new Error('Chưa xác minh được quyền hoặc phạm vi lệnh nghiệm thu.')
  const assertActor = closeoutSession()
  assertActor()
  const storage = closeoutKey(h)
  if (closeoutBusy.has(storage)) throw new Error('Đang đối soát hạng mục.')
  closeoutBusy.add(storage)
  try {
    const held = pendingCloseout(h)
    if (held && (held.path !== command.path || JSON.stringify(held.body) !== JSON.stringify(command.body))) {
      throw new Error('Hạng mục còn lệnh chưa đối soát. Hãy đọc lại lệnh đang chờ.')
    }
    if (held && held.role !== actor.role) throw new Error('Vai trò đã thay đổi. Chưa thể đối soát lệnh đang chờ.')
    command = held ?? { ...command, role: actor.role }
    sessionStorage.setItem(storage, JSON.stringify(command))
    if (!command.receipt) {
      if (!command.rejected) {
        try {
          const { data } = await apiClient.post(command.path, command.body, {
            headers: { 'Idempotency-Key': command.key, 'If-Match': command.etag },
            transformRequest: [(body: unknown) => { assertActor(); return JSON.stringify(body) }],
          })
          command.receipt = data ?? {}
          sessionStorage.setItem(storage, JSON.stringify(command))
        } catch (error: any) {
          const status = error?.response?.status
          const code = error?.response?.data?.code
          if (!closeoutRejectionMessage(status, code, !!review)) throw error
          assertActor()
          command.rejected = { status, code }
          sessionStorage.setItem(storage, JSON.stringify(command))
        }
      }
      if (command.rejected) {
        const message = closeoutRejectionMessage(command.rejected.status, command.rejected.code, !!review)
        if (!message) throw new Error('Chưa xác minh được lý do từ chối lệnh nghiệm thu.')
        try {
          await readHead(h.itemId, h)
          assertActor()
        } catch {
          throw new AcceptanceStaleError(`${message} Lệnh đã bị từ chối. Chưa tải lại được hồ sơ.`)
        }
        sessionStorage.removeItem(storage)
        throw new AcceptanceStaleError(`${message} Lệnh đã bị từ chối. Kiểm tra hồ sơ mới rồi xác nhận lại nếu phù hợp.`)
      }
    }
    assertActor()
    const { data: history } = await apiClient.get(base + '/history')
    assertActor()
    const receipt = command.receipt!
    const submittedBasis = review?.normalOfflineAcceptance?.basis ?? review?.fastTrackOfflineAcceptance?.basis
    const matched = review
      ? receipt.itemId === h.itemId && !!receipt.reviewId && receipt.decision === review.decision && receipt.submissionId === review.fieldSubmissionId &&
        history?.attemptReviews?.some((row: RepairTaskReview) => row.id === receipt.reviewId && row.submissionId === review.fieldSubmissionId && row.decision === review.decision &&
          (row.normalOfflineAcceptance?.basis ?? row.fastTrackOfflineAcceptance?.basis) === submittedBasis)
      : receipt.id === h.itemId && !!receipt.effectiveDecisionId &&
        history?.decisions?.some((row: { id: string }) => row.id === receipt.effectiveDecisionId)
    if (history?.item?.id !== h.itemId || !matched) throw new Error('Chưa đọc lại được biên nhận nghiệm thu trong lịch sử.')
    sessionStorage.removeItem(storage)
  } finally {
    closeoutBusy.delete(storage)
  }
}

async function postReview(h: Head, decision: 'ACCEPT' | 'SUPPLEMENT', reason?: string, offline?: OfflineReviewInput) {
  if (!h.taskId || !h.currentBinding) throw new AcceptanceStaleError('Nhiệm vụ không còn gắn với hạng mục sửa chữa hiện hành.')
  if (!h.submissionId) throw new Error('Nhiệm vụ chưa có bản nộp (submission) để review.')
  const body = buildRepairReviewInput(h.submissionId, h.mode, h.executionTime, decision, reason, offline)
  await sendCloseout(h, {
    path: `/projects/${h.projectId}/repair-packages/${h.packageId}/items/${h.itemId}/tasks/${h.taskId}/attempts/reviews`,
    body, key: idemKey(), etag: h.etag,
  })
}

export interface SubmissionVersion {
  submissionId: string
  taskId: string | null
  attemptId: string | null
  revision: number | null
  receivedAt: string | null
  parentSubmissionId: string | null
  effective: boolean
  review: { decision: string; reason?: string | null; at?: string | null; role?: string | null; actorId?: string | null; current: boolean; offline?: OfflineSnapshot | null } | null
  evidence: PhotoRef[]
  measurements: SubmissionMeasurement[]
}

type RepairDecision = { id: string; itemId: string; result?: string | null; reason?: string | null; at?: string | null; actorId?: string | null; role?: string | null }
type RepairAttempt = {
  id: string; taskId: string; itemId: string; assignmentId?: string | null; crewId?: string | null; performed?: boolean
  startedAt?: string | null; finishedAt?: string | null; timeProvenance?: string | null; unperformedReason?: string | null
}
type RepairLineageHistory = {
  item: { id: string; projectId: string; currentBinding?: { id?: string; taskId: string; assignmentId: string } | null; executionTime?: RepairExecutionTime | null }
  attempts?: RepairAttempt[] | null
  taskBindings?: Array<{ taskId: string }> | null
  intakeSubmissions?: Array<{ submissionId: string; taskId?: string | null; attemptId?: string | null; effective: boolean }> | null
  attemptReviews?: Array<RepairTaskReview & { role?: string | null }> | null
  decisions?: RepairDecision[] | null
}

export interface CloseoutLineageSource {
  authEpoch: number
  actorId?: string
  role?: string
  projectId: string
  packageId: string
  history: RepairLineageHistory
  submission: FieldSubmission | null
}

export interface CloseoutItemsRead {
  items: CaseItem[]
  lineageSources: Map<string, CloseoutLineageSource>
}

export interface SubmissionLineage {
  originProjectId: string
  currentBinding: NonNullable<RepairLineageHistory['item']['currentBinding']> | null
  assignments: Array<FieldHistory['assignments'][number] & { taskId: string }>
  versions: SubmissionVersion[]
  attempts: Array<RepairAttempt & { number: number; executionTime?: ResolvedAttemptExecutionTime }>
  decisions: RepairDecision[]
  notes: string[]
}

/** Liên kết task FIELD sửa chữa với hạng mục (binding hiện hành) để dùng review sửa chữa thay review FIELD. */
interface RepairTaskReview {
  id: string
  attemptId: string
  submissionId: string
  actorId: string
  decision: 'ACCEPT' | 'SUPPLEMENT'
  reason?: string | null
  at: string
  current: boolean
  normalOfflineAcceptance?: OfflineSnapshot | null
  fastTrackOfflineAcceptance?: OfflineSnapshot | null
}
export interface RepairTaskBinding { projectId: string; packageId: string; itemId: string; taskId: string; mode: string; state: string; version: string; submissionId: string | null; taskStatus: string | null; reviews?: RepairTaskReview[] }
const normStatus = (v: string | null | undefined) => String(v || '').toUpperCase().replace(/_/g, '')

/**
 * PM không đọc được task.repairContext (null), nên tìm hạng mục qua GET repair-packages/items/history:
 * hạng mục cùng Defect có currentBinding.taskId (hoặc attempt/taskBindings) trùng task. Không thấy -> null (UI báo rõ, không đoán).
 */
export async function resolveRepairTaskBinding(projectId: string, taskId: string, defectId: string, signal?: AbortSignal): Promise<RepairTaskBinding | null> {
  const packages = await workflowCollection<{ id: string; projectId: string; defectId: string }>(`/projects/${projectId}/repair-packages`, projectId, signal)
  for (const pkg of packages) {
    if (pkg.defectId !== defectId) continue
    const base = `/projects/${projectId}/repair-packages/${pkg.id}/items`
    const items = await workflowCollection<{ id: string; projectId: string; defectId: string }>(base, projectId, signal)
    for (const it of items) {
      if (it.defectId !== defectId) continue
      const { data: h } = await apiClient.get<{
        item: RepairLineageHistory['item'] & { defectId: string }
        attempts?: RepairLineageHistory['attempts']
        taskBindings?: RepairLineageHistory['taskBindings']
        intakeSubmissions?: RepairLineageHistory['intakeSubmissions']
        attemptReviews?: RepairTaskReview[]
      }>(`${base}/${it.id}/history`, { signal })
      if (h.item?.id !== it.id || h.item.projectId !== projectId || h.item.defectId !== defectId) throw new Error('Lịch sử sửa chữa không khớp hạng mục/dự án/khiếm khuyết.')
      const attempts = (h.attempts || []).filter(a => a.taskId === taskId)
      const bound = h.item.currentBinding?.taskId === taskId || attempts.length > 0 || (h.taskBindings || []).some(b => b.taskId === taskId)
      if (!bound) continue
      const cur = await itemEtag(projectId, pkg.id, it.id)
      const task = await fieldTaskReadService.detail(projectId, taskId, signal)
      if (task.defectId !== defectId) throw new Error('Nhiệm vụ không còn khớp khiếm khuyết của hạng mục.')
      const reviews = (h.attemptReviews || []).filter(r => attempts.some(a => a.id === r.attemptId))
      const intake = currentRepairIntake(h, taskId)
      const submissionId = intake?.submissionId === task.latestSubmissionId ? intake?.submissionId ?? null : null
      return { projectId, packageId: pkg.id, itemId: it.id, taskId, mode: cur.mode, state: cur.state, version: cur.etag, submissionId, taskStatus: task.status ?? null, reviews }
    }
  }
  return null
}

/**
 * Review sửa chữa (ACCEPT/SUPPLEMENT) cho bản nộp hiện hành của task có binding. KHÔNG kiểm submission.readiness của FIELD (BE tự kiểm điều kiện sửa chữa).
 * Đọc lại item/task ngay trước khi gửi; key giữ nguyên khi gửi lại cùng nội dung; sau lệnh GET đối soát (ACCEPT -> item Reviewed; SUPPLEMENT -> task SupplementRequired).
 * Bước xác nhận cuối (final-confirmation) là lệnh riêng, không gọi ở đây.
 */
export async function reviewRepairTaskSubmission(b: RepairTaskBinding, submissionId: string, decision: 'ACCEPT' | 'SUPPLEMENT', reason: string): Promise<{ state: string; taskStatus: string | null }> {
  if (decision === 'SUPPLEMENT' && !reason.trim()) throw new Error('Cần nhập nội dung yêu cầu bổ sung.')
  itemMeta.set(b.itemId, { projectId: b.projectId, packageId: b.packageId })
  const meta = { projectId: b.projectId, packageId: b.packageId, itemId: b.itemId }
  const held = pendingCloseout(meta)
  if (held) {
    if (!('decision' in held.body) || held.body.fieldSubmissionId !== submissionId || held.body.decision !== decision ||
        held.body.normalOfflineAcceptance || held.body.fastTrackOfflineAcceptance ||
        (held.body.reason ?? '') !== reason.trim()) throw new Error('Hạng mục còn lệnh khác chưa đối soát.')
    await sendCloseout(meta, held)
    const after = await readHead(b.itemId)
    return { state: after.state, taskStatus: after.taskStatus }
  }
  const h = await readHead(b.itemId)
  if (h.taskId !== b.taskId) throw new AcceptanceStaleError('Hạng mục đã gắn nhiệm vụ khác; hãy tải lại hồ sơ.')
  assertFresh(h, { submissionId, version: b.version })
  if (h.state !== 'Submitted') throw new AcceptanceStaleError(`Hạng mục đang ở "${repairStateLabel(h.state)}", không còn ở bước PM đánh giá.`)
  if (normStatus(h.taskStatus) === 'SUPPLEMENTREQUIRED') throw new AcceptanceStaleError('Đã yêu cầu bổ sung cho bản nộp này; đang chờ Crew nộp bản bổ sung.')
  await postReview(h, decision, reason)
  let after: Head
  try { after = await readHead(b.itemId) } catch (e) { throw new Error(`Review ${decision} đã gửi nhưng chưa đọc lại được trạng thái (${beErrorText(e)}). Bấm "Đọc lại hồ sơ" để đối soát; không gửi review mới.`) }
  const ok = decision === 'ACCEPT' ? after.state === 'Reviewed' : normStatus(after.taskStatus) === 'SUPPLEMENTREQUIRED'
  if (!ok) throw new Error(`Review ${decision} đã gửi nhưng BE chưa phản ánh (hạng mục "${repairStateLabel(after.state)}", task "${after.taskStatus || '?'}"). Đọc lại hồ sơ để đối soát; không gửi review mới.`)
  return { state: after.state, taskStatus: after.taskStatus }
}

async function postFinal(h: Head, reason: string) {
  if (!reason.trim() || reason.trim().length > 2000) throw new Error('Nhập lý do xác nhận cuối, tối đa 2.000 ký tự.')
  if (useAuthStore.getState().user?.role !== (h.mode === 'Normal' ? 'SUPERVISOR' : 'PROJECT_MANAGER')) throw new Error('Bạn không có quyền xác nhận hạng mục này.')
  await sendCloseout(h, {
    path: `/projects/${h.projectId}/repair-packages/${h.packageId}/items/${h.itemId}/final-confirmation`,
    body: { reason: reason.trim() }, key: idemKey(), etag: h.etag,
  })
}

async function crewNames(projectId: string): Promise<{ names: Map<string, string>; error: string | null }> {
  try {
    const { authEpoch, user } = useAuthStore.getState()
    const rows = await webQueryClient.fetchQuery(projectMembersQuery([authEpoch, user?.id, user?.role], projectId))
    return { names: new Map(rows.filter((r: any) => r.userId && r.displayName).map((r: any) => [String(r.userId), String(r.displayName)])), error: null }
  } catch (e) { return { names: new Map(), error: `Không đọc được danh sách nhân sự dự án: ${beErrorText(e)}` } }
}

/** Đọc blob ảnh của một PhotoRef (ảnh bản nộp qua route FIELD evidence; ảnh nguồn Case qua contentPath do BE trả). */
export async function loadAcceptancePhoto(projectId: string, ref: PhotoRef, signal?: AbortSignal): Promise<Blob> {
  if (ref.source === 'SUBMISSION') {
    const r = await fieldTaskReadService.evidenceImage(projectId, ref.taskId, ref.fileId, ref.checksum, signal, ref.repair)
    return r.blob
  }
  if (!ref.contentPath || !/^\/api\/v1\/cases\/[0-9a-f-]{36}\/reports\/[0-9a-f-]{36}\/evidence\/[0-9a-f-]{36}\/content$/i.test(ref.contentPath))
    throw new Error('Đường ảnh nguồn không đúng dạng evidence của Report; không tự ghép đường dẫn.')
  try {
    const res = await apiClient.get<Blob>(ref.contentPath.replace(/^\/api\/v1/, ''), { responseType: 'blob', signal })
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(res.data.type.split(';')[0])) throw new Error('Nội dung trả về không phải ảnh JPEG/PNG/WebP.')
    return res.data
  } catch (error: any) {
    if (error?.response?.data instanceof Blob && error.response.data.type.includes('json')) {
      try { error.response.data = JSON.parse(await error.response.data.text()) } catch { /* giữ lỗi HTTP gốc */ }
    }
    throw error
  }
}

interface ItemCore {
  raw: any
  taskId: string | null
  taskStatus: string | null
  attempts: any[]
  crewId: string | null
  executionTime: RepairExecutionTime | null
  executionPattern: ExecutionPatternInfo
}

async function readProjectTaskCodes(projectId: string, signal?: AbortSignal): Promise<Map<string, string>> {
  const { authEpoch, user } = useAuthStore.getState()
  try {
    const entries = await webQueryClient.fetchQuery({
      queryKey: ['acceptance-project-task-codes', authEpoch, user?.id, user?.role, projectId],
      staleTime: 60_000,
      queryFn: async ({ signal: qSignal }) => {
        const map: Array<[string, string]> = []
        const seen = new Set<string>()
        let cursor: string | null | undefined
        for (let page = 0; page < 20; page++) {
          const { data } = await apiClient.get<{ items?: Array<{ id?: string; taskCode?: string | null }>; nextCursor?: string | null }>(
            `/projects/${projectId}/field-inspection-tasks`,
            { params: cursor ? { limit: 100, cursor } : { limit: 100 }, signal: qSignal ?? signal },
          )
          for (const t of data?.items ?? []) {
            if (t?.id && t?.taskCode && !seen.has(t.id)) {
              seen.add(t.id)
              map.push([t.id, t.taskCode.trim()])
            }
          }
          cursor = data?.nextCursor
          if (!cursor) break
        }
        return map
      },
    })
    return new Map(entries)
  } catch {
    return new Map()
  }
}

async function readPackagePlanningName(projectId: string, packageId: string, signal?: AbortSignal): Promise<string | null> {
  const { authEpoch, user } = useAuthStore.getState()
  try {
    return await webQueryClient.fetchQuery({
      queryKey: ['acceptance-package-planning', authEpoch, user?.id, user?.role, projectId, packageId],
      staleTime: 60_000,
      queryFn: async ({ signal: qSignal }) => {
        const { data } = await apiClient.get<{ id?: string; name?: string | null }>(
          `/projects/${projectId}/repair-packages/${packageId}/planning`,
          { signal: qSignal ?? signal },
        )
        return data?.id === packageId ? data.name?.trim() || null : null
      },
    })
  } catch {
    return null
  }
}

async function readItemCore(projectId: string, packageId: string, it: any, withTask: boolean, signal?: AbortSignal): Promise<ItemCore> {
  const hist = await apiClient.get<any>(`/projects/${projectId}/repair-packages/${packageId}/items/${it.id}/history`, { signal })
  const attempts: any[] = hist.data?.attempts || []
  const taskId: string | null = hist.data?.item?.currentBinding?.taskId ?? attempts[attempts.length - 1]?.taskId ?? null
  let taskStatus: string | null = null
  let effectiveAttemptId: string | null = null
  if (withTask && taskId) {
    const submission = await readEffectiveRepairSubmission(projectId, packageId, it.id, taskId, hist.data, signal)
    taskStatus = submission?.currentRepair?.reviewDecision === 'SUPPLEMENT' ? 'SupplementRequired' : null
    effectiveAttemptId = submission?.currentRepair?.attemptId ?? null
  }
  const linkedAttempt = (effectiveAttemptId ? attempts.find((a) => a.id === effectiveAttemptId && a.taskId === taskId) : null)
    ?? attempts.filter((a) => a.taskId === taskId).at(-1)
    ?? attempts[attempts.length - 1]
  const executionTime: RepairExecutionTime | null = hist.data?.item?.executionTime ?? null
  const executionPattern = classifyExecutionPattern(it.mode, executionTime)
  return {
    raw: it,
    taskId,
    taskStatus,
    attempts,
    crewId: linkedAttempt?.crewId ? String(linkedAttempt.crewId) : null,
    executionTime,
    executionPattern,
  }
}

function buildPackage(
  pkg: any,
  projectId: string,
  projectName: string,
  items: any[],
  cores: Map<string, ItemCore>,
  extras?: { planningName?: string | null; taskCodes?: Map<string, string>; crewMap?: Map<string, string> },
): AcceptancePackage | null {
  const inAcceptance = items.filter((it) => ACCEPTANCE_STATES.includes(it.state || ''))
  if (inAcceptance.length === 0) return null
  const live = items.filter((it) => it.state !== 'Cancelled')
  const cancelled = items.length - live.length
  const accepted = live.filter((it) => it.state === 'Confirmed').length
  const rework = live.filter((it) => it.state === 'CorrectionRequired').length
  const pending = live.filter((it) => it.state === 'Submitted' || it.state === 'Reviewed').length
  const status: AcceptancePackage['status'] = live.length > 0 && accepted === live.length ? 'PASSED' : rework > 0 ? 'REWORK_REQUIRED' : 'PENDING_INSPECTION'
  const crewDisplaySet = new Set<string>()
  const rows: AcceptancePackageItem[] = items
    .filter((it) => ACCEPTANCE_STATES.includes(it.state || '') || it.state === 'Cancelled')
    .map((it) => {
      const core = cores.get(it.id)
      const step = pendingStepOf(it.state, it.mode, core?.taskStatus)
      const taskId = core?.taskId ?? null
      const taskCode = taskId ? extras?.taskCodes?.get(taskId) ?? null : null
      const crewName = core?.crewId ? extras?.crewMap?.get(core.crewId) ?? null : null
      if (crewName) crewDisplaySet.add(crewName)
      return {
        id: it.id,
        code: `ITEM-${short(it.id)}`,
        mode: it.mode,
        state: it.state,
        step,
        step_label: STEP_LABEL[step],
        task_id: taskId,
        task_code: taskCode,
        crew_name: crewName,
        execution_pattern: core?.executionPattern ?? null,
      }
    })
  const open = rows.find((r) => r.step !== 'ACCEPTED' && r.step !== 'CANCELLED')
  const pkgCode = `PKG-${short(pkg.id)}`
  const resolvedTitle = extras?.planningName?.trim() || (typeof pkg.name === 'string' && pkg.name.trim()) || 'Gói sửa chữa'
  const contractorDisplay = crewDisplaySet.size > 0 ? [...crewDisplaySet].join(', ') : 'Chưa có dữ liệu'
  return {
    id: pkg.id,
    code: pkgCode,
    case_code: `#CASE-${pkg.defectId ? short(pkg.defectId) : '0000'}`,
    title: resolvedTitle,
    project_id: projectId,
    project_name: projectName,
    chainage_display: 'Chưa có dữ liệu',
    contractor_name: contractorDisplay,
    total_items: live.length,
    accepted_items: accepted,
    pending_items: pending,
    rework_items: rework,
    technical_scope: 'Chưa có dữ liệu',
    status,
    is_closed: false,
    status_label:
      status === 'PASSED' ? `Đã nghiệm thu ${accepted}/${live.length}` : status === 'REWORK_REQUIRED' ? `Cần sửa lại ${rework} mục` : `${accepted}/${live.length} đã nghiệm thu`,
    sla_display: 'Chưa có dữ liệu',
    completion_date: 'Chưa có dữ liệu',
    items: rows,
    cancelled_items: cancelled,
    pending_step_label: open ? open.step_label : status === 'PASSED' ? STEP_LABEL.ACCEPTED : undefined,
  }
}

export function mapSubmissionMeasurements(raw?: ReadonlyArray<Record<string, any>> | null): SubmissionMeasurement[] {
  if (!Array.isArray(raw)) return []
  return raw.map((m) => ({
    sampleId: m?.sampleId ?? null,
    type: m?.type ?? null,
    value: typeof m?.value === 'number' && Number.isFinite(m.value) ? m.value : null,
    state: m?.state ?? null,
    dimension: m?.dimension ?? null,
    unit: m?.unit ?? null,
    unknownReason: m?.unknownReason ?? null,
    instrument: typeof m?.instrument === 'string' && m.instrument.trim() ? m.instrument.trim() : null,
    method: typeof m?.method === 'string' && m.method.trim() ? m.method.trim() : null,
    notes: typeof m?.notes === 'string' && m.notes.trim() ? m.notes.trim() : null,
    locationReason: typeof m?.locationReason === 'string' && m.locationReason.trim() ? m.locationReason.trim() : null,
    longitude: typeof m?.longitude === 'number' && Number.isFinite(m.longitude) ? m.longitude : null,
    latitude: typeof m?.latitude === 'number' && Number.isFinite(m.latitude) ? m.latitude : null,
  }))
}

export const acceptanceService = {
  hasPendingCloseout(itemId: string) {
    const scope = itemMeta.get(itemId)
    return !!scope && !!sessionStorage.getItem(closeoutKey({ ...scope, itemId }))
  },

  async resumeCloseout(itemId: string) {
    const scope = itemMeta.get(itemId)
    if (!scope) throw new Error('Hãy đọc lại hạng mục trước khi đối soát.')
    const h = { ...scope, itemId }
    const held = pendingCloseout(h)
    if (!held) throw new Error('Chưa có lệnh nghiệm thu đang chờ.')
    await sendCloseout(h, held)
  },
  async listFromRepairPackages(rows: PackageRow[], signal: AbortSignal): Promise<AcceptancePackage[]> {
    const activeRows = rows.filter(({ items }) => items.some(item => ACCEPTANCE_STATES.includes(item.state || '')))
    const projectIds = [...new Set(activeRows.map(({ project }) => project.id))]
    const projectContextEntries = await mapConcurrent(projectIds, 3, async (projectId) => {
      const [taskCodes, crew] = await Promise.all([
        readProjectTaskCodes(projectId, signal),
        crewNames(projectId),
      ])
      return [projectId, { taskCodes, crewMap: crew.names }] as const
    }, signal)
    const projectContext = new Map(projectContextEntries)

    const reads = await mapConcurrent(activeRows, 3, async ({ project, pkg, items }) => {
      const cores = new Map<string, ItemCore>()
      const relevantItems = items.filter(item => ACCEPTANCE_STATES.includes(item.state || ''))
      const [planningName] = await Promise.all([
        readPackagePlanningName(project.id, pkg.id, signal),
        mapConcurrent(relevantItems, 3, async item => {
          cores.set(item.id, await readItemCore(project.id, pkg.id, item, item.state === 'Submitted', signal))
        }, signal),
      ])
      const ctx = projectContext.get(project.id)
      return buildPackage(pkg, project.id, project.name, items, cores, {
        planningName,
        taskCodes: ctx?.taskCodes,
        crewMap: ctx?.crewMap,
      })
    }, signal)
    return reads.filter((pkg): pkg is AcceptancePackage => pkg !== null)
  },
  /**
   * Đọc trực tiếp khi mở hoặc đối soát chi tiết nghiệm thu.
   */
  async getAcceptancePackages(filter?: { status?: string; projectId?: string; query?: string; packageId?: string }, assertCurrent?: () => void, signal?: AbortSignal): Promise<AcceptancePackageRead[]> {
    const wanted = filter?.projectId && filter.projectId !== 'ALL' && /^[0-9a-f-]{36}$/i.test(filter.projectId) ? filter.projectId : null
    const projectNames = new Map<string, string>()
    {
      let cursor: string | null | undefined
      for (let page = 0; page < 20; page++) {
        const res = await apiClient.get<any>('/projects', { params: cursor ? { cursor } : undefined, signal })
        assertCurrent?.()
        for (const p of res.data?.items || []) projectNames.set(p.projectId, p.name?.trim() || 'Chưa có thông tin tên dự án')
        cursor = res.data?.nextCursor
        if (!cursor) break
      }
    }
    const projectIds = wanted ? [wanted] : [...projectNames.keys()]
    const projectPackages = await mapConcurrent(projectIds, 3, async projectId => {
      assertCurrent?.()
      const items = await repairWorkflowService.packages(projectId, signal)
      assertCurrent?.()
      return items
        .filter(pkg => !filter?.packageId || String(pkg.id).toLowerCase() === filter.packageId)
        .map(pkg => ({ projectId, pkg }))
    }, signal)
    const reads = await mapConcurrent(projectPackages.flat(), 3, async ({ projectId, pkg }) => {
      assertCurrent?.()
      const items = await repairWorkflowService.items(projectId, pkg.id, signal)
      assertCurrent?.()
      if (!items.some(it => ACCEPTANCE_STATES.includes(it.state || ''))) {
        if (filter?.packageId) throw new Error('Hồ sơ chưa đủ điều kiện nghiệm thu. Chờ Crew nộp kết quả sửa chữa.')
        return null
      }
      const cores = new Map<string, ItemCore>()
      // Chỉ hạng mục Submitted cần đối chiếu bước chờ đánh giá hoặc bổ sung.
      await Promise.all(items.filter(it => it.state === 'Submitted').map(async it => {
        cores.set(it.id, await readItemCore(projectId, pkg.id, it, true, signal))
      }))
      assertCurrent?.()
      if (!assertCurrent) for (const it of items) itemMeta.set(it.id, { projectId, packageId: pkg.id })
      const summary = buildPackage(pkg, projectId, projectNames.get(projectId) || projectId, items, cores)
      return summary ? { pkg: summary, items } : null
    }, signal)
    assertCurrent?.()
    const packages = reads.filter((read): read is AcceptancePackageRead => read !== null)
    if (!assertCurrent && !filter?.packageId) inMemoryPackages = packages.map(read => read.pkg)

    let result = packages
    if (filter?.status && filter.status !== 'ALL') {
      if (filter.status === 'CLOSED') result = result.filter(({ pkg }) => pkg.is_closed)
      else result = result.filter(({ pkg }) => pkg.status === filter.status)
    }
    if (filter?.query && filter.query.trim()) {
      const q = filter.query.trim().toLowerCase()
      result = result.filter(({ pkg }) => pkg.code.toLowerCase().includes(q) || pkg.title.toLowerCase().includes(q) || pkg.project_name.toLowerCase().includes(q) || pkg.case_code.toLowerCase().includes(q))
    }
    return result
  },

  /** Lấy chi tiết gói theo mã (id hoặc code). Luôn đọc lại BE (không dùng cache cũ). */
  async getAcceptancePackageById(packageId: string, projectId?: string, assertCurrent?: () => void, signal?: AbortSignal): Promise<AcceptancePackageRead | null> {
    const exactId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(packageId) ? packageId.toLowerCase() : undefined
    const packages = await acceptanceService.getAcceptancePackages({ projectId, packageId: exactId }, assertCurrent, signal)
    assertCurrent?.()
    const read = packages.find(({ pkg }) => pkg.id === (exactId ?? packageId) || pkg.code === packageId || pkg.case_code === packageId)
    if (!read) return null
    const { pkg: found, items } = read
    const result = { ...found }
    try {
      const { data } = await apiClient.get<{ id: string; name?: string | null }>(`/projects/${found.project_id}/repair-packages/${found.id}/planning`, { signal })
      result.title = data.id === found.id ? data.name?.trim() || 'Gói sửa chữa' : 'Gói sửa chữa'
    } catch {
      result.title = 'Gói sửa chữa'
    }
    assertCurrent?.()
    return { pkg: result, items }
  },

  /**
   * Bổ sung lịch sử, nhiệm vụ, bản nộp hiện hành và tên Crew cho các hạng mục vừa đọc.
   * Thiếu nguồn thì để trống, UI hiển thị "Chưa có dữ liệu". Lỗi từng khối được ghi vào load_notes (không nuốt lỗi).
   */
  async getCloseoutItems({ pkg, items }: AcceptancePackageRead, assertCurrent?: () => void, signal?: AbortSignal): Promise<CloseoutItemsRead> {
    const checkCurrent = () => {
      signal?.throwIfAborted()
      assertCurrent?.()
    }
    checkCurrent()
    const { authEpoch, user } = useAuthStore.getState()
    const mapped: CaseItem[] = []
    const lineageSources = new Map<string, CloseoutLineageSource>()
    {
      const [crew, routes] = await Promise.all([
        crewNames(pkg.project_id),
        triageGeometryService.routes(pkg.project_id, signal)
          .then(rows => ({ rows, error: '' }))
          .catch(e => ({ rows: [], error: e?.response?.status === 403 ? 'Bạn không có quyền đọc tên tuyến.' : 'Không tải được tên tuyến.' })),
      ])
      checkCurrent()
      let itemNumber = 0
      for (const it of items) {
        const status = STATE_STATUS[it.state]
        if (!status || (!ACCEPTANCE_STATES.includes(it.state) && it.state !== 'Cancelled')) continue
        itemNumber++
        const hist = await apiClient.get<any>(`/projects/${pkg.project_id}/repair-packages/${pkg.id}/items/${it.id}/history`, { signal })
        checkCurrent()
        const attempts: any[] = hist.data?.attempts || []
        const last = attempts[attempts.length - 1]
        const taskId: string | null = hist.data?.item?.currentBinding?.taskId ?? last?.taskId ?? null
        const notes: string[] = []
        if (crew.error) notes.push(crew.error)
        if (routes.error) notes.push(routes.error)
        const links = Array.isArray(hist.data?.intakeSubmissions) ? hist.data.intakeSubmissions : []
        const activeIntake = links.find((link: any) => link.effective && link.taskId === taskId)
        const [submission, task] = await Promise.all([
          taskId && activeIntake
            ? readEffectiveRepairSubmission(pkg.project_id, pkg.id, it.id, taskId, hist.data, signal)
              .catch(e => { notes.push('Không đọc được bản nộp hiện hành: ' + beErrorText(e)); return null })
            : null,
          // Nguồn bản nộp có thể thuộc dự án gốc. Metadata nhiệm vụ là thông tin bổ sung.
          taskId
            ? fieldTaskReadService.detail(pkg.project_id, taskId, signal)
              .catch(e => { notes.push('Không đọc được thông tin nhiệm vụ: ' + beErrorText(e)); return null })
            : null,
        ])
        checkCurrent()
        const evidenceMatches = !!submission && submission.taskId === taskId &&
          activeIntake?.submissionId === submission.id
        if (submission && !evidenceMatches) notes.push('Không đọc được bản nộp ảnh: nguồn ảnh không khớp nhiệm vụ hoặc lượt nộp hiệu lực.')
        if (hist.data?.item?.id === it.id && hist.data.item.projectId) {
          lineageSources.set(it.id, {
            authEpoch, actorId: user?.id, role: user?.role, projectId: pkg.project_id, packageId: pkg.id,
            history: hist.data, submission: evidenceMatches ? submission : null,
          })
        }
        const evidence = evidenceMatches ? submission?.evidence ?? [] : []
        const refs: PhotoRef[] = evidence.flatMap(e => {
          const resolvedFileId = fieldEvidenceFileId(submission, e)
          if (!resolvedFileId) return []
          return [{
            fileId: resolvedFileId, purpose: String(e.purpose || ''), taskId: taskId as string,
            checksum: fieldEvidenceReference(submission, e)?.checksumSha256 ?? e.checksumSha256 ?? undefined, capturedAt: e.capturedAt ?? null, coordinates: e.coordinates, source: 'SUBMISSION' as const,
            repair: { packageId: pkg.id, itemId: it.id },
          }]
        })
        const beforeRef = refs.find(e => e.purpose === 'BEFORE') ?? null
        const afterRef = refs.find(e => e.purpose === 'AFTER') ?? null
        const others = refs.filter(e => e !== beforeRef && e !== afterRef)
        const step = pendingStepOf(it.state, it.mode, submission?.currentRepair?.reviewDecision === 'SUPPLEMENT' ? 'SupplementRequired' : task?.status)
        const observed = evidenceMatches ? submission?.locationProof?.observedChainageMeters : undefined
        const routeName = task?.id === taskId && task?.projectId === pkg.project_id
          ? routes.rows.find(route => route.currentVersionId === task.routeVersionId)?.name?.trim()
          : undefined
        const taskAttempts = attempts.filter(row => row.taskId === taskId)
        const attempt = evidenceMatches && submission?.currentRepair?.attemptId
          ? attempts.find(row => row.id === submission.currentRepair?.attemptId && row.taskId === taskId)
          : taskAttempts.at(-1)
        const executionTime: RepairExecutionTime | null = hist.data?.item?.executionTime ?? null
        const resolvedExecutionTime = resolveAttemptExecutionTime(attempt, executionTime, taskAttempts.length === 1)
        const executionPattern = classifyExecutionPattern(it.mode, executionTime)
        const crewId: string | null = attempt?.crewId ?? null
        const crewName = crewId ? crew.names.get(String(crewId)) ?? null : null
        const measurements: SubmissionMeasurement[] = evidenceMatches ? mapSubmissionMeasurements(submission?.measurements) : []
        mapped.push({
          id: it.id,
          package_id: pkg.id,
          package_code: pkg.code,
          item_code: `ITEM-${short(it.id)}`,
          defect_code: `#DEF-${short(it.defectId)}`,
          title: `Hạng mục ${itemNumber}`,
          route_name: routeName,
          map_read: task ? {task,submission:evidenceMatches ? submission : null,attemptId:attempt?.id ?? null} : undefined,
          chainage: observed != null && Number.isFinite(observed) ? observed + ' m' : 'Chưa có dữ liệu',
          status,
          status_label: STEP_LABEL[step],
          track_type: it.mode === 'FastTrack' ? 'FAST_TRACK' : 'APPROVAL_TRACK',
          task_mode: task?.mode ?? it.mode,
          after_photo_required: evidenceMatches && (submission?.captureType === 'REPAIR_CLAIM' && submission.repaired === true
            || !!submission?.missingReasons?.includes('AFTER_EVIDENCE_MISSING')),
          attempt_number: attempts.length,
          area_m2: null,
          depth_cm: null,
          volume_btn_c125_kg: null,
          tack_coat_crs1: 'Chưa có dữ liệu',
          compaction_k98: null,
          flatness_3m_gap_mm: null,
          sand_patch_roughness_mm: null,
          pave_temp_c: null,
          compact_temp_c: null,
          before_image: '',
          before_hash: beforeRef?.checksum || 'Chưa có dữ liệu',
          before_time: beforeRef?.capturedAt ? new Date(beforeRef.capturedAt).toLocaleString('vi-VN') : 'Chưa có dữ liệu',
          before_gps: 'Chưa có dữ liệu',
          before_source: beforeRef ? 'Ảnh trước trong bản nộp của đội hiện trường' : 'Chưa có ảnh trước',
          after_image: '',
          after_hash: afterRef?.checksum || 'Chưa có dữ liệu',
          after_time: resolvedExecutionTime.finish.displayAt ? new Date(resolvedExecutionTime.finish.displayAt).toLocaleString('vi-VN') : 'Chưa có dữ liệu',
          after_gps: 'Chưa có dữ liệu',
          after_crew: taskAssigneeDisplayName(crewName),
          after_equipment: 'Chưa có dữ liệu',
          evidence_integrity_status: 'PENDING',
          citizen_published: false,
          project_id: pkg.project_id,
          be_state: it.state,
          item_version: String(it.version ?? ''),
          task_id: taskId,
          task_code: task?.taskCode,
          task_status: task?.status ?? null,
          pending_step: step,
          submission_id: evidenceMatches && taskId && currentRepairIntake(hist.data, taskId)?.submissionId === submission?.id ? submission?.id ?? null : null,
          can_confirm: !!taskId && evidenceMatches && hasCurrentRepairAccept(hist.data, taskId, submission),
          submission_revision: submission?.revision ?? null,
          submitted_at: evidenceMatches ? submission?.serverReceivedAt ?? null : null,
          construction_start: attempt?.startedAt ?? null,
          construction_end: attempt?.finishedAt ?? null,
          time_provenance: attempt?.timeProvenance ?? null,
          crew_id: crewId,
          crew_display: crewName,
          execution_time: executionTime,
          execution_time_display: resolvedExecutionTime,
          execution_pattern: executionPattern,
          current_repair: evidenceMatches ? submission?.currentRepair : undefined,
          readiness: submission?.readiness ?? null,
          missing_reasons: submission?.missingReasons || [],
          measurements,
          before_ref: beforeRef,
          after_ref: afterRef,
          other_refs: others,
          attempts_count: attempts.length,
          load_notes: notes,
        } as CaseItem)
      }
    }
    checkCurrent()
    for (const item of mapped) itemMeta.set(item.id, { projectId: pkg.project_id, packageId: pkg.id })
    return { items: JSON.parse(JSON.stringify(mapped)), lineageSources }
  },

  /**
   * Lịch sử các bản nộp của một hạng mục (B6/B7): GET repair history (intakeSubmissions, attemptReviews, attempts) + FIELD task history details.
   * Review gắn theo submissionId do BE trả (KHÔNG theo thời gian mới nhất); ảnh/số đo mỗi bản đọc từ GET submissions/{id}, không từ attempt.evidence.
   * Lỗi từng khối ghi vào notes (403 = không được phép đọc, khác với rỗng).
   */
  async getSubmissionLineage(projectId: string, packageId: string, itemId: string, signal?: AbortSignal, includeSubmissionDetails = true, source?: CloseoutLineageSource): Promise<SubmissionLineage> {
    const notes: string[] = []
    signal?.throwIfAborted()
    const { authEpoch, user } = useAuthStore.getState()
    const sameLoad = source && source.authEpoch === authEpoch && source.actorId === user?.id && source.role === user?.role &&
      source.projectId === projectId && source.packageId === packageId && source.history.item.id === itemId ? source : undefined
    const data = sameLoad?.history ?? (await apiClient.get<RepairLineageHistory>(`/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/history`, { signal })).data
    if (data?.item?.id !== itemId || !data.item.projectId) throw new Error('Lịch sử sửa chữa không khớp hạng mục.')
    const { item, attempts = [], intakeSubmissions = [], taskBindings = [], attemptReviews = [] } = data
    const currentBinding = item.currentBinding ?? null
    const taskIds = [...new Set([
      currentBinding?.taskId,
      ...(taskBindings ?? []).map(binding => binding.taskId),
      ...(attempts ?? []).map(attempt => attempt.taskId),
      ...(intakeSubmissions ?? []).map(link => link.taskId),
    ].filter((id): id is string => !!id))]
    const repair = { packageId, itemId }
    const histories = new Map(await mapConcurrent(taskIds, 4, async taskId => {
      try {
        return [taskId, await fieldTaskReadService.history(projectId, taskId, signal, repair)] as const
      } catch (error) {
        signal?.throwIfAborted()
        notes.push(`Không đọc được lịch sử nhiệm vụ ${short(taskId)}: ${beErrorText(error)}`)
        return [taskId, null] as const
      }
    }, signal))
    const fieldSubmissions = [...histories].flatMap(([taskId, history]) =>
      (history?.details?.submissions ?? []).map(submission => ({ ...submission, taskId })))
    const ids = new Set([
      ...(intakeSubmissions ?? []).map(link => link.submissionId),
      ...fieldSubmissions.map(submission => submission.id),
      ...(attemptReviews ?? []).map(review => review.submissionId),
    ].filter(Boolean))
    const versions = await mapConcurrent([...ids], includeSubmissionDetails ? 3 : 1, async (id): Promise<SubmissionVersion> => {
      const links = (intakeSubmissions ?? []).filter(link => link.submissionId === id)
      const reviews = (attemptReviews ?? []).filter(review => review.submissionId === id)
      const reviewAttempts = (attempts ?? []).filter(attempt => reviews.some(review => review.attemptId === attempt.id))
      const fromIntake = [...new Set(links.flatMap(link => link.taskId ? [link.taskId] : []))]
      const fromHistory = [...new Set([
        ...fieldSubmissions.filter(submission => submission.id === id).map(submission => submission.taskId),
        ...reviewAttempts.map(attempt => attempt.taskId),
      ])]
      const sources = fromIntake.length ? fromIntake : fromHistory
      const taskId = sources.length === 1 ? sources[0] : null
      const intakeAttemptIds = links.flatMap(link => link.attemptId ? [link.attemptId] : [])
      const attemptIds = new Set([...intakeAttemptIds, ...reviews.map(review => review.attemptId).filter(Boolean)])
      const candidateAttemptId = attemptIds.size === 1 ? [...attemptIds][0] : null
      const candidateAttempts = (attempts ?? []).filter(attempt => attempt.id === candidateAttemptId)
      const attemptId = taskId && fromHistory.every(sourceTaskId => sourceTaskId === taskId)
        && (!intakeAttemptIds.length || links.some(link => link.taskId === taskId && link.attemptId === candidateAttemptId))
        && candidateAttempts.length > 0 && candidateAttempts.every(attempt => attempt.itemId === itemId && attempt.taskId === taskId)
        ? candidateAttemptId : null
      const effective = !!taskId && links.some(link => link.effective && (!link.taskId || link.taskId === taskId))
      const field = fieldSubmissions.find(submission => submission.id === id && submission.taskId === taskId)
      const matchingReviews = taskId ? reviews.filter(review =>
        !reviewAttempts.some(attempt => attempt.id === review.attemptId && attempt.taskId !== taskId)) : []
      const repairReview = matchingReviews.find(review => review.current)
        ?? matchingReviews.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
      const fieldReview = taskId ? histories.get(taskId)?.details?.reviews?.filter(review => review.submissionId === id)
        .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))[0] : undefined
      let detail: FieldSubmission | null = null
      if (taskId && includeSubmissionDetails) {
        const current = sameLoad?.submission
        try {
          detail = current?.id === id && current.taskId === taskId ? current
            : await fieldTaskReadService.submission(projectId, taskId, id, signal, repair)
        }
        catch (error) {
          signal?.throwIfAborted()
          notes.push(`Không đọc được bản nộp ${short(id)}: ${beErrorText(error)}`)
        }
      }
      if (!taskId) notes.push(`Chưa xác định được nhiệm vụ của bản nộp ${short(id)}.`)
      return {
        submissionId: id,
        taskId,
        attemptId,
        revision: field?.revision ?? detail?.revision ?? null,
        receivedAt: field?.serverReceivedAt ?? detail?.serverReceivedAt ?? null,
        parentSubmissionId: field?.parentSubmissionId ?? detail?.parentId ?? null,
        effective,
        review: repairReview ? {
          decision: repairReview.decision, reason: repairReview.reason, at: repairReview.at,
          role: repairReview.role, actorId: repairReview.actorId,
          offline: repairReview.normalOfflineAcceptance ?? repairReview.fastTrackOfflineAcceptance,
          current: effective && (detail?.currentRepair === undefined ? !!repairReview.current
            : detail.currentRepair?.isEffectiveSubmission === true && detail.currentRepair.effectiveSubmissionId === id && detail.currentRepair.reviewId === repairReview.id),
        } : fieldReview ? {
          decision: fieldReview.decision, reason: fieldReview.reason, at: fieldReview.occurredAt,
          actorId: fieldReview.actorId, current: false,
        } : null,
        evidence: taskId ? (detail?.evidence ?? []).flatMap((photo): PhotoRef[] => {
          const resolvedFileId = fieldEvidenceFileId(detail, photo)
          return resolvedFileId ? [{
            fileId: resolvedFileId, purpose: photo.purpose ?? '', taskId,
            checksum: fieldEvidenceReference(detail, photo)?.checksumSha256 ?? photo.checksumSha256 ?? undefined,
            capturedAt: photo.capturedAt, coordinates: photo.coordinates, source: 'SUBMISSION', repair,
          }] : []
        }) : [],
        measurements: detail?.measurements ?? [],
      }
    }, signal)
    const timestamp = (value: string | null) => (value ? Date.parse(value) || 0 : 0)
    versions.sort((a, b) => timestamp(a.receivedAt) - timestamp(b.receivedAt) || (a.revision ?? 0) - (b.revision ?? 0))
    return {
      originProjectId: item.projectId,
      currentBinding,
      assignments: [...histories].flatMap(([taskId, history]) =>
        (history?.assignments ?? []).map(assignment => ({ ...assignment, taskId }))),
      versions,
      attempts: (attempts ?? []).map((attempt, index) => {
        const sameTaskCount = (attempts ?? []).filter(a => a.taskId === attempt.taskId).length
        return {
          ...attempt,
          number: index + 1,
          executionTime: resolveAttemptExecutionTime(attempt, item.executionTime, sameTaskCount === 1),
        }
      }),
      decisions: (data.decisions ?? []).filter(decision => decision.itemId === itemId),
      notes,
    }
  },

  /** Ảnh thu nhỏ lấy từ đúng bản nộp hiện hành của hạng mục. */
  async getItemPhotoRefs(projectId: string, packageId: string, itemId: string, signal?: AbortSignal): Promise<PhotoRef[]> {
    const base = `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}`
    const { data: history } = await apiClient.get<any>(`${base}/history`, { signal })
    const attempts: any[] = history?.attempts || []
    const taskId: string | null = history?.item?.currentBinding?.taskId ?? attempts[attempts.length - 1]?.taskId ?? null
    if (!taskId) return []
    const sub = await readEffectiveRepairSubmission(projectId, packageId, itemId, taskId, history, signal)
    if (!sub) return []
    return (sub.evidence || []).flatMap((e): PhotoRef[] => {
      const resolvedFileId = fieldEvidenceFileId(sub, e)
      return resolvedFileId ? [{
        fileId: resolvedFileId, purpose: e.purpose || '', taskId, checksum: fieldEvidenceReference(sub, e)?.checksumSha256 ?? e.checksumSha256 ?? undefined,
        capturedAt: e.capturedAt, coordinates: e.coordinates, source: 'SUBMISSION', repair: { packageId, itemId },
      }] : []
    })
  },

  /** Trạng thái đóng tổng thể vụ việc: BE chưa có API → luôn chưa đóng (không giả lập). */
  async getCaseCloseoutStatus(packageId?: string): Promise<{ isCaseClosed: boolean; caseCode: string }> {
    const pkg = inMemoryPackages.find((p) => p.id === packageId || p.code === packageId)
    return { isCaseClosed: false, caseCode: pkg ? pkg.case_code : '' }
  },

  /**
   * Giám sát xác nhận cuối (Normal): POST …/final-confirmation. Chỉ gửi khi item đang Reviewed (PM đã ACCEPT);
   * đọc lại trạng thái ngay trước khi ghi, lệch phiên bản/bản nộp thì ném AcceptanceStaleError.
   */
  async supervisorFinalConfirm(itemId: string, reason: string, expect?: ReviewExpect): Promise<void> {
    const h = await readHead(itemId)
    assertFresh(h, expect)
    if (h.mode !== 'Normal' || h.state !== 'Reviewed' || !h.canConfirm) throw new AcceptanceStaleError(`Hạng mục đang ở "${repairStateLabel(h.state)}", chưa có PM ACCEPT hợp lệ nên chưa xác nhận cuối được.`)
    await postFinal(h, reason)
  },

  /**
   * PM yêu cầu bổ sung hồ sơ (review SUPPLEMENT) — KHÁC với yêu cầu sửa lại (hiệu chỉnh/corrections).
   * reason = nội dung PM nhập; fieldSubmissionId = bản nộp hiện hành đọc lại ngay trước khi gửi.
   */
  async pmSupplementReview(itemId: string, reason: string, expect?: ReviewExpect): Promise<void> {
    if (!reason.trim()) throw new Error('Cần nhập nội dung yêu cầu bổ sung.')
    const h = await readHead(itemId)
    assertFresh(h, expect)
    if (h.state !== 'Submitted') throw new AcceptanceStaleError(`Hạng mục đang ở "${repairStateLabel(h.state)}", không còn ở bước PM đánh giá.`)
    if (String(h.taskStatus || '').toUpperCase().replace(/_/g, '') === 'SUPPLEMENTREQUIRED') throw new AcceptanceStaleError('Đã yêu cầu bổ sung cho bản nộp này; đang chờ Crew nộp bản bổ sung.')
    await postReview(h, 'SUPPLEMENT', reason)
  },

  /** PM chấp nhận hồ sơ và trình Giám sát (review ACCEPT). notes = ghi chú PM (gửi vào trường reason của contract). */
  async pmAcceptReview(itemId: string, notes: string, expect?: ReviewExpect, offline?: OfflineReviewInput): Promise<void> {
    const h = await readHead(itemId)
    assertFresh(h, expect)
    if (h.state !== 'Submitted') throw new AcceptanceStaleError(`Hạng mục đang ở "${repairStateLabel(h.state)}", không còn ở bước PM đánh giá.`)
    if (String(h.taskStatus || '').toUpperCase().replace(/_/g, '') === 'SUPPLEMENTREQUIRED') throw new AcceptanceStaleError('Hồ sơ đang ở trạng thái Cần bổ sung; chờ Crew nộp bản bổ sung rồi mới chấp nhận được.')
    await postReview(h, 'ACCEPT', notes, offline)
  },

  async closeFastTrackItem(itemId: string, note: string, expect?: ReviewExpect): Promise<void> {
    const h = await readHead(itemId)
    assertFresh(h, expect)
    if (h.mode !== 'FastTrack' || h.state !== 'Reviewed' || !h.canConfirm) {
      throw new AcceptanceStaleError('Fast Track cần có quyết định chấp nhận hiện hành của PM trước khi xác nhận cuối.')
    }
    await postFinal(h, note)
  },
}
