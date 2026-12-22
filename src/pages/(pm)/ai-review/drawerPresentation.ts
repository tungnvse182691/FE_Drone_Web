const defectTypes = new Map([
  ['alligator crack', 'Nứt da cá'],
  ['longitudinal crack', 'Nứt dọc'],
  ['oblique crack', 'Nứt xiên'],
  ['pothole', 'Ổ gà'],
  ['repair patch', 'Dấu đã vá'],
  ['transverse crack', 'Nứt ngang'],
])

export function drawerReportPhone({ reporterPhoneNumber, reporterPhoneNumberConfirmed }: {
  reporterPhoneNumber?: string | null; reporterPhoneNumberConfirmed?: boolean | null
}) {
  const phone = reporterPhoneNumber?.trim()
  if (!phone) return null
  if (reporterPhoneNumberConfirmed === true) return `${phone} · Đã xác minh`
  if (reporterPhoneNumberConfirmed === false) return `${phone} · Chưa xác minh`
  return phone
}

export const drawerName = (name?: string | null) => name?.trim() || 'Chưa có thông tin tên'

export function formatCaseDate(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return null
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

const gpsSources = new Map([
  ['CAPTURE', 'Thiết bị ghi khi chụp'],
  ['EXIF', 'Thông tin kèm ảnh'],
  ['MANUAL', 'Nhập thủ công'],
])

export const drawerGpsSource = (value?: string | null) => gpsSources.get(value ?? '')

export function drawerDefectType(name?: string, code?: string, fallback?: string) {
  const label = defectTypes.get(name?.trim().toLowerCase() ?? '') ??
    defectTypes.get(code?.toLowerCase().replace(/_/g, ' ') ?? '')
  return label ?? fallback ?? drawerName(name)
}

export function drawerReportLabel(reports: readonly { reportId: string }[], reportId: string) {
  const index = reports.findIndex(report => report.reportId === reportId)
  return index >= 0 ? `Phản ánh ${index + 1}` : 'Phản ánh'
}

const statuses = new Map([
  ['OPEN', 'Đang mở'], ['VERIFIED', 'Đã xác minh'], ['RESOLVED', 'Đã xử lý'], ['REJECTED', 'Đã từ chối'],
  ['LINKED', 'Đã liên kết'], ['UNASSIGNED', 'Chưa phân công'], ['AWAITING_EVIDENCE', 'Chờ bổ sung bằng chứng'],
  ['CONCLUDED', 'Đã kết luận'], ['ACTIVE', 'Đang hoạt động'], ['CLOSED', 'Đã đóng'],
  ['LOW', 'Thấp'], ['MEDIUM', 'Trung bình'], ['HIGH', 'Cao'], ['CRITICAL', 'Nghiêm trọng'],
  ['EXISTING_EVIDENCE', 'Bằng chứng hiện trường'], ['FIELD', 'Đo đạc thực địa'], ['DRONE', 'Khảo sát bằng thiết bị bay'],
])

export const drawerStatus = (value?: string | null) => statuses.get(value?.toUpperCase() ?? '') ?? 'Chưa xác định'
export const drawerGoldButton = 'bg-brand-gold text-brand-dark border-brand-gold enabled:hover:bg-brand-gold/85 focus-visible:ring-2 focus-visible:ring-brand-goldMuted focus-visible:ring-offset-2 disabled:opacity-50'

/**
 * Định dạng lý trình Km / chiều dài đoạn lý trình: cắt lấy đúng 2 chữ số sau dấu thập phân, KHÔNG làm tròn.
 * Ví dụ: 1.27999 -> "1.27", 0.001 -> "0.00", 1.2 -> "1.20".
 * Dữ liệu gốc, payload API và phép tính giữ nguyên độ chính xác.
 */
export function formatKmTrunc2(value?: number | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  if (Object.is(value, -0) || value === 0) return '0.00'
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  if (abs < 0.01) return '0.00'
  const raw = abs.toString()
  if (raw.includes('e') || raw.includes('E')) {
    const fixed = abs.toFixed(6)
    const [intPart, fracPart = ''] = fixed.split('.')
    return `${sign}${intPart}.${fracPart.slice(0, 2).padEnd(2, '0')}`
  }
  const [intPart, fracPart = ''] = raw.split('.')
  return `${sign}${intPart}.${fracPart.slice(0, 2).padEnd(2, '0')}`
}

/** Lý trình hồ sơ: ẩn khi BE chưa trả dữ liệu (InternalCaseDto không có lý trình) thay vì lặp placeholder trên mọi modal. */
export function caseStationingLabel(value?: string | null): string {
  const text = value?.trim() || ''
  return !text || text === 'Chưa có dữ liệu lý trình' ? '' : text
}

const routingMissingReasonLabels: Record<string, string> = {
  MISSING_GPS: 'Ảnh chưa có tọa độ GPS',
  NO_GPS: 'Ảnh chưa có tọa độ GPS',
  NO_LOCATION: 'Chưa xác định vị trí ảnh',
  LOCATION_UNRESOLVED: 'Chưa xác định vị trí ảnh',
  NO_PUBLISHED_ROUTE: 'Chưa có tuyến đã công bố trong phạm vi',
  ROUTE_UNAVAILABLE: 'Tuyến chưa dựng được hình học',
  GEOMETRY_UNAVAILABLE: 'Tuyến chưa dựng được hình học',
  NO_COVERAGE: 'Chưa có dữ liệu độ phủ quản lý tuyến',
  COVERAGE_UNAVAILABLE: 'Chưa có dữ liệu độ phủ quản lý tuyến',
  RESPONSIBILITY_UNRESOLVED: 'Chưa xác định đơn vị phụ trách tuyến',
  STALE_EVALUATION: 'Kết quả đối chiếu đã cũ',
  TRUNCATED_SCAN: 'Phạm vi quét tuyến chưa đầy đủ',
}

export function formatRoutingMissingReason(code: string): string {
  const normalized = code.trim().toUpperCase()
  return routingMissingReasonLabels[normalized] || 'Thiếu dữ liệu đối chiếu tuyến'
}

const observationHistoryLabels: Record<string, string> = {
  SUBMITTED: 'Đội hiện trường gửi ghi nhận',
  CREATED: 'Khởi tạo hồ sơ phát sinh',
  SUPPLEMENTED: 'Đội hiện trường đã bổ sung hồ sơ',
  SUPPLEMENT_SUBMITTED: 'Đội hiện trường đã bổ sung hồ sơ',
  REQUEST_SUPPLEMENT: 'PM yêu cầu bổ sung hồ sơ',
  KEEP_NEW: 'PM tạo khiếm khuyết mới',
  LINK_EXISTING: 'PM liên kết khiếm khuyết hiện có',
  REJECT: 'PM từ chối hồ sơ phát sinh',
  REJECTED: 'PM từ chối hồ sơ phát sinh',
  FAST_TRACK_EVALUATED: 'Đánh giá điều kiện xử lý nhanh',
  FAST_TRACK_READY: 'Đạt chuẩn xử lý nhanh',
  DECISION_RECORDED: 'PM đã ghi nhận quyết định',
}

export function formatObservationHistoryEvent(kind?: string | null, decision?: string | null): string {
  const raw = (decision || kind || '').trim().toUpperCase()
  return observationHistoryLabels[raw] || 'Cập nhật xử lý hồ sơ'
}

const stopConditionLabels: Record<string, string> = {
  TRAFFIC_HAZARD: 'Nguy cơ mất an toàn giao thông',
  STRUCTURAL_RISK: 'Nguy cơ mất ổn định kết cấu',
  STRUCTURAL_DAMAGE: 'Hư hỏng kết cấu sâu',
  WEATHER_BLOCKED: 'Điều kiện thời tiết không an toàn',
  WATER_STANDING: 'Mặt đường đọng nước',
  UTILITY_CONFLICT: 'Vướng hạ tầng kỹ thuật ngầm/nổi',
  PERMIT_REQUIRED: 'Cần cấp phép thi công bổ sung',
  SAFETY_STOP: 'Điều kiện dừng an toàn thi công',
  EXCESSIVE_AREA: 'Diện tích vượt ngưỡng xử lý nhanh',
  EXCESSIVE_DEPTH: 'Độ sâu vượt ngưỡng xử lý nhanh',
}

export function knownStopConditionLabel(key: string): string | undefined {
  const normalized = key.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')
  return stopConditionLabels[normalized]
}

export function formatStopConditionLabel(key: string): string {
  return knownStopConditionLabel(key) || key.replace(/[_-]+/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase())
}

// Intake map: one real project label, anchored to a current route when available.
export function intakeProjectLabels<T extends { properties: { projectId: string; projectName: string; isCurrent: boolean } }>(routes: readonly T[]): T[] {
  const projects = new Map<string, T>()
  for (const route of routes) {
    if (!route.properties.projectName?.trim()) continue
    const previous = projects.get(route.properties.projectId)
    if (!previous || (!previous.properties.isCurrent && route.properties.isCurrent)) projects.set(route.properties.projectId, route)
  }
  return [...projects.values()]
}
