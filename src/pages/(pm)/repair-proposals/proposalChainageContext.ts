import type { BackendDefectDto } from '../../../api/services/surveyService'
import { apiClient } from '../../../api/client'
import { alignmentService } from '../../../api/services/alignmentService'
import { publishedSetForRoute, segmentSetService } from '../../../api/services/segmentSetService'

export async function readProposalMapContext(projectId: string, defectId: string, segmentSetId: string, signal: AbortSignal) {
  const [{ data: defect }, context] = await Promise.all([
    apiClient.get<{ id: string; projectId: string; roadSectionVersionId?: string; segmentId?: string; geometry?: BackendDefectDto['geometry'] }>('/projects/' + projectId + '/defects/' + defectId, { signal }),
    alignmentService.readProjectContext(projectId, signal),
  ])
  if (defect?.id !== defectId || defect.projectId !== projectId) throw new Error('Hồ sơ khiếm khuyết không thuộc phạm vi đang chọn.')
  const roads = context.roadSections.filter(r => r.currentVersionId && r.currentVersionId === defect.roadSectionVersionId)
  if (roads.length !== 1) throw new Error('Chưa xác định duy nhất tuyến hiện hành của khiếm khuyết. Cần đối chiếu hồ sơ hoặc giao đo đạc.')
  const road = roads[0]
  const pins = { projectId, roadSectionId: road.roadSectionId, routeVersionId: road.currentVersionId }
  const [geometry, sets] = await Promise.all([
    alignmentService.readConfirmedGeometry(projectId, road.roadSectionId, road.currentVersionId, signal),
    segmentSetService.list(pins, signal),
  ])
  if (geometry.projectId !== projectId || geometry.roadSectionId !== road.roadSectionId || geometry.routeVersionId !== road.currentVersionId || !geometry.isCurrent) throw new Error('Hình học không khớp phiên bản tuyến hiện hành.')
  const published = publishedSetForRoute(sets, road.currentVersionId)
  if (segmentSetId && published?.id !== segmentSetId) throw new Error('Bộ phân đoạn đang chọn chưa công bố hoặc không thuộc tuyến của khiếm khuyết.')
  const set = published ? (await segmentSetService.read(pins, published.id, signal)).data : null
  if (set && set.status !== 'PUBLISHED') throw new Error('Bộ phân đoạn đã thay đổi trạng thái. Hãy mở lại bản đồ.')
  return { road, geometry, defectGeometry: defect.geometry, segmentSetId: set?.id ?? null, segments: set?.segments ?? [], containing: set?.segments.find(s => s.id === defect.segmentId) }
}
