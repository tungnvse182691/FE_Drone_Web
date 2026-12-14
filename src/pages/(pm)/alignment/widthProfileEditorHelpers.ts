import { formatQuantity } from '../../../utils/formatQuantity'

export interface WidthInterval {
  fromOffsetMeters: number
  toOffsetMeters: number
  widthMeters: number
}

export interface SnapToCenterlineResult {
  snappedLngLat: [number, number]
  offsetMeters: number
  stationKm: number
  lateralDistanceMeters: number
  signedSide: 1 | -1
  normalUnit: [number, number]
}

const EPS = 1e-6
export const SURVEY_CORRIDOR_EXCEEDED_ERROR = 'Bề rộng mặt đường vượt hành lang khảo sát.'

function roundMeters(val: number): number {
  return Math.round(val * 1000) / 1000
}

function roundWidth(val: number): number {
  return Math.round(val * 100) / 100
}

/**
 * Parse lines of `fromOffsetMeters, toOffsetMeters, widthMeters` into WidthInterval[].
 */
export function parseWidthProfileText(text: string): WidthInterval[] {
  if (!text || !text.trim()) return []
  const result: WidthInterval[] = []
  for (const rawLine of text.trim().split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    const cells = trimmed.split(/[,;\s]+/).map(Number)
    if (cells.length === 3 && cells.every(Number.isFinite)) {
      result.push({
        fromOffsetMeters: cells[0],
        toOffsetMeters: cells[1],
        widthMeters: cells[2],
      })
    }
  }
  return result.sort((a, b) => a.fromOffsetMeters - b.fromOffsetMeters)
}

export function formatWidthProfileText(intervals: WidthInterval[]): string {
  return intervals
    .map((w) => `${w.fromOffsetMeters}, ${w.toOffsetMeters}, ${w.widthMeters}`)
    .join('\n')
}

/**
 * Validate widthProfile invariants:
 * - Non-empty
 * - Continuous, no overlaps, no gaps
 * - Covers [0, totalLengthMeters]
 * - Each widthMeters > 0 and <= surveyWidthMeters (when surveyWidthMeters > 0)
 */
export function validateWidthProfile(
  intervals: WidthInterval[],
  totalLengthMeters: number,
  surveyWidthMeters?: number | null,
): { valid: boolean; error?: string } {
  if (!Number.isFinite(totalLengthMeters) || totalLengthMeters <= 0) {
    return { valid: false, error: 'Chiều dài tim tuyến không hợp lệ.' }
  }
  if (!intervals.length) {
    return { valid: false, error: 'Chưa có khoảng bề rộng nào.' }
  }
  const hasSurveyLimit = typeof surveyWidthMeters === 'number' && Number.isFinite(surveyWidthMeters) && surveyWidthMeters > 0
  let cursor = 0
  for (let i = 0; i < intervals.length; i++) {
    const item = intervals[i]
    if (
      !Number.isFinite(item.fromOffsetMeters) ||
      !Number.isFinite(item.toOffsetMeters) ||
      !Number.isFinite(item.widthMeters)
    ) {
      return { valid: false, error: `Khoảng bề rộng #${i + 1} chứa giá trị không hợp lệ.` }
    }
    if (Math.abs(item.fromOffsetMeters - cursor) > 1e-4) {
      return { valid: false, error: 'Các khoảng bề rộng phải liên tục, không chồng lấn và không có khoảng trống.' }
    }
    if (!(item.toOffsetMeters > item.fromOffsetMeters)) {
      return { valid: false, error: 'Lý trình cuối phải lớn hơn lý trình đầu.' }
    }
    if (!(item.widthMeters > 0)) {
      return { valid: false, error: 'Bề rộng mặt đường phải lớn hơn 0 m.' }
    }
    if (hasSurveyLimit && item.widthMeters > surveyWidthMeters! + EPS) {
      return {
        valid: false,
        error: SURVEY_CORRIDOR_EXCEEDED_ERROR,
      }
    }
    cursor = item.toOffsetMeters
  }
  if (Math.abs(cursor - totalLengthMeters) > 1e-3) {
    return { valid: false, error: 'Hồ sơ bề rộng phải bao phủ đúng toàn bộ chiều dài tuyến.' }
  }
  return { valid: true }
}

function mergeAdjacentEqualWidths(intervals: WidthInterval[]): WidthInterval[] {
  const sorted = [...intervals]
    .filter((w) => w.toOffsetMeters - w.fromOffsetMeters > 1e-5)
    .sort((a, b) => a.fromOffsetMeters - b.fromOffsetMeters)
  const merged: WidthInterval[] = []
  for (const item of sorted) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      Math.abs(prev.toOffsetMeters - item.fromOffsetMeters) <= 1e-4 &&
      Math.abs(prev.widthMeters - item.widthMeters) <= 1e-6
    ) {
      prev.toOffsetMeters = item.toOffsetMeters
    } else {
      merged.push({ ...item })
    }
  }
  return merged
}

/**
 * Apply a width edit to `[rawFrom, rawTo]` on an existing continuous `widthProfile`:
 * - Automatically splits existing intervals crossed by `from` or `to`.
 * - Preserves untouched intervals outside `[from, to]`.
 * - Enforces `0 < widthMeters <= surveyWidthMeters` and exact `[0, totalLengthMeters]` coverage.
 */
export function applyWidthRangeEdit(
  existing: WidthInterval[],
  totalLengthMeters: number,
  rawFrom: number,
  rawTo: number,
  rawWidthMeters: number,
  surveyWidthMeters?: number | null,
): { ok: true; intervals: WidthInterval[] } | { ok: false; error: string } {
  if (!Number.isFinite(totalLengthMeters) || totalLengthMeters <= 0) {
    return { ok: false, error: 'Chiều dài tim tuyến chưa xác định.' }
  }
  if (!Number.isFinite(rawFrom) || !Number.isFinite(rawTo)) {
    return { ok: false, error: 'Lý trình đầu và cuối phải là số hợp lệ.' }
  }
  const from = roundMeters(Math.max(0, Math.min(totalLengthMeters, Math.min(rawFrom, rawTo))))
  const to = roundMeters(Math.max(0, Math.min(totalLengthMeters, Math.max(rawFrom, rawTo))))
  if (!(to - from > 1e-3)) {
    return { ok: false, error: 'Phạm vi chỉnh sửa phải có chiều dài lớn hơn 0 m.' }
  }
  if (!Number.isFinite(rawWidthMeters) || !(rawWidthMeters > 0)) {
    return { ok: false, error: 'Bề rộng mặt đường phải lớn hơn 0 m.' }
  }
  const widthMeters = roundWidth(rawWidthMeters)
  if (
    typeof surveyWidthMeters === 'number' &&
    Number.isFinite(surveyWidthMeters) &&
    surveyWidthMeters > 0 &&
    widthMeters > surveyWidthMeters + EPS
  ) {
    return {
      ok: false,
      error: SURVEY_CORRIDOR_EXCEEDED_ERROR,
    }
  }

  const base: WidthInterval[] = existing.length
    ? existing.map((w) => ({ ...w }))
    : [{ fromOffsetMeters: 0, toOffsetMeters: totalLengthMeters, widthMeters }]

  const next: WidthInterval[] = []
  for (const seg of base) {
    if (seg.toOffsetMeters <= from + EPS || seg.fromOffsetMeters >= to - EPS) {
      // Completely outside edited range — preserve untouched
      next.push({ ...seg })
      continue
    }
    if (seg.fromOffsetMeters < from - EPS) {
      next.push({
        fromOffsetMeters: seg.fromOffsetMeters,
        toOffsetMeters: from,
        widthMeters: seg.widthMeters,
      })
    }
    if (seg.toOffsetMeters > to + EPS) {
      next.push({
        fromOffsetMeters: to,
        toOffsetMeters: seg.toOffsetMeters,
        widthMeters: seg.widthMeters,
      })
    }
  }

  next.push({
    fromOffsetMeters: from,
    toOffsetMeters: to,
    widthMeters,
  })

  const merged = mergeAdjacentEqualWidths(next)
  // Pin exact start=0 and end=totalLengthMeters to avoid floating-point drift
  if (merged.length > 0) {
    merged[0].fromOffsetMeters = 0
    for (let i = 1; i < merged.length; i++) {
      merged[i].fromOffsetMeters = merged[i - 1].toOffsetMeters
    }
    merged[merged.length - 1].toOffsetMeters = totalLengthMeters
  }

  const check = validateWidthProfile(merged, totalLengthMeters, surveyWidthMeters)
  if (!check.valid) return { ok: false, error: check.error || 'Hồ sơ bề rộng không hợp lệ.' }
  return { ok: true, intervals: merged }
}

/**
 * Update multiple selected existing intervals at once while keeping all others intact.
 */
export function applyWidthToSelectedIntervals(
  existing: WidthInterval[],
  selectedIndices: number[],
  totalLengthMeters: number,
  rawWidthMeters: number,
  surveyWidthMeters?: number | null,
): { ok: true; intervals: WidthInterval[] } | { ok: false; error: string } {
  if (!existing.length) return { ok: false, error: 'Chưa có khoảng bề rộng để chỉnh sửa.' }
  const picked = new Set(selectedIndices.filter((i) => i >= 0 && i < existing.length))
  if (picked.size === 0) return { ok: false, error: 'Hãy chọn ít nhất một khoảng bề rộng.' }
  if (!Number.isFinite(rawWidthMeters) || !(rawWidthMeters > 0)) {
    return { ok: false, error: 'Bề rộng mặt đường phải lớn hơn 0 m.' }
  }
  const widthMeters = roundWidth(rawWidthMeters)
  if (
    typeof surveyWidthMeters === 'number' &&
    Number.isFinite(surveyWidthMeters) &&
    surveyWidthMeters > 0 &&
    widthMeters > surveyWidthMeters + EPS
  ) {
    return {
      ok: false,
      error: SURVEY_CORRIDOR_EXCEEDED_ERROR,
    }
  }
  const updated = existing.map((w, idx) => (picked.has(idx) ? { ...w, widthMeters } : { ...w }))
  const check = validateWidthProfile(updated, totalLengthMeters, surveyWidthMeters)
  if (!check.valid) return { ok: false, error: check.error || 'Hồ sơ bề rộng không hợp lệ.' }
  return { ok: true, intervals: updated }
}

/**
 * Derive initial FE-only default road width input from a loaded widthProfile:
 * - Single uniform interval covering the route -> prefill that width.
 * - Multiple distinct intervals or empty -> return '' (never infer first/avg/min/max).
 */
export function deriveInitialDefaultRoadWidth(intervals: ReadonlyArray<WidthInterval>): string {
  if (intervals.length !== 1) return ''
  const width = intervals[0]?.widthMeters
  return Number.isFinite(width) && width > 0 ? String(width) : ''
}

/**
 * Applying a uniform default road width across the whole route requires confirmation
 * whenever the current widthProfile already contains multiple custom intervals.
 */
export function needsReplaceAllConfirmation(intervals: ReadonlyArray<WidthInterval>): boolean {
  return intervals.length > 1
}

/**
 * Build a single continuous widthProfile covering [0, totalLengthMeters] with the given default road width.
 * Pure FE editing-state operation — never mutates surveyWidthMeters or calls APIs.
 */
export function applyDefaultRoadWidthToRoute(
  totalLengthMeters: number,
  rawWidthMeters: number,
  surveyWidthMeters?: number | null,
): { ok: true; intervals: WidthInterval[] } | { ok: false; error: string } {
  if (!Number.isFinite(totalLengthMeters) || totalLengthMeters <= 0) {
    return { ok: false, error: 'Chiều dài tim tuyến chưa xác định.' }
  }
  if (!Number.isFinite(rawWidthMeters) || !(rawWidthMeters > 0)) {
    return { ok: false, error: 'Bề rộng mặt đường phải lớn hơn 0 m.' }
  }
  const widthMeters = roundWidth(rawWidthMeters)
  if (
    typeof surveyWidthMeters === 'number' &&
    Number.isFinite(surveyWidthMeters) &&
    surveyWidthMeters > 0 &&
    widthMeters > surveyWidthMeters + EPS
  ) {
    return { ok: false, error: SURVEY_CORRIDOR_EXCEEDED_ERROR }
  }
  const intervals: WidthInterval[] = [
    { fromOffsetMeters: 0, toOffsetMeters: totalLengthMeters, widthMeters },
  ]
  const check = validateWidthProfile(intervals, totalLengthMeters, surveyWidthMeters)
  if (!check.valid) return { ok: false, error: check.error || 'Hồ sơ bề rộng không hợp lệ.' }
  return { ok: true, intervals }
}

/**
 * Validate a proposed surveyWidthMeters change against the existing widthProfile.
 * Never auto-shrinks intervals; blocks lowering below the widest existing interval.
 */
export function validateSurveyWidthChange(
  rawValue: string,
  intervals: ReadonlyArray<WidthInterval>,
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = rawValue.trim()
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập bề rộng khảo sát (> 0 m).' }
  }
  const val = Number(trimmed)
  if (!Number.isFinite(val) || val <= 0) {
    return { ok: false, error: 'Bề rộng khảo sát phải là số lớn hơn 0 m.' }
  }
  const maxRoadWidth = intervals.reduce(
    (max, item) => (Number.isFinite(item.widthMeters) && item.widthMeters > max ? item.widthMeters : max),
    0,
  )
  if (maxRoadWidth > 0 && val < maxRoadWidth - EPS) {
    return {
      ok: false,
      error: `Bề rộng khảo sát (${formatQuantity(val)} m) không được nhỏ hơn bề rộng mặt đường lớn nhất hiện tại (${formatQuantity(maxRoadWidth)} m).`,
    }
  }
  return { ok: true, value: val }
}

/**
 * Project a WGS84 [lng, lat] point onto the centerline using local metric tangent plane
 * (NEVER pixel coordinates!) and return snapped coordinates, offsetMeters, lateralDistanceMeters, and normal vector.
 */
export function snapLngLatToCenterline(
  point: [number, number],
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
): SnapToCenterlineResult | null {
  if (!coords || coords.length < 2 || kmPoints.length !== coords.length) return null
  const totalLengthMeters = Math.max(0, (kmPoints[kmPoints.length - 1] - kmPoints[0]) * 1000)
  const originM = Number.isFinite(stationOriginMeters) ? stationOriginMeters : kmPoints[0] * 1000
  const pLng = point[0]
  const pLat = point[1]
  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((pLat * Math.PI) / 180)

  let bestDist = Infinity
  let bestLng = coords[0][0]
  let bestLat = coords[0][1]
  let bestOffset = 0
  let bestSide: 1 | -1 = 1
  let bestNormal: [number, number] = [0, 1]

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]
    const b = coords[i + 1]
    const offA = (kmPoints[i] * 1000) - originM
    const offB = (kmPoints[i + 1] * 1000) - originM

    const abX = (b[0] - a[0]) * metersPerDegLng
    const abY = (b[1] - a[1]) * metersPerDegLat
    const apX = (pLng - a[0]) * metersPerDegLng
    const apY = (pLat - a[1]) * metersPerDegLat
    const abLenSq = abX * abX + abY * abY
    const abLen = Math.sqrt(abLenSq)
    const t = abLenSq > 1e-6 ? Math.max(0, Math.min(1, (apX * abX + apY * abY) / abLenSq)) : 0

    const projX = abX * t
    const projY = abY * t
    const dx = apX - projX
    const dy = apY - projY
    const dist = Math.hypot(dx, dy)

    if (dist < bestDist) {
      bestDist = dist
      bestLng = a[0] + t * (b[0] - a[0])
      bestLat = a[1] + t * (b[1] - a[1])
      bestOffset = Math.max(0, Math.min(totalLengthMeters, offA + t * (offB - offA)))
      if (abLen > 1e-6) {
        const nx = -abY / abLen
        const ny = abX / abLen
        const cross = dx * nx + dy * ny
        bestSide = cross >= 0 ? 1 : -1
        bestNormal = [nx, ny]
      }
    }
  }

  return {
    snappedLngLat: [bestLng, bestLat],
    offsetMeters: roundMeters(bestOffset),
    stationKm: (originM + bestOffset) / 1000,
    lateralDistanceMeters: roundWidth(bestDist),
    signedSide: bestSide,
    normalUnit: bestNormal,
  }
}

function interpolatePointAndNormalAtOffset(
  offsetMeters: number,
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
): { lngLat: [number, number]; normalUnit: [number, number] } | null {
  if (coords.length < 2 || kmPoints.length !== coords.length) return null
  const originM = Number.isFinite(stationOriginMeters) ? stationOriginMeters : kmPoints[0] * 1000
  const targetKm = (originM + offsetMeters) / 1000

  let segIdx = 0
  let t = 0
  if (targetKm <= kmPoints[0]) {
    segIdx = 0
    t = 0
  } else if (targetKm >= kmPoints[kmPoints.length - 1]) {
    segIdx = coords.length - 2
    t = 1
  } else {
    for (let i = 0; i < coords.length - 1; i++) {
      if (targetKm >= kmPoints[i] && targetKm <= kmPoints[i + 1]) {
        const span = kmPoints[i + 1] - kmPoints[i]
        segIdx = i
        t = span > 0 ? (targetKm - kmPoints[i]) / span : 0
        break
      }
    }
  }

  const a = coords[segIdx]
  const b = coords[segIdx + 1]
  const lng = a[0] + t * (b[0] - a[0])
  const lat = a[1] + t * (b[1] - a[1])
  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180)
  const dx = (b[0] - a[0]) * metersPerDegLng
  const dy = (b[1] - a[1]) * metersPerDegLat
  const len = Math.hypot(dx, dy) || 1
  return {
    lngLat: [lng, lat],
    normalUnit: [-dy / len, dx / len],
  }
}

function offsetLngLatByMeters(
  lngLat: [number, number],
  normalUnit: [number, number],
  distanceMeters: number,
): [number, number] {
  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((lngLat[1] * Math.PI) / 180)
  return [
    lngLat[0] + (normalUnit[0] * distanceMeters) / metersPerDegLng,
    lngLat[1] + (normalUnit[1] * distanceMeters) / metersPerDegLat,
  ]
}

/**
 * Compute WGS84 position of the draggable left (+1) or right (-1) edge handle at the midpoint of [fromOffset, toOffset].
 */
export function computeEdgeHandlePosition(
  fromOffsetMeters: number,
  toOffsetMeters: number,
  halfWidthMeters: number,
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
  side: 1 | -1,
): [number, number] | null {
  const mid = (fromOffsetMeters + toOffsetMeters) / 2
  const base = interpolatePointAndNormalAtOffset(mid, coords, kmPoints, stationOriginMeters)
  if (!base) return null
  return offsetLngLatByMeters(base.lngLat, base.normalUnit, halfWidthMeters * side)
}

/**
 * Compute symmetric total road width (in meters) from a dragged edge handle position using exact metric distance
 * from the centerline at the active range midpoint (NEVER pixel distance).
 */
export function computeSymmetricWidthFromDrag(
  dragLngLat: [number, number],
  fromOffsetMeters: number,
  toOffsetMeters: number,
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
  surveyWidthMeters?: number | null,
): number | null {
  const mid = (fromOffsetMeters + toOffsetMeters) / 2
  const base = interpolatePointAndNormalAtOffset(mid, coords, kmPoints, stationOriginMeters)
  if (!base) return null
  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((base.lngLat[1] * Math.PI) / 180)
  const dx = (dragLngLat[0] - base.lngLat[0]) * metersPerDegLng
  const dy = (dragLngLat[1] - base.lngLat[1]) * metersPerDegLat
  // Perpendicular metric distance from centerline
  const lateralMeters = Math.abs(dx * base.normalUnit[0] + dy * base.normalUnit[1])
  const maxW = typeof surveyWidthMeters === 'number' && Number.isFinite(surveyWidthMeters) && surveyWidthMeters > 0
    ? surveyWidthMeters
    : 60
  const rawTotal = Math.max(0.5, Math.min(maxW, lateralMeters * 2))
  return Math.round(rawTotal * 10) / 10
}

/**
 * Build real-time GeoJSON preview (symmetric road polygon + highlighted centerline) for [fromOffset, toOffset].
 */
export function buildWidthEditPreviewGeoJSON(
  fromOffsetMeters: number,
  toOffsetMeters: number,
  widthMeters: number,
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
): GeoJSON.FeatureCollection {
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
  if (coords.length < 2 || kmPoints.length !== coords.length) return empty
  const from = Math.min(fromOffsetMeters, toOffsetMeters)
  const to = Math.max(fromOffsetMeters, toOffsetMeters)
  if (!(to > from) || !(widthMeters > 0)) return empty

  const originM = Number.isFinite(stationOriginMeters) ? stationOriginMeters : kmPoints[0] * 1000
  const startKm = (originM + from) / 1000
  const endKm = (originM + to) / 1000

  const startPt = interpolatePointAndNormalAtOffset(from, coords, kmPoints, stationOriginMeters)
  const endPt = interpolatePointAndNormalAtOffset(to, coords, kmPoints, stationOriginMeters)
  if (!startPt || !endPt) return empty

  const subLine: [number, number][] = [startPt.lngLat]
  for (let i = 0; i < coords.length; i++) {
    if (kmPoints[i] > startKm && kmPoints[i] < endKm) {
      subLine.push(coords[i])
    }
  }
  subLine.push(endPt.lngLat)

  const halfW = widthMeters / 2
  const leftEdge: [number, number][] = []
  const rightEdge: [number, number][] = []

  for (let i = 0; i < subLine.length; i++) {
    const prev = subLine[Math.max(0, i - 1)]
    const next = subLine[Math.min(subLine.length - 1, i + 1)]
    const cur = subLine[i]
    const metersPerDegLat = 111320
    const metersPerDegLng = 111320 * Math.cos((cur[1] * Math.PI) / 180)
    const dx = (next[0] - prev[0]) * metersPerDegLng
    const dy = (next[1] - prev[1]) * metersPerDegLat
    const len = Math.hypot(dx, dy) || 1
    const normal: [number, number] = [-dy / len, dx / len]
    leftEdge.push(offsetLngLatByMeters(cur, normal, halfW))
    rightEdge.push(offsetLngLatByMeters(cur, normal, -halfW))
  }

  const ring: [number, number][] = [...leftEdge, ...rightEdge.reverse(), leftEdge[0]]

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { role: 'polygon', widthMeters },
        geometry: { type: 'Polygon', coordinates: [ring] },
      },
      {
        type: 'Feature',
        properties: { role: 'centerline' },
        geometry: { type: 'LineString', coordinates: subLine },
      },
    ],
  }
}

/**
 * Determine whether a segment has uniform width or spans multiple distinct widthProfile intervals.
 * Never returns NaN or averages widths when variable — returns `"Bề rộng thay đổi"`.
 */
export function resolveSegmentWidthInfo(
  fromOffsetMeters: number,
  toOffsetMeters: number,
  widthProfile: ReadonlyArray<WidthInterval> | null | undefined,
): { uniformWidthM: number; isVariableWidth: boolean; label: string } {
  if (!widthProfile || !widthProfile.length || !Number.isFinite(fromOffsetMeters) || !Number.isFinite(toOffsetMeters)) {
    return { uniformWidthM: Number.NaN, isVariableWidth: false, label: 'Chưa có dữ liệu' }
  }
  const overlapping = widthProfile.filter(
    (w) => w.fromOffsetMeters < toOffsetMeters - EPS && w.toOffsetMeters > fromOffsetMeters + EPS,
  )
  if (!overlapping.length) {
    return { uniformWidthM: Number.NaN, isVariableWidth: false, label: 'Chưa có dữ liệu' }
  }
  const firstW = overlapping[0].widthMeters
  const allEqual = overlapping.every((w) => Math.abs(w.widthMeters - firstW) <= 1e-6)
  if (!allEqual) {
    return { uniformWidthM: Number.NaN, isVariableWidth: true, label: 'Bề rộng thay đổi' }
  }
  if (!Number.isFinite(firstW) || firstW <= 0) {
    return { uniformWidthM: Number.NaN, isVariableWidth: false, label: 'Chưa có dữ liệu' }
  }
  return {
    uniformWidthM: firstW,
    isVariableWidth: false,
    label: `${formatQuantity(firstW)} m (±${formatQuantity(firstW / 2)} m)`,
  }
}
