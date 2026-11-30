import { isAxiosError } from 'axios'


export const surveyTimeAtVietnam = (value: string) => value + '+07:00'
export const surveyTimeInput = (value: string) => new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16)

export function warrantyScheduleContains(start: string, end: string, at: string, durationMs: number) {
  const time = Date.parse(at)
  const limit = Date.parse(end + 'T00:00:00+07:00') + 86400000
  return time >= Date.parse(start + 'T00:00:00+07:00') && (durationMs > 0 ? time + durationMs <= limit : time < limit)
}

// A published runtime schema establishes the request shape only. The API still decides eligibility.
export async function readWarrantyScheduleSupport(signal?: AbortSignal, operation: 'schedule' | 'postponeOccurrence' = 'schedule'): Promise<boolean> {
  try {
    const swagger = import.meta.env.MODE === 'ubuntu'
      ? 'https://roadguardsystem.tail79aea8.ts.net/swagger/v1/swagger.json'
      : '/api/swagger/v1/swagger.json'
    const response = await fetch(swagger, {
      signal, cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' },
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return false
    const spec = await response.json()
    if (typeof spec?.openapi !== 'string') return false
    const properties = (path: string) => {
      const schema = spec.paths?.[path]?.post?.requestBody?.content?.['application/json']?.schema
      const prefix = '#/components/schemas/'
      return typeof schema?.$ref === 'string' && schema.$ref.startsWith(prefix)
        ? spec.components?.schemas?.[schema.$ref.slice(prefix.length)]?.properties : schema?.properties
    }
    const plan = properties('/api/v1/projects/{projectId}/survey-plans')
    const task = properties('/api/v1/projects/{projectId}/survey-tasks')
    const move = properties('/api/v1/survey-plans/{planId}/postpone')
    if (operation === 'postponeOccurrence') {
      const occurrenceMove = properties('/api/v1/survey-plans/{planId}/occurrences/{occurrenceId}/postpone')
      return !!(occurrenceMove?.plannedAt && occurrenceMove?.reason &&
        spec.components?.schemas?.SurveyPlanOccurrenceDto?.properties?.version)
    }
    return !!(plan?.warrantyId && plan?.recurrence && task?.planId && task?.occurrenceId && move?.plannedAt)
  } catch (error) {
    if (signal?.aborted) throw error
    return false
  }
}

export const surveyScheduleUnavailable = 'Chưa xác minh được contract lập lịch bảo hành của Backend đang kết nối. Cần bản OpenAPI của runtime có các trường tạo chu kỳ, giao và dời lượt. Yêu cầu mới chưa được gửi.'

const scheduleErrors: Record<string, string> = {
  project_dates_invalid: 'Ngày kết thúc dự án phải từ ngày bắt đầu trở đi.',
  warranty_dates_invalid: 'Kiểm tra ngày bắt đầu, ngày bàn giao và ngày hết bảo hành.',
  survey_time_range_invalid: 'Kiểm tra thời điểm bắt đầu và kết thúc khảo sát.',
  survey_outside_warranty: 'Mốc hoặc lượt khảo sát nằm ngoài thời hạn bảo hành.',
  survey_warranty_required: 'Tuyến cần hồ sơ bảo hành áp dụng được.',
  survey_warranty_selection_required: 'Chọn hồ sơ bảo hành có hiệu lực cho phạm vi đã chọn.',
  survey_recurrence_invalid: 'Kiểm tra chu kỳ, kế hoạch và hồ sơ bảo hành.',
  survey_recurrence_empty: 'Chu kỳ không có lượt hợp lệ trong thời hạn bảo hành.',
  survey_schedule_conflict: 'Trùng lịch hoặc còn kế hoạch hoạt động trên cùng tuyến và loại khảo sát.',
  survey_occurrence_materialized: 'Lượt đã có kế hoạch riêng. Đọc lại lịch và xác nhận dời kế hoạch của lượt.',
  survey_scope_incompatible: 'Phạm vi của lượt này chưa hỗ trợ dời lịch.',
  survey_task_plan_mismatch: 'Phạm vi hoặc loại nhiệm vụ không khớp kế hoạch.',
  survey_plan_state_conflict: 'Trạng thái của kế hoạch chưa cho phép giao nhiệm vụ.',
  survey_source_scope_invalid: 'Phạm vi khảo sát đã thay đổi. Hãy kiểm tra lại kế hoạch.',
  identity_user_not_found: 'Người điều khiển đã chọn không còn khả dụng.',
  survey_validation_failed: 'Thông tin lịch khảo sát chưa hợp lệ.',
  validation_error: 'Kiểm tra lại thông tin lịch khảo sát.',
  access_forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  precondition_failed: 'Phiên bản lịch đã thay đổi. Hãy đọc lại lịch.',
  concurrency_conflict: 'Lịch đã thay đổi. Hãy đọc lại và xác nhận thời gian mới.',
  duplicate_request: 'Yêu cầu đang chờ đối chiếu với nội dung đã gửi.',
  precondition_required: 'Thiếu phiên bản hoặc mã đối soát lệnh. Hãy đọc lại lịch.',
}

const scheduleFields: Record<string, string> = {
  plannedAt: 'plannedAt', plannedStartAt: 'plannedAt', plannedEndAt: 'plannedAt', newPlannedStartAt: 'plannedAt',
  dueAt: 'dueAt', warrantyId: 'warrantyId',
  recurrence: 'recurrence', 'recurrence.frequency': 'recurrence', 'recurrence.untilWarrantyEnd': 'recurrence',
  occurrenceId: 'occurrenceId', planId: 'occurrenceId', operatorId: 'operatorId',
  reason: 'reason',
}

export function surveyScheduleIssue(error: unknown) {
  const data = isAxiosError(error) ? error.response?.data
    : typeof error === 'object' && error !== null && 'code' in error ? { code: error.code } : undefined
  if (!data) return null
  const hint = typeof data.code === 'string' && Object.prototype.hasOwnProperty.call(scheduleErrors, data.code) ? scheduleErrors[data.code] : ''
  const field = typeof data.field === 'string' && Object.prototype.hasOwnProperty.call(scheduleFields, data.field) ? scheduleFields[data.field] : undefined
  if (!hint && !field) return null
  const message = [hint || 'Kiểm tra thông tin lịch khảo sát đã nhập.', data.warrantyStartDate && data.warrantyEndDate
    && 'Bảo hành ' + data.warrantyStartDate + ' đến ' + data.warrantyEndDate].filter(Boolean).join(' · ')
  return { field, hint, message }
}
