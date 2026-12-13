import {isAxiosError} from 'axios'
import type { WidthProfileItem } from './alignmentService'
import {confirmedGeometryDisplay} from '../../pages/(pm)/alignment/confirmedGeometryDisplay'
import {previewCenterlineCoordinates} from '../../pages/(pm)/alignment/alignmentImportHelpers'
import {apiClient} from '../client'
import {useAuthStore} from '../../store/authStore'
import {mapConcurrent} from '../../utils/mapConcurrent'
import {triageGeometryService} from './triageGeometryService'
export const metricLabels:Record<string,string>={reportsReceived:'Phản ánh tiếp nhận',casesByStatus:'Case theo trạng thái',defectsByStatus:'Defect theo trạng thái',surveyTasksByStatus:'Nhiệm vụ khảo sát theo trạng thái',legacyUnclassified:'Nhiệm vụ cũ chưa phân loại',baselineCoverageByBand:'Độ phủ baseline theo dải',verifiedSourceBytes:'Dung lượng nguồn đã xác minh',repairItemsByStatus:'Hạng mục sửa chữa theo trạng thái',repairAcceptanceRate:'Tỷ lệ nghiệm thu sửa chữa',validationMetrics:'Kết quả kiểm định theo lần chạy',projectDistinctDefects:'Defect riêng biệt của dự án',matchedDistinctDefects:'Defect đối chiếu danh tính',explicitSharedParts:'Phần dùng chung được khai báo',segmentRelatedDefects:'Defect liên quan phân đoạn',sourcedAllocatedQuantity:'Khối lượng nguồn đã phân bổ',sourcedUnallocatedQuantity:'Khối lượng nguồn chưa phân bổ'}
export interface ReportingFilters {from?:string;to?:string;routeVersionId?:string;segmentSetId?:string;segmentIds?:string[]}
export interface Metric {code:string;dimensions:{status?:string|null;band?:string|null;routeVersionId?:string|null;segmentSetId?:string|null};value:number|null;unit:string;numerator:number|null;denominator:number|null;periodApplicable:boolean;availability:string;reasonCodes:string[];sourceRefs:Array<{type:string;id:string;version:string}>}
export interface Summary {schemaVersion:string;projectId:string;readAt:string;definitionVersion:string;filters:ReportingFilters;metrics:Metric[];warnings:string[];isolation:string}
export interface ReportItem {id:string;metric:string;type:string;version:string;status?:string|null;routeVersionId?:string|null;segmentSetId?:string|null;segmentId?:string|null;band?:string|null;sizeBytes?:number|null;unit?:string|null;bias?:number|null;mae?:number|null;rmse?:number|null;used?:number|null;excluded?:number|null;measurementType?:string|null}
export interface TimelineItem {eventId:string;occurredAt:string;actorDisplay:string|null;actorId?:string|null;actorKind?:string|null;actorUnavailableReason?:string|null;actorDisplaySemantics?:string|null;action:string;summary:string;source:{type:string;id:string;version:string}}
export interface MapSegment {id:string;routeVersionId:string;segmentSetId:string;roadSectionId:string;name:string;from:number;to:number;length:number;coordinates:[number,number][]}
export interface ReportingGeometry {routes:Array<{id:string;name:string;coordinates:[number,number][];kmPoints?:number[];stationOriginMeters?:number; widthProfile?:WidthProfileItem[]}>;segments:MapSegment[];warnings:string[]}
function scope(){const s=useAuthStore.getState();if(!s.user||!['PROJECT_MANAGER','SUPERVISOR'].includes(s.user.role))throw new Error('Chưa có quyền PM/Giám sát đọc báo cáo.');return `${s.authEpoch}:${s.user.id}:${s.user.role}`}
function active(s:string,signal?:AbortSignal){if(signal?.aborted||scope()!==s)throw new Error('Phạm vi đọc báo cáo đã thay đổi.')}
function filter(f:ReportingFilters){if(!!f.from!==!!f.to||f.from&&(!f.from.endsWith('Z')||!f.to?.endsWith('Z')||!Number.isFinite(Date.parse(f.from))||!Number.isFinite(Date.parse(f.to))||Date.parse(f.from)>=Date.parse(f.to)))throw new Error('Khoảng báo cáo cần đủ Từ–Đến UTC và Từ trước Đến.');if(f.segmentSetId&&!f.routeVersionId||f.segmentIds?.length&&!f.segmentSetId)throw new Error('Chọn tuyến/bộ phân đoạn trước khi lọc đoạn.')}
function availability(a:{availability:string;reasonCodes:string[]}){if(!a||!['AVAILABLE','PARTIAL','UNAVAILABLE'].includes(a.availability)||!Array.isArray(a.reasonCodes))throw new Error('Báo cáo thiếu trạng thái sẵn có/lý do.')}
function merge(a:{availability:string;reasonCodes:string[]}|undefined,b:{availability:string;reasonCodes:string[]}){const order=['AVAILABLE','PARTIAL','UNAVAILABLE'];return{availability:order[Math.max(order.indexOf(a?.availability||'AVAILABLE'),order.indexOf(b.availability))],reasonCodes:[...new Set([...(a?.reasonCodes||[]),...b.reasonCodes])]}}
function line(g:any):[number,number][]{if(g==null||Array.isArray(g.coordinates)&&g.coordinates.length===0)return [];if(g.type!=='LineString'||!Array.isArray(g.coordinates)||g.coordinates.length<2||g.coordinates.some((c:any)=>!Array.isArray(c)||c.length!==2||!c.every(Number.isFinite)||Math.abs(c[0])>180||Math.abs(c[1])>90))throw new Error('Geometry WGS84 server không hợp lệ; không suy tọa độ từ metric.');return g.coordinates}
export const projectReportingService={
 async summary(p:string,f:ReportingFilters,signal?:AbortSignal){filter(f);const s=scope(),{data}=await apiClient.get<Summary>(`/projects/${p}/reports/summary`,{params:f,paramsSerializer:{indexes:null},signal});active(s,signal)
  if(data?.schemaVersion!=='anh02.reporting.v1'||data.projectId!==p||!Array.isArray(data.metrics)||!Array.isArray(data.warnings)||!data.filters||!data.definitionVersion||!data.readAt)throw new Error('Summary sai schema/dự án/phạm vi.')
  for(const field of ['from','to','routeVersionId','segmentSetId'] as const)if((field==='from'||field==='to')?((data.filters[field]?Date.parse(data.filters[field]!):null)!==(f[field]?Date.parse(f[field]!):null)):((data.filters[field]??null)!==(f[field]??null)))throw new Error('Summary trả sai filter.');if(JSON.stringify([...(data.filters.segmentIds||[])].sort())!==JSON.stringify([...(f.segmentIds||[])].sort()))throw new Error('Summary trả sai phân đoạn.')
  for(const m of data.metrics){availability(m);const expected=m.code==='baselineCoverageByBand'||m.code==='repairAcceptanceRate'?'percent':m.code==='verifiedSourceBytes'?'bytes':m.code==='validationMetrics'?'per-run':['sourcedAllocatedQuantity','sourcedUnallocatedQuantity'].includes(m.code)?null:'count';if(expected&&m.unit!==expected)throw new Error('Metric trả sai đơn vị theo định nghĩa.');if(!m.code||!m.dimensions||!m.unit||m.value!==null&&!Number.isFinite(m.value)||!Array.isArray(m.sourceRefs))throw new Error('Metric thiếu dimensions/đơn vị/nguồn hoặc giá trị không hợp lệ.')}
  return data
 },
 async items(p:string,metric:string,f:ReportingFilters,signal?:AbortSignal){filter(f);if(!metricLabels[metric])throw new Error('Chọn metric được contract hỗ trợ.');const s=scope(),items:ReportItem[]=[],seen=new Set<string>();let cursor:string|undefined,availabilityValue:{availability:string;reasonCodes:string[]}|undefined
  do{const {data}=await apiClient.get(`/projects/${p}/reports/items`,{params:{...f,metric,pageSize:100,cursor},paramsSerializer:{indexes:null},signal});active(s,signal);availability(data.availability);availabilityValue=merge(availabilityValue,data.availability)
   if(data.schemaVersion!=='anh02.reporting.v1'||data.metric!==metric||!Array.isArray(data.items)||data.nextCursor!=null&&(typeof data.nextCursor!=='string'||!data.nextCursor))throw new Error('Chi tiết metric sai contract.')
   for(const r of data.items){if(!r.id||r.metric!==metric||!r.type||!r.version||items.some(x=>x.id===r.id))throw new Error('Dòng metric sai reference/version hoặc bị trùng.');items.push(r)}cursor=data.nextCursor||undefined;if(cursor&&seen.has(cursor))throw new Error('Cursor metric lặp.');if(cursor)seen.add(cursor)
  }while(cursor);return {items,availability:availabilityValue!}
 },
 async timeline(p:string,f:ReportingFilters,signal?:AbortSignal) {
  filter(f)
  const session=scope()
  const items:TimelineItem[]=[]
  const events=new Set<string>(), seen=new Set<string>()
  let cursor:string|undefined, restarted=false
  let availabilityValue:{availability:string;reasonCodes:string[]}|undefined
  do {
   active(session,signal)
   const response=await apiClient.get(`/projects/${p}/reports/timeline`,{
    params:{aggregateType:'Project',aggregateId:p,from:f.from,to:f.to,pageSize:100,cursor},signal,
   }).catch(error=>{
    active(session,signal)
    if(cursor&&!restarted&&isAxiosError(error)&&error.response?.status===400&&error.response.data?.code==='cursor_invalid') return null
    throw error
   })
   if(!response) {
    restarted=true
    cursor=undefined
    items.length=0
    events.clear()
    seen.clear()
    availabilityValue=undefined
    continue
   }
   active(session,signal)
   const {data}=response
   availability(data.availability)
   availabilityValue=merge(availabilityValue,data.availability)
   if(data.schemaVersion!=='anh02.reporting.v1'||!Array.isArray(data.items)||data.nextCursor!=null&&(typeof data.nextCursor!=='string'||!data.nextCursor))throw new Error('Lịch sử báo cáo sai contract.')
   for(const row of data.items){
    if(!row.eventId||!row.source?.type||!row.source.id||!row.source.version||!row.occurredAt)throw new Error('Sự kiện thiếu thông tin nguồn hoặc phiên bản.')
    const key=JSON.stringify([row.source.type,row.eventId])
    if(!events.has(key)){events.add(key);items.push(row)}
   }
   cursor=data.nextCursor||undefined
   if(cursor&&seen.has(cursor))throw new Error('Cursor lịch sử lặp.')
   if(cursor)seen.add(cursor)
  }while(cursor||!availabilityValue)
  return {items,availability:availabilityValue,geometryFiltered:!!(f.routeVersionId||f.segmentSetId||f.segmentIds?.length)}
 },
 async geometry(p:string,signal?:AbortSignal):Promise<ReportingGeometry>{
  const s=scope(),roads=await triageGeometryService.routes(p,signal);active(s,signal)
  const roadResults=await mapConcurrent(roads,3,async road=>{
   const [geometryResponse, sets] = await Promise.all([
    apiClient.get(`/projects/${p}/road-sections/${road.roadSectionId}/versions/${road.currentVersionId}/geometry`, { signal }),
    triageGeometryService.sets(p, road, signal),
   ])
   active(s, signal)
   const route = geometryResponse.data
   if(route?.projectId!==p||route.roadSectionId!==road.roadSectionId||route.routeVersionId!==road.currentVersionId)throw new Error('Tuyến sai project/reference.')
   const display=confirmedGeometryDisplay(route)
   const coordinates=line({type:'LineString',coordinates:display.coordinates})
   const warning=!coordinates.length?`Chưa thể định vị tuyến ${road.name||road.code} với hệ tọa độ hiện có.`:undefined
   const setPayloads=await mapConcurrent(sets,3,async set=>{
    const {data}=await apiClient.get(`/projects/${p}/road-sections/${road.roadSectionId}/versions/${road.currentVersionId}/segment-sets/${set.id}`,{signal});active(s,signal)
    if(data?.id!==set.id||data.routeVersionId!==road.currentVersionId||data.status!=='PUBLISHED'||!Array.isArray(data.segments))throw new Error('Bộ phân đoạn sai tuyến hoặc không còn PUBLISHED.')
    return {set,data}
   },signal)
   return {road,route,coordinates,kmPoints:display.kmPoints,warning,setPayloads}
  },signal)
  const result:ReportingGeometry={routes:[],segments:[],warnings:[]}
  for(const {road,route,coordinates,kmPoints,warning,setPayloads} of roadResults){
   const profile: WidthProfileItem[] | undefined = route.isCurrent === true && !route.sampleOnly && Array.isArray(route.widthProfile)
    ? route.widthProfile : undefined
   result.routes.push({id:road.currentVersionId,name:road.name||road.code,coordinates,kmPoints,
    stationOriginMeters: Number.isFinite(route.stationOriginMeters) ? route.stationOriginMeters : undefined,
    widthProfile: profile})
   if(warning)result.warnings.push(warning)
   for(const {set,data} of setPayloads){
    for(const part of data.segments){if(!part.id||result.segments.some(x=>x.id===part.id)||![part.startStationMeters,part.endStationMeters,part.lengthMeters].every(Number.isFinite))throw new Error('Phân đoạn thiếu ID/lý trình/chiều dài.');result.segments.push({id:part.id,routeVersionId:road.currentVersionId,segmentSetId:set.id,roadSectionId:road.roadSectionId,name:`${road.name||road.code} · Đoạn ${part.sequence}`,from:part.startStationMeters,to:part.endStationMeters,length:part.lengthMeters,coordinates:part.wgs84Geometry?line(part.wgs84Geometry):route.engineeringSrid===32648?line({type:'LineString',coordinates:previewCenterlineCoordinates(part.metricGeometry?.coordinates,route.engineeringSrid)}):[]})}
   }
  }
  return result
 }
}
