const quantity = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

export function formatQuantity(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return 'Chưa có dữ liệu'
  if (value > 0 && value < 0.005) return '< 0,01'
  if (value < 0 && value > -0.005) return '> -0,01'
  return quantity.format(value)
}
