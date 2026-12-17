import { isMapPosition, type MapPosition } from '../pages/(pm)/alignment/operationsMapGeometry'

export type ViewportBounds = [west: number, south: number, east: number, north: number]

export const mapUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i

export function viewportBounds(west: number, south: number, east: number, north: number): ViewportBounds | null {
  if (![west, south, east, north].every(Number.isFinite)) return null
  // Round outward so the query covers every visible point, including at high zoom.
  const precision = 1e7
  const bounds: ViewportBounds = [
    Math.floor(west * precision) / precision, Math.floor(south * precision) / precision,
    Math.ceil(east * precision) / precision, Math.ceil(north * precision) / precision,
  ]
  const [w, s, e, n] = bounds
  return w >= -180 && e <= 180 && s >= -90 && n <= 90 &&
    e > w && e - w <= 10 && n > s && n - s <= 10 ? bounds : null
}

export function isInViewport(point: unknown, bounds: ViewportBounds): point is MapPosition {
  return isMapPosition(point) && point[0] >= bounds[0] && point[0] <= bounds[2] &&
    point[1] >= bounds[1] && point[1] <= bounds[3]
}
