import { mapConcurrent } from '../../utils/mapConcurrent'
import { verifiedVersionEtag } from '../versionEtag'
import { apiClient } from '../client'
import { webQueryClient } from '../queryClient'
import { SEVERITY_LABEL } from '../../utils/severity'
import { defectRecurrenceService, type RecurrenceInput } from './defectRecurrenceService'
import { projectService } from './projectService'
import type { HubProject } from './projectService'
import { aiApiErrorText } from './aiRunDetailService'
import { useAuthStore } from '../../store/authStore'
import { ProjectRouteConfig, AvailablePilot } from '../../pages/(pm)/create-survey/types'
import { AIDetectionItem } from '../../pages/(pm)/drone-review/types'
import type { SurveyScope } from './surveyPlanningService'
import type { DroneTelemetry } from '../../pages/(pm)/drone-review/droneTelemetry'

export type { ProjectRouteConfig, AvailablePilot, AIDetectionItem }

export interface AiCandidateFactsDto {
  schemaVersion?: string
  detectionId: string
  projectId: string
  datasetVersionId: string
  modelVersionId: string
  runId: string
  jobId: string
  attemptId: string
  resultId: string
  manifestHash: string
  resultHash: string
  fixtureVersion: string
  mode: string
  sourceVideoFileId: string
  sourceVideoFileVersion: string
  frameFileId: string
  frameFileVersion: string
  frameSha256: string
  frameSizeBytes: number
  frameMediaType: string
  timestampMs: number
  typeCode: 'CRACK' | 'POTHOLE' | string
  confidence: number
  boundingBox: {
    x: number
    y: number
    width: number
    height: number
  }
  routeVersionId: string
  segmentSetId: string
  segmentId: string | null
  geometryVersion: string
  positionStatus: string
  sourceVersion: string
  disposition: {
    decisionId: string
    version: string
  } | null
  dispositionVersion: string | null
}

export interface CandidateDecisionDto {
  id: string
  sourceKind: 'AI_DETECTION' | 'REPORT' | 'FIELD_OBSERVATION'
  sourceId: string
  decision: 'KEEP_NEW' | 'LINK_EXISTING' | 'REJECT'
  defectId: string | null
  version: string
  supersedesDecisionId: string | null
}

type CurrentDecisionKind = 'REPORT' | 'AI_DETECTION'
type CurrentCandidateDecision = Omit<CandidateDecisionDto, 'sourceKind' | 'supersedesDecisionId'> & {
  sourceKind: CurrentDecisionKind
  reason?: string | null
  actorId?: string | null
  decidedAt?: string | null
}

export interface CandidateMatchItemDto {
  defectId: string
  version: string | null
  segmentId: string | null
  priorityGroup: number
  distanceMeters: number | null
  accuracyMeters: number | null
  reasonCodes: string[] | null
  distanceStatus?: string | null
  evidenceRefs?: string[] | null
  historySummary?: {
    sourceLinkCount: number
  }
}

export interface CandidateMatchPageDto {
  source: {
    kind: string
    id: string
    version: string
  }
  geometryVersion: string
  algorithmVersion: string
  items: CandidateMatchItemDto[]
  nextCursor: string | null
}

export interface BackendDefectDto {
  id: string
  projectId: string
  roadSectionVersionId: string
  segmentId: string | null
  defectTypeCode: 'POTHOLE' | 'CRACK' | string
  causeCategoryCode: string | null
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  status: 'OPEN' | 'VERIFIED' | 'REJECTED' | 'CLOSED' | string
  geometry?: { srid: number; wkt: string | null } | null
  version: string
}

export interface FileMetadataDto {
  id: string
  status: string
  checksumSha256: string
  mediaType: string
  sizeBytes: number
  version: string
}



export const DEFECT_TYPE_LABELS: Record<string, string> = {
  CRACK: 'Vết nứt mặt đường',
  POTHOLE: 'Ổ gà mặt đường',
  REPAIR_PATCH: 'Dấu đã vá',
  LONGITUDINAL_CRACK: 'Nứt dọc mặt đường',
  TRANSVERSE_CRACK: 'Nứt ngang mặt đường',
  OBLIQUE_CRACK: 'Nứt xiên',
  ALLIGATOR_CRACK: 'Nứt mạng lưới (da cá sấu)',
  RUTTING: 'Lún vệt bánh xe',
  RAVELING: 'Bong bật cốt liệu'
}

export interface AiCandidateOverride {
  bbox?: { x: number; y: number; width: number; height: number }
  rawTypeCode?: string
  customTypeLabel?: string
}

export function formatDefectTypeLabel(typeCode?: string | null, customLabel?: string | null): string {
  if (customLabel && customLabel.trim()) return customLabel.trim()
  if (!typeCode) return 'Vết nứt mặt đường'
  const upper = typeCode.toUpperCase()
  if (DEFECT_TYPE_LABELS[upper]) return DEFECT_TYPE_LABELS[upper]
  return typeCode
}

interface SurveyReviewDataset {
  id: string
  projectId: string
  surveyTaskId: string
  dataVersionId: string
  scope?: SurveyScope[]
}

export interface SurveyMissionItem {
  reviewDataset?: SurveyReviewDataset
  projectDisplayName?: string
  /** Nhiệm vụ thuộc kế hoạch này (survey-tasks.planId) — dùng để gắn lần chạy AI theo surveyTaskId. */
  task_ids?: string[]
  scope_summary?: string
  read_error?: string
  serverRecordKind?: 'PLAN' | 'TASK'
  serverStatus?: string
  /** Mã rút gọn hiển thị (KH-/NV- + 8 ký tự đầu của ID); ID đầy đủ vẫn là `id`. */
  short_code?: string
  /** Hạn hoàn thành (nhiệm vụ) đã định dạng; lịch bay của kế hoạch nằm ở `flight_date`. */
  due_label?: string
  /** Quan hệ do BE trả: kế hoạch của nhiệm vụ (planId), nhiệm vụ bổ sung con (supplementTaskId của nhiệm vụ gốc), nhiệm vụ gốc suy từ danh sách. */
  plan_id?: string | null
  supplement_task_id?: string | null
  parent_task_id?: string | null
  id: string
  code: string
  title: string
  survey_type: 'BASELINE' | 'PERIODIC' | 'AD_HOC' | null
  survey_type_label: string
  project_id: string
  project_name: string
  start_km: string
  end_km: string
  flight_date: string
  plannedStartAt?: string | null
  plannedEndAt?: string | null
  pilot_name: string
  drone_model: string
  total_photos: number
  gsd_resolution: string
  ai_defects_count: number
  ai_pending_count: number
  approved_count?: number
  reviewed_count?: number
  coverage_percent: number
  status?: 'PENDING_AI_REVIEW' | 'BASELINE_LOCKED' | 'SCHEDULED' | 'PROCESSING_AI'
  status_label: string
}

export interface CreateSurveyPayload {
  project_id: string
  project_name: string
  start_km: string
  end_km: string
  pilot_name: string
  drone_model?: string
  flight_date?: string
  survey_type?: 'PERIODIC' | 'AD_HOC' | 'BASELINE'
  notes?: string
}

// Fallback types exported for type-checking and initial states
export const INITIAL_SURVEY_MISSIONS: SurveyMissionItem[] = []
export const INITIAL_SURVEY_ROUTES: ProjectRouteConfig[] = []
export const INITIAL_PILOTS: AvailablePilot[] = []

/**
 * Đảm bảo có Bearer Token cho các endpoint Candidate3 yêu cầu xác thực JWT Bearer
 */
async function ensureBearerToken(): Promise<null> {
  // Web uses the current cookie session. Never sign in another actor or restore Bearer storage.
  return null
}

const candidateWrites = new Set<string>()
export class AiDecisionSourceChanged extends Error {
  constructor(message = 'Nguồn AI đã thay đổi. Đọc lại trước khi quyết định.') { super(message) }
}

export class AiReviewAttemptChanged extends Error {}

export function candidateDecisionErrorText(error: unknown, pending: boolean): string {
  if (error instanceof AiDecisionSourceChanged) return 'Dữ liệu thẩm định đã thay đổi. Bấm Thử lại để đọc dữ liệu mới.'
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (status === 403) return 'Bạn không có quyền lưu quyết định thẩm định.'
  if (status === 409) return 'Hồ sơ đang có xung đột. Vui lòng đối soát dữ liệu trước khi tiếp tục.'
  if (status === 400 || status === 422) return 'Yêu cầu thẩm định không hợp lệ. Vui lòng kiểm tra lại thông tin đã nhập.'
  return pending
    ? 'Chưa xác định được kết quả lưu thẩm định. Bấm Đối soát để tiếp tục.'
    : 'Không thể hoàn tất thẩm định. Vui lòng thử lại.'
}

interface RealAiDetectionPage {
  jobId: string
  attemptId: string
  items: Array<{ detectionId: string; typeCode?: string | null; confidence: number }>
  offset: number
  limit: number
  hasMore: boolean
}

export interface ReviewDetectionScope {
  datasetId: string
  workId: string
  jobId: string
  authEpoch: number
}

export interface ReviewVideoWork {
  workId: string
  jobId: string
  currentAttemptId: string
  sourceVideoFileId: string
  state: string
}

function assertReviewScope(mission: SurveyMissionItem, scope: ReviewDetectionScope, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (useAuthStore.getState().authEpoch !== scope.authEpoch) throw new Error('Phiên đọc thẩm định AI đã thay đổi.')
  const ds = mission.reviewDataset
  if (!scope.jobId || !scope.workId || !ds?.dataVersionId || ds.id !== scope.datasetId ||
      ds.projectId !== mission.project_id || !mission.task_ids?.includes(ds.surveyTaskId)) {
    throw new Error('Bộ dữ liệu không thuộc dự án/nhiệm vụ đang xem.')
  }
  return ds
}

function confidencePercent(confidence: number): number {
  return Math.round(confidence * (confidence > 1 ? 100 : 10000)) / 100
}

function reviewProjection(projectId: string, scope: ReviewDetectionScope, work: ReviewVideoWork,
  item: RealAiDetectionPage['items'][number]): AIDetectionItem {
  return {
    id: item.detectionId, code: detectionDisplayCode(item.detectionId), stationing: '', lane: '',
    type: item.typeCode ? formatDefectTypeLabel(item.typeCode) : '', severityLevel: '',
    confidence: confidencePercent(item.confidence),
    description: 'Chưa đọc dữ kiện khung hình và trạng thái thẩm định.', metrics: {},
    status: 'UNKNOWN', stateUnknown: true, detailState: 'unloaded', kmValue: Number.NaN,
    bbox: { top: '', left: '', width: '', height: '', label: '', dims: '', borderColor: '' },
    projectId, workId: scope.workId, runId: scope.workId, jobId: scope.jobId,
    attemptId: work.currentAttemptId, rawTypeCode: item.typeCode || undefined,
  }
}

interface RunDetection {
  detectionId: string
  typeCode: string
  confidence: number
  bbox: [number, number, number, number]
  frameFileId: string
  timestampMs: number
}

const SEVERITY_VI: Record<string, string> = SEVERITY_LABEL // bảng nhãn dùng chung (utils/severity.ts)

// Dựng một phát hiện AI hoàn toàn từ dữ liệu BE (kết quả run + ai-candidates + candidate-decisions + defects)
/** Mã hiển thị ổn định của một phát hiện: suy ra từ detectionId, không phụ thuộc thứ tự/phạm vi tải (danh sách và chi tiết luôn cùng mã). */
export const detectionDisplayCode = (detectionId: string) => `DET-${String(detectionId).replace(/-/g, '').slice(-6).toUpperCase()}`

/**
 * Đọc trạng thái thẩm định của một phát hiện khi cần chi tiết.
 * Lỗi của phát hiện này chỉ ảnh hưởng chính nó (không chặn cả phiên, không nhớ trạng thái "blocked"); tải lại là thử lại thật.
 */
async function readCandidateState(projectId: string, detectionId: string, initialFacts?: AiCandidateFactsDto, signal?: AbortSignal, mode: 'detail' | 'list' | 'real-review' = 'detail'): Promise<{ facts: AiCandidateFactsDto | null; decision: (CandidateDecisionDto & { reason?: string | null }) | CurrentCandidateDecision | null; error?: string; restricted?: boolean }> {
  const { authEpoch, user } = useAuthStore.getState()
  let facts: AiCandidateFactsDto
  try { facts = initialFacts || await surveyService.getAiCandidateFacts(projectId, detectionId, signal) } catch (e: any) {
    if (e?.name === 'CanceledError') throw e
    return { facts: null, decision: null, error: aiApiErrorText(e, `Không đọc được ứng viên AI ${detectionDisplayCode(detectionId)} (GET ai-candidates)`) }
  }
  if (facts.projectId !== projectId || facts.detectionId !== detectionId) {
    return { facts: null, decision: null, error: 'Dữ kiện AI không khớp dự án và phát hiện đang xem.' }
  }
  const supervisor = user?.role === 'SUPERVISOR'
  const useDisposition = supervisor || mode === 'list'
  if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đã thay đổi; bỏ dữ liệu AI cũ.')
  if (useDisposition && !facts.disposition?.decisionId) return { facts, decision: null }
  // REAL facts and current-decision read the same source head. Require both fields to be explicitly null.
  if (mode === 'real-review' && user?.role === 'PROJECT_MANAGER' && facts.mode === 'REAL' &&
      facts.schemaVersion === 'anh02.ai-candidate.v1' && facts.disposition === null && facts.dispositionVersion === null) {
    return { facts, decision: null }
  }
  try {
    const decision = useDisposition
      ? await surveyService.getCandidateDecision(projectId, facts.disposition!.decisionId, signal)
      : await surveyService.getCurrentCandidateDecision(projectId, 'AI_DETECTION', detectionId, signal)
    if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đã thay đổi; bỏ dữ liệu AI cũ.')
    if (decision && (decision.sourceKind !== 'AI_DETECTION' || decision.sourceId !== detectionId)) {
      throw new Error('Quyết định không khớp phát hiện đang xem.')
    }
    return { facts, decision }
  } catch (e: any) {
    if (e?.name === 'CanceledError') throw e
    // B5: Giám sát được đọc dữ kiện ứng viên nhưng không được đọc quyết định/lý do của PM (403) — báo 'không được phép đọc', không coi là lỗi hay chưa có.
    if (e?.response?.status === 403 && supervisor) return { facts, decision: null, restricted: true }
    return { facts, decision: null, error: aiApiErrorText(e, `Không đọc được quyết định đã lưu của ${detectionDisplayCode(detectionId)} (GET candidate-decisions, chỉ PM đọc được)`) }
  }
}

const pendingLinkedDefects = new WeakMap<AbortSignal, Map<string, Promise<{ defect: BackendDefectDto }>>>()

function readLinkedDefect(projectId: string, defectId: string, signal?: AbortSignal) {
  if (!signal) return surveyService.getDefectById(projectId, defectId)
  signal.throwIfAborted()
  let pending = pendingLinkedDefects.get(signal)
  if (!pending) {
    pending = new Map()
    pendingLinkedDefects.set(signal, pending)
  }
  const requests = pending
  const key = JSON.stringify([useAuthStore.getState().authEpoch, projectId, defectId])
  const existing = requests.get(key)
  if (existing) return existing
  const request = surveyService.getDefectById(projectId, defectId, signal).finally(() => requests.delete(key))
  requests.set(key, request)
  return request
}

async function buildDetectionItem(
  projectId: string,
  runId: string,
  d: RunDetection,
  defectMap: Map<string, BackendDefectDto>,
  initialFacts?: AiCandidateFactsDto,
  signal?: AbortSignal,
  mode: 'detail' | 'list' | 'real-review' = 'detail',
): Promise<AIDetectionItem> {
  // Khi không đọc được ứng viên, dựng phần hiển thị từ chính kết quả run (loại, độ tin cậy, khung, ảnh) và đánh dấu stateUnknown — không coi là chưa duyệt.
  const read = await readCandidateState(projectId, d.detectionId, initialFacts, signal, mode)
  const stateUnknown = !!read.error
  const decisionRestricted = !!read.restricted
  const x = d as any
  const candFacts: AiCandidateFactsDto = read.facts || { typeCode: x.typeCode, confidence: x.confidence, timestampMs: x.timestampMs, frameFileId: x.frameFileId, frameFileVersion: x.frameFileVersion, sourceVideoFileId: x.sourceVideoFileId, segmentId: x.segmentId, positionStatus: x.positionStatus, boundingBox: Array.isArray(x.bbox) ? { x: x.bbox[0], y: x.bbox[1], width: x.bbox[2], height: x.bbox[3] } : undefined } as unknown as AiCandidateFactsDto
  const decisionDto = read.decision
  const decisionKind = decisionDto?.decision || null
  const defectId = decisionDto?.defectId || null
  const status: AIDetectionItem['status'] = stateUnknown || decisionRestricted ? 'UNKNOWN' : decisionKind === 'REJECT' ? 'REJECTED'
    : decisionKind === 'KEEP_NEW' || decisionKind === 'LINK_EXISTING' ? 'APPROVED' : 'PENDING'
  let linkedDbDefect = defectId ? defectMap.get(defectId.toLowerCase()) : undefined
  if (defectId && !linkedDbDefect) linkedDbDefect = (await readLinkedDefect(projectId, defectId, signal)).defect
  const bboxX = candFacts.boundingBox?.x ?? d.bbox[0]
  const bboxY = candFacts.boundingBox?.y ?? d.bbox[1]
  const bboxW = candFacts.boundingBox?.width ?? d.bbox[2]
  const bboxH = candFacts.boundingBox?.height ?? d.bbox[3]
  const topPct = (bboxY * 100).toFixed(1) + '%'
  const leftPct = (bboxX * 100).toFixed(1) + '%'
  const widthPct = (bboxW * 100).toFixed(1) + '%'
  const heightPct = (bboxH * 100).toFixed(1) + '%'
  const typeCode = candFacts.typeCode || d.typeCode
  const typeLabel = typeCode ? formatDefectTypeLabel(typeCode) : 'Chưa có loại khiếm khuyết'
  const confVal = candFacts.confidence ?? d.confidence
  const confPct = confidencePercent(confVal)
  const tsMs = candFacts.timestampMs ?? d.timestampMs
  const severityLabel = (linkedDbDefect?.severity && SEVERITY_VI[linkedDbDefect.severity]) || (decisionRestricted ? 'Không thuộc phạm vi Giám sát được đọc' : 'Chưa xác định mức độ')

  return {
    id: d.detectionId,
    code: detectionDisplayCode(d.detectionId),
    defectCode: defectId ? `#DEF-${defectId.slice(0, 8).toUpperCase()}` : undefined,
    defectId,
    stationing: '',
    lane: '',
    type: typeLabel,
    severityLevel: severityLabel,
    confidence: confPct,
    description: `Khung hình trích xuất tại mốc ${tsMs}ms${stateUnknown ? ' · Chưa xác định được trạng thái thẩm định (không đọc được từ máy chủ)' : ''}`,
    stateUnknown,
    stateError: read.error,
    decisionRestricted,
    metrics: {},
    status,
    kmValue: Number.NaN,
    bbox: {
      top: topPct,
      left: leftPct,
      width: widthPct,
      height: heightPct,
      label: `${typeLabel} • ${confPct}%`,
      dims: `Khung bao: ${widthPct} × ${heightPct}`,
      borderColor: typeCode === 'POTHOLE' ? '#F59E0B' : '#EF4444'
    },
    projectId,
    runId,
    workId: candFacts.mode === 'REAL' ? candFacts.runId : undefined,
    jobId: candFacts.jobId,
    attemptId: candFacts.mode === 'REAL' ? candFacts.attemptId : undefined,
    datasetVersionId: candFacts.datasetVersionId,
    modelVersionId: candFacts.modelVersionId,
    fixtureVersion: candFacts.fixtureVersion,
    sourceVideoFileId: candFacts.sourceVideoFileId,
    sourceVideoFileVersion: candFacts.sourceVideoFileVersion,
    frameFileId: candFacts.frameFileId,
    frameFileVersion: candFacts.frameFileVersion,
    frameSha256: candFacts.frameSha256,
    frameSizeBytes: candFacts.frameSizeBytes,
    frameMediaType: candFacts.frameMediaType,
    timestampMs: tsMs,
    rawTypeCode: typeCode,
    reviewedTypeCode: linkedDbDefect?.defectTypeCode,
    defectGeometry: linkedDbDefect?.geometry,
    rawBbox: { x: bboxX, y: bboxY, width: bboxW, height: bboxH },
    routeVersionId: candFacts.routeVersionId,
    segmentSetId: candFacts.segmentSetId,
    segmentId: candFacts.segmentId,
    geometryVersion: candFacts.geometryVersion,
    positionStatus: candFacts.positionStatus,
    sourceVersion: candFacts.sourceVersion,
    disposition: decisionDto ? { decisionId: decisionDto.id, version: decisionDto.version } : null,
    decisionKind,
    decisionReason: decisionDto?.reason
  }
}

export const surveyService = {
  /** Lightweight work list binds dataset -> work -> job -> current attempt and source video. */
  async getReviewWork(mission: SurveyMissionItem, scope: ReviewDetectionScope, signal?: AbortSignal): Promise<ReviewVideoWork> {
    assertReviewScope(mission, scope, signal)
    const seen = new Set<string>()
    for (let offset = 0; ; offset += 50) {
      const { data } = await apiClient.get<{ items: ReviewVideoWork[]; hasMore: boolean }>(
        `/projects/${mission.project_id}/ai-videos`, { params: { datasetId: scope.datasetId, offset, limit: 50 }, signal })
      assertReviewScope(mission, scope, signal)
      if (!Array.isArray(data?.items) || typeof data.hasMore !== 'boolean' || data.items.length > 50) throw new Error('Danh sách work AI sai phân trang.')
      for (const row of data.items) {
        if (!row.workId || seen.has(row.workId)) throw new Error('Danh sách work AI thiếu hoặc trùng ID.')
        seen.add(row.workId)
        if (row.workId !== scope.workId) continue
        if (row.jobId !== scope.jobId || !row.currentAttemptId || !row.sourceVideoFileId) throw new Error('Work không thuộc job/lần xử lý/video đang xem.')
        return row
      }
      if (!data.hasMore) throw new Error('Không tìm thấy work trong bản nộp đang xem.')
      if (data.items.length !== 50) throw new Error('Phân trang work AI không tiến triển.')
    }
  },

  /** Metadata verification runs beside page one, never behind candidate hydration or frame images. */
  async getReviewVideoSource(mission: SurveyMissionItem, scope: ReviewDetectionScope, work: ReviewVideoWork, signal?: AbortSignal): Promise<AIDetectionItem> {
    const ds = assertReviewScope(mission, scope, signal)
    const { data } = await apiClient.get<FileMetadataDto>(`/files/${work.sourceVideoFileId}`, { signal })
    assertReviewScope(mission, scope, signal)
    if (data?.id !== work.sourceVideoFileId || data.status !== 'VERIFIED' || !/^video\//i.test(data.mediaType) ||
        !data.version || !(data.sizeBytes > 0)) throw new Error('Nguồn video chưa được xác minh hoặc metadata sai kiểu/phiên bản.')
    return { ...reviewProjection(mission.project_id, scope, work, { detectionId: '', confidence: 0 }),
      datasetVersionId: ds.dataVersionId, sourceVideoFileId: data.id, sourceVideoFileVersion: data.version }
  },

  async getReviewDetectionPage(mission: SurveyMissionItem, scope: ReviewDetectionScope, work: ReviewVideoWork,
    offset: number, signal?: AbortSignal): Promise<{ items: AIDetectionItem[]; hasMore: boolean }> {
    const ds = assertReviewScope(mission, scope, signal)
    const limit = 100
    if (!Number.isSafeInteger(offset) || offset < 0 || offset % limit !== 0) throw new Error('Offset phát hiện AI không hợp lệ.')
    const { data } = await apiClient.get<RealAiDetectionPage>(`/projects/${mission.project_id}/ai-jobs/${scope.jobId}/detections`,
      { params: { offset, limit }, signal })
    assertReviewScope(mission, scope, signal)
    if (data?.jobId !== scope.jobId || !data.attemptId) throw new Error('Danh sách phát hiện AI sai job/lần xử lý (attempt).')
    if (data.attemptId !== work.currentAttemptId) throw new AiReviewAttemptChanged('Lần xử lý AI (attempt) đã thay đổi. Hãy thử lại để đọc kết quả hiện tại.')
    if (data.offset !== offset || data.limit !== limit || !Array.isArray(data.items) || data.items.length > limit ||
        typeof data.hasMore !== 'boolean' || data.hasMore && data.items.length !== limit) throw new Error('Phân trang phát hiện AI không tiến triển đúng giới hạn.')
    const seen = new Set<string>()
    const items = data.items.map(item => {
      if (typeof item?.detectionId !== 'string' || !item.detectionId.trim() || seen.has(item.detectionId) ||
          !Number.isFinite(item.confidence)) throw new Error('Danh sách phát hiện AI thiếu/trùng ID hoặc sai độ tin cậy.')
      seen.add(item.detectionId)
      return { ...reviewProjection(mission.project_id, scope, work, item), datasetVersionId: ds.dataVersionId }
    })
    return { items, hasMore: data.hasMore }
  },

  async getReviewCandidate(mission: SurveyMissionItem, scope: ReviewDetectionScope, work: ReviewVideoWork,
    detectionId: string, signal?: AbortSignal): Promise<AIDetectionItem> {
    const ds = assertReviewScope(mission, scope, signal)
    const facts = await this.getAiCandidateFacts(mission.project_id, detectionId, signal)
    assertReviewScope(mission, scope, signal)
    if (facts.detectionId !== detectionId || facts.projectId !== mission.project_id || facts.mode !== 'REAL' ||
        facts.jobId !== scope.jobId || facts.runId !== scope.workId || facts.attemptId !== work.currentAttemptId ||
        facts.datasetVersionId !== ds.dataVersionId || facts.sourceVideoFileId !== work.sourceVideoFileId) {
      throw new Error('Phát hiện không thuộc work/job/lần xử lý/bộ dữ liệu/video AI real đang xem.')
    }
    const b = facts.boundingBox
    if (!b || [b.x, b.y, b.width, b.height, facts.timestampMs].some(value => !Number.isFinite(value) || value < 0) ||
        b.width <= 0 || b.height <= 0 || b.x + b.width > 1 || b.y + b.height > 1) throw new Error('Dữ kiện khung hình AI sai tọa độ/thời điểm.')
    const item = await buildDetectionItem(mission.project_id, facts.runId, {
      detectionId, typeCode: facts.typeCode, confidence: facts.confidence,
      bbox: [b.x, b.y, b.width, b.height], frameFileId: facts.frameFileId, timestampMs: facts.timestampMs,
    }, new Map(), facts, signal, 'real-review')
    assertReviewScope(mission, scope, signal)
    return { ...item, sourceVideoFileVersion: facts.sourceVideoFileVersion,
      status: item.stateUnknown || item.decisionRestricted ? 'UNKNOWN' : item.status,
      detailState: item.stateUnknown ? 'error' : 'ready' }
  },

/** Đọc lại đúng một phát hiện (nút "Thử lại"): không gọi lại KEEP_NEW, chỉ GET candidate → decision → defect. */
async refreshDetection(item: AIDetectionItem): Promise<AIDetectionItem> {
    if (!item.projectId || !item.runId) throw new Error('Phát hiện thiếu projectId/runId để đọc lại.')
    const defectMap = new Map<string, BackendDefectDto>()
    const b = item.rawBbox || { x: 0, y: 0, width: 0, height: 0 }
    const raw = { detectionId: item.id, typeCode: item.rawTypeCode || '', confidence: item.confidence / 100, bbox: [b.x, b.y, b.width, b.height], frameFileId: item.frameFileId, timestampMs: item.timestampMs } as unknown as RunDetection
    return buildDetectionItem(item.projectId, item.runId, raw, defectMap)
  },

async readSurveyPage(path: string, signal?: AbortSignal): Promise<any[]> {
    const epoch = useAuthStore.getState().authEpoch
    const items: any[] = [], seen = new Set<string>()
    let cursor: string | undefined
    do {
      const response = await apiClient.get(path, { params: { limit: 100, cursor }, signal })
      if (signal?.aborted || epoch !== useAuthStore.getState().authEpoch) throw new Error('Phiên khảo sát đã thay đổi.')
      if (!Array.isArray(response.data?.items)) throw new Error('Collection khảo sát trả sai contract.')
      items.push(...response.data.items)
      cursor = response.data.nextCursor || undefined
      if (cursor && seen.has(cursor)) throw new Error('Cursor khảo sát bị lặp.')
      if (cursor) seen.add(cursor)
    } while (cursor)
    return items
  },

  /**
   * Lấy danh sách nhiệm vụ bay khảo sát trực tiếp từ CSDL Backend Candidate3 (W05 / ADD-05 / ADD-06)
   * Nghiêm cấm trả về mock data giả mạo. CSDL rỗng trả về [].
   */
  async getSurveys(targetProjectId?: string, sourceProjects?: HubProject[]): Promise<SurveyMissionItem[]> {
    await ensureBearerToken()

    let projects = sourceProjects ?? await projectService.fetchProjectCatalog()
    if (targetProjectId) {
      projects = projects.filter((p) => p.id === targetProjectId || p.code === targetProjectId)
    }
    if (!projects || projects.length === 0) return []

    const allMissions: SurveyMissionItem[] = []

    for (const project of projects) {
      const [plans, tasks, aiRuns, baselines, members] = await Promise.all([
        this.readSurveyPage(`/projects/${project.id}/survey-plans`) as Promise<Array<{
          id: string; projectId: string; plannedAt?: string; status?: string; surveyType?: string | number
        }>>,
        this.readSurveyPage(`/projects/${project.id}/survey-tasks`) as Promise<Array<{
          id: string; projectId: string; operatorId?: string; planId?: string
        }>>,
        this.readSurveyPage(`/projects/${project.id}/ai-mock-runs`) as Promise<Array<{ id: string; status: string; surveyTaskId?: string | null }>>,
        this.readSurveyPage(`/projects/${project.id}/baseline-selections`).catch((err) => {
          // Chỉ ảnh hưởng nhãn khóa Baseline trong danh sách; trạng thái khóa coi là chưa xác định, không bịa.
          console.warn('[surveyService] Không đọc được baseline-selections:', err?.message)
          return [] as any[]
        }),
        this.readSurveyPage(`/projects/${project.id}/members`).catch(() => [] as any[])
      ])
      const memberName = new Map<string, string>()
      for (const m of members) if (m?.userId) memberName.set(String(m.userId).toLowerCase(), m.displayName || '')

      // BE bản mới: run có surveyTaskId → gắn kết quả AI theo từng kế hoạch (qua nhiệm vụ của kế hoạch). Kết quả/ứng viên đọc một lần cho mỗi run.
      const succeededRuns = aiRuns.filter((r) => r.status === 'SUCCEEDED')
      const runDetections = new Map<string, string[]>()
      const detectionState = new Map<string, 'APPROVED' | 'REJECTED' | 'PENDING' | 'UNKNOWN'>()
      try {
        for (const run of succeededRuns) {
          const resultRes = await apiClient.get<{ detections?: Array<{ detectionId: string }> }>(
            `/projects/${project.id}/ai-mock-runs/${run.id}/result`
          )
          const ids = (resultRes.data?.detections || []).map((d) => d.detectionId)
          runDetections.set(run.id, ids)
          for (const id of ids) {
            if (detectionState.has(id)) continue
            // Mỗi phát hiện đọc độc lập: một lỗi chỉ làm phát hiện đó "chưa xác định", không chặn các phát hiện khác.
            const state = await readCandidateState(project.id, id, undefined, undefined, 'list')
            detectionState.set(id, state.error || state.restricted ? 'UNKNOWN'
              : !state.decision ? 'PENDING' : state.decision.decision === 'REJECT' ? 'REJECTED' : 'APPROVED')
          }
        }
      } catch (err: any) {
        // Số liệu AI của danh sách chưa đọc được: để trống (không bịa); màn chi tiết sẽ báo lỗi rõ khi tải phát hiện AI.
        console.warn('[surveyService] Không đọc được kết quả AI của dự án:', err?.message)
        runDetections.clear(); detectionState.clear()
      }

      for (const plan of plans) {
        const associatedTasks = tasks.filter((t) => t.planId === plan.id)
        const planTaskIds = new Set(associatedTasks.map((t) => String(t.id).toLowerCase()))
        const planRuns = succeededRuns.filter((r) => r.surveyTaskId && planTaskIds.has(String(r.surveyTaskId).toLowerCase()) && runDetections.has(r.id))
        const planDetectionIds = [...new Set(planRuns.flatMap((r) => runDetections.get(r.id) || []))]
        const detectionsCount = planDetectionIds.length
        const approvedCount = planDetectionIds.filter((d) => detectionState.get(d) === 'APPROVED').length
        const rejectedCount = planDetectionIds.filter((d) => detectionState.get(d) === 'REJECTED').length
        const shortId = plan.id.replace(/-/g, '').slice(0, 8).toUpperCase()
        const missionCode = `#MS-2026-${shortId.slice(0, 4)}`

        const rawType = String(plan.surveyType ?? '').toUpperCase()
        const survey_type: 'BASELINE' | 'PERIODIC' | 'AD_HOC' | null =
          rawType === '1' || rawType === 'BASELINE' ? 'BASELINE'
          : rawType === '2' || rawType === 'PERIODIC' ? 'PERIODIC'
          : rawType === '3' || rawType === 'AD_HOC' ? 'AD_HOC'
          : null
        const survey_type_label =
          survey_type === 'BASELINE' ? 'Khảo sát cơ sở (Baseline)'
          : survey_type === 'AD_HOC' ? 'Khảo sát đột xuất'
          : survey_type === 'PERIODIC' ? 'Khảo sát định kỳ'
          : ''

        // Kết quả AI của kế hoạch = các run SUCCEEDED gắn với nhiệm vụ của kế hoạch (surveyTaskId do BE trả)
        const hasAiResults = planRuns.length > 0
        const planDetectionsCount = hasAiResults ? detectionsCount : 0
        const planReviewedCount = hasAiResults ? approvedCount + rejectedCount : 0
        const planPendingCount = hasAiResults ? Math.max(0, detectionsCount - planReviewedCount) : 0
        const isLocked = survey_type === 'BASELINE' && baselines.length > 0

        let status: SurveyMissionItem['status'] = 'SCHEDULED'
        let status_label = 'Kế hoạch lên lịch'
        if (isLocked) {
          status = 'BASELINE_LOCKED'
          status_label = 'Đã khóa Baseline'
        } else if (hasAiResults) {
          status = 'PENDING_AI_REVIEW'
          status_label = planReviewedCount >= planDetectionsCount && planDetectionsCount > 0 ? 'Đã thẩm định 100%' : 'Chờ thẩm định AI'
        }

        const operatorId = associatedTasks.find((t) => t.operatorId)?.operatorId
        allMissions.push({
          id: plan.id,
          task_ids: associatedTasks.map((t) => t.id),
          code: missionCode,
          title: `${survey_type_label || 'Khảo sát'} (${project.name})`,
          survey_type,
          survey_type_label,
          project_id: project.id,
          project_name: project.name,
          start_km: project.start_km == null ? '' : String(project.start_km),
          end_km: project.end_km == null ? '' : String(project.end_km),
          flight_date: plan.plannedAt ? new Date(plan.plannedAt).toLocaleDateString('vi-VN') : '',
          pilot_name: operatorId ? memberName.get(operatorId.toLowerCase()) || '' : '',
          drone_model: '',
          total_photos: 0,
          gsd_resolution: '',
          ai_defects_count: planDetectionsCount,
          ai_pending_count: planPendingCount,
          approved_count: hasAiResults ? approvedCount : 0,
          reviewed_count: planReviewedCount,
          coverage_percent: 0,
          status,
          status_label
        })
      }
    }

    return allMissions
  },

  /**
   * Lấy chi tiết nhiệm vụ khảo sát theo ID hoặc Code từ CSDL thật
   */
  async getRealSurvey(taskId: string, datasetId: string, signal?: AbortSignal): Promise<SurveyMissionItem> {
    const [{ data: ds }, { data: task }] = await Promise.all([
      apiClient.get<SurveyReviewDataset>(`/datasets/${datasetId}`, { signal }),
      apiClient.get<{ id: string; projectId: string; surveyType?: string; status: string }>(`/survey-tasks/${taskId}`, { signal }),
    ])
    if (ds.id !== datasetId || ds.surveyTaskId !== taskId || !ds.projectId) throw new Error('Bản nộp không thuộc nhiệm vụ đang xem.')
    if (task.id !== taskId || task.projectId !== ds.projectId) throw new Error('Nhiệm vụ không thuộc dự án của bản nộp.')
    const type = task.surveyType === 'BASELINE' || task.surveyType === 'PERIODIC' || task.surveyType === 'AD_HOC' ? task.surveyType : null
    return { id: task.id, task_ids: [task.id], code: task.id, title: 'Thẩm định AI của bản nộp', reviewDataset: ds,
      project_id: ds.projectId, project_name: '', survey_type: type, survey_type_label: task.surveyType || '',
      start_km: '', end_km: '', flight_date: '', pilot_name: '', drone_model: '', total_photos: Number.NaN,
      gsd_resolution: '', ai_defects_count: Number.NaN, ai_pending_count: Number.NaN, coverage_percent: Number.NaN,
      serverStatus: task.status, status_label: task.status }
  },

  async getSurveyById(id: string): Promise<SurveyMissionItem | undefined> {
    const list = await this.getSurveys()
    return list.find((s) => s.id === id || s.code === id) || list.find((s) => s.task_ids?.some((t) => t.toLowerCase() === id.toLowerCase()))
  },

  /**
   * Đọc đủ các trang phát hiện FT95 real của job; chi tiết/trạng thái dùng luồng thẩm định hiện hành.
   */
  async getSurveyDetections(
    surveyId: string,
    preloadedMission?: SurveyMissionItem,
    preloadedProjectId?: string,
    // Real detail is scoped by dataset/work/job/detection from the URL; no mock result discovery.
    scope?: { runId?: string; workId?: string; jobId?: string; datasetId?: string; detectionId?: string; signal?: AbortSignal }
  ): Promise<AIDetectionItem[]> {
    await ensureBearerToken()

    let target = preloadedMission
    if (!target) {
      const missions = await this.getSurveys()
      target = missions.find((m) => m.id === surveyId || m.code === surveyId) || missions.find((m) => m.task_ids?.some((t) => t.toLowerCase() === String(surveyId).toLowerCase()))
    }
    const projectId = preloadedProjectId || target?.project_id
    if (!projectId) throw new Error('Không xác định được dự án của nhiệm vụ khảo sát từ máy chủ.')

    if (!scope?.jobId || !scope.workId || !scope.datasetId) throw new Error('Thiếu work/job/bộ dữ liệu của kết quả AI real.')
    const ds = target?.reviewDataset ?? (await apiClient.get<SurveyReviewDataset>(`/datasets/${scope.datasetId}`, { signal: scope.signal })).data
    if (ds.id !== scope.datasetId || ds.projectId !== projectId || !target?.task_ids?.includes(ds.surveyTaskId)) throw new Error('Bộ dữ liệu không thuộc dự án/nhiệm vụ đang xem.')
    const rows: AIDetectionItem[] = [], seen = new Set<string>()
    let attemptId: string | undefined
    for (let offset = 0; ; offset += 50) {
      const { data }: { data: RealAiDetectionPage } = await apiClient.get<RealAiDetectionPage>(`/projects/${projectId}/ai-jobs/${scope.jobId}/detections`, { params: { offset, limit: 50 }, signal: scope.signal })
      if (data?.jobId !== scope.jobId || !data.attemptId || data.offset !== offset || data.limit !== 50 || !Array.isArray(data.items) || typeof data.hasMore !== 'boolean' || (attemptId && data.attemptId !== attemptId)) throw new Error('Danh sách phát hiện AI sai job/lần xử lý hoặc phân trang.')
      attemptId = data.attemptId
      for (const item of data.items) {
        if (!item.detectionId || seen.has(item.detectionId)) throw new Error('Danh sách phát hiện AI thiếu hoặc trùng ID.')
        seen.add(item.detectionId)
      }
      const page = await mapConcurrent(data.items, 8, async item => {
        const facts = await this.getAiCandidateFacts(projectId, item.detectionId, scope.signal)
        if (facts.detectionId !== item.detectionId || facts.projectId !== projectId || facts.mode !== 'REAL' || facts.jobId !== scope.jobId || facts.runId !== scope.workId || facts.attemptId !== attemptId || facts.datasetVersionId !== ds.dataVersionId) throw new Error('Phát hiện không thuộc work/job/bộ dữ liệu AI real đang xem.')
        const bbox = facts.boundingBox
        const raw: RunDetection = { detectionId: facts.detectionId, typeCode: facts.typeCode, confidence: facts.confidence, bbox: [bbox.x, bbox.y, bbox.width, bbox.height], frameFileId: facts.frameFileId, timestampMs: facts.timestampMs }
        return buildDetectionItem(projectId, facts.runId, raw, new Map(), facts, scope.signal, 'list')
      }, scope.signal)
      rows.push(...page)
      if (!data.hasMore) return rows
      if (data.items.length !== 50) throw new Error('Phân trang phát hiện AI không tiến triển đúng giới hạn.')
    }
  },

  async getDroneTelemetry(projectId: string, workId: string, signal?: AbortSignal): Promise<DroneTelemetry> {
    const { data } = await apiClient.get<DroneTelemetry>(
      `/projects/${encodeURIComponent(projectId)}/ai-videos/${encodeURIComponent(workId)}/telemetry`,
      { signal, withCredentials: true },
    )
    return data
  },

  /** Chi tiết ứng viên chỉ cần project/detection, không yêu cầu job/work hoặc Defect đã tạo. */
  async getDetectionDetail(projectId: string, detectionId: string): Promise<AIDetectionItem> {
    const facts = await this.getAiCandidateFacts(projectId, detectionId)
    if (facts.projectId !== projectId || facts.detectionId !== detectionId) throw new Error('Chi tiết ứng viên AI sai dự án/ID.')
    const b = facts.boundingBox
    const raw: RunDetection = { detectionId, typeCode: facts.typeCode, confidence: facts.confidence, bbox: [b.x, b.y, b.width, b.height], frameFileId: facts.frameFileId, timestampMs: facts.timestampMs }
    return buildDetectionItem(projectId, facts.runId, raw, new Map(), facts)
  },

  /**
   * [SWG-005] GET /api/v1/projects/{projectId}/ai-candidates/{detectionId}
   * Đọc thông tin chuẩn xác (AiCandidateFactsV1) của một phát hiện AI từ CSDL Backend
   */
  async getAiCandidateFacts(projectId: string, detectionId: string, signal?: AbortSignal): Promise<AiCandidateFactsDto> {
    await ensureBearerToken()
    const res = await apiClient.get<AiCandidateFactsDto>(
      `/projects/${projectId}/ai-candidates/${detectionId}`, { signal }
    )
    return res.data
  },

  /**
   * [SWG-020] GET /api/v1/projects/{projectId}/candidate-decisions/{decisionId}
   * Đọc quyết định thẩm định (KEEP_NEW / LINK_EXISTING / REJECT) đã lưu trong CSDL
   */
  async getCandidateDecision(projectId: string, decisionId: string, signal?: AbortSignal): Promise<CandidateDecisionDto> {
    await ensureBearerToken()
    const res = await apiClient.get<CandidateDecisionDto>(
      `/projects/${projectId}/candidate-decisions/${decisionId}`, { signal }
    )
    return res.data
  },

  async getCurrentCandidateDecision(projectId: string, sourceKind: CurrentDecisionKind, sourceId: string,
    signal?: AbortSignal): Promise<CurrentCandidateDecision | null> {
    const { data } = await apiClient.get<Omit<CurrentCandidateDecision, 'id'> & { status: string; decisionId?: string }>(
      `/projects/${projectId}/candidate-decisions`, { params: { sourceKind, sourceId }, signal },
    )
    if (data?.sourceKind !== sourceKind || data.sourceId !== sourceId) {
      throw new Error('Quyết định hiện hành không khớp nguồn đang xem.')
    }
    if (data.status === 'UNDECIDED' && data.decisionId == null && data.decision == null && data.defectId == null) return null
    if (data.status !== 'DECIDED' || !data.decisionId || !data.version ||
        (data.decision === 'REJECT' ? data.defectId != null :
          !['KEEP_NEW', 'LINK_EXISTING'].includes(data.decision) || !data.defectId)) {
      throw new Error('Máy chủ trả quyết định hiện hành thiếu dữ kiện hoặc sai trạng thái.')
    }
    const { decisionId, decision, defectId, version, reason, actorId, decidedAt } = data
    return { id: decisionId, sourceKind, sourceId, decision, defectId: defectId ?? null, version, reason, actorId, decidedAt }
  },

  /**
   * [SWG-018] GET /api/v1/projects/{projectId}/candidates
   * Tìm danh sách khiếm khuyết ứng viên trùng khớp (CandidateMatchPageDto)
   */
  async getCandidateMatches(
    projectId: string,
    sourceKind: 'AI_DETECTION' | 'REPORT',
    sourceId: string,
    { cursor, signal }: { cursor?: string; signal?: AbortSignal } = {}
  ): Promise<CandidateMatchPageDto> {
    await ensureBearerToken()

    const res = await apiClient.get<CandidateMatchPageDto>(`/projects/${projectId}/candidates`, {
      params: {
        sourceKind,
        sourceId,
        expand: false,
        pageSize: 50,
        cursor
      },
      signal
    })
    const page = res.data
    if (page?.source?.kind !== sourceKind || page.source.id !== sourceId ||
        !page.source.version || !page.geometryVersion || !Array.isArray(page.items) ||
        page.items.some(item => !item?.defectId) ||
        page.nextCursor != null && (typeof page.nextCursor !== 'string' || !page.nextCursor)) {
      throw new Error('Máy chủ trả dữ liệu đối chiếu thiếu hoặc sai nguồn.')
    }
    return page
  },

  async listCandidateMatches(projectId: string, sourceKind: 'AI_DETECTION' | 'REPORT', sourceId: string, signal: AbortSignal) {
    const first = await this.getCandidateMatches(projectId, sourceKind, sourceId, { signal })
    const items = [...first.items]
    const cursors = new Set<string>()
    let cursor = first.nextCursor
    while (cursor) {
      if (cursors.has(cursor)) throw new Error('Máy chủ trả lặp trang đề xuất.')
      cursors.add(cursor)
      const page = await this.getCandidateMatches(projectId, sourceKind, sourceId, { cursor, signal })
      if (page.source.version !== first.source.version || page.geometryVersion !== first.geometryVersion ||
          page.algorithmVersion !== first.algorithmVersion) {
        throw new Error('Phiên bản đề xuất thay đổi giữa các trang. Hãy tải lại.')
      }
      items.push(...page.items)
      cursor = page.nextCursor
    }
    const unique = new Map<string, CandidateMatchItemDto>()
    for (const item of items) {
      const previous = unique.get(item.defectId)
      if (previous && previous.version !== item.version) throw new Error('Phiên bản khiếm khuyết đích đã thay đổi. Hãy tải lại.')
      if (!previous) unique.set(item.defectId, item)
    }
    return { ...first, items: [...unique.values()], nextCursor: null }
  },

  /**
   * [SWG-019] POST /api/v1/projects/{projectId}/candidate-decisions
   * Ra quyết định thẩm định ứng viên (KEEP_NEW | LINK_EXISTING | REJECT) chuẩn Candidate3
   */
  hasPendingCandidate(projectId: string, sourceId: string) {
    const actor = useAuthStore.getState().user
    return actor?.role === 'PROJECT_MANAGER' && sessionStorage.getItem(`rg_candidate_command_${actor.id}_${projectId}_${sourceId}`) !== null
  },

  async resumeCandidate(projectId: string, sourceKind: 'AI_DETECTION' | 'REPORT', sourceId: string,
    expectedLink?: { targetDefectId: string; reason: string }, beforeWrite?: () => Promise<void>) {
    return this.decideCandidate(projectId, {
      sourceKind, sourceId, decision: expectedLink ? 'LINK_EXISTING' : 'REJECT', reason: '', ...expectedLink,
    }, true, beforeWrite)
  },

  async applyDetectionDecision(
    item: AIDetectionItem,
    decision: CurrentCandidateDecision,
    replace: (updated: AIDetectionItem) => void,
  ) {
    if (!item.projectId || decision.sourceKind !== 'AI_DETECTION' || decision.sourceId !== item.id) {
      throw new Error('Quyết định đã đối soát không khớp phát hiện AI.')
    }
    const defectId = decision.defectId
    const updated: AIDetectionItem = {
      ...item,
      status: decision.decision === 'REJECT' ? 'REJECTED' : 'APPROVED',
      decisionKind: decision.decision,
      decisionReason: decision.reason,
      disposition: { decisionId: decision.id, version: decision.version },
      defectId,
      defectCode: defectId ? `#DEF-${defectId.slice(0, 8).toUpperCase()}` : undefined,
      reviewedTypeCode: undefined,
      defectGeometry: undefined,
      severityLevel: 'Chưa xác định mức độ',
      stateUnknown: false,
      stateError: undefined,
    }
    replace(updated)
    if (!defectId) return
    const { defect } = await this.getDefectById(item.projectId, defectId)
    if (defect.id !== defectId || defect.projectId !== item.projectId) {
      throw new Error('Chi tiết khiếm khuyết không khớp quyết định đã đối soát.')
    }
    replace({
      ...updated,
      reviewedTypeCode: defect.defectTypeCode,
      defectGeometry: defect.geometry,
      severityLevel: SEVERITY_VI[defect.severity] || updated.severityLevel,
    })
  },

  async decideCandidate(projectId: string, payload: {
    sourceKind: 'AI_DETECTION' | 'REPORT'; sourceId: string;
    decision: 'KEEP_NEW' | 'LINK_EXISTING' | 'REJECT'; reason: string;
    sourceVersion?: string; geometryVersion?: string;
    supersedesDecisionId?: string | null; previousDecisionVersion?: string | null;
    targetDefectId?: string | null; targetVersion?: string | null;
    defectTypeCode?: string; customTypeLabel?: string; severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    roadSectionVersionId?: string; segmentId?: string | null; runId?: string | null
    recurrence?: RecurrenceInput
  }, resume = false, beforeWrite?: () => Promise<void>): Promise<CurrentCandidateDecision> {
    const actor = useAuthStore.getState().user
    const epoch = useAuthStore.getState().authEpoch
    if (!actor || actor.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM được quyết định Candidate.')
    const journalKey = `rg_candidate_command_${actor.id}_${projectId}_${payload.sourceId}`
    const saved = sessionStorage.getItem(journalKey)
    if (resume && !saved) throw new Error('Chưa có quyết định đang chờ.')
    const command = saved ? JSON.parse(saved) : await (async () => {
      if (!payload.reason.trim()) throw new Error('Cần nhập lý do quyết định.')
      if (payload.recurrence && (payload.decision !== 'KEEP_NEW' || !payload.recurrence.evidenceFileIds.length || !/^[0-9a-f]{64}$/.test(payload.recurrence.expectedLifecycleVersion))) throw new Error('Tái phát cần quyết định KEEP_NEW, bằng chứng và phiên bản vòng đời hợp lệ.')
      const head = await this.getCurrentCandidateDecision(projectId, payload.sourceKind, payload.sourceId)
      if (head ? head.id !== payload.supersedesDecisionId || head.version !== payload.previousDecisionVersion
        : payload.supersedesDecisionId || payload.previousDecisionVersion) {
        const message = 'Quyết định hiện hành đã thay đổi. Hãy đọc lại kết quả trước khi gửi.'
        throw payload.sourceKind === 'AI_DETECTION' ? new AiDecisionSourceChanged(message) : new Error(message)
      }
      // sourceVersion/geometryVersion: đọc lại từ BE (GET /candidates) ngay trước khi quyết định.
      if (!payload.sourceVersion || !payload.geometryVersion) {
        const m = await this.getCandidateMatches(projectId, payload.sourceKind, payload.sourceId)
        payload = { ...payload, sourceVersion: m.source?.version, geometryVersion: m.geometryVersion }
        if (!payload.sourceVersion || !payload.geometryVersion) throw new Error('BE không trả snapshot sourceVersion/geometryVersion của ứng viên.')
      }
      if (payload.sourceKind === 'AI_DETECTION') {
        const facts = await this.getAiCandidateFacts(projectId, payload.sourceId)
        if (facts.projectId !== projectId || facts.detectionId !== payload.sourceId || !facts.routeVersionId) throw new Error('Dữ kiện AI thiếu phiên bản tuyến hoặc sai nguồn.')
        if (payload.sourceVersion !== facts.sourceVersion || payload.geometryVersion !== facts.geometryVersion) throw new AiDecisionSourceChanged()
        payload = { ...payload, roadSectionVersionId: facts.routeVersionId, segmentId: facts.segmentId }
      }
      if (payload.decision === 'KEEP_NEW' && (!payload.defectTypeCode || !payload.severity || !payload.roadSectionVersionId)) throw new Error('Thiếu classification có căn cứ cho KEEP_NEW.')
      if (payload.decision === 'LINK_EXISTING' && (!payload.targetDefectId || !payload.targetVersion)) throw new Error('Thiếu Defect ID/version đích đã đọc.')
      const body = { sourceKind: payload.sourceKind, sourceId: payload.sourceId, sourceVersion: payload.sourceVersion,
        geometryVersion: payload.geometryVersion, decision: payload.decision, reason: payload.reason.trim(),
        targetDefectId: payload.decision === 'LINK_EXISTING' ? payload.targetDefectId : null,
        targetVersion: payload.decision === 'LINK_EXISTING' ? payload.targetVersion : null,
        classification: payload.decision === 'KEEP_NEW' ? { defectTypeCode: payload.defectTypeCode, severity: payload.severity,
          roadSectionVersionId: payload.roadSectionVersionId, segmentId: payload.segmentId ?? null, causeCategoryCode: null } : null,
        supersedesDecisionId: payload.supersedesDecisionId ?? null, previousDecisionVersion: payload.previousDecisionVersion ?? null, recurrence: payload.recurrence ?? null }
      return { key: crypto.randomUUID(), body, fingerprint: JSON.stringify(body) }
    })()
    const body = command.body as {sourceKind:string;sourceId:string;decision:string;reason:string;classification?: {defectTypeCode:string;severity:string};targetDefectId?:string; recurrence?:RecurrenceInput}
    if (!command.key || command.fingerprint !== JSON.stringify(body) || body.sourceId !== payload.sourceId || body.sourceKind !== payload.sourceKind) {
      throw new Error('Không xác minh được quyết định đang chờ.')
    }
    if (saved && (!resume || payload.decision === 'LINK_EXISTING') && (body.decision !== payload.decision || body.reason !== payload.reason.trim() ||
      body.decision === 'KEEP_NEW' && (body.classification?.defectTypeCode !== payload.defectTypeCode || body.classification?.severity !== payload.severity) ||
      body.decision === 'LINK_EXISTING' && (body.targetDefectId || null) !== (payload.targetDefectId || null) ||
      JSON.stringify(body.recurrence ?? null) !== JSON.stringify(payload.recurrence ?? null))) {
      throw new Error('Hãy đối soát quyết định đang chờ trước khi gửi nội dung khác.')
    }
    const current = () => { if (useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== actor.id) throw new Error('Phiên Candidate đã thay đổi.') }
    if (candidateWrites.has(journalKey)) throw new Error('Đang gửi quyết định này.')
    if (sessionStorage.getItem(journalKey) !== saved) throw new Error('Quyết định đang chờ đã thay đổi. Hãy đối soát lại.')
    candidateWrites.add(journalKey)
    try {
      if (!command.receipt && beforeWrite) await beforeWrite()
      current(); sessionStorage.setItem(journalKey, JSON.stringify(command))
      if (!command.receipt) {
        try {
          const response = await apiClient.post<CandidateDecisionDto>(`/projects/${projectId}/candidate-decisions`, command.body, {
            headers: { 'Idempotency-Key': command.key }, transformRequest: [(data: unknown) => { current(); return JSON.stringify(data) }] })
          command.receipt = response.data; sessionStorage.setItem(journalKey, JSON.stringify(command)); current()
        } catch (error: any) {
          if (body.sourceKind === 'REPORT' && body.decision === 'LINK_EXISTING' && !command.receipt &&
              error?.response?.status === 409 && ['repaired_defect_requires_recurrence_review', 'candidate_stale', 'concurrency_conflict'].includes(error.response.data?.code)) {
            current()
            sessionStorage.removeItem(journalKey)
          }
          if (body.sourceKind === 'AI_DETECTION' && !command.receipt) {
            const status = error?.response?.status
            const code = error?.response?.data?.code
            const sourceChanged = (status === 409 && code === 'candidate_stale') ||
              (status === 412 && code === 'concurrency_conflict')
            if (sourceChanged || (status === 400 && code === 'validation_error')) {
              current()
              sessionStorage.removeItem(journalKey)
              if (sourceChanged) throw new AiDecisionSourceChanged()
            }
          }
          throw error
        }
      }
      if (!command.receipt.id || !command.receipt.version) throw new Error('BE chưa trả đủ mã và phiên bản biên nhận quyết định.')
      const decision = await this.getCurrentCandidateDecision(projectId, payload.sourceKind, payload.sourceId)
      current()
      if (!decision || decision.id !== command.receipt.id || decision.version !== command.receipt.version ||
          decision.sourceKind !== body.sourceKind || decision.sourceId !== body.sourceId ||
          decision.decision !== body.decision || decision.defectId !== command.receipt.defectId ||
          (body.decision === 'LINK_EXISTING' && decision.defectId !== body.targetDefectId) ||
          (body.decision === 'KEEP_NEW' && !decision.defectId)) throw new Error('Quyết định đọc lại không khớp yêu cầu hoặc biên nhận.')
      if (command.body.recurrence) {
        await defectRecurrenceService.confirm(projectId, decision.defectId!, command.body.recurrence)
        current()
      }
      sessionStorage.removeItem(journalKey)
      return decision
    } finally { candidateWrites.delete(journalKey) }
  },

  /**
   * [SWG-032] GET /api/v1/projects/{projectId}/defects
   * Lấy danh sách toàn bộ khiếm khuyết mặt đường trong CSDL của dự án
   */
  async getProjectDefects(projectId?: string, signal?: AbortSignal): Promise<BackendDefectDto[]> {
    await ensureBearerToken()

    let targetProjects: Array<{ id: string }> = []
    if (projectId) {
      targetProjects = [{ id: projectId }]
    } else {
      const projects = await projectService.fetchProjects().catch(() => projectService.getProjects())
      targetProjects = projects.length > 0 ? projects : []
    }

    const allDefects: BackendDefectDto[] = []
    for (const p of targetProjects) {
      try {
        const res = await apiClient.get<{ items: BackendDefectDto[]; nextCursor?: string | null }>(
          `/projects/${p.id}/defects`, { signal }
        )
        if (res.data?.items) {
          allDefects.push(...res.data.items)
        }
      } catch (err) {
        if (projectId) throw err
      }
    }
    return allDefects
  },

  /**
   * [SWG-033] GET /api/v1/projects/{projectId}/defects/{defectId}
   * Lấy chi tiết khiếm khuyết kèm ETag chuẩn
   */
  async getDefectById(
    projectId: string,
    defectId: string,
    signal?: AbortSignal,
  ): Promise<{ defect: BackendDefectDto; etag: string }> {
    await ensureBearerToken()
    const res = await apiClient.get<BackendDefectDto>(`/projects/${projectId}/defects/${defectId}`, { signal })
    const { data: defect } = res
    const etag = verifiedVersionEtag(res.headers?.etag, defect?.version)
    if (defect?.id !== defectId || defect.projectId !== projectId || !etag || !/^"[A-Za-z0-9+/]{11}="$/.test(etag)) {
      throw new Error('Khiếm khuyết trả sai dự án, ID hoặc ETag phiên bản.')
    }
    return { defect, etag }
  },

  /**
   * [SWG-034] POST /api/v1/projects/{projectId}/defects/{defectId}/assessments
   * Đánh giá / Cập nhật phân loại và mức độ nghiêm trọng của khiếm khuyết
   */
  async assessDefect(
    projectId: string,
    defectId: string,
    payload: {
      defectTypeCode: string
      customTypeLabel?: string
      severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
      reason: string
      evidenceIds?: string[]
    }
  ): Promise<BackendDefectDto> {
    await ensureBearerToken()
    const { etag } = await this.getDefectById(projectId, defectId)

    let evidenceIds = payload.evidenceIds || []
    if (evidenceIds.length === 0) {
      evidenceIds = await this.resolveDefectEvidenceIds(projectId, defectId)
    }

    const res = await apiClient.post<BackendDefectDto>(
      `/projects/${projectId}/defects/${defectId}/assessments`,
      {
        defectTypeCode: payload.defectTypeCode,
        causeCategoryCode: null,
        severity: payload.severity,
        reason: payload.reason.trim() || 'Cập nhật phân loại và mức độ nghiêm trọng khiếm khuyết',
        evidenceIds
      },
      {
        headers: {
          'Idempotency-Key': crypto.randomUUID(),
          'If-Match': etag
        }
      }
    )
    return res.data
  },

  /**
   * [SWG-035] POST /api/v1/projects/{projectId}/defects/{defectId}/verification-decisions
   * Ra quyết định xác minh khiếm khuyết (CONFIRM | REJECT)
   */
  async verifyDefect(
    projectId: string,
    defectId: string,
    payload: {
      decision: 'CONFIRM' | 'REJECT'
      verificationMethod: 'EXISTING_EVIDENCE' | 'FIELD' | 'DRONE'
      reason: string
      evidenceIds?: string[]
      fieldTaskId?: string | null
      fieldSubmissionId?: string | null
      fieldContentHash?: string | null
    }
  ): Promise<BackendDefectDto> {
    await ensureBearerToken()
    const { etag } = await this.getDefectById(projectId, defectId)

    let evidenceIds = payload.evidenceIds || []
    if (evidenceIds.length === 0) {
      evidenceIds = await this.resolveDefectEvidenceIds(projectId, defectId)
    }

    const res = await apiClient.post<BackendDefectDto>(
      `/projects/${projectId}/defects/${defectId}/verification-decisions`,
      {
        decision: payload.decision,
        verificationMethod: payload.verificationMethod,
        evidenceIds,
        reason: payload.reason.trim() || 'Xác minh tình trạng khiếm khuyết thực tế',
        fieldTaskId: payload.fieldTaskId || null,
        fieldSubmissionId: payload.fieldSubmissionId || null,
        fieldContentHash: payload.fieldContentHash || null
      },
      {
        headers: {
          'Idempotency-Key': crypto.randomUUID(),
          'If-Match': etag
        }
      }
    )
    return res.data
  },

  /**
   * Tự động tra cứu evidenceRefs hợp lệ từ nguồn liên kết của Defect (SWG-018)
   */
  async resolveDefectEvidenceIds(projectId: string, defectId: string): Promise<string[]> {
    // Bằng chứng phải đến từ nguồn liên kết thật của defect; không có thì báo lỗi, không dùng ID cứng.
    const detections = await this.getAllProjectAiDetections(projectId)
    const evidence = detections
      .filter((d) => d.defectId && d.defectId.toLowerCase() === defectId.toLowerCase() && d.frameFileId)
      .map((d) => d.frameFileId as string)
    if (evidence.length === 0) {
      throw new Error('Chưa tìm thấy bằng chứng (evidence) của khiếm khuyết này trên máy chủ.')
    }
    return Array.from(new Set(evidence))
  },

  /**
   * [SWG-242] GET /api/v1/files/{fileId}
   * Lấy metadata tệp tin (frameFileId / videoFileId) từ CSDL Backend
   */
  async getFileMetadata(fileId: string): Promise<FileMetadataDto> {
    await ensureBearerToken()
    const res = await apiClient.get<FileMetadataDto>(`/files/${fileId}`)
    return res.data
  },

  /** GET /api/v1/files/{fileId}/content for an AI frame. */
  async readFrameImage(fileId: string, signal?: AbortSignal): Promise<Blob> {
    if (!/^[0-9a-fA-F-]{36}$/.test(fileId)) throw new Error('Tệp ảnh khung hình không hợp lệ.')
    await ensureBearerToken()
    const { data } = await apiClient.get<Blob>(`/files/${fileId}/content`, { responseType: 'blob', signal })
    if (!(data instanceof Blob) || !data.size || !['image/jpeg', 'image/png', 'image/webp'].includes(data.type.split(';')[0])) {
      throw new Error('Nội dung nhận được không phải ảnh khung hình hợp lệ.')
    }
    return data
  },

  /**
   * Lấy toàn bộ danh sách ứng viên AI từ tất cả các AI Mock Runs SUCCEEDED trong CSDL
   * Phục vụ Hộp thư tiếp nhận lỗi (/pm/ai-inbox) và Thẩm định chi tiết (/pm/defects/:id/verify-a)
   */
  async getAllProjectAiDetections(targetProjectId?: string, sourceProjects?: HubProject[], signal?: AbortSignal): Promise<AIDetectionItem[]> {
    const { user: actor, authEpoch } = useAuthStore.getState()

    let projects = sourceProjects ?? await projectService.fetchProjectCatalog(signal)
    if (targetProjectId) {
      projects = projects.filter((p) => p.id === targetProjectId || p.code === targetProjectId)
    }
    if (!projects || projects.length === 0) {
      return []
    }

    const projectItems = await mapConcurrent(projects, 2, async proj => {
      const items: AIDetectionItem[] = []
      // A completed run catalog survives a short route change. The caller still
      // cancels its project scan and never starts result reads after leaving.
      const runs = await webQueryClient.fetchQuery({
        queryKey: ['survey-ai-runs', authEpoch, actor?.id, actor?.role, proj.id],
        staleTime: 15_000,
        queryFn: ({ signal: readSignal }) => this.readSurveyPage(`/projects/${proj.id}/ai-mock-runs`, readSignal),
      })
      signal?.throwIfAborted()
      const succeededRuns = runs.filter(run => run.status === 'SUCCEEDED')
      if (!succeededRuns.length) return items

      const defectMapRead = this.getProjectDefects(proj.id, signal)
        .then(defects => new Map(defects.map(defect => [defect.id.toLowerCase(), defect])))
      const firstRunRead = apiClient.get<{ detections: RunDetection[] }>(
        `/projects/${proj.id}/ai-mock-runs/${succeededRuns[0].id}/result`, { signal },
      )
      const [defectMap, firstResult] = await Promise.all([defectMapRead, firstRunRead])
      for (const run of succeededRuns) {
        const resultRes = run === succeededRuns[0] ? firstResult : await apiClient.get<{ detections: RunDetection[] }>(
          `/projects/${proj.id}/ai-mock-runs/${run.id}/result`, { signal },
        )
        for (const detection of resultRes.data?.detections || []) {
          items.push(await buildDetectionItem(proj.id, run.id, detection, defectMap, undefined, signal, 'list'))
        }
      }
      return items
    }, signal)

    if (useAuthStore.getState().user !== actor) throw new Error('Phiên đã thay đổi; bỏ danh sách AI cũ.')
    return Array.from(new Map(projectItems.flat().map(item => [`${item.projectId}:${item.id}`.toLowerCase(), item])).values())
  },

  /**
   * Lightweight pending AI candidate counter for PM Dashboard KPI.
   * Skips full project defect catalog & per-defect lookups while preserving exact PENDING semantics
   * and propagating AbortSignal end-to-end.
   */
  async countPendingAiDetections(sourceProjects?: HubProject[], signal?: AbortSignal): Promise<number> {
    const actor = useAuthStore.getState().user
    signal?.throwIfAborted()

    const projects = sourceProjects ?? await projectService.fetchProjectCatalog(signal)
    if (!projects || projects.length === 0) return 0

    const perProjectCounts = await mapConcurrent(projects, 4, async (proj) => {
      signal?.throwIfAborted()
      const runs = await this.readSurveyPage(`/projects/${proj.id}/ai-mock-runs`, signal)
      const succeededRuns = runs.filter((r) => r.status === 'SUCCEEDED')
      if (!succeededRuns.length) return 0

      const seenDetections = new Map<string, Promise<boolean>>()
      await mapConcurrent(succeededRuns, 4, async (run) => {
        signal?.throwIfAborted()
        const resultRes = await apiClient.get<{ detections: RunDetection[] }>(
          `/projects/${proj.id}/ai-mock-runs/${run.id}/result`,
          { signal },
        )
        const detections = resultRes.data?.detections || []
        await mapConcurrent(detections, 6, (d) => {
          const key = `${proj.id}:${d.detectionId}`.toLowerCase()
          const existing = seenDetections.get(key)
          if (existing) return existing
          const task = readCandidateState(proj.id, d.detectionId, undefined, signal, 'list').then(
            (read) => !read.error && !read.restricted && !read.decision?.decision,
          )
          seenDetections.set(key, task)
          return task
        }, signal)
      }, signal)

      const outcomes = await Promise.all(seenDetections.values())
      return outcomes.filter(Boolean).length
    }, signal)

    if (useAuthStore.getState().user !== actor) throw new Error('Phiên đã thay đổi; bỏ danh sách AI cũ.')
    return perProjectCounts.reduce((total, n) => total + n, 0)
  },

}
