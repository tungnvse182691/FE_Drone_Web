import { parseFieldDueAt } from './fieldDueAt'

export const OPEN_TASK_STATUSES = new Set([
  'NewAssigned',
  'Accepted',
  'InProgress',
  'SupplementRequired',
])

export const CLOSED_TASK_STATUSES = new Set([
  'Completed',
  'Cancelled',
  'Rejected',
  'Submitted',
])

export type TaskDeadlineState =
  | 'NO_DUE'
  | 'ON_TRACK'
  | 'DUE_NOW'
  | 'OVERDUE'
  | 'SUBMITTED_LATE'
  | 'CLOSED'

export interface TaskDeadlineInput {
  status?: string | null
  dueAt?: string | null
  assignedAt?: string | null
  submittedAt?: string | null
  /** Fast Track execution authorization expiry — strictly separate from task dueAt. */
  executionExpiresAt?: string | null
  nowMs?: number
}

export interface TaskDeadlineEvaluation {
  state: TaskDeadlineState
  isOpen: boolean
  isOverdue: boolean
  isDueNow: boolean
  isSubmittedLate: boolean
  overdueMs: number
  overdueDurationLabel: string | null
  assignedAfterDue: boolean
  /** Separate from task dueAt: true only when Fast Track execution authorization window has expired. */
  executionWindowExpired: boolean
}

function normalizeStatus(status?: string | null): string {
  const raw = String(status || '').trim()
  if (!raw) return 'Unknown'
  const compact = raw.replace(/_/g, '').toLowerCase()
  for (const s of OPEN_TASK_STATUSES) {
    if (s.toLowerCase() === compact) return s
  }
  for (const s of CLOSED_TASK_STATUSES) {
    if (s.toLowerCase() === compact) return s
  }
  return raw
}

export function formatOverdueDuration(overdueMs: number): string {
  if (!Number.isFinite(overdueMs) || overdueMs <= 0) return ''
  const totalMinutes = Math.floor(overdueMs / 60_000)
  if (totalMinutes < 1) return 'Quá hạn < 1 phút'
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) {
    return hours > 0 ? `Quá hạn ${days} ngày ${hours} giờ` : `Quá hạn ${days} ngày`
  }
  if (hours > 0) {
    return minutes > 0 ? `Quá hạn ${hours} giờ ${minutes} phút` : `Quá hạn ${hours} giờ`
  }
  return `Quá hạn ${minutes} phút`
}

export function evaluateTaskDeadline(input: TaskDeadlineInput): TaskDeadlineEvaluation {
  const nowMs = input.nowMs ?? Date.now()
  const normalized = normalizeStatus(input.status)
  const isOpen = OPEN_TASK_STATUSES.has(normalized)

  const dueMs = input.dueAt ? Date.parse(input.dueAt) : NaN
  const hasDue = Number.isFinite(dueMs)
  const assignedMs = input.assignedAt ? Date.parse(input.assignedAt) : NaN
  const assignedAfterDue = hasDue && Number.isFinite(assignedMs) && dueMs <= assignedMs

  const execExpMs = input.executionExpiresAt ? Date.parse(input.executionExpiresAt) : NaN
  const executionWindowExpired = Number.isFinite(execExpMs) && nowMs > execExpMs

  if (!hasDue) {
    return {
      state: isOpen ? 'NO_DUE' : 'CLOSED',
      isOpen,
      isOverdue: false,
      isDueNow: false,
      isSubmittedLate: false,
      overdueMs: 0,
      overdueDurationLabel: null,
      assignedAfterDue: false,
      executionWindowExpired,
    }
  }

  if (normalized === 'Submitted') {
    const submittedMs = input.submittedAt ? Date.parse(input.submittedAt) : NaN
    const isSubmittedLate = Number.isFinite(submittedMs) && submittedMs > dueMs
    return {
      state: isSubmittedLate ? 'SUBMITTED_LATE' : 'CLOSED',
      isOpen: false,
      isOverdue: false,
      isDueNow: false,
      isSubmittedLate,
      overdueMs: isSubmittedLate ? submittedMs - dueMs : 0,
      overdueDurationLabel: isSubmittedLate ? formatOverdueDuration(submittedMs - dueMs) : null,
      assignedAfterDue,
      executionWindowExpired,
    }
  }

  if (!isOpen) {
    return {
      state: 'CLOSED',
      isOpen: false,
      isOverdue: false,
      isDueNow: false,
      isSubmittedLate: false,
      overdueMs: 0,
      overdueDurationLabel: null,
      assignedAfterDue,
      executionWindowExpired,
    }
  }

  const diffMs = nowMs - dueMs
  if (diffMs > 0) {
    return {
      state: 'OVERDUE',
      isOpen: true,
      isOverdue: true,
      isDueNow: false,
      isSubmittedLate: false,
      overdueMs: diffMs,
      overdueDurationLabel: formatOverdueDuration(diffMs),
      assignedAfterDue,
      executionWindowExpired,
    }
  }

  if (diffMs === 0) {
    return {
      state: 'DUE_NOW',
      isOpen: true,
      isOverdue: false,
      isDueNow: true,
      isSubmittedLate: false,
      overdueMs: 0,
      overdueDurationLabel: null,
      assignedAfterDue,
      executionWindowExpired,
    }
  }

  return {
    state: 'ON_TRACK',
    isOpen: true,
    isOverdue: false,
    isDueNow: false,
    isSubmittedLate: false,
    overdueMs: 0,
    overdueDurationLabel: null,
    assignedAfterDue,
    executionWindowExpired,
  }
}

export function validateFutureDueAt(value: string, nowMs = Date.now()): string {
  if (!value) return 'Vui lòng chọn hạn xử lý.'
  const parsed = parseFieldDueAt(value)
  if (!Number.isFinite(parsed)) return 'Hạn xử lý không hợp lệ.'
  if (parsed <= nowMs) return 'Hạn hoàn thành phải lớn hơn thời điểm hiện tại (UTC+07:00).'
  return ''
}
