export function detectionLocation(item?: { stationing?: string; lane?: string } | null) {
  const stationing = item?.stationing?.trim()
  const lane = item?.lane?.trim()
  return [stationing === 'Chưa có lý trình từ server' ? '' : stationing, lane].filter(Boolean).join(' · ')
}
