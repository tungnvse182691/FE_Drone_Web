const officeTimestamp = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23',
  hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
})

const uuid = /\b[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\b/gi

export function officeDateTime(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa có thông tin'
  const parts = Object.fromEntries(officeTimestamp.formatToParts(new Date(value)).map(({ type, value }) => [type, value]))
  return parts.hour + ':' + parts.minute + ' ' + parts.day + '/' + parts.month + '/' + parts.year
}

export function officeDisplayText(value?: string | null) {
  return value?.replace(uuid, '').trim() || undefined
}
