import type { NotificationScopeDto } from '../../../api/services/notificationService'

type NotificationIdentity = Pick<NotificationScopeDto, 'eventCode' | 'senderKind'>
const eventLabels: Record<string, string> = {
  'survey.dataset.assessed.v1': 'Đã đánh giá bộ dữ liệu khảo sát',
  'survey.task.assigned.v1': 'Đã giao nhiệm vụ khảo sát',
  'survey.task.submitted.v1': 'Đã nộp kết quả khảo sát',
  'survey.task.supplement_requested.v1': 'Yêu cầu bổ sung hồ sơ khảo sát',
  'field.task.assigned.v1': 'Đã giao nhiệm vụ hiện trường',
  'field.task.submitted.v1': 'Đã nộp kết quả hiện trường',
  'field.task.supplement_requested.v1': 'Yêu cầu bổ sung hồ sơ hiện trường',
  'field.task.lifecycle.v1': 'Cập nhật nhiệm vụ hiện trường',
  'repair.work.assigned.v1': 'Đã giao việc sửa chữa',
  'repair.work.submitted.v1': 'Đã nộp kết quả sửa chữa',
  'repair.work.rework_requested.v1': 'Yêu cầu sửa lại',
  'repair.work.fast_track_confirmed.v1': 'Đã xác nhận sửa chữa nhanh',
  'repair.decision.corrected.v1': 'Đã hiệu chỉnh quyết định sửa chữa',
  'review.supervisor_required.v1': 'Yêu cầu Giám sát xem xét',
  'deadline.breached.v1': 'Đã quá hạn xử lý',
  'safety.warning.v1': 'Cảnh báo an toàn',
  'safety.measure_assigned.v1': 'Đã giao biện pháp an toàn',
  'safety.inspection_due.v1': 'Đến hạn kiểm tra an toàn',
  'review.weekly_pending.v1': 'Tóm tắt yêu cầu đang chờ trong tuần',
  'project.obligation_transferred.v1': 'Đã chuyển giao nghĩa vụ dự án',
  'project.handling_renewed.v1': 'Đã gia hạn xử lý dự án',
  'field.observation.review_required.v1': 'Lỗi phát sinh cần xem xét',
  'field.observation.pending_pm.v1': 'Lỗi phát sinh cần xem xét',
}

export const notificationTitle = (scope?: NotificationIdentity & { sourceKind?: string | null }) =>
  eventLabels[scope?.eventCode ?? ''] ?? (scope?.sourceKind === 'FieldObservation' ? 'Lỗi phát sinh cần xem xét' : 'Thông báo')
const sourceLabels: Record<string, string> = {
  SurveyTask: 'Nhiệm vụ khảo sát',
  FieldTask: 'Nhiệm vụ hiện trường',
  FieldInspectionTask: 'Nhiệm vụ hiện trường',
  FieldObservation: 'Lỗi phát sinh hiện trường',
  RepairWork: 'Hạng mục sửa chữa',
  TemporarySafetyMeasure: 'Biện pháp an toàn tạm thời',
  ReviewDigest: 'Bản tóm tắt tuần',
}
export const notificationSourceLabel = (scope?: NotificationScopeDto) => sourceLabels[scope?.sourceKind ?? '']

export function notificationTime(value?: string | null) {
  return value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : 'Chưa có thông tin'
}

export function notificationClockLink(basePath: string, projectId: string, clockId: string) {
  return `${basePath}/notifications?${new URLSearchParams({ dutyProject: projectId, clockId })}#duty-clocks`
}

export function notificationLink(scope: NotificationScopeDto | undefined, basePath: string) {
  if (scope?.sourceKind === 'FieldObservation' && scope.sourceId) {
    const params = new URLSearchParams({ tab: 'field-observations', observationId: scope.sourceId })
    if (scope.projectId) params.set('projectId', scope.projectId)
    return `${basePath}/ai-inbox?${params}`
  }
  if (scope?.eventCode === 'deadline.breached.v1' && scope.sourceKind === 'DeadlineClock' && scope.projectId) {
    return notificationClockLink(basePath, scope.projectId, scope.sourceId)
  }
  if (scope?.eventCode === 'review.weekly_pending.v1' && scope.sourceKind === 'ReviewDigest' && scope.projectId && scope.sourceId) {
    return `${basePath}/notifications?${new URLSearchParams({ digestProject: scope.projectId, digestId: scope.sourceId })}#duty-digest`
  }
  if (scope?.eventCode === 'deadline.breached.v1' && scope.projectId) {
    const clocks = scope.deadlines?.filter(row => row.clockId)
    if (clocks?.length === 1 && clocks[0].clockId) return notificationClockLink(basePath, scope.projectId, clocks[0].clockId)
  }
  if (!scope?.eventCode || !eventLabels[scope.eventCode] || !scope.taskId || !scope.taskProjectId) return undefined
  const params = new URLSearchParams({ projectId: scope.taskProjectId })
  if (scope.sourceKind === 'SurveyTask') {
    params.set('surveyRecordId', scope.taskId)
    params.set('surveyRecordKind', 'TASK')
    if (scope.datasetId) params.set('datasetId', scope.datasetId)
    if (basePath === '/pm' && scope.eventCode === 'survey.dataset.assessed.v1' && scope.datasetId && scope.assessmentId) {
      params.set('assessmentId', scope.assessmentId)
    }
    return `${basePath}/surveys?${params}`
  }
  if (scope.sourceKind === 'FieldTask' || scope.sourceKind === 'FieldInspectionTask' || scope.sourceKind === 'RepairWork') {
    params.set('highlightCode', scope.taskId)
    return `${basePath}/field-tasks?${params}`
  }
  return undefined
}
