import { isAxiosError } from 'axios'


function parseStrictVnInstant(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value.trim())
  if (!m) return NaN
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), h = Number(m[4]), mi = Number(m[5]), s = m[6] ? Number(m[6]) : 0, ms = m[7] ? Number(m[7].padEnd(3, '0')) : 0
  if (y < 1 || y > 9999 || mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59) return NaN
  const maxD = mo === 2 ? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28) : [4, 6, 9, 11].includes(mo) ? 30 : 31
  if (d < 1 || d > maxD || (y === 1 && mo === 1 && d === 1)) return NaN
  const tz = m[8]
  const offset = !tz ? 7 * 3600000 : tz === 'Z' ? 0 : (tz[0] === '+' ? 1 : -1) * (Number(tz.slice(1, 3)) * 3600000 + Number(tz.slice(4, 6)) * 60000)
  return Date.UTC(y, mo - 1, d, h, mi, s, ms) - offset
}

export const surveyTimeAtVietnam = (value: string) => {
  const v = value.trim()
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(v) ? v : v + '+07:00'
}
export const surveyTimeInput = (value: string) => {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms + 7 * 3600000).toISOString().slice(0, 16) : ''
}

export function warrantyScheduleContains(start: string, end: string, at: string, durationMs: number) {
  const time = parseStrictVnInstant(at)
  const startMs = parseStrictVnInstant(start + 'T00:00:00+07:00')
  const endMs = parseStrictVnInstant(end + 'T00:00:00+07:00')
  if (!Number.isFinite(time) || !Number.isFinite(startMs) || !Number.isFinite(endMs)) return false
  const limit = endMs + 86400000
  return time >= startMs && (durationMs > 0 ? time + durationMs <= limit : time < limit)
}

const scheduleErrors: Record<string, string> = {
  project_dates_invalid: 'Ngày kết thúc dự án phải từ ngày bắt đầu trở đi.',
  warranty_dates_invalid: 'Kiểm tra ngày bắt đầu, ngày bàn giao và ngày hết bảo hành.',
  survey_time_range_invalid: 'Kiểm tra thời điểm bắt đầu và kết thúc khảo sát.',
  due_at_must_be_future: 'Hạn hoàn thành phải lớn hơn thời điểm hiện tại (UTC+07:00).',
  survey_supplement_due_at_required: 'Nhập hạn hoàn thành mới trong cửa sổ khảo sát được phép.',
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
