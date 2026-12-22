import { alignmentService, utmNorthToWgs84, type RoadGeometryVersionView } from './alignmentService'
import { segmentSetService } from './segmentSetService'
import type { FieldTaskDetail } from './fieldTaskReadService'
import { validMapPoint } from '../../utils/fieldTaskMapData'

export async function readTaskMapGeometry(task: FieldTaskDetail, signal: AbortSignal) {
  if (!task.routeVersionId) throw new Error('Chưa có hình học tuyến của nhiệm vụ.')
  const pkg = await alignmentService.fetchGeometryPackage(task.projectId, { routeVersionId: task.routeVersionId, segmentSetId: task.segmentSetId }, signal)
  const geometry = pkg?.route
  if (pkg?.projectId !== task.projectId || !geometry || geometry.projectId !== task.projectId || geometry.routeVersionId !== task.routeVersionId || !geometry.roadSectionId || geometry.sampleOnly) throw new Error('Chưa đọc được hình học đúng phiên bản tuyến của nhiệm vụ.')
  // Historical versions remain valid for display; never substitute currentVersionId.
  const coords = taskMapCoordinates(geometry)
  const [context, set] = await Promise.allSettled([
    alignmentService.readProjectContext(task.projectId, signal),
    task.segmentSetId ? segmentSetService.read({projectId:task.projectId,roadSectionId:geometry.roadSectionId,routeVersionId:task.routeVersionId},task.segmentSetId,signal) : null,
  ])
  signal.throwIfAborted()
  const name = context.status === 'fulfilled' ? context.value.roadSections.find(r=>r.roadSectionId === geometry.roadSectionId)?.name?.trim() || '' : ''
  const warnings = [context.status === 'rejected' ? 'Chưa đọc được tên tuyến.' : '', set.status === 'rejected' ? 'Chưa đọc được phân đoạn đã ghim.' : ''].filter(Boolean)
  const segments = (set.status === 'fulfilled' ? set.value?.data.segments ?? [] : []).flatMap(s => {
    try { return [{...s,wgs84Geometry:{type:'LineString' as const,coordinates:displayCoordinates(s.wgs84Geometry,s.metricGeometry,geometry.engineeringSrid)}}] }
    catch { if (!warnings.includes('Một số phân đoạn chưa có hình học hợp lệ.')) warnings.push('Một số phân đoạn chưa có hình học hợp lệ.'); return [] }
  })
  return { name, coords, segments, geometry, warnings }
}
function displayCoordinates(wgs: RoadGeometryVersionView['wgs84Centerline'] | null, metric: RoadGeometryVersionView['metricCenterline'], srid: number): [number,number][] {
  if (wgs?.type === 'LineString' && wgs.coordinates && wgs.coordinates.length >= 2 && wgs.coordinates.every(validMapPoint)) return wgs.coordinates
  if ((srid !== 32648 && srid !== 32649) || metric?.type !== 'LineString' || !metric.coordinates || metric.coordinates.length < 2 || metric.coordinates.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))) throw new Error('Chưa có hình học tuyến hợp lệ.')
  const coords=metric.coordinates.map(p=>utmNorthToWgs84(...p,srid===32648?48:49))
  if (!coords.every(validMapPoint)) throw new Error('Chưa có tọa độ tuyến hợp lệ.')
  return coords
}
export function taskMapCoordinates(geometry: RoadGeometryVersionView) {
  return displayCoordinates(geometry.wgs84Centerline,geometry.metricCenterline,geometry.engineeringSrid)
}
/** Geometric offsets from PM instructions, not GPS projected/snapped onto the line. */
export function proposedOffsetPoint(geometry: RoadGeometryVersionView, offset: number): [number,number] | null {
  const points=geometry.metricCenterline?.coordinates
  if (geometry.sampleOnly || geometry.metadataStatus !== 'COMPLETE' || ![32648,32649].includes(geometry.engineeringSrid) || !points || points.length<2 || points.some(p=>p.length!==2||!p.every(Number.isFinite)) || !Number.isFinite(offset) || offset<0 || !Number.isFinite(geometry.lengthMeters) || geometry.lengthMeters<=0) return null
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]))
  const total=lengths.reduce((a,b)=>a+b,0)
  if (lengths.some(n=>n<=0)||Math.abs(total-geometry.lengthMeters)>1e-10*Math.max(1,total)||offset>total) return null
  let remaining=offset
  for (let i=0;i<lengths.length;i++) {
    if (remaining<=lengths[i]) {const a=points[i],b=points[i+1],t=remaining/lengths[i];const p=utmNorthToWgs84(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),geometry.engineeringSrid===32648?48:49);return validMapPoint(p)?p:null}
    remaining-=lengths[i]
  }
  return null
}
