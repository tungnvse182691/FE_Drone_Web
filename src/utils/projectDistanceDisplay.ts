import { formatQuantity } from './formatQuantity'

const meters = new Intl.NumberFormat('vi-VN', {useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2})

/**
 * Cắt đúng 2 chữ số sau dấu thập phân, KHÔNG làm tròn (VD: 1.27999 -> "1.27").
 * Chỉ dùng cho hiển thị; tuyệt đối không dùng làm input geometry/offset/command.
 */
export function truncateKmDisplay(value: number): string {
  if (!Number.isFinite(value)) return 'Chưa có dữ liệu'
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  const scaled = Math.floor(abs * 100 + 1e-9)
  const intPart = Math.floor(scaled / 100)
  const decPart = String(scaled % 100).padStart(2, '0')
  return `${sign}${intPart}.${decPart}`
}

// Display only. Never use these strings as geometry, offsets or command inputs.
export const displayKm = (value: number) => Number.isFinite(value) ? `${truncateKmDisplay(value)} km` : 'Chưa có dữ liệu'
export const displayRouteDistance = (km: number) => Number.isFinite(km) && Math.abs(km) < 1
  ? `${formatQuantity(km * 1000)} m`
  : displayKm(km)
export const displayMeters = (value: number) => `${meters.format(value)} m`
