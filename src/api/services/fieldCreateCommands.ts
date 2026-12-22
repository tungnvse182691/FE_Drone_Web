import type { Mode } from './fieldPolicyR2'
import {serializeTaskLocation,parseTaskLocation,type ProposedLocation} from '../../utils/taskLocationInstructions'
import {chainageReference,chainageAtStation} from '../../utils/proposalMapChainage'
import {apiClient} from '../client'
import {useAuthStore} from '../../store/authStore'
import {RoleCode} from '../../types/enums'
import {projectService} from './projectService'
import {defectSourcesService,type DefectSourceItem} from './defectSourcesService'
import {triageGeometryService,type TriageGeometryPins} from './triageGeometryService'
import {fieldTaskReadService,type FieldTaskDetail} from './fieldTaskReadService'
import {surveyService} from './surveyService'
import {isFieldMeasurementCode} from './fieldMeasurementTypes'
import {taskAssigneeDisplayName} from './taskAssigneeService'
import { dueAtValidationMessage } from '../../utils/errorNormalizer'
import {formatFieldDueAt,parseFieldDueAt} from '../../utils/fieldDueAt'
// Lỗi nhập liệu do FE tự kiểm (KHÁC lỗi máy chủ/CSDL): UI hiển thị theo trường, không gán cho máy chủ.
export class FieldInputError extends Error{constructor(message:string){super(message);this.name='FieldInputError'}}
export interface FieldDefectOption {id:string;code:string;project_id:string;defect_type:string;severity:string|null;status:string;version:string;route_version_id:string}
export interface FieldCreateChoice extends Mode {defectId:string;defectVersion:string;assignedToUserId:string;requiredMeasurementType:number;measurementScope?:string;instructions:string;proposedLocation?:ProposedLocation;dueAt:string;routeVersionId?:string;pins?:TriageGeometryPins}
interface Intent {projectId:string;input:FieldCreateChoice;body:Mode & {defectId:string;defectVersion:string;routeVersionId:string;segmentSetId?:string;crsProfileRevisionId?:string|null;layoutRevisionId?:null;slabId?:null;mapPublicationId?:null;purpose:string;requiredMeasurementType:number;measurementScope:string;instructions:string;assignedToUserId:string;dueAt:string;sourceKind:string;surveyId?:string;fieldDiscoveryId?:string};key:string;received?:boolean;receipt?:FieldTaskDetail}
const busy=new Set<string>(),journal=(p:string)=>`rg_field_create_${useAuthStore.getState().user?.id}_${p}`
function actor(){const s=useAuthStore.getState();if(s.user?.role!==RoleCode.PROJECT_MANAGER)throw new Error('Chỉ PM được tạo FIELD từ Defect đã ghi nhận.');return `${s.authEpoch}:${s.user.id}`}
function active(s:string,signal?:AbortSignal){if(signal?.aborted||s!==actor())throw new Error('Phiên tạo FIELD đã thay đổi.')}
/** datetime-local FIELD forms send a required datetime. Existing journal entries retain their original wire values. */
export function fieldDueError(value:string):string {
 return !value ? 'Vui lòng chọn hạn xử lý.' : !Number.isFinite(parseFieldDueAt(value)) ? 'Hạn xử lý không hợp lệ.' : ''
}
export const fieldCreateCommands={
 pending(project:string):Intent|null {const raw=sessionStorage.getItem(journal(project));if(!raw)return null;const c=JSON.parse(raw) as Intent;if(c.projectId!==project||!c.key||!c.input?.defectId||!c.body?.defectVersion||c.body.defectId!==c.input.defectId)throw new Error('Journal tạo FIELD sai phạm vi.');return c},
 async defects(project:string,signal?:AbortSignal):Promise<FieldDefectOption[]>{const s=actor(),rows:FieldDefectOption[]=[],seen=new Set<string>();let cursor:string|undefined
  do{const {data}=await apiClient.get(`/projects/${project}/defects`,{params:{pageSize:100,cursor},signal});active(s,signal);if(!Array.isArray(data?.items)||data.nextCursor!=null&&(typeof data.nextCursor!=='string'||!data.nextCursor))throw new Error('Danh mục Defect sai contract.');for(const d of data.items){if(!d.id||d.projectId!==project||!d.version||!d.roadSectionVersionId||rows.some(r=>r.id===d.id))throw new Error('Defect thiếu reference/version hoặc sai dự án.');rows.push({id:d.id,code:`#DEF-${d.id.slice(0,8).toUpperCase()}`,project_id:d.projectId,defect_type:d.defectTypeCode||'',severity:d.severity??null,status:d.status||'',version:d.version,route_version_id:d.roadSectionVersionId})}cursor=data.nextCursor||undefined;if(cursor&&seen.has(cursor))throw new Error('Cursor Defect lặp.');if(cursor)seen.add(cursor)}while(cursor)
  return rows
 },
 async crews(project:string,signal?:AbortSignal){const s=actor(),rows=await projectService.fetchProjectMembers(project,false,signal);active(s,signal);return rows.filter(r=>r.role==='CREW'&&r.status==='ACTIVE').map(r=>({id:r.userId,name:taskAssigneeDisplayName(r.displayName)}))},
 /** Resolve the accepted source from server facts; never assume every Defect came from a Report. */
 async source(project:string,defectId:string,signal?:AbortSignal):Promise<{sourceKind:'REPORTER'|'SURVEY'|'FIELD_OBSERVATION';surveyId?:string;fieldDiscoveryId?:string}>{
  const s = actor()
  const sources = await defectSourcesService.allSources(project, defectId, signal)
  active(s,signal)
  const creators: DefectSourceItem[] = []
  for (const source of sources) {
   if (source.sourceKind === 'FIELD_OBSERVATION') {
    const { data: observation } = await apiClient.get<{ id: string; projectId: string; defectId?: string; state: string }>(
      '/projects/' + encodeURIComponent(project) + '/field-observations/' + encodeURIComponent(source.sourceId), { signal }
    )
    active(s,signal)
    if (observation.id !== source.sourceId || observation.projectId !== project || observation.defectId !== defectId)
     throw new Error('Nguồn Crew không còn liên kết với khiếm khuyết đã chọn.')
    if (['KEEP_NEW', 'FAST_TRACK_READY'].includes(observation.state)) creators.push(source)
    continue
   }
   const decision = await surveyService.getCurrentCandidateDecision(project, source.sourceKind, source.sourceId, signal)
   active(s,signal)
   // Nguồn AI cũ có thể được BE liệt kê theo SourceAIDetectionId dù chưa có quyết định.
   if (!decision && source.sourceKind === 'AI_DETECTION') continue
   if (!decision || decision.sourceKind !== source.sourceKind || decision.sourceId !== source.sourceId || decision.defectId !== defectId) {
    throw new Error('Nguồn không còn liên kết với khiếm khuyết đã chọn. Hãy đọc lại trước khi tạo FIELD.')
   }
   if (decision.decision === 'KEEP_NEW') creators.push(source)
  }
  if (!creators.length) throw new Error('Khiếm khuyết chưa có nguồn KEEP_NEW đang hiệu lực để tạo FIELD.')
  if (creators.length > 1) throw new Error('Có nhiều nguồn KEEP_NEW. Máy chủ chưa xác định duy nhất nguồn tạo khiếm khuyết.')
  const [creator] = creators
  if (creator.sourceKind === 'REPORT') return { sourceKind: 'REPORTER' }
  if (creator.sourceKind === 'FIELD_OBSERVATION') return { sourceKind: 'FIELD_OBSERVATION', fieldDiscoveryId: creator.sourceId }
  // KEEP_NEW in the backend creates the AI Defect with this detection as SourceAIDetectionId.
  const facts = await surveyService.getAiCandidateFacts(project, creator.sourceId, signal)
  active(s,signal)
  if (facts?.projectId !== project || facts.detectionId !== creator.sourceId || !facts.datasetVersionId) {
   throw new Error('Ứng viên AI sai dự án, sai phát hiện hoặc thiếu datasetVersionId.')
  }
  const { data: dataset } = await apiClient.get<{ id: string; projectId: string; dataVersionId: string; surveyId?: string | null }>(
   `/datasets/${encodeURIComponent(facts.datasetVersionId)}`, { signal }
  )
  active(s,signal)
  if (dataset?.id !== facts.datasetVersionId || dataset.projectId !== project || dataset.dataVersionId !== facts.datasetVersionId) {
   throw new Error('Dataset không khớp dự án hoặc phiên bản dữ liệu của phát hiện AI.')
  }
  if (!dataset.surveyId) throw new Error('Dataset của phát hiện AI thiếu surveyId để tạo FIELD.')
  return { sourceKind: 'SURVEY', surveyId: dataset.surveyId }
 },
 async request(project:string,input:FieldCreateChoice){
  const s=actor(),k=journal(project),held=this.pending(project)
  if(held&&JSON.stringify(held.input)!==JSON.stringify(input))throw new Error('Giữ nguyên key/body của yêu cầu tạo FIELD đang chờ.')
  const routeVersionId=input.routeVersionId||input.pins?.routeVersionId
  {const missing:string[]=[];if(!input.defectId||!input.defectVersion)missing.push('Khiếm khuyết (Defect OPEN)');if(!input.assignedToUserId)missing.push('Kỹ sư / Tổ đo đạc (Crew)');if(!isFieldMeasurementCode(input.requiredMeasurementType))missing.push('Chỉ số cần đo (mã 1–6)');if(!held&&!Number.isFinite(parseFieldDueAt(input.dueAt)))missing.push('Hạn xử lý');if(!routeVersionId)missing.push('Tuyến của khiếm khuyết');if(!held&&(!input.pins?.segmentSetId||!/^[a-f0-9]{64}$/i.test(input.pins.geometryVersion)||input.pins.routeVersionId!==routeVersionId))missing.push('Phạm vi hình học đã công bố (bộ phân đoạn)');if(missing.length)throw new FieldInputError('Chưa nhập hoặc nhập sai: '+missing.join('; ')+'.')}
  if(busy.has(k))throw new Error('Đang tạo FIELD.');busy.add(k)
  let c=held
  try{
   if(!c){const defect=(await apiClient.get(`/projects/${project}/defects/${input.defectId}`)).data;active(s);if(defect?.id!==input.defectId||defect.projectId!==project||String(defect.status).toUpperCase()!=='OPEN'||defect.version!==input.defectVersion||defect.roadSectionVersionId!==routeVersionId)throw new Error('Defect/project/version/tuyến đã thay đổi; đọc lại rồi xác nhận lựa chọn mới.')
    const source=await this.source(project,input.defectId);active(s)
    if(!(await this.crews(project)).some(r=>r.id===input.assignedToUserId))throw new Error('Crew không còn trong danh sách thành viên ACTIVE của dự án.')
    const roads=await triageGeometryService.routes(project);active(s);const road=roads.find(r=>r.currentVersionId===routeVersionId);if(!road)throw new Error('Chưa đối chiếu được tuyến của Defect trong danh mục; không tự thay phiên bản tuyến.')
    const route=(await apiClient.get(`/projects/${project}/road-sections/${road.roadSectionId}/versions/${routeVersionId}/geometry`)).data;active(s)
    if(route?.projectId!==project||route.roadSectionId!==road.roadSectionId||route.routeVersionId!==routeVersionId||!Object.prototype.hasOwnProperty.call(route,'crsProfileRevisionId')||route.crsProfileRevisionId!==null&&(typeof route.crsProfileRevisionId!=='string'||!route.crsProfileRevisionId))throw new Error('GET tuyến thiếu hoặc sai reference CRS; chưa tạo FIELD.')
    if(input.pins){const sets=await triageGeometryService.sets(project,road);active(s);if(!sets.some(r=>r.id===input.pins!.segmentSetId))throw new Error('Bộ phân đoạn không còn PUBLISHED.');const geometry=await triageGeometryService.package(project,road,input.pins.segmentSetId);active(s);if(geometry.geometryVersion!==input.pins.geometryVersion)throw new Error('Hash package đã thay đổi; chọn lại phạm vi trước khi tạo FIELD.')}
    if (input.proposedLocation) {
      if (input.proposedLocation.segmentSequence !== null) {
        if (!input.pins?.segmentSetId) throw new FieldInputError('Phân đoạn đề xuất chưa ghim vào nhiệm vụ. Chọn lại vị trí sau khi chọn bộ phân đoạn.')
        const snapshot = await triageGeometryService.package(project,road,input.pins.segmentSetId); active(s)
        const matches = snapshot.segments?.filter(segment => typeof segment.startStationMeters === 'number' && typeof segment.endStationMeters === 'number' && input.proposedLocation!.stationMeters >= segment.startStationMeters && input.proposedLocation!.stationMeters <= segment.endStationMeters) ?? []
        if (matches.length !== 1 || matches[0].sequence !== input.proposedLocation.segmentSequence) throw new FieldInputError('Phân đoạn đề xuất đã thay đổi. Chọn lại vị trí trên bản đồ.')
      }
      const selected = chainageAtStation(chainageReference(route), input.proposedLocation.stationMeters)
      if (Math.abs(selected.geometricOffsetMeters-input.proposedLocation.geometricOffsetMeters) > 1e-8) throw new FieldInputError('Vị trí đã chọn không còn khớp tuyến. Hãy chọn lại trên bản đồ.')
    }
    const mode: Mode = input.measurementExecutionMode ? { measurementExecutionMode: input.measurementExecutionMode, policySetRevisionId: input.policySetRevisionId } : {}
    const resolveScope = mode.measurementExecutionMode ? await (await import('./fieldPolicyR2')).assignmentScope(project, mode) : undefined
    const measurementScope = mode.policySetRevisionId && resolveScope ? resolveScope(road.roadSectionId, input.pins!,
      (await triageGeometryService.package(project, road, input.pins!.segmentSetId)).segments,
      input.proposedLocation?.stationMeters, defect.defectTypeCode) : '{}'
    active(s)
    const instructions=serializeTaskLocation(input.proposedLocation ?? null,[input.measurementScope?.trim(),input.instructions.trim()].filter(Boolean).join('\n'))
    if(instructions.length>1000)throw new FieldInputError('Ghi chú chỉ dẫn vượt quá 1000 ký tự.')
    c={projectId:project,input:JSON.parse(JSON.stringify(input)),body:{defectId:input.defectId,defectVersion:input.defectVersion,routeVersionId:routeVersionId!,segmentSetId:input.pins!.segmentSetId,layoutRevisionId:null,slabId:null,mapPublicationId:null,crsProfileRevisionId:route.crsProfileRevisionId,purpose:'PRE_MEASUREMENT',requiredMeasurementType:input.requiredMeasurementType,measurementScope,...mode,instructions,assignedToUserId:input.assignedToUserId,dueAt:formatFieldDueAt(input.dueAt),...source},key:crypto.randomUUID()};sessionStorage.setItem(k,JSON.stringify(c))
   }
   // Never rewrite an existing unknown command, even if its original scope was invalid.
   if(!c.received){let scope:unknown;try{scope=JSON.parse(c.body.measurementScope)}catch{throw new Error('Journal cũ chứa measurementScope không hợp lệ; giữ nguyên body/key để đối chiếu, không POST lại.')};if(!scope||typeof scope!=='object'||Array.isArray(scope))throw new Error('Journal cũ không chứa scope object; giữ nguyên body/key để đối chiếu.')}
   if(!c.received){const r=await apiClient.post(`/projects/${project}/field-inspection-tasks`,c.body,{headers:{'Idempotency-Key':c.key},transformRequest:[(body:unknown)=>{active(s);return JSON.stringify(body)}]});active(s);c.received=true;c.receipt=r.data;sessionStorage.setItem(k,JSON.stringify(c))}
   const receipt=c.receipt;if(!receipt?.id||receipt.projectId!==project||receipt.defectId!==input.defectId||receipt.assignedToUserId!==input.assignedToUserId||receipt.routeVersionId!==c.body.routeVersionId||(receipt.segmentSetId??null)!==(c.body.segmentSetId??null)||(receipt.crsProfileRevisionId??null)!==(c.body.crsProfileRevisionId??null)||receipt.requiredMeasurementType!==input.requiredMeasurementType||Date.parse(receipt.dueAt||'')!==Date.parse(c.body.dueAt)||c.body.fieldDiscoveryId&&receipt.fieldDiscoveryId!==c.body.fieldDiscoveryId||!receipt.version)throw new Error('Receipt tạo FIELD sai reference; giữ receipt để đối chiếu GET.')
   const task=await fieldTaskReadService.detail(project,receipt.id);active(s);if(c.body.measurementExecutionMode && (task.measurementExecutionMode!==c.body.measurementExecutionMode || (task.policySetRevisionId??null)!==(c.body.policySetRevisionId??null)))throw new Error('Chế độ đo đọc lại không khớp. Giữ biên nhận để đối chiếu.');if(task.defectId!==receipt.defectId||task.assignedToUserId!==receipt.assignedToUserId||task.version!==receipt.version||task.routeVersionId!==receipt.routeVersionId||(task.segmentSetId??null)!==(receipt.segmentSetId??null)||(task.crsProfileRevisionId??null)!==(receipt.crsProfileRevisionId??null)||task.requiredMeasurementType!==receipt.requiredMeasurementType||receipt.fieldDiscoveryId&&task.fieldDiscoveryId!==receipt.fieldDiscoveryId)throw new Error('GET FIELD chưa khớp receipt; chỉ đọc lại, không POST mới.');if(parseTaskLocation(c.body.instructions,'MEASURE_ONLY').location && task.instructions!==c.body.instructions)throw new Error('Chỉ dẫn vị trí đọc lại không khớp; giữ receipt để đối chiếu.');sessionStorage.removeItem(k);return task
  }catch(error){
   active(s)
   if(c && !c.received && dueAtValidationMessage(error))sessionStorage.removeItem(k)
   throw error
  }finally{busy.delete(k)}
 }
}
