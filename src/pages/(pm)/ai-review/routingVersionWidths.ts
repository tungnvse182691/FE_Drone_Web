import { utm48NToWgs84, wgs84ToUtm48N, type RoadGeometryVersionView } from '../../../api/services/alignmentService'

type Point = [number, number]
type MetricVertex = { point: Point; offset: number }
const isCoordinate = (point: Point) => point.length === 2 && point.every(Number.isFinite)

function pointAt(vertices: MetricVertex[], offset: number): Point {
  let lower = 0, upper = vertices.length - 1
  while (upper - lower > 1) {
    const mid = Math.floor((lower + upper) / 2)
    if (vertices[mid].offset <= offset) lower = mid
    else upper = mid
  }
  const a = vertices[lower], b = vertices[upper]
  const t = (offset - a.offset) / (b.offset - a.offset)
  return [a.point[0] + t * (b.point[0] - a.point[0]), a.point[1] + t * (b.point[1] - a.point[1])]
}

function edge(line: Point[], distance: number): Point[] {
  const normals = line.slice(1).map(([x, y], index) => {
    const dx = x - line[index][0], dy = y - line[index][1]
    const length = Math.hypot(dx, dy)
    return [-dy / length, dx / length] as Point
  })
  return line.flatMap(([x, y], index) => {
    const before = normals[Math.max(0, index - 1)], after = normals[Math.min(index, normals.length - 1)]
    const join = 1 + before[0] * after[0] + before[1] * after[1]
    // Use a bevel on sharp reversals to keep the join from extending far past the road.
    const offsets = join < 0.5 ? [before, after] : [[(before[0] + after[0]) / join, (before[1] + after[1]) / join]]
    return offsets.map(([nx, ny]) => utm48NToWgs84(x + nx * distance, y + ny * distance))
  })
}

function chainageAt(geometry: RoadGeometryVersionView, offset: number): number | undefined {
  if (!geometry.chainageCalibration) {
    return geometry.stationOriginMeters == null ? undefined : geometry.stationOriginMeters + offset
  }
  const controls = geometry.chainageCalibration.controls
  const index = controls?.findIndex(control => control.geometricOffsetMeters >= offset) ?? -1
  if (index < 0 || !controls) return undefined
  const a = controls[Math.max(0, index - 1)], b = controls[index]
  if (offset === b.geometricOffsetMeters) return b.stationMeters
  if (offset < a.geometricOffsetMeters || b.geometricOffsetMeters <= a.geometricOffsetMeters) return undefined
  return a.stationMeters + (offset - a.geometricOffsetMeters) *
    (b.stationMeters - a.stationMeters) / (b.geometricOffsetMeters - a.geometricOffsetMeters)
}

export function routingVersionWidths(geometry: RoadGeometryVersionView) {
  const widths = geometry.widthProfile
  if (geometry.metadataStatus !== 'COMPLETE' || geometry.engineeringSrid !== 32648 || !widths?.length) return
  const metric = geometry.metricCenterline?.type === 'LineString' ? geometry.metricCenterline.coordinates : undefined
  const wgs84 = geometry.wgs84Centerline?.type === 'LineString' ? geometry.wgs84Centerline.coordinates : undefined
  const line = metric ?? wgs84?.map(([lng, lat]): Point => {
    const { x, y } = wgs84ToUtm48N(lng, lat)
    return [x, y]
  })
  if (!line || line.length < 2 || line.some(point => !isCoordinate(point))) return
  const vertices: MetricVertex[] = [{ point: line[0], offset: 0 }]
  for (const point of line.slice(1)) {
    const last = vertices[vertices.length - 1]
    const distance = Math.hypot(point[0] - last.point[0], point[1] - last.point[1])
    if (distance > 0) vertices.push({ point, offset: last.offset + distance })
  }
  const geometricLength = vertices.at(-1)!.offset
  const serverLength = geometry.lengthMeters
  const tolerance = metric ? 0.0001 : 0.05
  if (!(geometricLength > 0) || !(serverLength > 0) || Math.abs(geometricLength - serverLength) > tolerance) return
  let end = 0
  for (const interval of widths) {
    const { fromOffsetMeters, toOffsetMeters, widthMeters } = interval
    if (![fromOffsetMeters, toOffsetMeters, widthMeters].every(Number.isFinite) || widthMeters <= 0 ||
      Math.abs(fromOffsetMeters - end) > 0.0001 || toOffsetMeters <= fromOffsetMeters ||
      toOffsetMeters > serverLength + 0.0001) return
    end = toOffsetMeters
  }
  if (Math.abs(end - serverLength) > 0.0001) return

  // The profile is indexed by geometric offsets. Calibration only changes their displayed stations.
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = []
  let vertexIndex = 1
  const intervals = widths.map(({ fromOffsetMeters, toOffsetMeters, widthMeters }) => {
    const from = fromOffsetMeters * geometricLength / serverLength
    const to = Math.min(toOffsetMeters * geometricLength / serverLength, geometricLength)
    const points = [pointAt(vertices, from)]
    while (vertexIndex < vertices.length && vertices[vertexIndex].offset < to) {
      if (vertices[vertexIndex].offset > from) points.push(vertices[vertexIndex].point)
      vertexIndex++
    }
    points.push(pointAt(vertices, to))
    for (const halfWidth of [widthMeters / 2, -widthMeters / 2]) {
      features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: edge(points, halfWidth) }, properties: null })
    }
    return { fromOffsetMeters, toOffsetMeters, widthMeters,
      fromStation: chainageAt(geometry, fromOffsetMeters), toStation: chainageAt(geometry, toOffsetMeters) }
  })
  if (features.some(feature => feature.geometry.coordinates.some(([lng, lat]) =>
    !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90))) return
  return { features, intervals }
}
