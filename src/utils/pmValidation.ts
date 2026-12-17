import { fieldTimeInput, parseFieldDueAt } from './fieldDueAt'

export const PM_SEARCH_MAX_LENGTH = 255

type Validated<T> = { value: T; error?: never } | { value?: never; error: string }

export function normalizePmSearch(raw: string): { value?: string; error?: string } {
  const value = raw.trim()
  if (value.length > PM_SEARCH_MAX_LENGTH) return { error: 'Tối đa 255 ký tự.' }
  return value ? { value } : {}
}

/** Pass the limit for the operation. B counts the extension reason before trimming. */
export function validatePmText(raw: string, limit: number, countRaw = limit === 500): string | undefined {
  const text = raw.trim()
  if (!text) return 'Vui lòng nhập nội dung, không chỉ dùng khoảng trắng.'
  if ((countRaw ? raw : text).length > limit) return `Tối đa ${limit.toLocaleString('vi-VN')} ký tự.`
}

type PmPolicyDecimal = 'crackOpening' | 'potholeVolume'
type PmNumericThreshold = 'potholeDimension' | 'segmentWidth' | 'segmentEnd'
export type PmThresholdKind = PmPolicyDecimal | PmNumericThreshold

/** Exact policy decimals stay strings. The segment maximum comes from the current survey or alignment. */
export function parsePmThreshold(raw: string, kind: PmPolicyDecimal): Validated<string>
export function parsePmThreshold(raw: string, kind: PmNumericThreshold, max?: number): Validated<number>
export function parsePmThreshold(raw: string, kind: PmThresholdKind, max?: number): Validated<number | string>
export function parsePmThreshold(raw: string, kind: PmThresholdKind, max?: number): Validated<number | string> {
  const text = raw.trim().replace(',', '.')
  const parts = /^(\d+)(?:\.(\d+))?$/.exec(text)
  if (!parts || !/[1-9]/.test(text)) return { error: 'Nhập một số lớn hơn 0.' }

  const whole = parts[1].replace(/^0+(?=\d)/, '')
  const fraction = parts[2] ?? ''
  if (kind === 'crackOpening' || kind === 'potholeVolume') {
    const volume = kind === 'potholeVolume'
    if ((whole === '0' ? 0 : whole.length) + fraction.length > 28 || fraction.length > (volume ? 9 : 28)) {
      return { error: volume
        ? 'Tối đa 28 chữ số và 9 chữ số sau dấu phẩy.'
        : 'Tối đa 28 chữ số.' }
    }
    return { value: fraction ? `${whole}.${fraction}` : whole }
  }

  const value = Number(text)
  if (kind === 'segmentWidth') {
    if (fraction.length > 2) return { error: 'Nhập bề rộng theo bước 0,01 m.' }
    const centimeters = Number(whole + fraction.padEnd(2, '0'))
    if (!Number.isSafeInteger(centimeters) || value.toFixed(2) !== `${whole}.${fraction.padEnd(2, '0')}`) {
      return { error: 'Số quá lớn để giữ đúng độ chính xác. Hãy kiểm tra đơn vị.' }
    }
  } else if (fraction || !Number.isSafeInteger(value) || (kind === 'potholeDimension' && value > 2147483647)) {
    return { error: 'Nhập số nguyên dương trong phạm vi cho phép.' }
  }
  if (max !== undefined && value > max) {
    return { error: kind === 'segmentWidth'
      ? 'Bề rộng đoạn vượt bề rộng khảo sát của tuyến.'
      : 'Mốc cuối đoạn vượt chiều dài tuyến.' }
  }
  return { value }
}

export function validatePmDeadline(raw: string, now = Date.now()): string | undefined {
  const text = raw.trim()
  if (!text) return 'Vui lòng chọn hạn xử lý.'
  const instant = parseFieldDueAt(text)
  if (!Number.isFinite(instant)) return 'Hạn xử lý không hợp lệ.'
  if (instant <= now) return 'Chọn hạn sau thời điểm hiện tại.'
}

export function pmDeadlineDefaults(now = Date.now()): { min: string; value: string } {
  const localDay = fieldTimeInput(new Date(now).toISOString()).slice(0, 10)
  const proposed = Date.parse(`${localDay}T17:00:00+07:00`) + 2 * 86_400_000
  return {
    min: fieldTimeInput(new Date(now + 60_000).toISOString()),
    value: fieldTimeInput(new Date(proposed).toISOString()),
  }
}

export function validatePmDateRange(from: string, to: string): { field: 'from' | 'to'; error: string } | undefined {
  let field: 'from' | 'to'
  for (field of ['from', 'to'] as const) {
    const date = (field === 'from' ? from : to).trim()
    if (!date) return { field, error: field === 'from' ? 'Vui lòng chọn ngày bắt đầu.' : 'Vui lòng chọn ngày kết thúc.' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parseFieldDueAt(`${date}T00:00`))) {
      return { field, error: 'Ngày không hợp lệ.' }
    }
  }
  if (from.trim() >= to.trim()) return { field: 'to', error: 'Ngày kết thúc phải sau ngày bắt đầu.' }
}

/** Local preview guard from B. Import limits are checked separately by the server. */
export function validatePmGeoJsonPreviewSize(raw: string): string | undefined {
  if (new Blob([raw]).size > 16 * 1024 * 1024) {
    return 'Bản xem trước hỗ trợ tối đa 16 MiB. Hãy chỉ giữ dữ liệu tim tuyến.'
  }
}
