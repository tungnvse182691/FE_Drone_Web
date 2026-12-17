type Point = [number, number]
type WidthSection = { fromM: number; toM: number; widthM: number }

const radians = Math.PI / 180
const semiMajorAxis = 6378137
const eccentricitySquared = 6.6943799901413165e-3
const pointToleranceM = 1e-6
const taperHalfLengthM = 2
const miterLimit = 2

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function cross(ax: number, ay: number, bx: number, by: number) {
  return ax * by - ay * bx
}

// The intersection furthest along c–d also lets a collinear reversal remove its overlap.
function intersection(a: Point, b: Point, c: Point, d: Point): number | undefined {
  if (Math.max(a[0], b[0]) + pointToleranceM < Math.min(c[0], d[0]) ||
      Math.max(c[0], d[0]) + pointToleranceM < Math.min(a[0], b[0]) ||
      Math.max(a[1], b[1]) + pointToleranceM < Math.min(c[1], d[1]) ||
      Math.max(c[1], d[1]) + pointToleranceM < Math.min(a[1], b[1])) return

  const ax = b[0] - a[0], ay = b[1] - a[1]
  const cx = d[0] - c[0], cy = d[1] - c[1]
  const dx = c[0] - a[0], dy = c[1] - a[1]
  const lengthA = Math.hypot(ax, ay), lengthC = Math.hypot(cx, cy)
  const toleranceA = pointToleranceM / lengthA, toleranceC = pointToleranceM / lengthC
  const denominator = cross(ax, ay, cx, cy)

  if (Math.abs(denominator) > 1e-12 * lengthA * lengthC) {
    const alongA = cross(dx, dy, cx, cy) / denominator
    const alongC = cross(dx, dy, ax, ay) / denominator
    if (alongA >= -toleranceA && alongA <= 1 + toleranceA &&
        alongC >= -toleranceC && alongC <= 1 + toleranceC) {
      return Math.max(0, Math.min(1, alongC))
    }
    return
  }

  if (Math.abs(cross(dx, dy, ax, ay)) > pointToleranceM * lengthA) return
  const start = -(dx * cx + dy * cy) / lengthC ** 2
  const end = start + (ax * cx + ay * cy) / lengthC ** 2
  const far = Math.min(1, Math.max(start, end))
  if (Math.max(0, Math.min(start, end)) <= far) return far
}

function appendWithoutLoop(edge: Point[], point: Point) {
  const previous = edge[edge.length - 1]
  if (!previous) {
    edge.push(point)
    return
  }
  if (distance(previous, point) <= pointToleranceM) return

  // Keep the prefix preceding the first intersected segment and resume at the crossing.
  for (let i = 1; i < edge.length; i++) {
    const fraction = intersection(edge[i - 1], edge[i], previous, point)
    if (fraction === undefined || (i === edge.length - 1 && fraction * distance(previous, point) <= pointToleranceM)) continue

    const crossing: Point = [
      previous[0] + fraction * (point[0] - previous[0]),
      previous[1] + fraction * (point[1] - previous[1]),
    ]
    edge.length = i
    if (distance(edge[i - 1], crossing) > pointToleranceM) edge.push(crossing)
    if (distance(crossing, point) > pointToleranceM) edge.push(point)
    return
  }
  edge.push(point)
}

export function buildRoadCorridorOutline(
  centerline: readonly (readonly number[])[],
  sections: readonly WidthSection[],
): number[][][] {
  if (centerline.length < 2 || !sections.length) return []
  for (const [index, section] of sections.entries()) {
    if (!section || !Number.isFinite(section.toM) || section.toM <= section.fromM ||
        section.fromM !== (index === 0 ? 0 : sections[index - 1].toM) ||
        !Number.isFinite(section.widthM) || section.widthM <= 0) return []
  }

  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180
  for (const coordinate of centerline) {
    if (!coordinate) return []
    const [lng, lat] = coordinate
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) >= 90) return []
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
  }
  if (maxLng - minLng >= 180) return []

  // Approximate local road geometry in metres using the WGS84 radii at its mid-latitude.
  const [originLng, originLat] = centerline[0]
  const latitude = ((minLat + maxLat) / 2) * radians
  const ellipsoidFactor = 1 - eccentricitySquared * Math.sin(latitude) ** 2
  const eastScale = radians * semiMajorAxis * Math.cos(latitude) / Math.sqrt(ellipsoidFactor)
  const northScale = radians * semiMajorAxis * (1 - eccentricitySquared) / ellipsoidFactor ** 1.5

  const points: Point[] = [[0, 0]]
  const distances = [0]
  const normals: Point[] = []
  for (const [lng, lat] of centerline.slice(1)) {
    const point: Point = [(lng - originLng) * eastScale, (lat - originLat) * northScale]
    const previous = points[points.length - 1]
    const length = distance(previous, point)
    if (length <= pointToleranceM) continue
    normals.push([(previous[1] - point[1]) / length, (point[0] - previous[0]) / length])
    distances.push(distances[distances.length - 1] + length)
    points.push(point)
  }

  const length = distances[distances.length - 1]
  const profileEnd = sections[sections.length - 1].toM
  // Allow small survey/geometry rounding differences without stretching a partial profile.
  if (!length || Math.abs(profileEnd - length) > Math.min(length * 0.02, 1)) return []
  const scale = length / profileEnd
  const transitions = sections.slice(1).flatMap((after, index) => {
    const before = sections[index]
    if (before.widthM === after.widthM) return []
    const half = Math.min(taperHalfLengthM, (before.toM - before.fromM) * scale / 2,
      (after.toM - after.fromM) * scale / 2)
    const center = after.fromM * scale
    return [{ start: center - half, end: center + half, before: before.widthM, after: after.widthM }]
  })

  const samples = new Set(distances)
  for (const { start, end } of transitions) {
    for (let i = 0; i <= 8; i++) samples.add(start + (end - start) * i / 8)
  }

  const edges: [Point[], Point[]] = [[], []]
  let leg = 0, sectionIndex = 0, transitionIndex = 0
  for (const station of [...samples].sort((a, b) => a - b)) {
    while (station > distances[leg + 1]) leg++
    while (sectionIndex < sections.length - 1 && station > sections[sectionIndex].toM * scale) sectionIndex++
    while (transitionIndex < transitions.length && station > transitions[transitionIndex].end) transitionIndex++

    let width = sections[sectionIndex].widthM
    const transition = transitions[transitionIndex]
    if (transition && station >= transition.start && transition.end > transition.start) {
      const t = (station - transition.start) / (transition.end - transition.start)
      width = transition.before + (transition.after - transition.before) * (t * t * (3 - 2 * t))
    }
    const offset = width / 2

    const [a, b] = [points[leg], points[leg + 1]]
    const fraction = (station - distances[leg]) / (distances[leg + 1] - distances[leg])
    const x = a[0] + (b[0] - a[0]) * fraction
    const y = a[1] + (b[1] - a[1]) * fraction
    const [nx, ny] = normals[leg]
    const next = station === distances[leg + 1] ? normals[leg + 1] : undefined

    for (const [index, edge] of edges.entries()) {
      const side = index === 0 ? offset : -offset
      if (!next) {
        appendWithoutLoop(edge, [x + nx * side, y + ny * side])
        continue
      }

      const join = 1 + nx * next[0] + ny * next[1]
      if (join < 1e-12 && Math.abs(cross(nx, ny, next[0], next[1])) < 1e-12) return []
      const along = side * cross(nx, ny, next[0], next[1]) / join
      const available = Math.min(distances[leg + 1] - distances[leg], distances[leg + 2] - distances[leg + 1])
      // Bevel long miters and inner joins that would consume more than half either leg.
      if (join >= 2 / miterLimit ** 2 && along <= available / 2) {
        appendWithoutLoop(edge, [x + (nx + next[0]) * side / join, y + (ny + next[1]) * side / join])
      } else {
        appendWithoutLoop(edge, [x + nx * side, y + ny * side])
        appendWithoutLoop(edge, [x + next[0] * side, y + next[1] * side])
      }
    }
  }

  const outline = edges.map(edge => edge.map(([x, y]) => [originLng + x / eastScale, originLat + y / northScale]))
  if (outline.some(edge => edge.length < 2 || edge.some(([lng, lat]) =>
    !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90))) return []
  return outline
}
