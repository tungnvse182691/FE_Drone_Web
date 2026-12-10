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
