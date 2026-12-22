import { isAxiosError } from 'axios'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { surveyTimeAtVietnam } from './surveyWarrantySchedule'
import { apiClient } from '../client'
import { surveyPlanningService, type SurveyRecord, type SurveyScope } from './surveyPlanningService'
import { surveyDatasetService } from './surveyDatasetService'
import { validateFutureDueAt } from '../../utils/taskDeadline'
import { canPostpone, taskActions } from '../../pages/(pm)/surveys/surveyActionAvailability'

const quote = (v: string) => (v.startsWith('"') ? v : `"${v}"`)
export const canRescheduleSurvey = (status: string) => ['PLANNED','POSTPONED'].includes(status.toUpperCase())
type OccurrenceInput = { operatorId: string; dueAt?: string } | { plannedAt: string; reason: string }
type OccurrenceCommand = {
  intent: string; key: string; path: string; body: object; version?: string
  receipt?: { id?: string; projectId?: string; plannedStartAt?: string; plannedEndAt?: string; status?: string; surveyPlanId?: string | null; version?: string; etag?: string }
  rejected?: string
}

type SupplementInput = { operatorId: string; reason: string; scope: SurveyScope[]; dueAt?: string }
type SupplementCommand = { body: SupplementInput; version: string; key: string; datasetId: string }
const activeSupplements = new Set<string>()
const supplementStorage = (actor: string, projectId: string, taskId: string) =>
  `rg_survey_supplement:${actor}:${projectId}:${taskId}`

export function pendingSurveySupplement(projectId: string, taskId: string): SupplementCommand | null {
  const { isAuthenticated, user } = useAuthStore.getState()
  if (!isAuthenticated || !user?.id || user.role !== 'PROJECT_MANAGER') return null
  const raw = sessionStorage.getItem(supplementStorage(user.id, projectId, taskId))
  return raw ? JSON.parse(raw) : null
}

export function surveySupplementScope(taskScope: SurveyScope[], submittedScope: SurveyScope[]): SurveyScope[] {
  return taskScope.flatMap(scope => {
    const submitted = submittedScope.filter(row => row.routeVersionId === scope.routeVersionId &&
      row.segmentSetId === scope.segmentSetId && row.targetBand === scope.targetBand)
    const segmentIds = scope.segmentIds.filter(id => submitted.some(row => row.segmentIds.includes(id)))
    return segmentIds.length ? [{ ...scope, segmentIds }] : []
  })
}

const activeOccurrenceCommands = new Set<string>()
export class SurveyOccurrenceRefreshRequired extends Error {
  constructor(readonly code: string, readonly refreshed = true, readonly readError?: unknown) { super(code) }
}
const occurrenceMove = (plan: string, occurrence: string) => `/survey-plans/${plan}/occurrences/${occurrence}/postpone`
export const canMoveUnmaterializedOccurrence = (row: { surveyPlanId: string | null; status: string; version?: string | null }) =>
  row.surveyPlanId === null && row.status.toUpperCase() === 'SCHEDULED' && !!row.version && /^[A-Za-z0-9+/]{11}=$/.test(row.version)

// These business responses are definitive for the saved command. Admission and
// idempotency errors can mask a receipt on replay, so keep those commands pending.
const rejectedScheduleValidation = new Set([
  'survey_validation_failed', 'survey_time_range_invalid', 'survey_outside_warranty',
  'survey_warranty_required', 'survey_warranty_selection_required', 'survey_recurrence_invalid',
  'survey_recurrence_empty', 'survey_scope_length_exceeded',
])
const rejectedScheduleConflicts = new Set([
  'survey_schedule_conflict', 'survey_occurrence_materialized', 'survey_task_plan_mismatch',
  'survey_plan_state_conflict', 'survey_source_scope_invalid', 'survey_scope_overlap', 'survey_scope_comparison_required',
])
const rejectedFirstScheduleCodes = new Set([
  'validation_error', 'access_forbidden', 'precondition_failed', 'precondition_required', 'survey_scope_incompatible',
])

function scheduleRejection(error: unknown, replay: boolean): string | undefined {
  if (!isAxiosError(error) || !error.response) return
  const { status, data } = error.response
  const code = data?.code
  if (typeof code !== 'string') return
  if (replay && ['survey_scope_length_exceeded','survey_scope_overlap','survey_scope_comparison_required','survey_source_scope_invalid'].includes(code)) return
  if (status === 422 && rejectedScheduleValidation.has(code) ||
      status === 409 && rejectedScheduleConflicts.has(code) ||
      status === 412 && code === 'concurrency_conflict' ||
      status === 404 && code === 'identity_user_not_found' ||
      !replay && [400, 403, 409, 412, 422, 428].includes(status) && rejectedFirstScheduleCodes.has(code)) return code
}
const occurrenceStorage = (actor: string, project: string, plan: string, occurrence: string | null, postpone: boolean) =>
  ['rg_survey_occurrence', actor, project, plan, occurrence ?? 'single', postpone ? 'postpone' : 'assign'].join(':')

export function pendingSurveyOccurrence(project: string, plan: string, occurrence: string | null, action: 'assign' | 'postpone'): OccurrenceInput | null {
  const actor = useAuthStore.getState().user?.id
  if (!actor) return null
  const raw = sessionStorage.getItem(occurrenceStorage(actor, project, plan, occurrence, action === 'postpone'))
  return raw ? JSON.parse((JSON.parse(raw) as OccurrenceCommand).intent) : null
}

const headers = (version: string) => ({ 'Idempotency-Key': crypto.randomUUID(), 'If-Match': quote(version) })

export async function readAssignedSurveyPlanId(projectId: string, task: SurveyRecord) {
  if (task.planId !== undefined) return task.planId
  // Task detail can omit planId. The summary must match the same task version.
  const tasks = await surveyPlanningService.records(projectId, 'TASK')
  return tasks.find(summary => summary.id === task.id && summary.version === task.version &&
    summary.operatorId === task.operatorId)?.planId
}

/**
 * Thao tác PM trên kế hoạch/nhiệm vụ khảo sát (spec PM-06). BE mới (deploy/fe-handoff/SURVEY-V2-WEB-ACTIONS.md) đã
 * hỗ trợ Web cookie + CSRF cho cả bốn POST này; không còn dùng Bearer tạm.
 * If-Match = version đọc lại ngay trước khi gửi (GET /survey-plans|tasks/{id}).
 */
export const surveyActions = {
  async scheduleOccurrence(projectId: string, seriesId: string, occurrenceId: string | null, input: OccurrenceInput) {
    const auth = useAuthStore.getState()
    if (auth.user?.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM được thao tác lịch khảo sát.')
    const actor = auth.user.id
    const active = () => {
      const current = useAuthStore.getState()
      if (current.authEpoch !== auth.authEpoch || current.user?.id !== actor ||
          current.user.role !== 'PROJECT_MANAGER') throw new Error('Phiên khảo sát đã thay đổi.')
    }
    const postpone = 'plannedAt' in input
    const storage = occurrenceStorage(actor, projectId, seriesId, occurrenceId, postpone)
    if (activeOccurrenceCommands.has(storage)) throw new Error('Yêu cầu của lượt này đang được xử lý.')
    activeOccurrenceCommands.add(storage)
    try {
      const refreshRejected = async (code: string): Promise<never> => {
        active()
        try {
          const series = await surveyPlanningService.detail(projectId, seriesId, 'PLAN')
          active()
          const planId = postpone && occurrenceId ? series.occurrences?.find(row => row.id === occurrenceId)?.surveyPlanId : null
          if (planId && planId !== seriesId) await surveyPlanningService.detail(projectId, planId, 'PLAN')
        } catch (error) {
          active()
          throw new SurveyOccurrenceRefreshRequired(code, false, error)
        }
        active()
        sessionStorage.removeItem(storage)
        throw new SurveyOccurrenceRefreshRequired(code)
      }
      const intent = JSON.stringify(input)
      const saved = sessionStorage.getItem(storage)
      const held = saved ? JSON.parse(saved) as OccurrenceCommand : null
      if (held?.rejected && held.receipt === undefined) return await refreshRejected(held.rejected)
      if (held && held.intent !== intent) throw new Error('Lượt này đang có yêu cầu chưa rõ kết quả. Gửi lại đúng nội dung đã nhập.')
      const directPath = occurrenceId ? occurrenceMove(seriesId, occurrenceId) : undefined
      let command = held
      if (!command) {
        const plan = await surveyPlanningService.detail(projectId, seriesId, 'PLAN')
        const occurrence = plan.occurrences?.find(row => row.id === occurrenceId)
        if (!plan.warrantyId || (occurrenceId ? !occurrence : !postpone || plan.occurrences?.length)) throw new Error('Không xác nhận được lượt và bảo hành của kế hoạch.')
        const targetPlanId = occurrenceId ? occurrence?.surveyPlanId : plan.id
        if (postpone) {
          const at = Date.parse(surveyTimeAtVietnam(input.plannedAt))
          if (!Number.isFinite(at) || !input.reason.trim()) throw new Error('Nhập thời gian và lý do dời lịch hợp lệ.')
          if (at <= Date.now()) throw new Error('Lịch mới phải lớn hơn thời điểm hiện tại (UTC+07:00).')
          const body = { plannedAt: new Date(at).toISOString(), reason: input.reason.trim() }
          if (targetPlanId) {
            const actualPlan = targetPlanId === plan.id ? plan : await surveyPlanningService.detail(projectId, targetPlanId, 'PLAN')
            if (!canRescheduleSurvey(actualPlan.status)) throw new Error('Trạng thái của lượt không cho dời lịch.')
            command = { intent, key: crypto.randomUUID(), path: '/survey-plans/' + actualPlan.id + '/postpone', version: actualPlan.version, body }
          } else {
            if (!directPath || !occurrence || !canMoveUnmaterializedOccurrence(occurrence)) throw new Error('Chưa có phiên bản hợp lệ của lượt để dời lịch.')
            command = { intent, key: crypto.randomUUID(), path: directPath, version: occurrence.version!, body }
          }
        } else {
          if (!occurrence || !['SCHEDULED','PLANNED'].includes(occurrence.status.toUpperCase()) || !plan.scope || plan.surveyType !== 'PERIODIC') {
            throw new Error('Trạng thái của lượt không cho giao nhiệm vụ.')
          }
          if (input.dueAt) {
            const dueErr = validateFutureDueAt(input.dueAt)
            if (dueErr) throw new Error(dueErr)
            const dueMs = Date.parse(surveyTimeAtVietnam(input.dueAt))
            const startMs = Date.parse(occurrence.plannedStartAt)
            if (Number.isFinite(startMs) && dueMs <= startMs) {
              throw new Error('Hạn hoàn thành phải lớn hơn thời gian dự kiến bay (UTC+07:00).')
            }
          }
          if (!(await surveyPlanningService.operators(projectId)).some(row => row.id === input.operatorId)) throw new Error('Operator không còn hiệu lực trong dự án.')
          command = {intent, key:crypto.randomUUID(), path:'/projects/' + projectId + '/survey-tasks',
            body:{planId:seriesId, occurrenceId, scope:plan.scope, surveyType:plan.surveyType, operatorId:input.operatorId,
              ...(input.dueAt ? {dueAt:surveyTimeAtVietnam(input.dueAt)} : {})} }
        }
      }
      active()
      if (!held) sessionStorage.setItem(storage, JSON.stringify(command))
      if (command.receipt === undefined) {
        try {
          const response = await apiClient.post(command.path, command.body, {
            headers: {
              'Idempotency-Key': command.key,
              ...(command.version ? { 'If-Match': quote(command.version) } : {}),
            },
          })
          const data = response.data
          command.receipt = command.path === directPath
            ? { id: data?.id, plannedStartAt: data?.plannedStartAt, plannedEndAt: data?.plannedEndAt, status: data?.status, surveyPlanId: data?.surveyPlanId, version: data?.version, etag: response.headers?.etag }
            : { id: data?.id, projectId: data?.projectId }
          sessionStorage.setItem(storage, JSON.stringify(command))
        } catch (error) {
          const rejection = scheduleRejection(error, !!held)
          if (rejection && ['survey_scope_length_exceeded','survey_scope_overlap','survey_scope_comparison_required','survey_source_scope_invalid'].includes(rejection)) {
            sessionStorage.removeItem(storage)
            throw error
          }
          if (rejection) {
            command.rejected = rejection
            sessionStorage.setItem(storage, JSON.stringify(command))
            return await refreshRejected(rejection)
          }
          throw error
        }
      }
      active()
      const receipt = command.receipt
      if (command.path === directPath) {
        const expectedAt = Date.parse((command.body as { plannedAt: string }).plannedAt)
        if (receipt.id !== occurrenceId || receipt.surveyPlanId !== null || receipt.status?.toUpperCase() !== 'SCHEDULED' ||
            !receipt.version || !verifiedVersionEtag(receipt.etag, quote(receipt.version).slice(1, -1)) || Date.parse(receipt.plannedStartAt ?? '') !== expectedAt ||
            !(Date.parse(receipt.plannedEndAt ?? '') > expectedAt)) throw new Error('Biên nhận dời lượt không khớp. Giữ lệnh để đọc lại.')
        const refreshed = await surveyPlanningService.detail(projectId, seriesId, 'PLAN')
        active()
        const row = refreshed.occurrences?.find(item => item.id === occurrenceId)
        if (!row || Date.parse(row.plannedStartAt) !== expectedAt ||
            Date.parse(row.plannedEndAt) !== Date.parse(receipt.plannedEndAt ?? '')) throw new Error('Chưa đối chiếu được lịch của lượt sau khi dời.')
        sessionStorage.removeItem(storage)
        return
      }
      if (typeof receipt.id !== 'string' || !receipt.id || receipt.projectId !== projectId) {
        throw new Error('Biên nhận khảo sát chưa khớp dự án hoặc thiếu ID. Yêu cầu đã được giữ để đối chiếu.')
      }
      const targetPlanId = postpone ? command.path.split('/')[2] : undefined
      const confirmed = await surveyPlanningService.detail(projectId, receipt.id, postpone ? 'PLAN' : 'TASK')
      if (postpone && (confirmed.id !== targetPlanId || Date.parse(confirmed.plannedAt ?? '') !== Date.parse(surveyTimeAtVietnam(input.plannedAt))) ||
          !postpone && confirmed.operatorId !== input.operatorId) throw new Error('GET chưa xác nhận kết quả của lượt khảo sát.')
      if (occurrenceId) {
        const fresh = await surveyPlanningService.detail(projectId, seriesId, 'PLAN')
        const linked = fresh.occurrences?.find(row => row.id === occurrenceId)
        if (!linked?.surveyPlanId || (postpone
          ? linked.surveyPlanId !== targetPlanId || Date.parse(linked.plannedStartAt) !== Date.parse(surveyTimeAtVietnam(input.plannedAt))
          : linked.status.replace(/_/g, '').toUpperCase() !== 'INPROGRESS' ||
            await readAssignedSurveyPlanId(projectId, confirmed) !== linked.surveyPlanId)) {
          throw new Error('GET chuỗi chưa xác nhận trạng thái của lượt khảo sát.')
        }
      }
      active()
      sessionStorage.removeItem(storage)
    } finally {
      activeOccurrenceCommands.delete(storage)
    }
  },
  /** POST /survey-plans/{planId}/postpone — body {reason}. */
  async postponePlan(projectId: string, planId: string, reason: string) {
    if (!reason.trim()) throw new Error('Cần nhập lý do hoãn.')
    const plan = await surveyPlanningService.detail(projectId, planId, 'PLAN')
    if (!canPostpone(plan.status)) throw new Error('Trạng thái kế hoạch đã thay đổi; không thể hoãn.')
    return (await apiClient.post(`/survey-plans/${planId}/postpone`, { reason: reason.trim() }, { headers: headers(plan.version) })).data
  },
  /** POST /survey-tasks/{taskId}/cancel — body {reason}. */
  async cancelTask(projectId: string, taskId: string, reason: string) {
    if (!reason.trim()) throw new Error('Cần nhập lý do hủy.')
    const task = await surveyPlanningService.detail(projectId, taskId, 'TASK')
    if (!taskActions(task.status, task.supplementTaskId).includes('cancel')) throw new Error('Trạng thái nhiệm vụ đã thay đổi; không thể hủy.')
    return (await apiClient.post(`/survey-tasks/${taskId}/cancel`, { reason: reason.trim() }, { headers: headers(task.version) })).data
  },
  /** POST /survey-tasks/{taskId}/reassign — body {operatorId, reason, dueAt?}. */
  async reassignTask(projectId: string, taskId: string, input: { operatorId: string; reason: string; dueAt?: string }) {
    if (!input.operatorId) throw new Error('Chọn Operator nhận nhiệm vụ.')
    if (!input.reason.trim()) throw new Error('Cần nhập lý do giao lại.')
    if (input.dueAt) {
      const dueErr = validateFutureDueAt(input.dueAt)
      if (dueErr) throw new Error(dueErr)
    }
    const task = await surveyPlanningService.detail(projectId, taskId, 'TASK')
    if (!taskActions(task.status, task.supplementTaskId).includes('reassign')) throw new Error('Nhiệm vụ không còn đủ điều kiện giao lại.')
    if (input.dueAt && task.plannedAt) {
      const dueMs = Date.parse(surveyTimeAtVietnam(input.dueAt))
      const plannedMs = Date.parse(task.plannedAt)
      if (Number.isFinite(plannedMs) && dueMs <= plannedMs) {
        throw new Error('Hạn hoàn thành mới phải lớn hơn thời gian dự kiến bay (UTC+07:00).')
      }
    }
    const body: Record<string, unknown> = { operatorId: input.operatorId, reason: input.reason.trim() }
    if (input.dueAt) body.dueAt = surveyTimeAtVietnam(input.dueAt)
    return (await apiClient.post(`/survey-tasks/${taskId}/reassign`, body, { headers: headers(task.version) })).data
  },
  /**
   * POST /survey-tasks/{taskId}/complete — PM xác nhận hoàn thành nhiệm vụ (BE develop c0c99ca, 200 + task COMPLETED).
   * Body {datasetId, assessmentId, reason}; If-Match = ETag của NHIỆM VỤ (không dùng ETag dataset/assessment).
   * assessmentId phải là đánh giá hiện hành của dataset (GET /datasets/{id}/coverage); BE yêu cầu mọi phân đoạn/dải của cả nhiệm vụ PASS.
   */
  async completeTask(projectId: string, taskId: string, input: { datasetId: string; assessmentId: string; reason: string }) {
    if (!input.datasetId) throw new Error('Chọn bản nộp bộ dữ liệu dùng để xác nhận.')
    if (!input.assessmentId) throw new Error('Bản nộp chưa có đánh giá hiện hành; tạo đánh giá bằng chứng trước khi hoàn tất.')
    if (!input.reason.trim()) throw new Error('Cần nhập lý do xác nhận hoàn tất.')
    const task = await surveyPlanningService.detail(projectId, taskId, 'TASK')
    if (task.status !== 'SUBMITTED') throw new Error('Nhiệm vụ không còn ở trạng thái đã nộp; không thể hoàn tất.')
    return (await apiClient.post(`/survey-tasks/${taskId}/complete`, { datasetId: input.datasetId, assessmentId: input.assessmentId, reason: input.reason.trim() }, { headers: headers(task.version) })).data
  },
  /**
   * POST /survey-plans/{planId}/complete — PM đóng kế hoạch (BE develop_ABC, 200 + plan COMPLETED).
   * Body {sources:[{taskId,datasetId,assessmentId}], reason}; If-Match = ETag của KẾ HOẠCH. PM chỉ rõ bản nộp từng nhiệm vụ (gốc + bổ sung);
   * assessmentId là đánh giá hiện hành pm-evidence-review.v1 của bản nộp đó; BE kiểm các nguồn phủ PASS toàn bộ scope đã ghim của kế hoạch.
   */
  async completePlan(projectId: string, planId: string, input: { sources: { taskId: string; datasetId: string; assessmentId: string }[]; reason: string }) {
    if (!input.sources.length) throw new Error('Chọn ít nhất một nguồn (nhiệm vụ + bản nộp) để đóng kế hoạch.')
    if (new Set(input.sources.map((x) => x.datasetId)).size !== input.sources.length) throw new Error('Mỗi bản nộp chỉ được chọn một lần.')
    if (!input.reason.trim()) throw new Error('Cần nhập lý do đóng kế hoạch.')
    if (input.reason.length > 1000) throw new Error('Lý do đóng kế hoạch tối đa 1.000 ký tự.')
    const plan = await surveyPlanningService.detail(projectId, planId, 'PLAN')
    if (plan.status !== 'IN_PROGRESS') throw new Error('Kế hoạch không còn ở trạng thái đang thực hiện; không thể đóng.')
    return (await apiClient.post(`/survey-plans/${planId}/complete`, { sources: input.sources, reason: input.reason.trim() }, { headers: headers(plan.version) })).data
  },
  /**
   * POST /survey-tasks/{taskId}/supplements — tạo nhiệm vụ bổ sung (201). Body {operatorId, reason, scope[]};
   * trả {id, status: SUPPLEMENT_REQUIRED, supplementTaskId, version}, header Location trỏ nhiệm vụ con.
   */
  async supplementTask(projectId: string, taskId: string, datasetId: string, input: SupplementInput) {
    const { isAuthenticated, user, authEpoch } = useAuthStore.getState()
    if (!isAuthenticated || !user?.id || user.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM có quyền yêu cầu bay bổ sung.')
    const active = () => {
      const session = useAuthStore.getState()
      if (!session.isAuthenticated || session.authEpoch !== authEpoch ||
          session.user?.id !== user.id || session.user.role !== user.role) {
        throw new Error('Phiên khảo sát đã thay đổi.')
      }
    }
    const storage = supplementStorage(user.id, projectId, taskId)
    if (activeSupplements.has(storage)) throw new Error('Đang gửi yêu cầu bay bổ sung.')
    activeSupplements.add(storage)
    try {
      const body: SupplementInput = {
        operatorId: input.operatorId, reason: input.reason.trim(), scope: input.scope,
        ...(input.dueAt ? { dueAt: /(?:Z|[+-]\d{2}:\d{2})$/.test(input.dueAt) ? input.dueAt : surveyTimeAtVietnam(input.dueAt) } : {}),
      }
      let command = pendingSurveySupplement(projectId, taskId)
      const replay = !!command
      if (command && (command.datasetId !== datasetId || JSON.stringify(command.body) !== JSON.stringify(body))) {
        throw new Error('Giữ nguyên nội dung yêu cầu bay bổ sung đang chờ đối chiếu.')
      }
      if (!command) {
        if (!body.operatorId || !body.reason || !body.scope.length || body.scope.some(row => !row.segmentIds.length)) {
          throw new Error('Chọn người điều khiển, phạm vi và nhập lý do bay bổ sung.')
        }
        const dueError = body.dueAt && validateFutureDueAt(body.dueAt)
        if (dueError) throw new Error(dueError)
        const [task, list, { dataset }] = await Promise.all([
          surveyPlanningService.detail(projectId, taskId, 'TASK'),
          surveyDatasetService.listDatasets(taskId),
          surveyDatasetService.dataset(datasetId, { projectId, taskId }),
        ])
        active()
        if (!taskActions(task.status, task.supplementTaskId).includes('supplement')) {
          throw new SurveyOccurrenceRefreshRequired('survey_invalid_state_transition')
        }
        const allowed = surveySupplementScope(task.scope ?? [], dataset.scope)
        if (list.items[0]?.id !== datasetId || body.scope.some(scope => !allowed.some(row =>
          row.routeVersionId === scope.routeVersionId && row.segmentSetId === scope.segmentSetId &&
          row.targetBand === scope.targetBand && scope.segmentIds.every(id => row.segmentIds.includes(id))))) {
          throw new Error('Phạm vi bổ sung phải thuộc nhiệm vụ và bản nộp mới nhất của nhiệm vụ này.')
        }
        command = { body, key: crypto.randomUUID(), version: quote(task.version), datasetId }
        sessionStorage.setItem(storage, JSON.stringify(command))
      }
      try {
        const res = await apiClient.post<{ supplementTaskId?: string | null }>(
          `/survey-tasks/${taskId}/supplements`, command.body,
          { headers: { 'Idempotency-Key': command.key, 'If-Match': command.version },
            transformRequest: [(body: unknown) => { active(); return JSON.stringify(body) }] },
        )
        active()
        const location = typeof res.headers.location === 'string' ? res.headers.location : ''
        const fromLocation = /^(?:https?:\/\/[^/?#]+)?\/api\/v1\/survey-tasks\/([a-f0-9-]+)\/?$/i.exec(location)?.[1]
        const childId = res.data?.supplementTaskId ?? fromLocation
        if (res.status !== 201 || typeof childId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(childId) ||
            childId.toLowerCase() === taskId.toLowerCase() || (location && fromLocation?.toLowerCase() !== childId.toLowerCase())) {
          throw new Error('BE không trả nhiệm vụ bổ sung hợp lệ (supplementTaskId/Location).')
        }
        sessionStorage.removeItem(storage)
        return { supplementTaskId: childId }
      } catch (error) {
        active()
        if (isAxiosError(error)) {
          const status = error.response?.status
          const code = error.response?.data?.code
          if (status === 412 || status === 409 && code === 'survey_invalid_state_transition' ||
              status === 422 && code === 'survey_supplement_due_at_required' ||
              !replay && (status === 422 && code === 'survey_scope_length_exceeded' ||
              status === 409 && ['survey_scope_overlap','survey_scope_comparison_required','survey_source_scope_invalid'].includes(code))) sessionStorage.removeItem(storage)
        }
        throw error
      }
    } finally {
      activeSupplements.delete(storage)
    }
  },
}
