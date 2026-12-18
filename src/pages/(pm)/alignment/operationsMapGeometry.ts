import type { Feature, FeatureCollection, LineString } from 'geojson'

export type MapPosition = [longitude: number, latitude: number]
export type StationRange = { fromM: number; toM: number }
export type RouteWidth = StationRange & { widthM: number; sectionId: string; roadSectionVersionId?: string }

export function isMapPosition(value: unknown): value is MapPosition {
  return Array.isArray(value) && value.length === 2 &&
    value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 85.051129
}

function line(coordinates: MapPosition[], kind: string, active = false): Feature<LineString> {
  return { type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { kind, active } }
}

export function publishedSectionRange(
  sections: RouteWidth[], sectionId: string, versionId: string | undefined,
): StationRange | undefined {
  if (!versionId) return undefined
  const matching = sections.filter(row =>
    row?.sectionId === sectionId && row.roadSectionVersionId === versionId)
  const first = matching[0]
  if (!first || !matching.every((row, index) => Number.isFinite(row.fromM) && Number.isFinite(row.toM) &&
    row.fromM < row.toM && (!index || row.fromM === matching[index - 1].toM))) return undefined
  return { fromM: first.fromM, toM: matching[matching.length - 1].toM }
}

export function operationsRouteGeometry(centerline: MapPosition[], sections: RouteWidth[], selected?: StationRange) {
  const validLine = centerline.length >= 2 && centerline.every(isMapPosition) &&
    centerline.some(point => point[0] !== centerline[0][0] || point[1] !== centerline[0][1])
  const data: FeatureCollection<LineString> = {
    type: 'FeatureCollection', features: validLine ? [line(centerline, 'centerline')] : [],
  }
  if (!validLine) return { data, canDrawEdges: false, selectedLine: undefined, crossSection: undefined }
  const end = sections[sections.length - 1]?.toM
  // W39 exposes section chainage and WGS84 vertices without measures at each vertex.
  const validProfile = end > 0 && sections.every((section, index) =>
    section && Number.isFinite(section.toM) && section.toM > section.fromM &&
    section.fromM === (index ? sections[index - 1].toM : 0) &&
    Number.isFinite(section.widthM) && section.widthM > 0)
  if (!validProfile) return { data, canDrawEdges: false, selectedLine: undefined, crossSection: undefined }

  const [originLng, originLat] = centerline[0]
  const lngScale = 111320 * Math.cos(originLat * Math.PI / 180)
  const latScale = 110574
  const points: MapPosition[] = []
  const distances = [0]
  const normals: MapPosition[] = []
  for (const [lng, lat] of centerline) {
    const point: MapPosition = [(lng - originLng) * lngScale, (lat - originLat) * latScale]
    const previous = points[points.length - 1]
    if (previous) {
      const dx = point[0] - previous[0], dy = point[1] - previous[1]
      const distance = Math.hypot(dx, dy)
      if (!distance) continue
      distances.push(distances[distances.length - 1] + distance)
      normals.push([-dy / distance, dx / distance])
    }
    points.push(point)
  }
  const length = distances[distances.length - 1]
  if (!length) return { data, canDrawEdges: false, selectedLine: undefined, crossSection: undefined }
  const stations = distances.map(distance => distance * end / length)
  stations[stations.length - 1] = end

  const transitions = sections.slice(1).flatMap((section, index) => {
    const before = sections[index]
    if (section.widthM === before.widthM) return []
    const span = Math.min(2 * end / length, (before.toM - before.fromM) / 4, (section.toM - section.fromM) / 4)
    return [{ start: section.fromM - span, end: section.fromM + span, before: before.widthM, after: section.widthM }]
  })
  const selection = selected && selected.fromM >= 0 && selected.fromM < selected.toM && selected.toM <= end ? selected : undefined
  const midpoint = selection && selection.fromM + (selection.toM - selection.fromM) / 2
  const cuts = [...new Set([
    ...stations,
    ...transitions.flatMap(change => Array.from({ length: 13 }, (_, i) => change.start + (change.end - change.start) * i / 12)),
    ...(selection && midpoint !== undefined ? [selection.fromM, midpoint, selection.toM] : []),
  ])].sort((a, b) => a - b)

  let leg = 0, widthIndex = 0, transitionIndex = 0
  const left: MapPosition[] = [], right: MapPosition[] = []
  const chosen = { center: [] as MapPosition[], left: [] as MapPosition[], right: [] as MapPosition[] }
  let crossSection: { center: MapPosition; across: MapPosition[] } | undefined
  for (const station of cuts) {
    while (station > stations[leg + 1]) leg++
    while (station > sections[widthIndex].toM) widthIndex++
    while (station > transitions[transitionIndex]?.end) transitionIndex++

    const t = (station - stations[leg]) / (stations[leg + 1] - stations[leg])
    const [x, y] = points[leg], [x2, y2] = points[leg + 1]
    const east = x + t * (x2 - x), north = y + t * (y2 - y)
    let [nx, ny] = normals[leg]
    const nextNormal = station === stations[leg + 1] ? normals[leg + 1] : undefined
    if (nextNormal) {
      const join = 1 + Math.max(-0.75, nx * nextNormal[0] + ny * nextNormal[1])
      nx = (nx + nextNormal[0]) / join
      ny = (ny + nextNormal[1]) / join
    }
    const transition = transitions[transitionIndex]
    let width = sections[widthIndex].widthM
    if (transition && station >= transition.start) {
      const fraction = (station - transition.start) / (transition.end - transition.start)
      width = transition.before + (transition.after - transition.before) * fraction ** 2 * (3 - 2 * fraction)
    }
    const lngLat = (offset: number): MapPosition => [
      originLng + (east + offset * nx) / lngScale,
      originLat + (north + offset * ny) / latScale,
    ]
    const leftEdge = lngLat(width / 2), rightEdge = lngLat(-width / 2)
    if (station === midpoint) crossSection = { center: lngLat(0), across: [leftEdge, rightEdge] }
    left.push(leftEdge)
    right.push(rightEdge)
    if (selection && station >= selection.fromM && station <= selection.toM) {
      chosen.center.push(lngLat(0))
      chosen.left.push(leftEdge)
      chosen.right.push(rightEdge)
    }
  }
  data.features.push(line(left, 'left'), line(right, 'right'))
  if (chosen.center.length >= 2) {
    data.features.push(line(chosen.left, 'left', true), line(chosen.right, 'right', true), line(chosen.center, 'centerline', true))
  }
  for (const feature of data.features) {
    if (feature.properties?.kind === 'centerline') feature.properties.hasEdges = true
  }
  return { data, canDrawEdges: true, selectedLine: chosen.center.length >= 2 ? chosen.center : undefined, crossSection }
}
