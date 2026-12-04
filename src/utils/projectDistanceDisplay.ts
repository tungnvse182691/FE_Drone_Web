import { formatQuantity } from './formatQuantity'

const meters = new Intl.NumberFormat('vi-VN', {useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2})

// Display only. Never use these strings as geometry, offsets or command inputs.
export const displayKm = (value: number) => Number.isFinite(value) ? `${formatQuantity(value)} km` : formatQuantity(value)
export const displayRouteDistance = (km: number) => Number.isFinite(km) && Math.abs(km) < 1
  ? `${formatQuantity(km * 1000)} m`
  : displayKm(km)
export const displayMeters = (value: number) => `${meters.format(value)} m`
