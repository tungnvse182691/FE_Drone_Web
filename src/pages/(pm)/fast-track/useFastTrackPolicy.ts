import { useState, useEffect, useCallback, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { PolicyThresholdConfig, PolicyHistoryItem, AuditLogItem, RoadCoverageFact, RoadCoverageInputDto, PolicyRuleSelection } from './types'
import { coverageScopeView } from '../../../api/services/fastTrackCoverage'
import { assertPolicyRules } from '../../../api/services/fastTrackPolicyRules'
import { fastTrackService, type RepairPolicyDefinitionInput, type RepairPolicyView, type RoadCoverageReadFact } from '../../../api/services/fastTrackService'
import { fastTrackStorage, fastTrackPending } from '../../../api/services/fastTrackJournal'
import { exportError } from '../../../api/services/projectExportService'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { useAuthStore } from '../../../store/authStore'

export const fastTrackPolicyQuery = (epoch: number, id: string | undefined, role: string | undefined, projectId: string) => ({
  queryKey: ['fasttrack-policy', epoch, id, role, projectId] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    let warning = ''
    const rows = await fastTrackService.getPolicies(projectId, value => { warning = value }, signal)
    return { rows, warning }
  },
})

export const roadCoverageQuery = (epoch: number, id: string | undefined, role: string | undefined, projectId: string) => ({
  queryKey: ['road-coverage', epoch, id, role, projectId] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => fastTrackService.getRoadCoverage(projectId, signal),
})

export function useFastTrackPolicy(selectedProjectId:string,showToast:(msg:string)=>void) {
  const epoch=useAuthStore(s=>s.authEpoch),role=useAuthStore(s=>s.user?.role),generation=useRef(0),busy=useRef(false),skipPersist=useRef(true)
  const userId = useAuthStore(s => s.user?.id)
  const client = useQueryClient()
  const scopeRef=useRef({project:selectedProjectId,epoch});scopeRef.current={project:selectedProjectId,epoch}
  const activeScope=(project:string,version:number)=>scopeRef.current.project===project && scopeRef.current.epoch===version
  const [currentPolicy,setCurrentPolicy]=useState<PolicyThresholdConfig|null>(null),[policies,setPolicies]=useState<RepairPolicyView[]>([])
  const [policyRead, setPolicyRead] = useState<{project:string; epoch:number; status:'loading'|'ready'|'error'}>({ project: '', epoch: -1, status: 'loading' })
  const [policyHistory,setPolicyHistory]=useState<PolicyHistoryItem[]>([]),[auditLogs,setAuditLogs]=useState<AuditLogItem[]>([])
  const [roadCoverage,setRoadCoverage]=useState<RoadCoverageFact|null>(null)
  const coverageGeneration = useRef(0)
  const [historyScope, setHistoryScope] = useState({project:'', epoch:-1})
  const historyIsCurrent = historyScope.project === selectedProjectId && historyScope.epoch === epoch
  const [isRoadCoverageModalOpen,setIsRoadCoverageModalOpen]=useState(false),[isPolicyModalOpen,setIsPolicyModalOpen]=useState(false),[isAuditModalOpen,setIsAuditModalOpen]=useState(false)
  const [formVersionName,setFormVersionName]=useState(''),[formMaxArea,setFormMaxArea]=useState(''),[formMaxDepth,setFormMaxDepth]=useState(''),[formPolicyNote,setFormPolicyNote]=useState(''),[formType,setFormType]=useState('')
  const [ruleSelection,setRuleSelection]=useState<PolicyRuleSelection>({area:false,depth:false,depthUnit:'mm',stopConditions:[]})
  const [mode,setMode]=useState<'new'|'draft'|'view'>('new'),[record,setRecord]=useState<RepairPolicyView|null>(null),[base,setBase]=useState('')
  const [pendingRead,setPendingRead]=useState<RepairPolicyView|null>(null),[pendingNew,setPendingNew]=useState(false)
  const [policyError,setPolicyError]=useState(''),[coverageError,setCoverageError]=useState<string|null>(null),[policyBusy,setPolicyBusy]=useState(false),[isSubmittingCoverage,setIsSubmittingCoverage]=useState(false)
  const fields=()=>({formVersionName,formMaxArea,formMaxDepth,formPolicyNote,formType,ruleSelection})
  const dirty=base ? JSON.stringify(fields())!==base : !!(formVersionName || formMaxArea || formMaxDepth || formPolicyNote || formType || ruleSelection.area || ruleSelection.depth || ruleSelection.stopConditions.length)
  const hydrate=(f:ReturnType<typeof fields>)=>{setFormVersionName(f.formVersionName);setFormMaxArea(f.formMaxArea);setFormMaxDepth(f.formMaxDepth);setFormPolicyNote(f.formPolicyNote);setFormType(f.formType);setRuleSelection(f.ruleSelection)}
  const fromRow=(row:RepairPolicyDefinitionInput)=>{const a=row.measurements.find(r=>r.code==='Area'),d=row.measurements.find(r=>r.code==='DepressionDepth');return {formVersionName:row.checklistVersion,formMaxArea:a ? String(a.maximum) : '',formMaxDepth:d ? String(d.maximum) : '',formPolicyNote:row.reason,formType:row.defectTypeCode,ruleSelection:{area:!!a,depth:!!d,depthUnit:(d?.unit || 'mm') as PolicyRuleSelection['depthUnit'],stopConditions:row.stopConditions ?? []}}}
  const storeEditor=(m:typeof mode,r:RepairPolicyView|null,f:ReturnType<typeof fields>,original:string)=>localStorage.setItem(fastTrackStorage(selectedProjectId,'policy-editor'),JSON.stringify({mode:m,record:r,fields:f,base:original}))
  const adopt=(row:RepairPolicyView)=>{const f=fromRow(row),m=row.state==='DRAFT'?'draft':'view';hydrate(f);setRecord(row);setMode(m);setBase(JSON.stringify(f));storeEditor(m,row,f,JSON.stringify(f))}
  const pipeline=selectedProjectId && role==='PROJECT_MANAGER'
    ? JSON.parse(localStorage.getItem(fastTrackStorage(selectedProjectId,'policy-pipeline')) || 'null') as {draftId:string;input:RepairPolicyDefinitionInput} | null
    : null
  const draftId=pipeline?.draftId || (record?.state==='DRAFT' ? record.id : record?.draftId)
  const pendingCreate=selectedProjectId && role==='PROJECT_MANAGER' ? fastTrackPending(selectedProjectId,'policy-create') : null
  const pendingUpdate=selectedProjectId && draftId && role==='PROJECT_MANAGER' ? fastTrackPending(selectedProjectId,`policy-update:${draftId}`) : null
  const pendingPublish=selectedProjectId && draftId && role==='PROJECT_MANAGER' ? fastTrackPending(selectedProjectId,`policy-publish:${draftId}`) : null
  const pending=!!(pendingCreate || pendingUpdate || pendingPublish || pipeline)
  const pendingInput=(pendingCreate?.body || pendingUpdate?.body || pipeline?.input) as RepairPolicyDefinitionInput | undefined
  useEffect(()=>{
    setHistoryScope({project:'',epoch:-1})
    setIsAuditModalOpen(false)
    if(!selectedProjectId)return
    skipPersist.current=true
    const saved=JSON.parse(localStorage.getItem(fastTrackStorage(selectedProjectId,'policy-editor')) || 'null')
    const recoveryId=saved?.record?.draftId || saved?.record?.id
    const update=recoveryId ? fastTrackPending(selectedProjectId,`policy-update:${recoveryId}`) : null
    const input=(pendingCreate?.body || pipeline?.input || update?.body) as RepairPolicyDefinitionInput | undefined
    if (pipeline && saved?.record?.id!==pipeline.draftId && saved?.record?.draftId!==pipeline.draftId) {
      hydrate(fromRow(pipeline.input));setMode('new');setRecord(null);setBase('')
    } else if(saved){setMode(saved.mode);setRecord(saved.record);setBase(saved.base);hydrate(input ? fromRow(input) : saved.fields)}
    else if(input){hydrate(fromRow(input));setMode('new');setRecord(null);setBase('')}
    else{hydrate({formVersionName:'',formMaxArea:'',formMaxDepth:'',formPolicyNote:'',formType:'',ruleSelection:{area:false,depth:false,depthUnit:'mm',stopConditions:[]}});setMode('new');setRecord(null);setBase('')}
    setIsPolicyModalOpen(false);setIsRoadCoverageModalOpen(false);setPendingRead(null);setPendingNew(false)
  },[selectedProjectId,epoch])
  useEffect(()=>{if(!selectedProjectId)return;if(skipPersist.current){skipPersist.current=false;return}storeEditor(mode,record,fields(),base)},[selectedProjectId,epoch,mode,record,base,formType,formVersionName,formMaxArea,formMaxDepth,formPolicyNote,ruleSelection])
  const loadPolicyData=useCallback(async(preferred?:string, refresh = true)=>{
    if(!activeScope(selectedProjectId,epoch))return
    const gen=++generation.current
    const coverageGen = coverageGeneration.current
    if(!selectedProjectId){setPolicyRead({project:'',epoch,status:'ready'});setPolicies([]);setCurrentPolicy(null);setRoadCoverage(null);return}
    setPolicyRead({project:selectedProjectId,epoch,status:'loading'})
    const policies = fastTrackPolicyQuery(epoch, userId, role, selectedProjectId)
    const coverage = roadCoverageQuery(epoch, userId, role, selectedProjectId)
    if (refresh) {
      await Promise.all([policies, coverage].map(({ queryKey }) => client.cancelQueries({ queryKey, exact: true })))
      if (generation.current !== gen || !activeScope(selectedProjectId,epoch)) return
    }
    const freshness = refresh ? { staleTime: 0 } : {}
    const [pol,cov]=await Promise.allSettled([client.fetchQuery({ ...policies, ...freshness }),client.fetchQuery({ ...coverage, ...freshness })])
    if(generation.current!==gen || !activeScope(selectedProjectId,epoch))return
    if(pol.status==='fulfilled'){
      const { rows, warning } = pol.value
      setPolicyRead({project:selectedProjectId,epoch,status:warning?'error':'ready'})
      const chosen=preferred || localStorage.getItem(fastTrackStorage(selectedProjectId,'policy-view')),view=rows.find(r=>r.id===chosen || r.draftId===chosen) || rows[0]
      setPolicies(rows);setCurrentPolicy(view ? fastTrackService.policyView(view):null)
      if(view)localStorage.setItem(fastTrackStorage(selectedProjectId,'policy-view'),view.id)
      setPolicyHistory(rows.map(r=>({id:r.id,draftId:r.draftId,revision:r.revision,version:r.checklistVersion,status:fastTrackService.policyView(r).status,activatedBy:r.actorId,activatedAt:r.at,route:r.reason,rules:r.measurements})))
      setPolicyError(warning)
    }else{
      setPolicyRead({project:selectedProjectId,epoch,status:'error'})
      setPolicies([]);setCurrentPolicy(null);setPolicyHistory([]);setPolicyError(exportError(pol.reason))
    }
    if (coverageGeneration.current === coverageGen) {
      if(cov.status==='fulfilled'){
        const selected = localStorage.getItem(fastTrackStorage(selectedProjectId,'coverage-scope')) || undefined
        const { readFact, etag, coverageReadAt, scopes: visibleScopes, scopeModeLabels } = cov.value
        const validSelected = selected && visibleScopes?.some(s => s.obligationId === selected) ? selected : undefined
        setRoadCoverage(
          readFact && etag
            ? { ...coverageScopeView({ ...readFact, scopes: visibleScopes ?? readFact.scopes }, etag, validSelected, coverageReadAt), readFact, scopeModeLabels }
            : cov.value,
        )
        setCoverageError(null);setAuditLogs((cov.value.history||[]).filter(h=>h.projectId===selectedProjectId).map(h=>({title:'Xác nhận độ phủ đã lưu',time:h.confirmedAtUtc,user:h.actorId,actorDisplay:h.actorDisplay,actorDisplaySemantics:h.actorDisplaySemantics,actorUnavailableReason:h.actorUnavailableReason,hash:h.id,note:h.reason,provenance:h.provenance})))
      }else{setRoadCoverage(null);setAuditLogs([]);setCoverageError(exportError(cov.reason))}
    }
    setHistoryScope({project:selectedProjectId,epoch})
    return cov.status==='fulfilled'
  },[selectedProjectId,epoch,userId,role,client])
  useEffect(() => {
    void loadPolicyData(undefined, false)
    const refresh = (event: Event) => {
      if (event instanceof CustomEvent && event.detail !== selectedProjectId) return
      void loadPolicyData().then(ready=>{if(ready && activeScope(selectedProjectId,epoch))showToast('Đã cập nhật thông tin độ phủ')})
    }
    window.addEventListener('fasttrack-refresh', refresh)
    return () => {
      generation.current++
      window.removeEventListener('fasttrack-refresh', refresh)
    }
  }, [loadPolicyData, selectedProjectId])
  const readPolicy=async(row:RepairPolicyView,discard=false)=>{
    if (busy.current) return false
    if (pending) {setPolicyError('Đối chiếu yêu cầu đang chờ trước khi đổi bản.');return false}
    if(dirty && !discard){setPendingRead(row);setPendingNew(false);setIsPolicyModalOpen(true);return false}
    try {
      const sourceId=row.draftId || (row.revision==null ? row.id : undefined)
      const source=sourceId ? await fastTrackService.getPolicyDraft(selectedProjectId,sourceId) : await fastTrackService.getPolicyRevision(selectedProjectId,row.id)
      const fresh=source.revision==null && source.state==='PUBLISHED'
        ? await fastTrackService.readPublishedPolicy(selectedProjectId,source)
        : source
      if(!activeScope(selectedProjectId,epoch))return false
      adopt(fresh);setPendingRead(null);setPolicyError('');await loadPolicyData(fresh.id);return true
    } catch(e){setPolicyError(exportError(e));return false}
  }

  const newPolicy=(discard=false)=>{
    if (busy.current) return false
    if(pending){setPolicyError('Đối chiếu yêu cầu đang chờ trước khi tạo chính sách khác.');return false}
    if(dirty && !discard){setPendingNew(true);setPendingRead(null);return false}
    const f={formVersionName:'',formMaxArea:'',formMaxDepth:'',formPolicyNote:'',formType:'',ruleSelection:{area:false,depth:false,depthUnit:'mm' as const,stopConditions:[]}}
    hydrate(f);setMode('new');setRecord(null);setBase('');setPendingNew(false);setPendingRead(null);setPolicyError('');storeEditor('new',null,f,'');return true
  }
  const handleApplyPolicy=async(shouldPublish:boolean)=>{
    if(busy.current || role!=='PROJECT_MANAGER' || mode==='view' && !pending)return
    const p=selectedProjectId
    const isActive=()=>activeScope(p,epoch)
    const clear=(operation:string)=>localStorage.removeItem(fastTrackStorage(p,operation))
    busy.current=true;setPolicyBusy(true);setPolicyError('')
    try{
      if (pending) {
        let row: RepairPolicyView
        if (pendingPublish && draftId) {
          const {reason}=pendingPublish.body as {reason:string}
          row=await fastTrackService.publishPolicy(p,draftId,reason)
        } else if (pendingUpdate && draftId) {
          row=await fastTrackService.updatePolicyDraft(p,draftId,pendingUpdate.body as RepairPolicyDefinitionInput,record?.version || '')
        } else if (pipeline) {
          row=await fastTrackService.getPolicyDraft(p,pipeline.draftId)
        } else if (pendingCreate) {
          row=await fastTrackService.createPolicyDraft(p,pendingCreate.body as RepairPolicyDefinitionInput)
        } else {
          return
        }
        if (row.revision==null && row.state==='PUBLISHED') row=await fastTrackService.readPublishedPolicy(p,row)
        if (!isActive()) return
        adopt(row)
        if(pendingCreate)clear('policy-create')
        if(pendingUpdate)clear(`policy-update:${draftId}`)
        if(pendingPublish)clear(`policy-publish:${draftId}`)
        if(pipeline)clear('policy-pipeline')
        await loadPolicyData(row.id);showToast('Đã đối chiếu chính sách.')
        if(row.revision!=null)setIsPolicyModalOpen(false)
        return
      }

      const area=fastTrackService.policyBound(formMaxArea),depth=fastTrackService.policyBound(formMaxDepth)
      if(!formType || !formVersionName.trim() || formVersionName.length>200 || !formPolicyNote.trim() || formPolicyNote.length>2000 || (!ruleSelection.area && !ruleSelection.depth) || ruleSelection.area && area===null || ruleSelection.depth && depth===null)throw new Error('Chọn loại hư hỏng, quy tắc và nhập đủ checklist, ngưỡng, căn cứ hợp lệ.')
      const old=mode==='draft'?record:null
      const input:RepairPolicyDefinitionInput={defectTypeCode:formType,checklistVersion:formVersionName,reason:formPolicyNote,measurements:[...(ruleSelection.area?[{code:'Area',unit:'m²',minimum:old?.measurements.find(r=>r.code==='Area')?.minimum || 0,maximum:area!}]:[]),...(ruleSelection.depth?[{code:'DepressionDepth',unit:ruleSelection.depthUnit,minimum:old?.measurements.find(r=>r.code==='DepressionDepth')?.minimum || 0,maximum:depth!}]:[]),...(old?.measurements.filter(r=>!['Area','DepressionDepth'].includes(r.code))||[])],stopConditions:ruleSelection.stopConditions}
      assertPolicyRules(input.measurements)
      const addedStops=input.stopConditions.filter(code=>!old?.stopConditions?.includes(code))
      if(addedStops.length){
        const known=(await fastTrackService.getPolicies(p)).filter(r=>r.defectTypeCode===formType).flatMap(r=>r.stopConditions ?? [])
        if(addedStops.some(code=>!known.includes(code)))throw new Error('Mã điều kiện dừng chưa có nguồn xác nhận.')
      }
      if (!isActive()) return
      let row: RepairPolicyView
      if (!old) row=await fastTrackService.createPolicyDraft(p,input)
      else if (dirty) row=await fastTrackService.updatePolicyDraft(p,old.id,input,old.version)
      else {
        row=await fastTrackService.getPolicyDraft(p,old.id)
        if(row.version!==old.version)throw new Error('Dự thảo đã thay đổi từ khi mở. Đọc lại trước khi lưu hoặc xuất bản.')
      }

      if(!isActive())return
      // Lưu draftId vào biểu mẫu trước khi dọn journal và gửi lệnh xuất bản.
      adopt(row)
      if(!old)clear('policy-create')
      if(old && dirty)clear(`policy-update:${old.id}`)
      if(shouldPublish && row.state==='DRAFT'){
        const id=row.id
        row=await fastTrackService.publishPolicy(p,id,input.reason,row.version)
        if(!isActive())return
        adopt(row)
        clear(`policy-publish:${id}`)
      }
      await loadPolicyData(row.id)
      showToast(`Chính sách: ${row.state==='DRAFT'?'Đã lưu dự thảo':row.state==='REVOKED'?'Đã thu hồi':'Đã xuất bản'}.`)
      if(shouldPublish && row.state==='PUBLISHED')setIsPolicyModalOpen(false)
    }catch(e){if(isActive())setPolicyError(exportError(e))}finally{busy.current=false;setPolicyBusy(false)}
  }
  const revokePolicy=async(row:RepairPolicyView,reason:string)=>{
    if(busy.current || pending)return false
    busy.current=true;setPolicyBusy(true)
    const p=selectedProjectId,version=epoch
    try{const result=await fastTrackService.revokePolicy(p,row.id,reason,row.version);if(!activeScope(p,version))return false;adopt({...result,draftId:row.draftId,draftVersion:row.draftVersion,draftChangeReason:row.draftChangeReason});await loadPolicyData(result.id);showToast('Đã xác nhận thu hồi chính sách.');return true}catch(e){setPolicyError(exportError(e));return false}finally{busy.current=false;setPolicyBusy(false)}
  }
  const handleReadHistory=(id:string)=>{const row=policies.find(r=>r.id===id);if(row){setIsPolicyModalOpen(true);void readPolicy(row)}}
  const handleActivateDraft=async(item:PolicyHistoryItem)=>{if(item.id)handleReadHistory(item.id)}
  const selectCoverageScope=(id:string)=>{localStorage.setItem(fastTrackStorage(selectedProjectId,'coverage-scope'),id);setRoadCoverage(current=>current?.readFact && current.etag ? {...coverageScopeView({...current.readFact, scopes: current.scopes ?? current.readFact.scopes},current.etag,id,current.coverageReadAt), readFact: current.readFact, scopeModeLabels: current.scopeModeLabels}:current)}
  const adoptCoverage = (data: RoadCoverageReadFact, etag: string) => {
    if (!activeScope(data.projectId, epoch)) return
    coverageGeneration.current++
    setRoadCoverage(current => {
      const visibleIds = current?.scopes ? new Set(current.scopes.map(s => s.obligationId)) : null
      const visibleScopes = visibleIds ? data.scopes.filter(s => visibleIds.has(s.obligationId)) : data.scopes
      return {
        ...coverageScopeView({ ...data, scopes: visibleScopes }, etag, current?.scopeObligationId),
        readFact: data,
        scopeModeLabels: current?.scopeModeLabels,
      }
    })
    setCoverageError(null)
  }
  const handleConfirmRoadCoverage=async(input:RoadCoverageInputDto)=>{
    if(busy.current)return;busy.current=true;setIsSubmittingCoverage(true);setCoverageError(null)
    try{if(!roadCoverage?.etag)throw new Error('Đọc lại phiên bản độ phủ.');await fastTrackService.confirmRoadCoverage(selectedProjectId,input,roadCoverage.etag);if(!activeScope(selectedProjectId,epoch))return;localStorage.setItem(fastTrackStorage(selectedProjectId,'coverage-scope'),input.scopeObligationId);invalidateRepairWorkflow(client,epoch,userId,role,selectedProjectId);await loadPolicyData();setIsRoadCoverageModalOpen(false);showToast('Đã xác nhận độ phủ tuyến.')}catch(e){setCoverageError(exportError(e))}finally{busy.current=false;setIsSubmittingCoverage(false)}
  }
  const policyEditor={mode,record,dirty,busy:policyBusy,pending,pendingInput,formType,setFormType,read:readPolicy,newPolicy,revoke:revokePolicy,pendingRead,pendingNew,cancelRead:()=>{setPendingRead(null);setPendingNew(false)}}
  const policyReadStatus = policyRead.project === selectedProjectId && policyRead.epoch === epoch ? policyRead.status : 'loading'
  const dispatchPolicies = policyReadStatus==='ready' ? policies : null
  return {adoptCoverage,selectCoverageScope,policyEditor,handleReadHistory,ruleSelection,setRuleSelection,currentPolicy:historyIsCurrent?currentPolicy:null,policyHistory:historyIsCurrent?policyHistory:[],auditLogs:historyIsCurrent?auditLogs:[],roadCoverage:historyIsCurrent?roadCoverage:null,isRoadCoverageModalOpen,setIsRoadCoverageModalOpen,handleConfirmRoadCoverage,coverageError,policyError,policyReadStatus,isSubmittingCoverage,formVersionName,setFormVersionName,formMaxArea,setFormMaxArea,formMaxDepth,setFormMaxDepth,formPolicyNote,setFormPolicyNote,isPolicyModalOpen,setIsPolicyModalOpen,isAuditModalOpen:historyIsCurrent&&isAuditModalOpen,setIsAuditModalOpen,handleApplyPolicy,handleActivateDraft,loadPolicyData,dispatchPolicies}
}
export type FastTrackPolicyEditor=ReturnType<typeof useFastTrackPolicy>['policyEditor']
