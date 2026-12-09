import { useToastStore } from '../../../store/toastStore'
import { drawerDefectType, drawerGoldButton, drawerName, drawerReportLabel, drawerStatus } from './drawerPresentation'
import { defectTypeCatalog, type DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { triageGeometryService, type TriageRouteReference, type TriagePublishedSet } from '../../../api/services/triageGeometryService'
import { Link } from 'react-router-dom'
import { reportKeepNewCommands, type ReportDecisionResult, type ReportKeepNewInput } from '../../../api/services/reportKeepNewCommands'
import { findRelatedReportDefectGroup, linkReportSources, readReportDefectGroup, reportDefectGroupKey, saveReportDefectGroup } from '../../../api/services/reportDefectGroup'
import { assertCaseReportMember, runReportCaseCommand } from '../../../api/services/caseReportService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import React, { useEffect, useRef, useState } from 'react'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { surveyService, type CandidateMatchItemDto } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { useCaseReportMedia } from './useCaseReportMedia'
import { ReportMatchingPanel } from './ReportMatchingPanel'
import { CandidateComparison } from './CandidateComparison'
import { useComparisonReportPhoto } from './ComparisonPhoto'
import { SEVERITY_OPTIONS } from '../../../utils/severity'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { repairWorkflowService, type DefectRepairProfile } from '../../../api/services/repairWorkflowService'
import { evaluateDefectForNewPackage } from '../../../api/services/defectProposalEligibility'
import { REPAIR_ITEM_STATE_LABEL } from '../../(sup)/evidence-closeout/acceptanceLabels'
import type { TriageCase } from './types'

export interface IntakeRepairSummary {
  hasRecordedDefect: boolean
  defectClosed: boolean
  hasActiveRepair: boolean
  allAccepted: boolean
}

export function ReportDefectIntake({ selectedCase, onRecorded, onSourceDecision, onRepairSummary }: {
  selectedCase: TriageCase
  onRecorded?: (message: string) => void
  onSourceDecision: (reportId: string, result: ReportDecisionResult | null | undefined, error?: string) => void
  onRepairSummary?: (summary: IntakeRepairSummary) => void
}) {
  const caseMedia = useCaseReportMedia(), auth = useAuthStore()
  const media = caseMedia?.caseId === selectedCase.id ? caseMedia : null
  const caseScope = `${auth.authEpoch}:${auth.user?.id}:${selectedCase.id}:${selectedCase.project_id}`
  const reports = media?.reports ?? []
  const reportId = media?.activeReportId ?? ''
  const report = reports.find(r => r.reportId === reportId)
  const scope = `${auth.authEpoch}:${auth.user?.id}:${selectedCase.id}:${selectedCase.project_id}:${reportId}`
  const [read, setRead] = useState<{scope: string; sourceVersion?: string; geometryVersion?: string; matches?: CandidateMatchItemDto[]; error?: string} | null>(null)
  // Quyết định phản ánh nguồn: KEEP_NEW (tạo Defect), LINK_EXISTING (gắn Defect hiện có), REJECT (loại phản ánh nguồn; KHÁC kết luận Case NO_DEFECT).
  const [kindState, setKindState] = useState<{scope: string; kind: 'KEEP_NEW' | 'LINK_EXISTING' | 'REJECT'; targetId: string; shown: boolean}>({scope: '', kind: 'KEEP_NEW', targetId: '', shown: false})
  const [reload, setReload] = useState(0)
  const [decisionReload, setDecisionReload] = useState(0)
  const [repairProfile, setRepairProfile] = useState<{ defectId: string; status: 'loading' | 'ready' | 'error'; profiles: DefectRepairProfile[] } | null>(null)
  const [form, setForm] = useState({scope: '', severity: '', reason: '', defectTypeCode:'', roadId:'',setId:''})
  const severity = form.scope === scope ? form.severity : ''
  const decisionReason = form.scope === scope ? form.reason : ''
  const changeForm = (key: 'severity' | 'reason' | 'defectTypeCode' | 'roadId'|'setId', value: string) => setForm(old => ({scope, severity: old.scope === scope ? old.severity : '', reason: old.scope === scope ? old.reason : '', defectTypeCode: old.scope===scope?old.defectTypeCode:'', roadId:old.scope===scope?old.roadId:'',setId:key==='roadId'?'':old.scope===scope?old.setId:'', [key]: value}))
  const allowed = auth.user?.role === RoleCode.PROJECT_MANAGER && selectedCase.case_status === 'OPEN' &&
    !selectedCase.conclusion && !!selectedCase.project_id
  const decisionScope = JSON.stringify([caseScope, selectedCase.version, decisionReload])
  const readScope = JSON.stringify([decisionScope, reportId, reload])
  const canReadDecision = auth.user?.role === RoleCode.PROJECT_MANAGER && !!selectedCase.project_id &&
    !!report && !media?.reportsError && !media?.reportsLoading
  type SourceRead = { result?: ReportDecisionResult | null; error?: string }
  const [recorded, setRecorded] = useState<{ scope: string; sources: Record<string, SourceRead> }>()
  const decisionReads = useRef<{ controller: AbortController; requested: Set<string> } | null>(null)
  const currentRecorded = canReadDecision && recorded?.scope === decisionScope ? recorded.sources[reportId] : undefined
  const recordedResult = currentRecorded?.result
  const recordedError = currentRecorded?.error
  const undecided = recordedResult === null
  const current = allowed && undecided && read?.scope === readScope ? read : null
  useEffect(() => {
    const controller = new AbortController()
    decisionReads.current = { controller, requested: new Set() }
    return () => controller.abort()
  }, [decisionScope])
  useEffect(() => {
    const reads = decisionReads.current
    if (!canReadDecision || currentRecorded || !reads || reads.requested.has(reportId)) return
    const { controller, requested } = reads
    requested.add(reportId)
    const applyRead = (read: SourceRead) => {
      if (controller.signal.aborted) return
      setRecorded(old => {
        const sources = old?.scope === decisionScope ? old.sources : {}
        return sources[reportId] ? old : { scope: decisionScope, sources: { ...sources, [reportId]: read } }
      })
    }
    reportKeepNewCommands.readDecisionForDisplay(selectedCase.project_id!, reportId, controller.signal)
      .then(read => applyRead({
        result: read.result,
        error: 'error' in read ? aiApiErrorText(read.error, 'Không đọc được chi tiết khiếm khuyết') : undefined,
      }))
      .catch(error => applyRead({ error: aiApiErrorText(error, 'Không đọc được kết quả phản ánh') }))
  }, [canReadDecision, currentRecorded, decisionScope, reportId, selectedCase.project_id])
  const applySourceReads = (sources: Record<string, SourceRead>) => {
    setRecorded(old => ({ scope: decisionScope, sources: { ...(old?.scope === decisionScope ? old.sources : {}), ...sources } }))
  }
  useEffect(() => {
    const controller = new AbortController(); setRead(null)
    if (!allowed || !undecided) return () => controller.abort()
    ;(async () => {
      const page = await surveyService.listCandidateMatches(selectedCase.project_id!, 'REPORT', reportId, controller.signal)
      if (!controller.signal.aborted) setRead({scope: readScope, sourceVersion: page.source.version, geometryVersion: page.geometryVersion, matches: page.items})
    })().catch(e => { if (!controller.signal.aborted && useAuthStore.getState().authEpoch === auth.authEpoch) setRead({scope: readScope, error: e?.response ? `Không tải được đề xuất: HTTP ${e.response.status} ${e.response.data?.code || ''}${e.response.data?.correlationId ? ` · Mã đối chiếu ${e.response.data.correlationId}` : ''}` : e.message || 'Không tải được đề xuất.'}) })
    return () => controller.abort()
  }, [readScope, allowed, undecided, reportId, selectedCase.project_id])
  const [catalog, setCatalog] = useState<{scope:string; items:DefectTypeOption[]; error:string}|null>(null)
  const [roads, setRoads] = useState<TriageRouteReference[]>([]), [roadError,setRoadError]=useState('')
  const [packageRead,setPackageRead]=useState<{scope:string;version:string;error:string}|null>(null)
  const [command,setCommand]=useState<{scope:string;busy:boolean;error:string}>({scope:'',busy:false,error:''})
  const [singleSource, setSingleSource] = useState('')
  const [groupRead, setGroupRead] = useState<{ scope: string; result: Awaited<ReturnType<typeof linkReportSources>> }>()
  const groupCommand = useRef(false)
  const operationScope = JSON.stringify([scope, selectedCase.version])
  const canceled=useRef(operationScope);canceled.current=operationScope
  useEffect(() => {
    canceled.current = operationScope
    return () => { canceled.current = '' }
  }, [operationScope])
  const isActive = () => canceled.current === operationScope && useAuthStore.getState().authEpoch === auth.authEpoch
  const catalogScope=`${auth.authEpoch}:${auth.user?.id}`
  useEffect(()=>{const c=new AbortController();setCatalog(null);defectTypeCatalog.read(c.signal).then(items=>{if(!c.signal.aborted)setCatalog({scope:catalogScope,items,error:''})}).catch(e=>{if(!c.signal.aborted)setCatalog({scope:catalogScope,items:[],error:`Không đọc được loại lỗi: HTTP ${e?.response?.status||''} ${e?.response?.data?.code||e.message}`})});return()=>c.abort()},[catalogScope,reload])
  const savedRoutingSource = selectedCase.routingSource?.source
  useEffect(()=>{const c=new AbortController();setRoads([]);setRoadError('');if(allowed)triageGeometryService.routes(selectedCase.project_id!,c.signal).then(rows=>{
    if(!c.signal.aborted){
      setRoads(rows)
      if (savedRoutingSource) {
        const matched = rows.find(r => (savedRoutingSource.roadSectionId && r.roadSectionId === savedRoutingSource.roadSectionId) || (savedRoutingSource.routeVersionId && r.currentVersionId === savedRoutingSource.routeVersionId))
        if (matched) {
          setForm(old => old.scope === scope && old.roadId ? old : {
            scope,
            severity: old.scope === scope ? old.severity : '',
            reason: old.scope === scope ? old.reason : '',
            defectTypeCode: old.scope === scope ? old.defectTypeCode : '',
            roadId: matched.roadSectionId,
            setId: old.scope === scope ? old.setId : '',
          })
        }
      }
    }
  }).catch(e=>{if(!c.signal.aborted)setRoadError(e.message)});return()=>c.abort()},[caseScope,allowed,reload,scope,savedRoutingSource?.roadSectionId,savedRoutingSource?.routeVersionId])
  const roadId=form.scope===scope?form.roadId:'', defectTypeCode=form.scope===scope?form.defectTypeCode:''
  const setId=form.scope===scope?form.setId:'',road=roads.find(r=>r.roadSectionId===roadId), packageScope=`${scope}:${roadId}:${setId}`
  const [sets,setSets]=useState<TriagePublishedSet[]>([]),[setError,setSetError]=useState('')
  useEffect(()=>{const c=new AbortController();setSets([]);setSetError('');if(road)triageGeometryService.sets(selectedCase.project_id!,road,c.signal).then(rows=>{
    if(!c.signal.aborted){
      setSets(rows)
      if (savedRoutingSource?.segmentSetId && rows.some(s => s.id === savedRoutingSource.segmentSetId)) {
        setForm(old => old.scope === scope && old.setId ? old : {
          scope,
          severity: old.scope === scope ? old.severity : '',
          reason: old.scope === scope ? old.reason : '',
          defectTypeCode: old.scope === scope ? old.defectTypeCode : '',
          roadId: road.roadSectionId,
          setId: savedRoutingSource.segmentSetId!,
        })
      }
    }
  }).catch(e=>{if(!c.signal.aborted)setSetError(e.message)});return()=>c.abort()},[caseScope,roadId,road?.currentVersionId,reload,scope,savedRoutingSource?.segmentSetId])
  useEffect(()=>{const c=new AbortController();setPackageRead(null);if(road&&sets.some(s=>s.id===setId))triageGeometryService.package(selectedCase.project_id!,road,setId,c.signal).then(p=>{if(!c.signal.aborted)setPackageRead({scope:packageScope,version:p.geometryVersion,error:''})}).catch(e=>{if(!c.signal.aborted)setPackageRead({scope:packageScope,version:'',error:e.message})});return()=>c.abort()},[packageScope,road?.currentVersionId,sets,reload])
  const activeCatalog=catalog?.scope===catalogScope?catalog:null
  const currentPackage=packageRead?.scope===packageScope?packageRead:null
  const commandBusy=command.scope===scope&&command.busy
  const [matchingBusyScope, setMatchingBusyScope] = useState('')
  const matchingScope = JSON.stringify([caseScope, selectedCase.version])
  const matchingBusy = matchingBusyScope === matchingScope
  const setReportSelectionLocked = media?.setReportSelectionLocked
  useEffect(() => {
    setReportSelectionLocked?.(commandBusy || matchingBusy)
    return () => setReportSelectionLocked?.(false)
  }, [commandBusy, matchingBusy, setReportSelectionLocked])
  const groupKey = reportDefectGroupKey(selectedCase.project_id || '', selectedCase.id, reportId)
  const groupEnabled = singleSource !== scope && reports.length > 1
  let heldDecision:ReturnType<typeof reportKeepNewCommands.pending>=null, journalError=''
  try{if(selectedCase.project_id&&report)heldDecision=reportKeepNewCommands.pending(selectedCase.project_id,report.reportId)}catch(e){journalError=(e as Error).message}
  const applyReportDecisions = media?.applyReportDecisions
  useEffect(()=>{
    onSourceDecision(reportId, recordedResult, recordedError)
    if (reportId && recordedResult !== undefined) {
      applyReportDecisions?.({ [reportId]: recordedResult?.decision ?? null })
    }
  },[recordedResult,recordedError,reportId,applyReportDecisions,onSourceDecision])
  const kindNow=kindState.scope===scope?kindState:{scope,kind:'KEEP_NEW' as const,targetId:'',shown:false}
  const kind=kindNow.kind,targetId=kindNow.targetId,showErrors=kindNow.shown
  const hasDraft = form.scope === scope && Boolean(form.severity || form.reason || form.defectTypeCode || form.roadId || form.setId)
  useCaseNavigationState(allowed && recordedResult === null && !heldDecision && (hasDraft || kind !== 'KEEP_NEW' || !!targetId),
    commandBusy || matchingBusy, reportId)
  useEffect(() => {
    setForm(old => old.scope === scope ? old : {scope: '', severity: '', reason: '', defectTypeCode:'', roadId:'',setId:''})
    setKindState(old => old.scope === scope ? old : {scope: '', kind: 'KEEP_NEW', targetId: '', shown: false})
  }, [scope])
  const changeKind=(patch:Partial<{kind:'KEEP_NEW'|'LINK_EXISTING'|'REJECT';targetId:string;shown:boolean}>)=>setKindState({...kindNow,scope,...patch})
  const target=current?.matches?.find(m=>m.defectId===targetId)
  const selectedSourcePhoto = media?.selected?.reportId === reportId ? media : undefined
  const otherSourceEvidence = report?.originalEvidence[0] ?? report?.supplements.flatMap(item => item.evidence)[0]
  const otherSourcePhoto = useComparisonReportPhoto(selectedCase.id, reportId, otherSourceEvidence,
    !!target && kind === 'LINK_EXISTING' && !selectedSourcePhoto)
  const sourcePhoto = selectedSourcePhoto
    ? { url: selectedSourcePhoto.url, loading: selectedSourcePhoto.imageLoading, error: selectedSourcePhoto.imageError }
    : otherSourcePhoto
  const reasonLen=decisionReason.trim().length
  const fieldErrors:Record<string,string>={}
  if(!reasonLen)fieldErrors.reason='Nhập lý do quyết định (bắt buộc).';else if(reasonLen>1000)fieldErrors.reason='Lý do tối đa 1.000 ký tự (đang nhập '+reasonLen+').'
  if(kind==='KEEP_NEW'){
    if(!defectTypeCode)fieldErrors.type='Chọn loại lỗi.';else if(!activeCatalog?.items.some(t=>t.code===defectTypeCode))fieldErrors.type='Loại lỗi không còn hiệu lực; chọn lại.'
    if(!severity)fieldErrors.severity='Chọn mức độ nghiêm trọng.'
    if(!roadId)fieldErrors.road='Chọn tuyến theo hồ sơ nguồn.';else if(!road)fieldErrors.road='Tuyến đã chọn không còn trong danh sách máy chủ; chọn lại.'
    if(road&&!setId)fieldErrors.set='Chọn bộ phân đoạn đã công bố.';else if(road&&setId&&currentPackage?.version!==current?.geometryVersion)fieldErrors.set=currentPackage?.error||'Hồ sơ hình học chưa đọc xong hoặc không khớp phiên bản nguồn.'
  }
  if(kind==='LINK_EXISTING'){
    if(!targetId)fieldErrors.target='Chọn khiếm khuyết từ danh sách máy chủ trả về.';else if(!target?.version)fieldErrors.target='Máy chủ không trả phiên bản của khiếm khuyết đích; không thể gắn.'
  }
  let group: ReturnType<typeof readReportDefectGroup> = null
  let groupPrimaryId = reportId
  let hasPriorPrimaryDecision = false
  try {
    if (reportId && selectedCase.project_id) {
      group = readReportDefectGroup(groupKey)
      if (!group) {
        const related = findRelatedReportDefectGroup(selectedCase.project_id, selectedCase.id, reportId)
        if (related) {
          group = related.plan
          groupPrimaryId = related.primaryId
        }
      }
      if (group && groupPrimaryId === reportId) {
        const reference = reportKeepNewCommands.reference(selectedCase.project_id, reportId)
        hasPriorPrimaryDecision = group.kind === 'KEEP_NEW'
          ? !!(group.targetId || reference?.commandKey)
          : !!(group.linked.length || reference?.defectId === group.targetId && reference?.decision === 'LINK_EXISTING')
      }
    }
  }
  catch (error) { journalError = aiApiErrorText(error, 'Không đọc được lượt liên kết') }
  const isGroupMember = groupPrimaryId !== reportId
  const groupScope = JSON.stringify([caseScope, selectedCase.version, groupPrimaryId])
  const groupResult = groupRead?.scope === groupScope ? groupRead.result : undefined
  const reportIdsKey = reports.map(row => row.reportId).join(',')
  const shouldInspect = !!group && !!selectedCase.project_id && !!currentRecorded && !groupResult && !commandBusy
  useEffect(() => {
    if (!shouldInspect) return
    const controller = new AbortController()
    linkReportSources(selectedCase.project_id!, selectedCase.id, groupPrimaryId, undefined, {
      members: reportIdsKey.split(','), signal: controller.signal, current: recordedResult?.decision,
    }).then(result => {
      if (controller.signal.aborted || groupCommand.current) return
      setGroupRead({ scope: groupScope, result })
      applyReportDecisions?.(result.currentDecisions)
    }).catch(error => {
      if (!controller.signal.aborted) setCommand({ scope, busy: false, error: aiApiErrorText(error) })
    })
    return () => controller.abort()
  }, [shouldInspect, scope, selectedCase.project_id, selectedCase.id, groupPrimaryId, groupScope, reportIdsKey, recordedResult, applyReportDecisions])
  const heldCandidate = !!selectedCase.project_id && !!report && surveyService.hasPendingCandidate(selectedCase.project_id, report.reportId)
  const canSave=!isGroupMember&&!hasPriorPrimaryDecision&&undecided&&!heldDecision&&!heldCandidate&&!journalError&&allowed&&!!report&&!!current?.sourceVersion&&!!current.geometryVersion&&!current.error&&!commandBusy&&!matchingBusy&&!Object.keys(fieldErrors).length&&(kind!=='KEEP_NEW'||!currentPackage?.error)
  const finishGroup = async (primaryId: string, result: ReportDecisionResult) => {
    const projectId = selectedCase.project_id!
    const plan = readReportDefectGroup(reportDefectGroupKey(projectId, selectedCase.id, primaryId))
    if (!plan) return
    if (result.decision.sourceKind !== 'REPORT' || result.decision.sourceId !== primaryId ||
        result.decision.decision !== plan.kind || !result.defect || result.defect.id !== result.decision.defectId) {
      throw new Error('Quyết định nguồn chính không khớp lượt liên kết.')
    }
    return linkReportSources(projectId, selectedCase.id, primaryId, result.defect.id)
  }
  const showGroupResult = (result: Awaited<ReturnType<typeof linkReportSources>>, defect?: ReportDecisionResult['defect']) => {
    setGroupRead({ scope: groupScope, result })
    applyReportDecisions?.(result.currentDecisions)
    const sourceReads: Record<string, SourceRead> = {}
    if (defect && defect.id === result.targetId) {
      for (const [id, decision] of Object.entries(result.decisions)) {
        sourceReads[id] = { result: { decision, defect } }
      }
    }
    const unread = Object.keys(result.errors).filter(id => id !== reportId && id in result.currentDecisions)
    unread.forEach(id => decisionReads.current?.requested.delete(id))
    setRecorded(old => {
      const sources = { ...(old?.scope === decisionScope ? old.sources : {}), ...sourceReads }
      unread.forEach(id => { delete sources[id] })
      return { scope: decisionScope, sources }
    })
    if (result.linked.length === result.total && !result.pending) {
      onRecorded?.(`Đã liên kết ${result.total}/${result.total} phản ánh.`)
    }
  }
  const retryGroup = async () => {
    if (!group || !allowed || !selectedCase.project_id || commandBusy || matchingBusy || groupCommand.current) return
    groupCommand.current = true
    setCommand({ scope, busy: true, error: '' })
    try {
      const projectId = selectedCase.project_id
      const result = await runReportCaseCommand(projectId, selectedCase.id,
        () => linkReportSources(projectId, selectedCase.id, groupPrimaryId))
      if (!isActive()) return
      showGroupResult(result, result.defect)
      if (result.errors[reportId] && result.currentDecisions[reportId]?.id !== recordedResult?.decision.id) setDecisionReload(n => n + 1)
    }
    catch (error) { if (isActive()) setCommand({ scope, busy: false, error: aiApiErrorText(error) }) }
    finally {
      groupCommand.current = false
      if (isActive()) setCommand(previous => ({ ...previous, busy: false }))
    }
  }
  const execute=async(resumeCandidate=false)=>{
    if(!allowed||!selectedCase.project_id||!report||isGroupMember||commandBusy||matchingBusy||groupCommand.current||journalError)return
    if (resumeCandidate ? !heldCandidate : !heldDecision && !canSave) return
    const project=selectedCase.project_id,reportId=report.reportId,start=scope
    groupCommand.current = true
    setCommand({scope:start,busy:true,error:''})
    try { await runReportCaseCommand(project, selectedCase.id, async () => {
      const beforeWrite = () => assertCaseReportMember(selectedCase.id, reportId)
      const held=reportKeepNewCommands.pending(project,reportId)
      if (!resumeCandidate && !held && canSave) {
        const ids = reports.filter(row => row.reportId !== reportId).map(row => row.reportId)
        if (kind !== 'REJECT' && groupEnabled) {
          saveReportDefectGroup(groupKey, { reportIds: ids, reason: decisionReason.trim(), kind,
            targetId: kind === 'LINK_EXISTING' ? targetId : undefined, linked: [], errors: {} })
        } else {
          sessionStorage.removeItem(groupKey)
        }
        setGroupRead(undefined)
      }
      if(resumeCandidate || kind!=='KEEP_NEW'&&!held){
        if(!resumeCandidate&&!canSave)throw new Error('Chưa đủ nguồn hoặc dữ liệu form.')
        const expectedLink = group?.kind === 'LINK_EXISTING' && group.targetId ? { targetDefectId: group.targetId, reason: group.reason } : undefined
        const dec=resumeCandidate ? await surveyService.resumeCandidate(project,'REPORT',reportId,expectedLink,beforeWrite) : await surveyService.decideCandidate(project,{sourceKind:'REPORT',sourceId:reportId,decision:kind,reason:decisionReason.trim(),sourceVersion:current!.sourceVersion!,geometryVersion:current!.geometryVersion!,...(kind==='LINK_EXISTING'?{targetDefectId:targetId,targetVersion:target!.version!}:{})},false,beforeWrite)
        if (useAuthStore.getState().authEpoch !== auth.authEpoch) return
        if(dec.sourceKind!=='REPORT'||dec.sourceId!==reportId||(!resumeCandidate&&(dec.decision!==kind||(kind==='LINK_EXISTING'&&dec.defectId!==targetId)))||(dec.decision!=='LINK_EXISTING'&&dec.decision!=='REJECT'))throw new Error('Kết quả máy chủ không khớp phản ánh và khiếm khuyết đã chọn.')
        const result = await reportKeepNewCommands.readDecisionDefect(project, dec)
        if (useAuthStore.getState().authEpoch !== auth.authEpoch) return
        reportKeepNewCommands.recordReference(project,reportId,dec.id,dec.decision,dec.defectId)
        if (isActive()) {
          applySourceReads({ [reportId]: { result } })
        }
        const completed = await finishGroup(reportId, result)
        if (isActive()) {
          setCommand({scope:start,busy:false,error:''})
          if (completed) showGroupResult(completed, result.defect)
          else onRecorded?.(dec.decision === 'REJECT' ? 'Đã từ chối phản ánh nguồn' : 'Đã liên kết khiếm khuyết.')
        }
        return
      }
      if(!held&&!canSave)throw new Error('Chưa đủ nguồn, phân loại hoặc tuyến.');
      const body:ReportKeepNewInput=held?.body||{sourceKind:'REPORT',sourceId:reportId,sourceVersion:current!.sourceVersion!,geometryVersion:current!.geometryVersion!,decision:'KEEP_NEW',classification:{defectTypeCode,severity,roadSectionVersionId:road!.currentVersionId},reason:decisionReason.trim()}
      const result=await reportKeepNewCommands.run(project,body,beforeWrite)
      if (isActive()) {
        applySourceReads({ [reportId]: { result } })
      }
      const completed = await finishGroup(reportId, result)
      if (isActive()) {
        setCommand({scope:start,busy:false,error:''})
        if (completed) showGroupResult(completed, result.defect)
        else onRecorded?.('Đã ghi nhận khiếm khuyết')
      }
    }) } catch (error: any) {
      if (isActive()) {
        const message = error?.response?.data?.code === 'repaired_defect_requires_recurrence_review'
          ? 'Khiếm khuyết đã sửa. Cần xác minh đây là sự việc cũ hay tái phát.'
          : aiApiErrorText(error, 'Chưa xác nhận được kết quả ghi nhận')
        useToastStore.getState().show('error', message, 'amber')
        setCommand({ scope: start, busy: false, error: message })
        setDecisionReload(n => n + 1)
      }
    }
    finally {
      groupCommand.current = false
      if (isActive()) setCommand(previous => ({ ...previous, busy: false }))
    }
  }
  const sourceStale = command.scope === scope && command.error.includes('Phiên bản nguồn/hình học thay đổi; cần đọc lại trước quyết định mới.')
  const packageMismatch = !!currentPackage?.version && !!current?.geometryVersion && currentPackage.version !== current.geometryVersion
  const reason = !current ? 'Đang kiểm tra phản ánh nguồn…' : current.error || (sourceStale || packageMismatch ? 'Phiên bản nguồn hoặc hình học không còn khớp; hãy tải lại dữ liệu ghi nhận.' : 'Đã đọc phiên bản phản ánh nguồn và hình học từ máy chủ.')
  const err=(key:string)=>showErrors&&fieldErrors[key]?<span role="alert" data-testid={`err-${key}`} className="text-[var(--danger)] font-semibold">{fieldErrors[key]}</span>:null
  const kindLabel=recordedResult?.decision.decision

  const reportSelector=<div className="grid min-w-0 gap-1">
    <span className="font-medium text-[var(--foreground)]">Phản ánh nguồn</span>
    <RgSelect
      hideLabel
      label="Phản ánh nguồn ghi nhận khiếm khuyết"
      placeholder="Chọn phản ánh nguồn"
      value={reportId}
      disabled={commandBusy || matchingBusy || !reports.length}
      onValueChange={value => {
        media?.selectReport(value)
        changeKind({ targetId: '' })
      }}
      options={reports.map((r,i)=>({
        value: r.reportId,
        label: `Phản ánh ${i+1} · ${r.receivedAt && Number.isFinite(Date.parse(r.receivedAt)) ? new Date(r.receivedAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh'}) : 'Chưa có ngày tiếp nhận'}`,
      }))}
    />
  </div>
  const matchingPanel = allowed && report && selectedCase.project_id && <ReportMatchingPanel key={matchingScope}
    projectId={selectedCase.project_id}
    disabled={commandBusy} onConfirming={busy => setMatchingBusyScope(old => busy ? matchingScope : old === matchingScope ? '' : old)}
    onChanged={() => { changeKind({targetId: ''}); setReload(n => n + 1) }} />
  const sourceInGroup = !!group?.targetId && recordedResult?.decision.sourceKind === 'REPORT' &&
    recordedResult.decision.sourceId === reportId && recordedResult.decision.defectId === group.targetId &&
    (isGroupMember || recordedResult.decision.decision === group.kind)
  const groupSourceError = recordedResult && group?.targetId && !sourceInGroup
    ? 'Xung đột: quyết định hiện hành không khớp lượt liên kết.'
    : recordedResult ? undefined : recordedError
  const groupSources = group ? [groupPrimaryId, ...group.reportIds].map(id => {
    const error = groupResult?.errors[id] || (id === reportId ? groupSourceError : undefined)
    const linked = !error && (groupResult ? groupResult.linked.includes(id) : id === reportId && sourceInGroup)
    return { id, error, linked }
  }) : []
  const groupProgress = group && <section className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5">
    <p role="status" className="font-semibold text-[var(--foreground)]">Đã liên kết {groupSources.filter(source => source.linked).length}/{groupSources.length} nguồn phản ánh trong lượt này</p>
    <ul className="space-y-1 text-[var(--text-secondary)]">
      {groupSources.map(({ id, error, linked }) => <li key={id}>
        <span className="font-medium text-[var(--foreground)]">{drawerReportLabel(reports, id)} · {id === groupPrimaryId && 'Nguồn chính · '}</span>
        {error ? <span className="text-[var(--danger)]">{error}</span> : linked ? 'Đã liên kết' : 'Chưa đối chiếu'}
      </li>)}
    </ul>
    {command.scope === scope && command.error && <p role="alert" className="text-[var(--danger)]">{command.error}</p>}
    {commandBusy && <p role="status">Đang liên kết các phản ánh…</p>}
    {allowed && (groupResult ? groupResult.linked.length < groupResult.total || groupResult.pending : !shouldInspect || !!command.error) && <button type="button" className="rg-btn"
      disabled={commandBusy || matchingBusy} onClick={() => void retryGroup()}>Đối chiếu và tiếp tục liên kết</button>}
  </section>
  const pendingActions = allowed && !isGroupMember && <>
    {heldCandidate && <button type="button" disabled={commandBusy || matchingBusy} onClick={() => void execute(true)} className="text-xs underline text-[var(--accent-ink)]">Đối chiếu quyết định phản ánh đang chờ</button>}
    {heldDecision && <button type="button" disabled={commandBusy || matchingBusy} onClick={() => void execute()} className="text-xs underline text-[var(--accent-ink)]">Đối chiếu yêu cầu ghi nhận đang chờ</button>}
  </>
  const commandError = command.scope === scope && command.error && <p role="alert" className="text-[var(--danger)]">{command.error}</p>
  const recordedDefectId = recordedResult?.defect?.id || ''
  const recordedDefectStatus = String(recordedResult?.defect?.status || '').trim().toUpperCase()
  useEffect(() => {
    if (!recordedDefectId || !selectedCase.project_id) {
      setRepairProfile(null)
      onRepairSummary?.({ hasRecordedDefect: false, defectClosed: false, hasActiveRepair: false, allAccepted: false })
      return
    }
    const controller = new AbortController()
    setRepairProfile({ defectId: recordedDefectId, status: 'loading', profiles: [] })
    repairWorkflowService
      .defectProfiles(selectedCase.project_id, controller.signal)
      .then((map) => {
        if (controller.signal.aborted) return
        const profiles = map.get(recordedDefectId) ?? []
        setRepairProfile({ defectId: recordedDefectId, status: 'ready', profiles })
        const defectClosed = recordedDefectStatus === 'CLOSED' || recordedDefectStatus === 'RESOLVED'
        const activeItems = profiles.flatMap((p) => p.items.filter((it) => it.state !== 'Cancelled'))
        const hasActiveRepair = activeItems.length > 0
        const allAccepted =
          defectClosed ||
          (activeItems.length > 0 && activeItems.every((it) => it.state === 'Confirmed'))
        onRepairSummary?.({ hasRecordedDefect: true, defectClosed, hasActiveRepair, allAccepted })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        const defectClosed = recordedDefectStatus === 'CLOSED' || recordedDefectStatus === 'RESOLVED'
        setRepairProfile({ defectId: recordedDefectId, status: 'error', profiles: [] })
        onRepairSummary?.({ hasRecordedDefect: true, defectClosed, hasActiveRepair: false, allAccepted: defectClosed })
      })
    return () => controller.abort()
  }, [recordedDefectId, recordedDefectStatus, selectedCase.project_id, decisionReload])
  if (!media || media.reportsLoading) return <p role="status" className="text-xs text-[var(--text-secondary)]">Đang tải phản ánh nguồn…</p>
  if (media.reportsError) return <div className="space-y-2 text-xs text-[var(--danger)]">
    <p role="alert">{media.reportsError}</p>
    <button type="button" onClick={media.retry} className="underline text-[var(--accent-ink)]">Thử tải lại phản ánh</button>
  </div>
  if (!report) return <p role="status" className="text-xs text-[var(--text-secondary)]">Hồ sơ chưa có phản ánh nguồn.</p>
  if (!canReadDecision) return null
  if(recordedResult)return <div className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--foreground)]">
    <p className="font-bold text-[var(--foreground)]">Kết quả ghi nhận phản ánh</p>
    <ul data-testid="source-state" className="list-disc pl-4 text-[var(--text-secondary)]">
      <li>{kindLabel==='LINK_EXISTING'?'Đã liên kết vào khiếm khuyết':kindLabel==='REJECT'?'Đã từ chối phản ánh nguồn':'Đã ghi nhận khiếm khuyết'}</li>
      {selectedCase.case_status === 'CONCLUDED' && <li>Kết luận hồ sơ: Đã có kết luận</li>}
      <li>Kết quả chưa tự công bố cho người dân từ thao tác liên kết.</li>
    </ul>
    {reportSelector}
    {groupProgress}
    {reports.length > 1 && matchingPanel}
    {recordedError && <p role="alert" className="text-[var(--danger)]">{recordedError}</p>}
    {recordedResult.defect && (() => {
      const def = recordedResult.defect
      const defStatus = String(def.status || '').trim().toUpperCase()
      const isClosedOrResolved = defStatus === 'CLOSED' || defStatus === 'RESOLVED'
      const profState = repairProfile?.defectId === def.id ? repairProfile : null
      const profiles = profState?.profiles ?? []
      const eligibility = evaluateDefectForNewPackage(def.status, profiles, profState?.status ?? 'loading')
      const activePackages = profiles.filter((p) => p.items.some((it) => it.state !== 'Cancelled'))
      const defectHref = `/pm/ai-inbox/defects/${def.id}?${new URLSearchParams({ project: selectedCase.project_id!, caseId: selectedCase.id, reportId })}`
      const defectState = { from: `/pm/ai-inbox?${new URLSearchParams({ projectId: selectedCase.project_id!, caseId: selectedCase.id, reportId, decisionId: recordedResult.decision.id })}` }
      return (
        <div className="space-y-2 pt-1">
          <p>
            Khiếm khuyết:{' '}
            <Link
              to={defectHref}
              state={defectState}
              className="font-mono font-semibold text-[var(--accent-ink)] hover:underline"
              data-testid="intake-defect-link"
            >
              #DEF-{def.id.slice(0, 8).toUpperCase()}
            </Link>
            {' · '}Trạng thái: <strong>{defStatus === 'CLOSED' ? 'Đã đóng' : drawerStatus(def.status)}</strong>
            {' · '}Mức độ: {drawerStatus(def.severity)}
          </p>
          {recordedResult.decision.reason && <p className="break-words">Lý do: {recordedResult.decision.reason}</p>}
          {isClosedOrResolved ? (
            <p className="font-semibold text-emerald-700 dark:text-emerald-300" data-testid="intake-defect-completed">
              {defStatus === 'CLOSED' ? 'Khiếm khuyết đã hoàn tất và đóng hồ sơ.' : 'Khiếm khuyết đã nghiệm thu hoàn thành.'}
            </p>
          ) : activePackages.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5" data-testid="intake-active-repairs">
              <p className="font-semibold text-[var(--foreground)]">Tiến độ xử lý sửa chữa</p>
              {activePackages.map((pkg) => {
                const liveItems = pkg.items.filter((it) => it.state !== 'Cancelled')
                const rep = liveItems[0]
                const inAcceptance = liveItems.some((it) => ['Submitted', 'Reviewed', 'Confirmed'].includes(it.state))
                const linkTo = inAcceptance
                  ? `/pm/acceptance/${encodeURIComponent(pkg.packageId)}?${new URLSearchParams({ projectId: selectedCase.project_id! })}`
                  : `/pm/proposals?${new URLSearchParams({ projectId: selectedCase.project_id!, repairPackageId: pkg.packageId })}`
                return (
                  <div key={pkg.packageId} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      {rep?.mode === 'FastTrack' ? 'Xử lý nhanh' : 'Sửa chữa thông thường'} ·{' '}
                      <strong className="text-[var(--foreground)]">{REPAIR_ITEM_STATE_LABEL[rep?.state || ''] || rep?.state || 'Đang xử lý'}</strong>
                    </span>
                    <Link to={linkTo} className="font-semibold text-[var(--accent-ink)] hover:underline">
                      {inAcceptance ? 'Mở hồ sơ nghiệm thu' : 'Mở gói sửa chữa'}
                    </Link>
                  </div>
                )
              })}
            </div>
          ) : null}
          {!isClosedOrResolved && eligibility.eligible && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5" data-testid="intake-create-actions">
              <Link className="inline-flex items-center rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--accent-strong)] transition-colors" to={`/pm/field-tasks?${new URLSearchParams({projectId:selectedCase.project_id!,defectId:def.id,reportId,decisionId:recordedResult.decision.id})}`}>Lập phiếu hiện trường</Link>
              <Link className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] px-3 py-1.5 font-medium text-[var(--foreground)] transition-colors" to={`/pm/fast-track?${new URLSearchParams({projectId:selectedCase.project_id!,defectId:def.id,open:'prepare'})}`}>Lập phương án Fast Track</Link>
            </div>
          )}
        </div>
      )
    })()}
    {!recordedResult.defect && recordedResult.decision.reason && <p className="break-words">Lý do: {recordedResult.decision.reason}</p>}
    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[var(--text-muted)]">
      <Link className="hover:underline text-[var(--text-secondary)]" to={`/pm/ai-inbox?${new URLSearchParams({projectId:selectedCase.project_id!,caseId:selectedCase.id,reportId,decisionId:recordedResult.decision.id})}`}>Đọc lại kết quả đã lưu</Link>
      <button type="button" disabled={commandBusy} onClick={() => { setGroupRead(undefined); setDecisionReload(n => n + 1) }} className="hover:underline text-[var(--text-secondary)] cursor-pointer">Tải lại</button>
    </div>
    {pendingActions}
    {!group && commandError}
  </div>
  if (!undecided) return <div className="min-w-0 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--foreground)]">
    {reportSelector}
    {groupProgress}
    {reports.length > 1 && matchingPanel}
    {recordedError ? <>
      <p role="alert" className="text-[var(--danger)]">{recordedError}</p>
      <button type="button" disabled={commandBusy} onClick={() => { setGroupRead(undefined); setDecisionReload(n => n + 1) }} className="text-xs underline text-[var(--accent-ink)]">Đọc lại kết quả ghi nhận</button>
    </> : <p role="status">Đang đọc quyết định và khiếm khuyết từ máy chủ…</p>}
    {pendingActions}
    {!group && commandError}
  </div>
  if (group && (isGroupMember || hasPriorPrimaryDecision) && undecided) return <div className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--foreground)]">
    {reportSelector}
    {groupProgress}
    {matchingPanel}
    {pendingActions}
  </div>
  if (!allowed) return <div className="min-w-0 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--foreground)]">
    {reportSelector}
    <p>Phản ánh chưa có quyết định xử lý.</p>
  </div>
  return <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--foreground)]">
    <p className="font-bold text-[var(--foreground)]">Xử lý phản ánh</p>
    <div className="flex flex-wrap items-center gap-2">
      {(!current || current.error || media?.reportsError || sourceStale || packageMismatch) && <p role={current?.error || media?.reportsError || sourceStale || packageMismatch ? 'alert' : 'status'} className="text-[var(--text-secondary)] break-words">{reason}</p>}
      {(current?.error || sourceStale || packageMismatch) && <button type="button" disabled={!allowed || !report || commandBusy} onClick={() => { if (sourceStale) setCommand(old => ({...old, error: ''})); setReload(n => n + 1) }} className="text-xs underline text-[var(--accent-ink)]">Thử tải lại dữ liệu ghi nhận</button>}
    </div>
    {reportSelector}
    {groupProgress}
    {matchingPanel}
    <div className="grid min-w-0 gap-1">
      <span className="font-medium text-[var(--foreground)]">Hướng xử lý</span>
      <RgSelect
        hideLabel
        label="Loại quyết định phản ánh nguồn"
        value={kind}
        disabled={!allowed||commandBusy||!!heldDecision}
        onValueChange={val=>changeKind({kind:val as 'KEEP_NEW'|'LINK_EXISTING'|'REJECT',targetId:'',shown:false})}
        options={[
          { value: 'KEEP_NEW', label: 'Ghi nhận khiếm khuyết mới' },
          { value: 'LINK_EXISTING', label: 'Gắn vào khiếm khuyết đã có' },
          { value: 'REJECT', label: 'Từ chối phản ánh nguồn' },
        ]}
      />
      {kind==='REJECT'&&<span className="text-[var(--text-secondary)] break-words">Thao tác này chỉ áp dụng cho phản ánh nguồn. Dùng nút “Báo sai” để kết luận hồ sơ không có khiếm khuyết.</span>}
    </div>
    {kind==='LINK_EXISTING'&&<div className="grid min-w-0 gap-1">
      <span className="font-medium text-[var(--foreground)]">Khiếm khuyết cần liên kết</span>
      <RgSelect
        hideLabel
        label="Khiếm khuyết đích"
        placeholder={!current?'Đang đọc ứng viên…':current.matches?.length?'Chọn khiếm khuyết đích':'Chưa có khiếm khuyết để liên kết'}
        value={targetId}
        disabled={!allowed||commandBusy||!current?.matches?.length}
        onValueChange={val=>changeKind({targetId:val})}
        options={(current?.matches ?? []).map(m=>({
          value: m.defectId,
          label: `DEF-${m.defectId.slice(0, 8).toUpperCase()} · Nhóm ưu tiên ${m.priorityGroup}`,
        }))}
      />{err('target')}
    </div>}
    {kind === 'LINK_EXISTING' && current && !current.error && !current.matches?.length &&
      <p>Chưa tìm thấy khiếm khuyết trong phạm vi đối chiếu.</p>}
    {kind === 'LINK_EXISTING' && target && selectedCase.project_id && <CandidateComparison
      key={target.defectId} projectId={selectedCase.project_id} match={target} sourcePhoto={sourcePhoto} />}
    {kind==='KEEP_NEW'&&<div className="grid min-w-0 grid-cols-1 items-start gap-2 sm:grid-cols-2">
      <div className="grid min-w-0 gap-1">
        <span className="font-medium text-[var(--foreground)]">Loại lỗi</span>
        <RgSelect
          hideLabel
          label="Loại lỗi"
          placeholder={!activeCatalog?'Đang tải loại lỗi…':activeCatalog.error?'Lỗi tải danh mục':!activeCatalog.items.length?'Chưa có loại lỗi hiệu lực':'Chọn loại lỗi'}
          value={defectTypeCode}
          disabled={commandBusy||!activeCatalog||!!activeCatalog.error||!activeCatalog.items.length}
          onValueChange={val=>changeForm('defectTypeCode',val)}
          options={(activeCatalog?.items ?? []).map(t=>({
            value: t.code,
            label: drawerDefectType(t.name, t.code),
          }))}
        />
        {activeCatalog?.error&&<span role="alert" className="text-[var(--danger)]">{activeCatalog.error}</span>}
        {activeCatalog&&!activeCatalog.error&&!activeCatalog.items.length&&<span>Danh mục môi trường chưa có loại lỗi hiệu lực để nghiệm thu.</span>}
        {err('type')}
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="font-medium text-[var(--foreground)]">Mức độ nghiêm trọng</span>
        <RgSelect
          hideLabel
          label="Mức độ nghiêm trọng"
          placeholder="Chọn mức độ"
          value={severity}
          onValueChange={val => changeForm('severity', val)}
          disabled={!allowed}
          options={[{ value: '', label: 'Chọn mức độ' }, ...SEVERITY_OPTIONS]}
        />
        {err('severity')}
      </div>
    </div>}
    <div className="grid min-w-0 gap-1">
      <span className="font-medium text-[var(--foreground)]">Lý do ghi nhận khiếm khuyết</span>
      <RgTextarea
        hideLabel
        label="Lý do ghi nhận khiếm khuyết"
        aria-invalid={showErrors&&!!fieldErrors.reason}
        value={decisionReason}
        onChange={event => changeForm('reason', event.target.value)}
        disabled={!allowed}
        rows={2}
      />
      {err('reason')}
    </div>
    {kind==='KEEP_NEW'&&<div className="grid min-w-0 grid-cols-1 items-start gap-2 sm:grid-cols-2">
      <div className="grid min-w-0 gap-1">
        <span className="font-medium text-[var(--foreground)]">Tuyến của khiếm khuyết</span>
        <RgSelect
          hideLabel
          label="Tuyến ghi nhận khiếm khuyết"
          placeholder="Chọn tuyến theo hồ sơ nguồn"
          value={roadId}
          disabled={!allowed||commandBusy}
          onValueChange={val=>changeForm('roadId',val)}
          options={[
            { value: '', label: 'Chọn tuyến theo hồ sơ nguồn' },
            ...roads.map(r=>({ value: r.roadSectionId, label: drawerName(r.name) })),
          ]}
        />
        {err('road')}
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="font-medium text-[var(--foreground)]">Bộ phân đoạn đã công bố</span>
        <RgSelect
          hideLabel
          label="Bộ phân đoạn ghi nhận khiếm khuyết"
          placeholder={roadId?'Chọn bộ phân đoạn từ server':'Chọn tuyến trước'}
          value={setId}
          disabled={!allowed||commandBusy||!sets.length}
          onValueChange={val=>changeForm('setId',val)}
          options={[
            { value: '', label: roadId?'Chọn bộ phân đoạn từ server':'Chọn tuyến trước' },
            ...sets.map((s,i)=>({ value: s.id, label: `Bộ đã công bố ${i+1}` })),
          ]}
        />
        {setError&&<span role="alert" className="text-[var(--danger)]">{setError}</span>}
        {err('set')}
      </div>
    </div>}
    {reports.length > 1 && kind !== 'REJECT' && (
      <div className="grid min-w-0 gap-1">
        <span className="font-medium text-[var(--foreground)]">Phạm vi ghi nhận</span>
        <RgSelect
          hideLabel
          label="Phạm vi ghi nhận"
          value={groupEnabled ? 'group' : 'single'}
          disabled={commandBusy || matchingBusy || !!heldDecision || heldCandidate}
          onValueChange={val => setSingleSource(val === 'single' ? scope : '')}
          options={[
            { value: 'group', label: `Nhóm phản ánh (${reports.length})` },
            { value: 'single', label: 'Phản ánh đang xem' },
          ]}
        />
      </div>
    )}
    {journalError&&<p role="alert" className="text-[var(--danger)]">{journalError}</p>}
    {(roadError||currentPackage?.error)&&<p role="alert" className="text-[var(--danger)]">{roadError||currentPackage?.error}</p>}
    <button type="button" disabled={!allowed||!report||commandBusy||matchingBusy||!!journalError||!!heldDecision||heldCandidate} onClick={()=>{if(!canSave){changeKind({shown:true});return};void execute()}} className={`rg-btn text-xs font-semibold ${drawerGoldButton}`}>{commandBusy?'Đang ghi nhận…':kind==='REJECT'?'Xác nhận từ chối phản ánh nguồn':kind==='LINK_EXISTING'?'Xác nhận gắn vào khiếm khuyết đã có':'Xác nhận ghi nhận khiếm khuyết'}</button>
    {showErrors&&!canSave&&!Object.keys(fieldErrors).length&&<p role="alert" className="text-[var(--danger)] font-semibold">{current?.error||media?.reportsError||(!current?'Đang kiểm tra phản ánh nguồn; chưa thể gửi.':'Dữ liệu nguồn chưa hợp lệ; đọc lại trước khi gửi.')}</p>}
    {pendingActions}
    {!group && commandError}
    {selectedCase.case_status === 'OPEN' && current?.error && <p className="text-[var(--text-secondary)]">Nếu hồ sơ thiếu phạm vi, dùng “Cập nhật phạm vi” để chọn tuyến và bộ phân đoạn đã công bố.</p>}
  </div>
}
