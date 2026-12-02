const dayMs = 86_400_000
const vietnamDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })

export function warrantyStatus(endDate?: string, now = new Date()) {
  if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 'Chưa ghi nhận ngày hết bảo hành'
  const end = new Date(`${endDate}T00:00:00Z`)
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== endDate) return 'Chưa xác định ngày hết bảo hành'
  const parts = Object.fromEntries(vietnamDate.formatToParts(now).map(part => [part.type, part.value]))
  const today = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00Z`)
  if (today <= end) return 'Đang trong thời hạn bảo hành'
  let months = (today.getUTCFullYear() - end.getUTCFullYear()) * 12 + today.getUTCMonth() - end.getUTCMonth()
  const lastDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate()
  if (today.getUTCDate() < Math.min(end.getUTCDate(), lastDay)) months--
  const duration = months >= 12
    ? [`${Math.floor(months / 12)} năm`, months % 12 ? `${months % 12} tháng` : ''].filter(Boolean).join(' ')
    : months ? `${months} tháng` : `${(today.getTime() - end.getTime()) / dayMs} ngày`
  return `Đã hết bảo hành ${duration}`
}
