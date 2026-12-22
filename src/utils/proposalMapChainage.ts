import type { RoadGeometryVersionView } from '../api/services/alignmentService'

type Point = [number, number]
export interface ChainageSelection { geometricOffsetMeters: number; stationMeters: number; metricPoint: Point }
// Display eligibility deliberately does not depend on stationing metadata.
export function metricMapCoordinates(geometry: RoadGeometryVersionView) {
  const coords = geometry.metricCenterline?.coordinates
  if (geometry.engineeringSrid !== 32648 || geometry.metricCenterline?.type !== 'LineString' || !coords || coords.length < 2 ||
      coords.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) {
    throw new Error('Chưa có hình học tuyến hợp lệ để hiển thị bản đồ.')
  }
  return coords
}
export function chainageReference(geometry: RoadGeometryVersionView) {
  const coords = metricMapCoordinates(geometry)
  const calibration = geometry.chainageCalibration
  if (!geometry.isCurrent || geometry.sampleOnly || geometry.metadataStatus !== 'COMPLETE' ||
      !Number.isFinite(geometry.lengthMeters) || geometry.lengthMeters <= 0) {
    throw new Error('Hồ sơ tuyến chưa đủ để tính lý trình. Hãy bổ sung hồ sơ hoặc giao đo đạc.')
  }
  const offsets = [0]
  for (let i = 1; i < coords.length; i++) {
    const length = Math.hypot(coords[i][0] - coords[i-1][0], coords[i][1] - coords[i-1][1])
    if (!length) throw new Error('Tim tuyến có cạnh rỗng; chưa thể gợi ý lý trình.')
    offsets.push(offsets[i-1] + length)
  }
  // Never rescale a tessellated/display polyline to manufacture canonical offsets.
  const tolerance = 1e-10 * Math.max(1, geometry.lengthMeters)
  if (Math.abs(offsets.at(-1)! - geometry.lengthMeters) > tolerance) throw new Error('Chiều dài tim tuyến metric chưa khớp chiều dài chuẩn; không tự chuyển đổi lý trình.')
  if (calibration == null) {
    const origin = geometry.stationOriginMeters
    if (typeof origin !== 'number' || !Number.isFinite(origin)) throw new Error('Thiếu mốc đầu tuyến. Hãy bổ sung hồ sơ hoặc giao đo đạc.')
    return { coords, offsets, controls: [], sourceReference: '', stationOriginMeters: origin }
  }
  const controls = calibration.controls
  if (!calibration.sourceReference?.trim() || !controls || controls.length < 2 ||
      controls.some((c,i) => ![c.geometricOffsetMeters,c.stationMeters].every(Number.isFinite) ||
        (i > 0 && (c.geometricOffsetMeters <= controls[i-1].geometricOffsetMeters || c.stationMeters <= controls[i-1].stationMeters))) ||
      controls[0].geometricOffsetMeters !== 0 || Math.abs(controls.at(-1)!.geometricOffsetMeters - geometry.lengthMeters) > tolerance) {
    throw new Error('Mốc hiệu chỉnh thiếu hoặc không hợp lệ. Hãy bổ sung hồ sơ hoặc giao đo đạc.')
  }
  return { coords, offsets, controls, sourceReference: calibration.sourceReference, stationOriginMeters: undefined }
}
export function projectChainage(reference: ReturnType<typeof chainageReference>, point: Point): ChainageSelection {
  if (!point.every(Number.isFinite)) throw new Error('Điểm chọn không hợp lệ.')
  const candidates = reference.coords.slice(1).map((b, i) => {
    const a = reference.coords[i], dx = b[0]-a[0], dy = b[1]-a[1]
    const t = Math.max(0, Math.min(1, ((point[0]-a[0])*dx + (point[1]-a[1])*dy) / (dx*dx+dy*dy)))
    const metricPoint: Point = [a[0]+t*dx, a[1]+t*dy]
    return { metricPoint, distance: Math.hypot(point[0]-metricPoint[0],point[1]-metricPoint[1]),
      geometricOffsetMeters: reference.offsets[i]+t*(reference.offsets[i+1]-reference.offsets[i]) }
  }).sort((a,b) => a.distance-b.distance)
  const best = candidates[0]
  if (candidates.some(c => Math.abs(c.distance-best.distance) < 1e-6 && Math.abs(c.geometricOffsetMeters-best.geometricOffsetMeters) > 1e-6)) {
    throw new Error('Điểm chọn tương ứng nhiều vị trí trên tuyến; chọn lại ở nhánh rõ ràng hơn.')
  }
  if (reference.stationOriginMeters !== undefined) return { geometricOffsetMeters: best.geometricOffsetMeters,
    stationMeters: reference.stationOriginMeters + best.geometricOffsetMeters, metricPoint: best.metricPoint }
  const { controls } = reference
  const end = controls.findIndex((c,i) => i > 0 && c.geometricOffsetMeters >= best.geometricOffsetMeters)
  if (end < 1) throw new Error('Điểm chọn nằm ngoài mốc hiệu chỉnh; không ngoại suy lý trình.')
  const a = controls[end-1], b = controls[end]
  const stationMeters = a.stationMeters + (best.geometricOffsetMeters-a.geometricOffsetMeters) * (b.stationMeters-a.stationMeters)/(b.geometricOffsetMeters-a.geometricOffsetMeters)
  return { geometricOffsetMeters: best.geometricOffsetMeters, stationMeters, metricPoint: best.metricPoint }
}
export function confirmedProposalRange(start: Pick<ChainageSelection, 'stationMeters'> | null, end: Pick<ChainageSelection, 'stationMeters'> | null, bounds?: { min: number; max: number }) {
  if (!start || !end || !bounds || ![start.stationMeters,end.stationMeters,bounds.min,bounds.max].every(Number.isFinite) ||
      start.stationMeters < Math.max(0,bounds.min) || end.stationMeters > bounds.max || end.stationMeters <= start.stationMeters) {
    throw new Error('Chọn điểm đầu và điểm cuối tăng dần, trong phạm vi lý trình hợp lệ.')
  }
  return { fromMeters: String(start.stationMeters), toMeters: String(end.stationMeters) }
}

export function proposalRangeAroundStation(station: number, before: number, after: number, bounds: { min: number; max: number }) {
  if (![station, before, after].every(Number.isFinite) || before < 0 || after < 0 || before + after <= 0) {
    throw new Error('Nhập khoảng trước và sau điểm lỗi. Tổng hai khoảng phải lớn hơn 0.')
  }
  const start = station - before, end = station + after
  confirmedProposalRange({ stationMeters: start }, { stationMeters: end }, bounds)
  return confirmedProposalRange({ stationMeters: Number(start.toFixed(3)) }, { stationMeters: Number(end.toFixed(3)) }, bounds)
}

// Display-only: retain full station precision in selections and payloads.
export function stationKmLabel(station: number) {
  const whole = Math.floor(station)
  const km = Math.floor(whole / 1000)
  return `Km ${km}+${String(whole - km * 1000).padStart(3, '0')}`
}
export function validateChainagePick(target: 'start' | 'end', selected: Pick<ChainageSelection, 'stationMeters'>, start: Pick<ChainageSelection, 'stationMeters'> | null, end: Pick<ChainageSelection, 'stationMeters'> | null) {
  if (!Number.isFinite(selected.stationMeters)) throw new Error('Điểm chọn không hợp lệ.')
  if (target === 'end' && start && selected.stationMeters <= start.stationMeters) throw new Error(`Điểm cuối phải có lý trình lớn hơn ${start.stationMeters} m.`)
  if (target === 'start' && end && selected.stationMeters >= end.stationMeters) throw new Error(`Điểm đầu phải có lý trình nhỏ hơn ${end.stationMeters} m.`)
}
export function chainageAtStation(reference: ReturnType<typeof chainageReference>, stationMeters: number): ChainageSelection {
  let offset: number
  if (reference.stationOriginMeters !== undefined) offset = stationMeters - reference.stationOriginMeters
  else {
    const { controls } = reference
    const i = controls.findIndex((c,i) => i > 0 && c.stationMeters >= stationMeters)
    if (i < 1 || stationMeters < controls[0].stationMeters) throw new Error('Lý trình ngoài mốc hiệu chỉnh; không ngoại suy.')
    const a = controls[i-1], b = controls[i]
    offset = a.geometricOffsetMeters + (stationMeters-a.stationMeters)*(b.geometricOffsetMeters-a.geometricOffsetMeters)/(b.stationMeters-a.stationMeters)
  }
  if (!Number.isFinite(offset) || offset < 0 || offset > reference.offsets.at(-1)!) throw new Error('Lý trình ngoài phạm vi tuyến.')
  const i = reference.offsets.findIndex((value,i) => i > 0 && value >= offset)
  const a = reference.coords[i-1], b = reference.coords[i]
  const t = (offset-reference.offsets[i-1])/(reference.offsets[i]-reference.offsets[i-1])
  return {stationMeters, geometricOffsetMeters: offset, metricPoint: [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])]}
}
/** locationProof is geometric offset, never calibrated station. */
export function chainageAtOffset(reference: ReturnType<typeof chainageReference>, offset: number): ChainageSelection {
  if (!Number.isFinite(offset) || offset < 0 || offset > reference.offsets.at(-1)!) throw new Error('Khoảng dọc ngoài phạm vi tuyến.')
  const i = reference.offsets.findIndex((value,i) => i > 0 && value >= offset)
  const a = reference.coords[i-1], b = reference.coords[i]
  const t = (offset-reference.offsets[i-1])/(reference.offsets[i]-reference.offsets[i-1])
  return projectChainage(reference, [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])])
}
export function selectedMetricLine(reference: ReturnType<typeof chainageReference>, start: ChainageSelection, end: ChainageSelection): Point[] {
  return [start.metricPoint, ...reference.coords.filter((_,i) => reference.offsets[i] > start.geometricOffsetMeters && reference.offsets[i] < end.geometricOffsetMeters), end.metricPoint]
}

/** Snap station, then invert the verified reference so the visible marker and payload agree. */
export function snapChainage(reference: ReturnType<typeof chainageReference>, point: Point, bounds?: { min: number; max: number }): ChainageSelection {
  const projected = projectChainage(reference, point)
  const first = reference.stationOriginMeters ?? reference.controls[0].stationMeters
  const last = reference.stationOriginMeters !== undefined ? first + reference.offsets.at(-1)! : reference.controls.at(-1)!.stationMeters
  if (bounds && ![bounds.min, bounds.max].every(Number.isFinite)) throw new Error('Phạm vi lý trình không hợp lệ.')
  const min = Math.ceil(Math.max(first, bounds?.min ?? first))
  const max = Math.floor(Math.min(last, bounds?.max ?? last))
  if (min > max) throw new Error('Phạm vi này không có mốc nguyên mét hợp lệ. Hãy chọn phạm vi khác.')
  return chainageAtStation(reference, Math.max(min, Math.min(max, Math.round(projected.stationMeters))))
}
