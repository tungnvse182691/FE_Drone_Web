export function detectionLocation(item?: { stationing?: string; lane?: string } | null) {
  const stationing = item?.stationing?.trim()
  const lane = item?.lane?.trim()
  return [stationing, lane].filter(Boolean).join(' · ')
}

export function defectGpsPoint(geometry?: { srid: number; wkt: string | null } | null) {
  if (geometry?.srid !== 4326 || !geometry.wkt) return null
  const point = /^POINT\s*\(\s*([+-]?[\d.eE]+)\s+([+-]?[\d.eE]+)\s*\)$/i.exec(geometry.wkt.trim())
  if (!point) return null
  const [, x, y] = point
  const lng = Number(x)
  const lat = Number(y)
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? { lng, lat } : null
}
