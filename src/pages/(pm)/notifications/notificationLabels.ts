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
  'field.observation.submitted.v1': 'Nguồn Crew chờ xác minh',
  'field.observation.reviewed.v1': 'Đã cập nhật quyết định nguồn Crew',
  'field.point.submitted.v1': 'Điểm sửa nhanh chờ hậu kiểm',
  'field.point.supplement_requested.v1': 'Điểm sửa nhanh cần bổ sung',
  'field.point.stopped.v1': 'Đã yêu cầu dừng sửa tại điểm',
  'field.point.incident.v1': 'Đã báo sự cố tại điểm',
  'field.point.result_rejected.v1': 'Đã từ chối kết quả tại điểm',
  'field.point.disposition.v1': 'Đã xử lý sự cố tại điểm',
  'field.point.confirmed.v1': 'Đã xác nhận hoàn tất điểm sửa nhanh',
}

export const notificationTitle = (scope?: NotificationIdentity & { sourceKind?: string | null }) =>
  eventLabels[scope?.eventCode ?? ''] ?? (scope?.sourceKind === 'FieldObservation' ? 'Lỗi phát sinh cần xem xét' : 'Thông báo')

/**
 * Việt hóa các câu thông báo hệ thống tiếng Anh do Backend phát theo mẫu chuẩn.
 * Không ghi đè nội dung tự do do người dùng nhập; trả về `{ text, raw }` để giữ nguyên bản gốc trong vùng đối soát.
 */
const systemMessagePatterns: Array<[RegExp, string]> = [
  [
    /^A business deadline has passed\.\s*This notification does not approve or close any work\.?$/i,
    'Đã quá hạn xử lý. Thông báo này không tự động phê duyệt hoặc đóng công việc.',
  ],
  [
    /^A task submission is awaiting project manager review\.?$/i,
    'Kết quả nhiệm vụ đang chờ Chỉ huy trưởng thẩm định.',
  ],
  [
    /^A survey task has been assigned\.?$/i,
    'Nhiệm vụ khảo sát Drone mới đã được phân công.',
  ],
  [
    /^A survey task submission has been received\.?$/i,
    'Đã tiếp nhận kết quả nộp của nhiệm vụ khảo sát.',
  ],
  [
    /^A survey dataset has been assessed\.?$/i,
    'Bộ dữ liệu khảo sát đã được đánh giá.',
  ],
  [
    /^A field task has been assigned\.?$/i,
    'Nhiệm vụ hiện trường đã được phân công cho tổ đội.',
  ],
  [
    /^A field task submission has been received\.?$/i,
    'Đã tiếp nhận bản nộp đo đạc / hiện trường mới.',
  ],
  [
    /^A field observation requires project manager review\.?$/i,
    'Phát sinh lỗi hiện trường đang chờ Chỉ huy trưởng xem xét.',
  ],
  [
    /^A repair work submission is awaiting review\.?$/i,
    'Bản nộp kết quả sửa chữa đang chờ thẩm định.',
  ],
  [
    /^A repair item requires supervisor approval\.?$/i,
    'Hạng mục sửa chữa thông thường đang chờ Kỹ sư giám sát phê duyệt.',
  ],
  [
    /^Supervisor review is required\.?$/i,
    'Hồ sơ đang chờ Kỹ sư giám sát xem xét và xác nhận.',
  ],
  [
    /^Additional evidence or supplement has been requested\.?$/i,
    'Hồ sơ có yêu cầu bổ sung minh chứng.',
  ],
  [
    /^Rework has been requested for a repair item\.?$/i,
    'Hạng mục sửa chữa có yêu cầu thi công khắc phục lại.',
  ],
  [
    /^Weekly pending review summary is ready\.?$/i,
    'Bản tóm tắt các yêu cầu tồn đọng trong tuần đã sẵn sàng.',
  ],
  [
    /^(\d+)\s+review duties pending at recovery\s+[^;]+;\s*latest Monday period\s+.+?\.\s*Digest\s+[0-9a-f-]+\.?$/i,
    'Có $1 yêu cầu thẩm duyệt tồn đọng cần xử lý trong kỳ tóm tắt tuần.',
  ],
]

const eventFallbackMessages: Record<string, string> = {
  'deadline.breached.v1': 'Đã quá hạn xử lý. Thông báo này không tự động phê duyệt hoặc đóng công việc.',
  'field.task.assigned.v1': 'Nhiệm vụ hiện trường đã được phân công cho tổ đội.',
  'field.task.submitted.v1': 'Kết quả nhiệm vụ hiện trường đang chờ Chỉ huy trưởng thẩm định.',
  'field.task.supplement_requested.v1': 'Nhiệm vụ hiện trường có yêu cầu bổ sung minh chứng.',
  'survey.task.assigned.v1': 'Nhiệm vụ khảo sát Drone mới đã được phân công.',
  'survey.task.submitted.v1': 'Đã tiếp nhận kết quả nộp của nhiệm vụ khảo sát.',
  'survey.dataset.assessed.v1': 'Bộ dữ liệu khảo sát đã được đánh giá.',
  'repair.work.assigned.v1': 'Hạng mục sửa chữa đã được phân công cho tổ đội.',
  'repair.work.submitted.v1': 'Kết quả sửa chữa đang chờ thẩm định.',
  'repair.work.rework_requested.v1': 'Hạng mục sửa chữa có yêu cầu thi công khắc phục lại.',
  'repair.work.fast_track_confirmed.v1': 'Hồ sơ sửa chữa nhanh đã được xác nhận.',
  'review.supervisor_required.v1': 'Hồ sơ đang chờ Kỹ sư giám sát xem xét.',
  'review.weekly_pending.v1': 'Bản tóm tắt các yêu cầu tồn đọng trong tuần đã sẵn sàng.',
  'field.observation.review_required.v1': 'Phát sinh lỗi hiện trường đang chờ Chỉ huy trưởng xem xét.',
  'field.observation.pending_pm.v1': 'Phát sinh lỗi hiện trường đang chờ Chỉ huy trưởng xem xét.',
}

export function localizeNotificationMessage(
  rawMessage?: string | null,
  scope?: NotificationIdentity & { sourceKind?: string | null },
): { text: string; isLocalized: boolean } {
  const trimmed = rawMessage?.trim() || ''
  if (!trimmed) {
    const fallback = scope?.eventCode ? eventFallbackMessages[scope.eventCode] : undefined
    return { text: fallback || 'Chưa có nội dung thông báo.', isLocalized: Boolean(fallback) }
  }
  for (const [pattern, vi] of systemMessagePatterns) {
    if (pattern.test(trimmed)) return { text: trimmed.replace(pattern, vi), isLocalized: true }
  }
  // Nếu chuỗi hoàn toàn là câu tiếng Anh chuẩn hệ thống (không dấu tiếng Việt) và khớp eventCode đã biết
  if (
    scope?.eventCode &&
    eventFallbackMessages[scope.eventCode] &&
    /^[A-Za-z0-9\s.,:;'"()/-]+$/.test(trimmed) &&
    /(deadline|submission|awaiting|review|supervisor|notification|project manager)/i.test(trimmed)
  ) {
    return { text: eventFallbackMessages[scope.eventCode], isLocalized: true }
  }
  return { text: trimmed, isLocalized: false }
}
const sourceLabels: Record<string, string> = {
  SurveyTask: 'Nhiệm vụ khảo sát',
  FieldTask: 'Nhiệm vụ hiện trường',
  FieldInspectionTask: 'Nhiệm vụ hiện trường',
  FieldObservation: 'Lỗi phát sinh hiện trường',
  FieldRepairPoint: 'Điểm sửa nhanh hiện trường',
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
  if (scope?.sourceKind === 'FieldRepairPoint' && scope.sourceId && scope.projectId &&
    (basePath === '/pm' || basePath === '/sup' && scope.eventCode === 'field.point.confirmed.v1')) {
    return basePath + '/fast-track?' + new URLSearchParams({ projectId: scope.projectId, pointId: scope.sourceId })
  }
  if (basePath === '/pm' && scope?.sourceKind === 'FieldObservation' && scope.sourceId) {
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
