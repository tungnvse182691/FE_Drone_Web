import { isAxiosError } from 'axios'

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const localDay = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
})

export function adminDate(value: string, withTime = false) {
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) return '—'
  return withTime ? localTime.format(date) + ' ' + localDay.format(date) : localDay.format(date)
}

export function adminSearch(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
}

export function adminError(error: unknown, fallback: string) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  switch (status) {
    case 403: return 'Bạn không có quyền thực hiện thao tác này.'
    case 409: return 'Yêu cầu xung đột với hồ sơ hiện tại. Kiểm tra lại trước khi tiếp tục.'
    case 412: return 'Hồ sơ đã thay đổi. Hãy đọc và đối chiếu phiên bản mới.'
    case 428: return 'Thiếu phiên bản hồ sơ. Hãy đọc lại trước khi lưu.'
    default: return fallback
  }
}
