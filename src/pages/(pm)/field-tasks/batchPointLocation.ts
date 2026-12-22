import { wgs84ToUtm48N, type RoadGeometryVersionView } from '@/api/services/alignmentService'
import { defectSourceGps, defectSourcesService, droneSourceGps, type DefectSourceItem } from '@/api/services/defectSourcesService'
import { exportError } from '@/api/services/projectExportService'
import type { BackendDefectDto } from '@/api/services/surveyService'
import type { TriageSegment } from '@/api/services/triageGeometryService'
import type { FieldTaskDetail, FieldSubmission } from '@/api/services/fieldTaskReadService'
import { chainageAtOffset, chainageReference, projectChainage, snapChainage, type ChainageSelection } from '@/utils/proposalMapChainage'
import { parseTaskLocation, type ProposedLocation } from '@/utils/taskLocationInstructions'
import { defectGpsPoint } from '../drone-review/detectionLocation'

type SourcePage = Awaited<ReturnType<typeof defectSourcesService.page>>
interface BatchPointGps { lat: number; lng: number; isDroneReference: boolean }

export function batchRecordGps(geometry: BackendDefectDto['geometry']): BatchPointGps | null {
  const point = defectGpsPoint(geometry)
  return point ? { ...point, isDroneReference: false } : null
}

export function batchSourceGps(page?: SourcePage, items = page?.items): BatchPointGps | null {
  const official = page && defectSourceGps(page.location)
  const coordinates = official || (items && droneSourceGps(items))
  if (!coordinates) return null
  const [lat, lng] = coordinates.split(',').map(Number)
  return { lat, lng, isDroneReference: !official }
}

export async function readBatchPointGps(projectId: string, defect: BackendDefectDto, signal: AbortSignal) {
  const official = batchRecordGps(defect.geometry)
  if (official) return official
  const visited = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await defectSourcesService.page(projectId, defect.id, cursor, signal)
    const gps = batchSourceGps(page)
    if (gps) return gps
    cursor = page.nextCursor || undefined
    if (cursor && visited.has(cursor)) throw new Error('Danh sách nguồn lỗi trả lặp trang.')
    if (cursor) visited.add(cursor)
  } while (cursor)
  return null
}

export function evaluateBatchPointLocation(gps: BatchPointGps, geometry: RoadGeometryVersionView, segments: Omit<TriageSegment, 'id'>[], snapToMeter = true) {
  if (gps.lng < 102 || gps.lng > 108 || gps.lat < 0 || gps.lat > 84) {
    return {
      gps,
      candidate: null as ProposedLocation | null,
      reason: 'Tọa độ này nằm ngoài vùng chiếu của tuyến nên chưa thể chọn lý trình.',
      reference: null,
    }
  }
  let ref: ReturnType<typeof chainageReference>
  try {
    ref = chainageReference(geometry)
  } catch (e) {
    return {
      gps,
      candidate: null as ProposedLocation | null,
      reason: exportError(e),
      reference: null,
    }
  }
  try {
    const utm = wgs84ToUtm48N(gps.lng, gps.lat)
    const location = snapToMeter ? snapChainage(ref, [utm.x, utm.y]) : projectChainage(ref, [utm.x, utm.y])
    return { gps, candidate: batchLocationAt(location, segments), reason: '', reference: ref }
  } catch (e) {
    return {
      gps,
      candidate: null as ProposedLocation | null,
      reason: exportError(e),
      reference: ref,
    }
  }
}

export function batchLocationAt(point: ChainageSelection, segments: Omit<TriageSegment, 'id'>[]): ProposedLocation {
  const matches = segments.filter(segment => segment.startStationMeters != null && segment.endStationMeters != null &&
    point.stationMeters >= segment.startStationMeters && point.stationMeters <= segment.endStationMeters)
  return {
    kind: 'measure',
    stationMeters: point.stationMeters,
    geometricOffsetMeters: point.geometricOffsetMeters,
    segmentSequence: matches.length === 1 ? matches[0].sequence : null,
  }
}

export async function normalPointStation(task: FieldTaskDetail, submission: FieldSubmission, defect: BackendDefectDto,
  geometry: RoadGeometryVersionView, signal: AbortSignal) {
  if (task.projectId !== defect.projectId || task.defectId !== defect.id || task.id !== submission.taskId ||
    task.latestSubmissionId !== submission.id || task.routeVersionId !== geometry.routeVersionId)
    throw new Error('Vị trí đo không khớp hồ sơ đang chọn.')

  const target = task.defectTarget
  const hasTarget = target && Number.isFinite(target.latitude) && Number.isFinite(target.longitude) &&
    target.longitude >= 102 && target.longitude <= 108 && target.latitude >= 0 && target.latitude <= 84
  const gps = hasTarget ? { lat: target.latitude, lng: target.longitude, isDroneReference: false }
    : await readBatchPointGps(task.projectId, defect, signal)
  if (!gps || gps.isDroneReference) {
    const observed = submission.locationProof?.observedChainageMeters
    if (typeof observed === 'number' && Number.isFinite(observed)) {
      const location = chainageAtOffset(chainageReference(geometry), observed)
      return { station: location.stationMeters, source: 'Vị trí Crew đã đo' }
    }
    const proposed = parseTaskLocation(task.instructions ?? '', task.mode).location
    if (proposed?.kind === 'measure') {
      const location = chainageAtOffset(chainageReference(geometry), proposed.geometricOffsetMeters)
      if (Math.abs(location.stationMeters - proposed.stationMeters) > 0.001)
        throw new Error('Vị trí đã giao đo không khớp lý trình tuyến. Hãy kiểm tra trên bản đồ.')
      return { station: proposed.stationMeters, source: 'Vị trí PM đã giao đo' }
    }
  }
  if (!gps) throw new Error('Chưa có vị trí trong hồ sơ và bản đo. Chọn phạm vi riêng trên bản đồ.')
  const { candidate, reason } = evaluateBatchPointLocation(gps, geometry, [], false)
  if (!candidate) throw new Error(reason)
  const source = gps.isDroneReference ? 'GPS Drone tham khảo, cần đối chiếu' : hasTarget ? 'GPS lỗi trong nhiệm vụ' : 'GPS hồ sơ lỗi'
  return { station: candidate.stationMeters, source }
}
