import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { defectTypeCatalog } from './defectTypeCatalog'
import { RoleCode } from '../../types/enums'
import { surveyService } from './surveyService'
export interface ReportKeepNewInput {sourceKind:'REPORT';sourceId:string;sourceVersion:string;geometryVersion:string;decision:'KEEP_NEW';classification:{defectTypeCode:string;severity:string;roadSectionVersionId:string;segmentId?:string|null};reason:string}
interface Intent {projectId:string;body:ReportKeepNewInput;key:string;received?:boolean;receipt?:{id:string;sourceKind:string;sourceId:string;decision:string;defectId:string;version:string}}
// REJECT không tạo/gắn Defect. Màn đọc có thể giữ quyết định khi chưa tải được chi tiết Defect.
export interface KeepNewResult {decision:{id:string;sourceKind:string;sourceId:string;decision:string;defectId:string;version:string};defect:{id:string;projectId:string;roadSectionVersionId:string;defectTypeCode:string;severity:string;status:string;version:string}}
export type ReportDecisionResult = {decision:Omit<KeepNewResult['decision'],'defectId'>&{defectId:string|null;reason?:string|null};defect:KeepNewResult['defect']|null}
interface Reference {projectId:string;sourceId:string;decisionId:string;defectId?:string;commandKey?:string;decision?:'KEEP_NEW'|'LINK_EXISTING'|'REJECT'}
const referenceKey=(project:string,report:string)=>`rg_keep_reference_${useAuthStore.getState().user?.id}_${project}_${report}`
const running=new Set<string>(),key=(project:string,report:string)=>`rg_keep_report_${useAuthStore.getState().user?.id}_${project}_${report}`
export const reportKeepNewCommands={
  reference(project:string,report:string):Reference|null {
    const raw=sessionStorage.getItem(referenceKey(project,report));if(!raw)return null
    const r=JSON.parse(raw) as Reference
    if(r.projectId!==project||r.sourceId!==report||!r.decisionId)throw new Error('Reference KEEP_NEW sai phạm vi; chưa tạo quyết định mới.')
    return r
  },
  /** Đọc KEEP_NEW/LINK_EXISTING (có Defect). REJECT không có Defect nên ném lỗi rõ ràng cho các màn cần Defect. */
  async read(project:string,report:string,signal?:AbortSignal):Promise<KeepNewResult|null> {
    const r=await this.readDecision(project,report,signal);if(!r)return null
    if(!r.defect||!r.decision.defectId)throw new Error('Quyết định nguồn Report là REJECT: không có Defect.')
    return r as KeepNewResult
  },
  async readDecision(project:string,report:string,signal?:AbortSignal):Promise<ReportDecisionResult|null> {
    const read = await this.readDecisionForDisplay(project, report, signal)
    if ('error' in read) throw read.error
    return read.result
  },
  async readDecisionForDisplay(project: string, report: string, signal?: AbortSignal): Promise<
    { result: ReportDecisionResult | null } | { result: ReportDecisionResult; error: unknown }
  > {
    const a=useAuthStore.getState(),epoch=a.authEpoch
    if(a.user?.role!==RoleCode.PROJECT_MANAGER)throw new Error('Chỉ PM được đọc kết quả ghi nhận Report.')
    const active=()=>{if(signal?.aborted||useAuthStore.getState().authEpoch!==epoch||useAuthStore.getState().user?.id!==a.user?.id)throw new Error('Phiên đọc kết quả đã thay đổi.')}
    const decision = await surveyService.getCurrentCandidateDecision(project, 'REPORT', report, signal)
    active()
    if (!decision) return { result: null }
    const kind=decision?.decision as 'KEEP_NEW'|'LINK_EXISTING'|'REJECT'
    if (decision.sourceKind !== 'REPORT' || decision.sourceId !== report ||
        !['KEEP_NEW','LINK_EXISTING','REJECT'].includes(kind) || (kind === 'REJECT' ? decision.defectId != null : !decision.defectId) || !decision.version) {
      throw new Error('GET quyết định không khớp phản ánh nguồn.')
    }
    try {
      const result = await this.readDecisionDefect(project, decision, signal)
      active()
      return { result }
    } catch (error) {
      active()
      return { result: { decision, defect: null }, error }
    }
  },
  async readDecisionDefect(project: string, decision: ReportDecisionResult['decision'], signal?: AbortSignal): Promise<ReportDecisionResult> {
    if (decision.decision === 'REJECT') return { decision, defect: null }
    const { authEpoch } = useAuthStore.getState()
    const { data: defect } = await apiClient.get(`/projects/${project}/defects/${encodeURIComponent(decision.defectId!)}`, { signal })
    if (signal?.aborted || useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đọc kết quả đã thay đổi.')
    if (defect?.id !== decision.defectId || defect.projectId !== project || !defect.version || !defect.status) {
      throw new Error('Khiếm khuyết không khớp với quyết định đã đọc.')
    }
    return { decision, defect }
  },
  /** Lưu reference quyết định LINK_EXISTING/REJECT đã được máy chủ biên nhận (đọc lại bằng read()). */
  recordReference(project:string,report:string,decisionId:string,decision:'KEEP_NEW'|'LINK_EXISTING'|'REJECT',defectId?:string|null){sessionStorage.setItem(referenceKey(project,report),JSON.stringify({projectId:project,sourceId:report,decisionId,decision,...(defectId?{defectId}:{})}))},
  pending(project:string,report:string):Intent|null {const raw=sessionStorage.getItem(key(project,report));if(!raw)return null;const c=JSON.parse(raw);if(c.projectId!==project||c.body?.sourceId!==report||!c.key)throw new Error('Journal quyết định sai phạm vi.');return c},
  async run(project:string,body:ReportKeepNewInput,beforeWrite?:()=>Promise<void>){
    const a=useAuthStore.getState(),epoch=a.authEpoch;if(a.user?.role!==RoleCode.PROJECT_MANAGER)throw new Error('Chỉ PM được ghi nhận khiếm khuyết.')
    const active=()=>{if(useAuthStore.getState().authEpoch!==epoch||useAuthStore.getState().user?.id!==a.user?.id)throw new Error('Phiên đã thay đổi.')},k=key(project,body.sourceId)
    let c=this.pending(project,body.sourceId);if(c&&JSON.stringify(c.body)!==JSON.stringify(body))throw new Error('Giữ nguyên quyết định đang chờ và key cũ.')
    let persisted=!!c
    if(!c){if(!body.reason.trim()||body.reason.trim().length>1000||!body.sourceVersion||!body.geometryVersion||!body.classification.defectTypeCode||!body.classification.roadSectionVersionId||!['LOW','MEDIUM','HIGH','CRITICAL'].includes(body.classification.severity))throw new Error('Thiếu nguồn, phân loại, tuyến hoặc lý do.');c={projectId:project,body:JSON.parse(JSON.stringify(body)),key:crypto.randomUUID()}}
    if(running.has(k))throw new Error('Đang ghi nhận quyết định.');running.add(k);const save=()=>{sessionStorage.setItem(k,JSON.stringify(c));persisted=true}
    try{
      if(!this.pending(project,body.sourceId)){
        if (await surveyService.getCurrentCandidateDecision(project, 'REPORT', body.sourceId)) {
          throw new Error('Phản ánh đã có quyết định. Hãy đọc lại kết quả.')
        }
        active()
        if(!(await defectTypeCatalog.read()).some(t=>t.code===body.classification.defectTypeCode))throw new Error('Loại lỗi không còn hiệu lực; tải lại danh mục và chọn lại.')
        const source=(await apiClient.get(`/projects/${project}/candidates`,{params:{sourceKind:'REPORT',sourceId:body.sourceId,expand:false,pageSize:50}})).data;active();
        if(source?.source?.kind!=='REPORT'||source.source.id!==body.sourceId||source.source.version!==body.sourceVersion||source.geometryVersion!==body.geometryVersion)throw new Error('Phiên bản nguồn/hình học thay đổi; cần đọc lại trước quyết định mới.')
      }
      if (!c.received && beforeWrite) await beforeWrite()
      active();save();if(!c.received){const {data}=await apiClient.post(`/projects/${project}/candidate-decisions`,c.body,{headers:{'Idempotency-Key':c.key},transformRequest:[(data:unknown)=>{active();return JSON.stringify(data)}]});active();c.received=true;c.receipt=data;save()}
      const r=c.receipt;if(!r?.id||!r.defectId||r.sourceKind!=='REPORT'||r.sourceId!==body.sourceId||r.decision!=='KEEP_NEW')throw new Error('Receipt KEEP_NEW sai reference; không ghi lần nữa.')
      const decision = await surveyService.getCurrentCandidateDecision(project, 'REPORT', body.sourceId)
      active()
      if (decision?.id !== r.id || decision.defectId !== r.defectId || decision.decision !== 'KEEP_NEW' || decision.version !== r.version) {
        throw new Error('Quyết định hiện hành không khớp biên nhận.')
      }
      const result = await this.readDecisionDefect(project, decision)
      active()
      const defect = result.defect!
      if (defect.roadSectionVersionId !== body.classification.roadSectionVersionId ||
          defect.defectTypeCode !== body.classification.defectTypeCode || defect.severity !== body.classification.severity) {
        throw new Error('Khiếm khuyết không khớp phân loại của yêu cầu ghi nhận.')
      }
      sessionStorage.setItem(referenceKey(project,body.sourceId),JSON.stringify({projectId:project,sourceId:body.sourceId,decisionId:decision.id,defectId:defect.id,commandKey:c.key}))
      sessionStorage.removeItem(k)
      return { decision, defect }
    }catch(e){active();if(persisted)save();throw e}finally{running.delete(k)}
  }
}
