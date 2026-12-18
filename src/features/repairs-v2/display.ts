const vietnamDateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  day: '2-digit', month: '2-digit', year: 'numeric',
})

export function repairTime(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return undefined
  const parts = Object.fromEntries(vietnamDateTime.formatToParts(new Date(value)).map(({ type, value }) => [type, value]))
  return parts.hour + ':' + parts.minute + ' ' + parts.day + '/' + parts.month + '/' + parts.year
}

export function repairProgress(accepted: number, total: number) {
  if (!Number.isSafeInteger(accepted) || !Number.isSafeInteger(total) || total <= 0 || accepted < 0 || accepted > total) return undefined
  return { accepted, total }
}
