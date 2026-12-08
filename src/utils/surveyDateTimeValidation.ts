/**
 * Strict Vietnam timezone (Asia/Ho_Chi_Minh, fixed UTC+07:00) DateTime & cross-field
 * validation engine for the RoadGuard Drone Survey module.
 *
 * Design principles:
 * - NEVER rely on JS `new Date(...)` or `Date.parse(...)` rollover (e.g. 2025-02-29 -> 2025-03-01).
 * - Always compute UTC instants deterministically using UTC arithmetic, independent of browser TZ.
 * - Strictly separate:
 *     - INPUT_INTEGRITY (calendar validity, format, no rollover, dueAt < plannedAt, GUID format)
 *     - CONTRACT_VERIFIED (dueAt > now, Vietnam warranty window boundaries, DTO length limits)
 *     - BUSINESS_RULE_UNVERIFIED (past plannedAt advisory warning, dueAt === plannedAt allowed for BE)
 * - NEVER block pending journal replay (`isReplay: true`) due to elapsed clock time.
 */

const VN_OFFSET_MS = 7 * 3600_000
const DAY_MS = 86_400_000
const DEFAULT_FLIGHT_DURATION_MS = 3_600_000

const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface ParsedVietnamDateTime {
  ok: true
  instantMs: number
  isoUtc: string
  isoVietnam: string
  parts: {
    year: number
    month: number
    day: number
    hour: number
    minute: number
    second: number
  }
}

export interface InvalidVietnamDateTime {
  ok: false
  error: string
}

export type VietnamDateTimeResult = ParsedVietnamDateTime | InvalidVietnamDateTime

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    default:
      return 31
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatViDate(dateStr?: string): string {
  if (!dateStr || !DATE_ONLY_RE.test(dateStr)) return dateStr || ''
  return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}/${dateStr.slice(0, 4)}`
}

export function isValidCalendarDate(dateStr: string): boolean {
  const m = DATE_ONLY_RE.exec(dateStr.trim())
  if (!m) return false
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (year < 1 || year > 9999 || month < 1 || month > 12) return false
  if (year === 1 && month === 1 && day === 1) return false
  return day >= 1 && day <= daysInMonth(year, month)
}

/**
 * Strictly parses a datetime-local string (interpreted as Asia/Ho_Chi_Minh UTC+07:00)
 * or an ISO-8601 datetime string with explicit offset.
 */
export function parseVietnamDateTime(raw: string): VietnamDateTimeResult {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) {
    return { ok: false, error: 'Vui lòng nhập ngày giờ hợp lệ (UTC+07:00).' }
  }
  const m = DATETIME_RE.exec(value)
  if (!m) {
    return { ok: false, error: 'Định dạng ngày giờ không hợp lệ. Vui lòng chọn đầy đủ ngày, tháng, năm (4 chữ số) và giờ, phút.' }
  }

  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const hour = Number(m[4])
  const minute = Number(m[5])
  const second = m[6] ? Number(m[6]) : 0
  const ms = m[7] ? Number(m[7].padEnd(3, '0')) : 0
  const tz = m[8]

  if (year < 1 || year > 9999 || (year === 1 && month === 1 && day === 1)) {
    return { ok: false, error: 'Năm không hợp lệ. Vui lòng nhập năm gồm 4 chữ số hợp lệ.' }
  }
  if (month < 1 || month > 12) {
    return { ok: false, error: `Tháng ${pad2(month)} không hợp lệ (chỉ từ 01 đến 12).` }
  }
  const maxDay = daysInMonth(year, month)
  if (day < 1 || day > maxDay) {
    if (month === 2 && day === 29) {
      return { ok: false, error: `Ngày 29/02/${year} không tồn tại vì năm ${year} không phải năm nhuận.` }
    }
    return { ok: false, error: `Ngày ${pad2(day)}/${pad2(month)}/${year} không tồn tại (tháng ${pad2(month)} chỉ có ${maxDay} ngày).` }
  }
  if (hour < 0 || hour > 23) {
    return { ok: false, error: `Giờ ${pad2(hour)} không hợp lệ (chỉ từ 00 đến 23).` }
  }
  if (minute < 0 || minute > 59) {
    return { ok: false, error: `Phút ${pad2(minute)} không hợp lệ (chỉ từ 00 đến 59).` }
  }
  if (second < 0 || second > 59) {
    return { ok: false, error: `Giây ${pad2(second)} không hợp lệ (chỉ từ 00 đến 59).` }
  }

  let offsetMs = VN_OFFSET_MS
  if (tz) {
    if (tz === 'Z') {
      offsetMs = 0
    } else {
      const sign = tz[0] === '+' ? 1 : -1
      const oh = Number(tz.slice(1, 3))
      const om = Number(tz.slice(4, 6))
      if (oh > 14 || om > 59) {
        return { ok: false, error: 'Múi giờ không hợp lệ.' }
      }
      offsetMs = sign * (oh * 3600_000 + om * 60_000)
    }
  }

  const instantMs = Date.UTC(year, month - 1, day, hour, minute, second, ms) - offsetMs
  if (!Number.isFinite(instantMs)) {
    return { ok: false, error: 'Ngày giờ không hợp lệ.' }
  }

  const isoUtc = new Date(instantMs).toISOString()
  const isoVietnam = new Date(instantMs + VN_OFFSET_MS).toISOString().replace(/Z$/, '+07:00')
  return {
    ok: true,
    instantMs,
    isoUtc,
    isoVietnam,
    parts: { year, month, day, hour, minute, second },
  }
}

/**
 * Converts a verified Vietnam datetime-local string to UTC ISO-8601 string for API payloads.
 * Throws a clear Vietnamese Error if the calendar date/time is invalid.
 */
export function toSurveyUtcIso(raw: string): string {
  const parsed = parseVietnamDateTime(raw)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.isoUtc
}

/**
 * Checks whether an instant (plus optional duration) fits inside a Vietnam calendar warranty window
 * [startDate 00:00:00+07:00, endDate 24:00:00+07:00].
 */
export function isWithinVietnamWarrantyWindow(
  instantMs: number,
  warrantyStart?: string,
  warrantyEnd?: string,
  durationMs = 0,
): { valid: boolean; reason?: 'before_start' | 'after_end' } {
  if (!warrantyStart || !warrantyEnd || !isValidCalendarDate(warrantyStart) || !isValidCalendarDate(warrantyEnd)) {
    return { valid: true }
  }
  const startParsed = parseVietnamDateTime(`${warrantyStart}T00:00:00`)
  const endParsed = parseVietnamDateTime(`${warrantyEnd}T00:00:00`)
  if (!startParsed.ok || !endParsed.ok) return { valid: true }

  const windowStartMs = startParsed.instantMs
  const windowEndExclusiveMs = endParsed.instantMs + DAY_MS

  if (instantMs < windowStartMs) {
    return { valid: false, reason: 'before_start' }
  }
  if (durationMs > 0 ? instantMs + durationMs > windowEndExclusiveMs : instantMs >= windowEndExclusiveMs) {
    return { valid: false, reason: 'after_end' }
  }
  return { valid: true }
}

export interface PlannedAtValidationOptions {
  required?: boolean
  warrantyStart?: string
  warrantyEnd?: string
  durationMs?: number
  nowMs?: number
  /** True when replaying an existing pending journal command — never block due to elapsed time. */
  isReplay?: boolean
  label?: string
}

export function validateSurveyPlannedAt(
  value: string,
  options: PlannedAtValidationOptions = {},
): { error: string; warning: string; instantMs?: number } {
  const {
    required = true,
    warrantyStart,
    warrantyEnd,
    durationMs = DEFAULT_FLIGHT_DURATION_MS,
    nowMs = Date.now(),
    isReplay = false,
    label = 'Lịch bay dự kiến',
  } = options

  if (!value || !value.trim()) {
    return {
      error: required ? `Vui lòng nhập ${label.toLowerCase()} (UTC+07:00).` : '',
      warning: '',
    }
  }

  const parsed = parseVietnamDateTime(value)
  if (!parsed.ok) {
    return { error: parsed.error, warning: '' }
  }

  if (isReplay) {
    return { error: '', warning: '', instantMs: parsed.instantMs }
  }

  // LOGICAL_VALIDATION (+ BE_VALIDATION_GAP if BE does not enforce plannedAt > now):
  // New survey plans and rescheduled flights cannot be scheduled in the past or at the current instant.
  if (parsed.instantMs <= nowMs) {
    return {
      error: `${label} phải lớn hơn thời điểm hiện tại (UTC+07:00).`,
      warning: '',
      instantMs: parsed.instantMs,
    }
  }

  const wCheck = isWithinVietnamWarrantyWindow(parsed.instantMs, warrantyStart, warrantyEnd, durationMs)
  if (!wCheck.valid) {
    const rangeLabel = `${formatViDate(warrantyStart)} – ${formatViDate(warrantyEnd)}`
    return {
      error: durationMs > 0
        ? `Toàn bộ lượt bay (${Math.round(durationMs / 60_000)} phút) phải nằm trong thời hạn bảo hành (${rangeLabel}).`
        : `${label} phải nằm trong thời hạn bảo hành (${rangeLabel}).`,
      warning: '',
      instantMs: parsed.instantMs,
    }
  }

  return { error: '', warning: '', instantMs: parsed.instantMs }
}

export interface DueAtValidationOptions {
  required?: boolean
  plannedAt?: string
  warrantyStart?: string
  warrantyEnd?: string
  nowMs?: number
  /** True when replaying an existing pending journal command — never block due to elapsed time. */
  isReplay?: boolean
  label?: string
}

export function validateSurveyDueAt(
  value: string,
  options: DueAtValidationOptions = {},
): { error: string; instantMs?: number } {
  const {
    required = false,
    plannedAt,
    warrantyStart,
    warrantyEnd,
    nowMs = Date.now(),
    isReplay = false,
    label = 'Hạn hoàn thành nhiệm vụ',
  } = options

  if (!value || !value.trim()) {
    return {
      error: required ? `Vui lòng chọn ${label.toLowerCase()} (UTC+07:00).` : '',
    }
  }

  const parsed = parseVietnamDateTime(value)
  if (!parsed.ok) {
    return { error: parsed.error }
  }

  if (isReplay) {
    return { error: '', instantMs: parsed.instantMs }
  }

  // CONTRACT_VERIFIED: BE rejects dueAt <= now with 422 due_at_must_be_future
  if (parsed.instantMs <= nowMs) {
    return {
      error: `${label} phải lớn hơn thời điểm hiện tại (UTC+07:00).`,
      instantMs: parsed.instantMs,
    }
  }

  // LOGICAL_VALIDATION: deadline must be strictly after planned flight start
  // (a drone mission cannot be completed at the exact instant it starts; no arbitrary minimum duration is invented).
  if (plannedAt && plannedAt.trim()) {
    const planned = parseVietnamDateTime(plannedAt)
    if (planned.ok && parsed.instantMs <= planned.instantMs) {
      return {
        error: `${label} phải lớn hơn thời gian dự kiến bay (UTC+07:00).`,
        instantMs: parsed.instantMs,
      }
    }
  }

  // CONTRACT_VERIFIED: dueAt must lie inside warranty window in Vietnam calendar days
  const wCheck = isWithinVietnamWarrantyWindow(parsed.instantMs, warrantyStart, warrantyEnd, 0)
  if (!wCheck.valid) {
    const rangeLabel = `${formatViDate(warrantyStart)} – ${formatViDate(warrantyEnd)}`
    return {
      error: `${label} phải nằm trong thời hạn bảo hành (${rangeLabel}).`,
      instantMs: parsed.instantMs,
    }
  }

  return { error: '', instantMs: parsed.instantMs }
}

export function validateSurveyReason(
  value: string,
  options: { required?: boolean; maxLength?: number; label?: string } = {},
): string {
  const { required = true, maxLength = 2000, label = 'Lý do' } = options
  const trimmed = value.trim()
  if (required && !trimmed) {
    return `Vui lòng nhập ${label.toLowerCase()}.`
  }
  if (value.length > maxLength) {
    return `${label} tối đa ${maxLength.toLocaleString('vi-VN')} ký tự.`
  }
  return ''
}

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value.trim())
}
