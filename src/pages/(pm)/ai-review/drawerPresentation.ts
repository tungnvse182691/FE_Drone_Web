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

export function drawerDefectType(name?: string, code?: string) {
  const label = defectTypes.get(name?.trim().toLowerCase() ?? '') ??
    defectTypes.get(code?.toLowerCase().replace(/_/g, ' ') ?? '')
  return label ?? drawerName(name)
}

export function drawerReportLabel(reports: readonly { reportId: string; reportCode?: string | null }[], reportId: string) {
  const index = reports.findIndex(report => report.reportId === reportId)
  const code = reports[index]?.reportCode?.trim()
  if (code) return `Phản ánh ${code}`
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
