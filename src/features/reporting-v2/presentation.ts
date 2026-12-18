import type { Metric } from '../../api/services/projectReportingService'

const officeClock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function officeDateTime(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN
  if (!Number.isFinite(timestamp)) return '—'
  const parts = Object.fromEntries(officeClock.formatToParts(timestamp).map(({ type, value }) => [type, value]))
  return parts.hour + ':' + parts.minute + ' ' + parts.day + '/' + parts.month + '/' + parts.year
}

export function acceptanceProgress(metric?: Metric) {
  if (!metric || metric.availability === 'UNAVAILABLE' || metric.value == null ||
      !Number.isFinite(metric.value) || metric.value < 0 || metric.value > 100) return null

  const { numerator, denominator } = metric
  const hasCounts = numerator != null && denominator != null &&
    Number.isSafeInteger(numerator) && Number.isSafeInteger(denominator) &&
    numerator >= 0 && denominator > 0 && numerator <= denominator
  return {
    percent: metric.value,
    accepted: hasCounts ? numerator : null,
    total: hasCounts ? denominator : null,
    remaining: hasCounts ? denominator - numerator : null,
  }
}
