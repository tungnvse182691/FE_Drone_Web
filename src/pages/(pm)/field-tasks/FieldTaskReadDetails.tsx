import { CopyButton } from '../../../components/arc/copy-button/copy-button'
import { fieldTaskCodeLabel, fieldTaskStatusLabel } from '../../../api/services/fieldTaskService'
import {fieldReviewCommands,FieldSubmissionNotReady,type FieldReviewInput} from '../../../api/services/fieldReviewCommands'
import React,{useEffect,useState,useRef} from 'react'
import { isAxiosError } from 'axios'
import {useAuthStore} from '../../../store/authStore'
import {fieldTaskReadService,fieldReadError,fieldSubmissionQuery} from '../../../api/services/fieldTaskReadService'
import {fieldTaskActions,FieldTaskReadbackPending,type TaskAction} from '../../../api/services/fieldTaskActions'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {invalidateRepairWorkflow} from '../../../api/services/repairQueryInvalidation'
import {Icon} from '../../../components/ui/Icon'
import { Button as ArcButton } from '@/components/arc/button/button'
import {apiClient} from '../../../api/client'
import {taskAssigneeDisplayName,taskAssigneeService, type TaskAssignee} from '../../../api/services/taskAssigneeService'
import {useFastTrackPeople} from '../fast-track/useFastTrackPeople'
import {FieldRepairProjection,FieldSubmissionPhotos,FieldSubmissionSummary,fieldTime,fieldGps,fieldMeasurementName,fieldMeasurementPhase,fieldTaskKindLabel,fieldMissingReasonText} from './FieldSubmissionBlock'
import {FieldTaskImpactPanel} from './FieldTaskImpactPanel'
import {FieldObservationGrantsPanel} from './FieldObservationGrantsPanel'
import {RepairLateClaimsPanel} from '../repair-proposals/RepairLateClaimsPanel'
import {Link} from 'react-router-dom'
import {useFieldActionCrews} from './useFieldActionCrews'
import {useSubmitGuard} from '../../../hooks/useSubmitGuard'
import {AcceptanceStaleError,resolveRepairTaskBinding,reviewRepairTaskSubmission,type RepairTaskBinding} from '../../../api/services/acceptanceService'
import {beErrorText,REPAIR_ITEM_STATE_LABEL} from '../../(sup)/evidence-closeout/acceptanceLabels'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { evaluateTaskDeadline } from '../../../utils/taskDeadline'
export type FieldRead=Awaited<ReturnType<typeof fieldTaskReadService.read>>
const taskLabels: Record<string, string> = {
 NEWASSIGNED:'Đã giao', ASSIGNED:'Đã giao', ACCEPTED:'Đã nhận việc', REASSIGNED:'Đã giao lại',
 INPROGRESS:'Đang thực hiện', STARTED:'Đã bắt đầu', SUBMITTED:'Đã nộp', REVIEWED:'Đã thẩm định',
 COMPLETED:'Đã hoàn thành', SUPPLEMENTREQUIRED:'Cần bổ sung', REJECTED:'Đã từ chối', CANCELLED:'Đã hủy',
}
const taskLabel = (value?: string | null) => taskLabels[String(value || '').toUpperCase().replace(/_/g,'')] || 'Chưa xác định'
const defectLabels: Record<string, string> = { OPEN:'Đang mở', VERIFIED:'Đã xác minh', RESOLVED:'Đã xử lý', REJECTED:'Đã từ chối' }
const reviewLabels: Record<string, string> = { CONFIRM:'Đã xác nhận kết quả đo', NO_DEFECT:'Kết quả đo không có lỗi', SUPPLEMENT:'Đã yêu cầu bổ sung', ACCEPT:'PM đã chấp nhận hồ sơ sửa chữa' }

export function FieldTaskReadDetails({projectId,taskId,taskCodeLabels,onReviewed,renderTaskAction,children}:{
 projectId:string;taskId:string
 taskCodeLabels?:ReadonlyMap<string,string>
 renderTaskAction?:(task:FieldRead['task'])=>React.ReactNode
 onReviewed?:(task:FieldRead['task'])=>void;children?:React.ReactNode
}){
 const epoch=useAuthStore((s)=>s.authEpoch),user=useAuthStore((s)=>s.user),scope=`${epoch}:${user?.id}:${user?.role}:${projectId}:${taskId}`
 const [reload,setReload]=useState(0)
 const queryClient=useQueryClient()
 const detailKey=['field-task-detail',epoch,user?.id,user?.role,projectId,taskId] as const
 const detail=useQuery({
  queryKey:detailKey,
  queryFn:async({signal}):Promise<FieldRead>=>{
   const task=await fieldTaskReadService.detail(projectId,taskId,signal)
   const [history,submission]=await Promise.all([
    fieldTaskReadService.history(projectId,taskId,signal),
    task.latestSubmissionId ? queryClient.fetchQuery(fieldSubmissionQuery(epoch,projectId,taskId,task.latestSubmissionId)) : Promise.resolve(null),
   ])
   return {task,history,submission}
  },
 })
 const error=detail.error && (isAxiosError(detail.error) && detail.error.response?.status===403
  ? 'Bạn không có quyền đọc nhiệm vụ này.'
  : 'Không đọc được hồ sơ nhiệm vụ. Vui lòng thử lại.')
 const reloadDetail=()=>{setReload(n=>n+1);void detail.refetch()}
 const role=user?.role
 const [decision,setDecision]=useState<FieldReviewInput['decision']|''>(''),[reason,setReason]=useState(''),[reviewError,setReviewError]=useState(''),[reviewing,setReviewing]=useState(false)
 const [reviewFields,setReviewFields]=useState<{decision?:string;reason?:string}>({})
 const reviewDecisionRef=useRef<HTMLSelectElement>(null)
 const reviewReasonRef=useRef<HTMLTextAreaElement>(null)
 const latest=useRef(scope);latest.current=scope
 const actGuard=useSubmitGuard()
 const [actFields,setActFields]=useState<{crew?:string;summary?:string;reason?:string}>({})
 const actCrewRef=useRef<HTMLSelectElement>(null)
 const actSummaryRef=useRef<HTMLTextAreaElement>(null)
 const actReasonRef=useRef<HTMLTextAreaElement>(null)
 const [act,setAct]=useState<'reassign'|'cancel'|null>(null),[actCrew,setActCrew]=useState(''),[actReason,setActReason]=useState(''),[actPortion,setActPortion]=useState<'NONE'|'PARTIAL'|'CAPTURED_INTAKE'|'UNKNOWN'>('NONE'),[actSummary,setActSummary]=useState(''),[actError,setActError]=useState(''),[actBusy,setActBusy]=useState(false)
 const [openAction,setOpenAction]=useState<'review'|'manage'|null>(null)
 useEffect(()=>setOpenAction(null),[scope])
 useEffect(()=>{setAct(null);setActReason('');setActSummary('');setActError('');setActFields({});setActCrew('')},[scope])
 useEffect(()=>{setDecision('');setReason('');setReviewError('');setReviewFields({});setReviewing(false)},[scope])
 // Task sửa chữa có binding: review qua repair attempts/reviews (ACCEPT/SUPPLEMENT), không chặn bằng readiness của FIELD.
 const [binding,setBinding]=useState<{scope:string;value:RepairTaskBinding|null}|null>(null),[bindingError,setBindingError]=useState(''),[rDecision,setRDecision]=useState<'ACCEPT'|'SUPPLEMENT'|''>(''),[rReason,setRReason]=useState(''),[rBusy,setRBusy]=useState(false),[rError,setRError]=useState(''),[rDone,setRDone]=useState('')
 useEffect(()=>{setRDecision('');setRReason('');setRError('');setRDone('')},[scope])
 let held:ReturnType<typeof fieldReviewCommands.pending>=null,journalError=''
 try{if(role==='PROJECT_MANAGER')held=fieldReviewCommands.pending(projectId,taskId)}catch(e){journalError=(e as Error).message}
 const review=async()=>{
  if(reviewing||!current||isRepairTask||role!=='PROJECT_MANAGER')return
  if(!held){
   const fields={decision:decision?undefined:'Vui lòng chọn quyết định thẩm định.',reason:reason.trim()?undefined:'Vui lòng nhập lý do thẩm định.'}
   setReviewFields(fields)
   if(fields.decision||fields.reason){
    (fields.decision?reviewDecisionRef:reviewReasonRef).current?.focus()
    return
   }
  }
  const start=scope;setReviewing(true);setReviewError('');setReviewFields({})
  try{
   const input=held?.body||{submissionId:current.task.latestSubmissionId||'',decision:decision as FieldReviewInput['decision'],reason}
   const value=await fieldReviewCommands.request(projectId,taskId,input,held?.version||current.task.version||'')
   await queryClient.cancelQueries({queryKey:detailKey,exact:true})
   if(useAuthStore.getState().authEpoch!==epoch)return
   queryClient.setQueryData(detailKey,value)
   if(latest.current!==start)return
   setDecision('');setReason('');onReviewed?.(value.task)
  }catch(e){
   if(latest.current!==start)return
   if(e instanceof FieldSubmissionNotReady){
    setReviewError(e.reasons.includes('LOCATION_UNKNOWN')
     ? 'Bản nộp chưa có xác nhận vị trí thực địa. Hãy yêu cầu đội hiện trường bổ sung tọa độ hoặc xác nhận lý trình.'
     : [e.message,...e.reasons.map(fieldMissingReasonText)].join(' '))
   }else{
    const fields=extractServerFieldErrors(e,{decision:['decision'],reason:['reason']})
    setReviewFields(fields)
    setReviewError(fieldReadError(e))
   }
  }finally{if(latest.current===start)setReviewing(false)}
 }
 useEffect(()=>{
  if(!reviewing&&(reviewFields.decision||reviewFields.reason)){
   (reviewFields.decision?reviewDecisionRef:reviewReasonRef).current?.focus()
  }
 },[reviewing,reviewFields])
 const current=detail.data
 const isRepairTask=!!current?.task.mode&&current.task.mode!=='MEASURE_ONLY'
 const bindingScope=current?`${scope}:${current.task.version}:${current.task.latestSubmissionId}`:''
 const rb=binding?.scope===bindingScope?binding.value:null
 const repairSubmission=current?.submission
 const repairProjection=repairSubmission?.currentRepair
 const canReviewRepair=role==='PROJECT_MANAGER'&&current?.task.status?.toUpperCase()==='SUBMITTED'&&
  rb?.state==='Submitted'&&!!rb.submissionId&&rb.submissionId===current.task.latestSubmissionId&&
  rb.submissionId===repairSubmission?.id&&(repairProjection===undefined||!!repairProjection&&
   repairProjection.itemId===rb.itemId&&repairProjection.itemStatus==='Submitted'&&
   repairProjection.isEffectiveSubmission===true&&repairProjection.effectiveSubmissionId===rb.submissionId&&
   repairProjection.reviewDecision!=='SUPPLEMENT')
 useEffect(()=>{
  if(!isRepairTask||!current)return
  const c=new AbortController()
  setBinding(null);setBindingError('')
  resolveRepairTaskBinding(projectId,taskId,current.task.defectId,c.signal)
   .then(value=>{if(!c.signal.aborted)setBinding({scope:bindingScope,value})})
   .catch(e=>{if(!c.signal.aborted)setBindingError(beErrorText(e))})
  return()=>c.abort()
 },[isRepairTask,bindingScope,reload])

 const repairReview=async()=>{
  if(rBusy||!canReviewRepair||!rb?.submissionId||!rDecision)return
  const start=scope;setRBusy(true);setRError('');setRDone('')
  try {
   await reviewRepairTaskSubmission(rb,rb.submissionId,rDecision,rReason)
   if(useAuthStore.getState().authEpoch!==epoch)return
   invalidateRepairWorkflow(queryClient,epoch,user?.id,role,projectId,taskId)
   if(latest.current!==start)return
   setRDone(rDecision==='ACCEPT'?'PM đã chấp nhận hồ sơ. Xác nhận cuối thực hiện riêng tại màn Nghiệm thu.':'Đã yêu cầu bổ sung. Đang chờ Crew nộp lại.')
   setRDecision('');setRReason('')
   setReload(n=>n+1)
   await detail.refetch()
  } catch(e) {
   if(latest.current!==start)return
   setRError(beErrorText(e))
   if(e instanceof AcceptanceStaleError) { setRDecision('');reloadDetail() }
  } finally { if(latest.current===start)setRBusy(false) }
 }
 const people=useFastTrackPeople([projectId])
 const [assignees,setAssignees]=useState<TaskAssignee[]>([])
 const [defectStatus,setDefectStatus]=useState('')
 const defectId=current?.task.defectId
 useEffect(()=>{
  if(!current)return
  let active=true
  setAssignees([]);setDefectStatus('')
  taskAssigneeService.list(projectId,[taskId]).then(rows=>{
   if(active)setAssignees(rows.filter(row=>row.taskId===taskId))
  }).catch(()=>{if(active)setAssignees([])})
  apiClient.get<{id:string;projectId:string;status?:string}>(`/projects/${projectId}/defects/${current.task.defectId}`)
   .then(({data})=>{
    if(!active)return
    setDefectStatus(data.id===current.task.defectId&&data.projectId===projectId
     ? defectLabels[data.status||'']||'Chưa xác định' : 'Phản hồi Defect không khớp hồ sơ')
   }).catch(e=>{if(active)setDefectStatus(`Không đọc được trạng thái Defect (${fieldReadError(e)})`)})
  return()=>{active=false}
 },[scope,defectId,current?.task.version,reload])
 const name=(id?:string|null)=>id ? people.name(projectId,id) || 'Chưa có thông tin tên người thực hiện' : 'Chưa có thông tin'
 const assigneeName=(userId:string,assignmentId?:string)=>{
  const display=assignees.find(a=>a.userId===userId&&(assignmentId?a.assignmentId===assignmentId:a.current))?.displayName
  return taskAssigneeDisplayName(display)
 }
 const reviews = isRepairTask
  ? (rb?.reviews || []).map(r => ({...r,occurredAt:r.at}))
  : (current?.history.details?.reviews || [])
 const submissionReviews = reviews.filter(r=>r.submissionId===current?.submission?.id)
 const projection=current?.submission?.currentRepair
 const latestReview = isRepairTask && projection !== undefined
  ? projection?.isEffectiveSubmission && projection.effectiveSubmissionId===current?.submission?.id
    ? submissionReviews.find(r=>r.id===projection.reviewId) : undefined
  : submissionReviews.find(r=>'current' in r&&r.current===true)
    ?? submissionReviews.sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt))[0]
 const demo=/\bDEMO\b/i.test([
  current?.task.instructions, ...(current?.submission?.measurements||[]).flatMap(m=>[m.instrument,m.method,m.locationReason,m.notes]),
 ].join(' '))

 const [reviewTarget,setReviewTarget]=useState<string | null>(null)
 const reviewSection=useRef<HTMLDivElement>(null)
 useEffect(()=>{setReviewTarget(null)},[scope])
 useEffect(()=>{if(reviewTarget===scope&&current?.submission){reviewSection.current?.scrollIntoView({block:"nearest"});reviewSection.current?.focus()}},[reviewTarget,scope,current?.submission?.id])

 const taskStatus=String(current?.task.status||'').toUpperCase()
 const awaitingSupplement=taskStatus.replace(/_/g,'')==='SUPPLEMENTREQUIRED'&&!!current?.task.assignedToUserId
 const hasPendingAction=role==='PROJECT_MANAGER'&&fieldTaskActions.hasPending(projectId,taskId)
 const canManageTask=role==='PROJECT_MANAGER'&&!!current&&!!taskStatus&&!hasPendingAction&&
  (!current.task.mode||current.task.mode==='MEASURE_ONLY')
 const taskAllowsChange=!['CANCELLED','COMPLETED','REVIEWED'].includes(taskStatus)
 const canCancel=canManageTask&&taskAllowsChange
 const canAssign=canManageTask&&taskAllowsChange&&taskStatus!=='SUBMITTED'
 const reassign=taskStatus==='REJECTED'||!!current?.task.assignedToUserId
 const selectedAction=canAssign?(act??(awaitingSupplement?'':'reassign')):'cancel'
 const doAct=async(resume=false)=>{
  const allowed=resume?hasPendingAction:selectedAction==='cancel'?canCancel:selectedAction==='reassign'&&canAssign
  if(!current||!allowed)return
  if(!resume){
   const fields={
    crew:selectedAction==='reassign'&&!eligibleCrews.some(crew=>crew.id===actCrew)?'Vui lòng chọn đội nhận việc.':undefined,
    summary:current.task.firstStartOriginId&&!actSummary.trim()?'Vui lòng nhập tóm tắt bàn giao.':undefined,
    reason:!actReason.trim()?'Vui lòng nhập lý do thao tác.':undefined,
   }
   setActFields(fields)
   if(fields.crew||fields.summary||fields.reason){
    (fields.crew?actCrewRef:fields.summary?actSummaryRef:actReasonRef).current?.focus()
    return
   }
  }
  if(!actGuard.acquire())return
  const start=scope;setActBusy(true);setActError('')
  const kind:TaskAction=selectedAction==='cancel'?'cancel':(reassign?'reassign':'assign')
  try {
   const updated = resume ? await fieldTaskActions.resume(projectId, taskId) :
    await fieldTaskActions.run(projectId, taskId, kind, {
    reason: actReason, assignedToUserId: selectedAction === 'cancel' ? undefined : actCrew,
    handover: current.task.firstStartOriginId ? {performedPortionState: actPortion, summary: actSummary} : undefined,
   })
   if (latest.current !== start) return
   onReviewed?.(updated)
   setActReason(''); setActSummary(''); reloadDetail()
  } catch (error) {
   if (latest.current !== start) return
   setActFields(extractServerFieldErrors(error,{crew:['assignedToUserId'],summary:['summary','handover.summary'],reason:['reason']}))
   const review = isAxiosError(error) && error.response?.status === 409 &&
    error.response.data?.code === 'field_submission_review_required'
   setActError(review ? 'Hãy đánh giá bản nộp hiện hành trước khi giao lại.'
    : error instanceof FieldTaskReadbackPending ? 'Nhiệm vụ đã thay đổi sau khi nhận biên nhận. Chưa đủ căn cứ để đối soát yêu cầu.'
    : 'Chưa xác nhận được kết quả cập nhật nhiệm vụ.')
   if (review) {
    setOpenAction('review')
    setReviewTarget(start)
    reloadDetail()
   }
  } finally {
   actGuard.release()
   if (latest.current === start) setActBusy(false)
  }
 }
 useEffect(()=>{
  if(!actBusy&&(actFields.crew||actFields.summary||actFields.reason)){
   (actFields.crew?actCrewRef:actFields.summary?actSummaryRef:actReasonRef).current?.focus()
  }
 },[actBusy,actFields])
 const taskOpen=!!current&&!['CANCELLED','COMPLETED','REVIEWED','REJECTED'].includes(String(current.task.status||'').toUpperCase())
 // Giao lại: loại Crew đang được giao khỏi danh sách; lịch sử Crew cũ vẫn giữ nguyên ở phần lịch sử bên dưới.
 const currentAssignee=current?.task.assignedToUserId||''
 const crewQuery=useFieldActionCrews(projectId,openAction==='manage'&&canAssign&&selectedAction==='reassign')
 const crewsLoaded=crewQuery.isSuccess
 const eligibleCrews=(crewQuery.data??[]).filter(c=>c.id!==currentAssignee)
 const noOtherCrew=selectedAction==='reassign'&&reassign&&crewsLoaded&&eligibleCrews.length===0
 return <section className="space-y-3 text-xs">
  <div className="flex flex-wrap items-center justify-end gap-2">
   {current && renderTaskAction?.(current.task)}
   <ArcButton type="button" size="sm" variant="secondary" onClick={reloadDetail}>Đọc lại hồ sơ</ArcButton>
  </div>
  {error&&<p role="alert" className="text-[var(--danger)]">{error}</p>}
  {!current?!error&&<p role="status" className="text-[var(--text-muted)]">Đang đọc nhiệm vụ, lịch sử và lần nộp gần nhất…</p>:<>
   <div className="grid items-start grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <div className="space-y-2 min-w-0">
     <h3 className="text-[11px] font-semibold text-[var(--text-muted)] tracking-wide">Hình ảnh kỹ thuật đối chứng</h3>
     <FieldSubmissionPhotos read={current} />
     {children}
    </div>
    <div className="space-y-3 bg-[var(--surface-raised)] p-4 rounded-xl border border-[var(--border)] min-w-0">
     <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
      <dt className="text-[var(--text-muted)]">Mã nhiệm vụ</dt><dd className="flex min-w-0 flex-wrap items-center gap-x-2">
       <span className="break-all" title={current.task.taskCode || undefined}>
        {(current.task.taskCode && taskCodeLabels?.get(current.task.taskCode)) || fieldTaskCodeLabel(current.task.taskCode)}
       </span>
       {current.task.taskCode && <CopyButton value={current.task.taskCode} label="Sao chép mã nhiệm vụ" iconOnly variant="plain" />}
      </dd>
      <dt className="text-[var(--text-muted)]">Loại nhiệm vụ</dt><dd>{fieldTaskKindLabel(current.task.mode ?? rb?.mode)}</dd>
      {rb&&<><dt className="text-[var(--text-muted)]">Hồ sơ sửa chữa</dt><dd>Hạng mục sửa chữa liên quan</dd></>}
      <dt className="text-[var(--text-muted)]">Trạng thái nhiệm vụ</dt><dd>{fieldTaskStatusLabel(current.task.status)}</dd>
      <dt className="text-[var(--text-muted)]">Trạng thái khiếm khuyết</dt><dd>{defectStatus||'Đang đọc…'}</dd>
      {rb&&<><dt className="text-[var(--text-muted)]">Trạng thái hạng mục</dt><dd>{REPAIR_ITEM_STATE_LABEL[rb.state]||'Chưa xác định'}</dd></>}
      <dt className="text-[var(--text-muted)]">Loại đo yêu cầu</dt><dd>{fieldMeasurementName(current.task.requiredMeasurementType)}</dd>
      <dt className="text-[var(--text-muted)]">Crew phụ trách</dt><dd>{currentAssignee?assigneeName(currentAssignee):'Chưa phân công'}</dd>
      <dt className="text-[var(--text-muted)]">Hạn xử lý</dt><dd>{fieldTime(current.task.dueAt)}</dd>
      {(() => {
       const dl = evaluateTaskDeadline({
        status: current.task.status,
        dueAt: current.task.dueAt,
        assignedAt: current.history.assignments.at(-1)?.assignedAt ?? null,
        submittedAt: current.submission?.serverReceivedAt ?? null,
       })
       if (!dl.isOverdue && !dl.isSubmittedLate) return null
       return (
        <div
         data-testid="field-task-overdue-banner"
         className="col-span-2 mt-1 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-800 dark:text-rose-200 space-y-1"
        >
         <div className="flex flex-wrap items-center gap-1.5 font-semibold">
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
           {dl.isOverdue ? 'Quá hạn' : 'Nộp trễ'}
          </span>
          {dl.overdueDurationLabel && <span>{dl.overdueDurationLabel}</span>}
         </div>
         <p className="text-[11px] opacity-90">
          {dl.isSubmittedLate
           ? 'Crew đã nộp kết quả sau hạn hoàn thành. Hệ thống giữ nguyên bản nộp để PM/Giám sát thẩm định, không tự động từ chối.'
           : isRepairTask
            ? 'Hạn hoàn thành (dueAt) tách biệt với cửa sổ quyền thi công Fast Track. Backend hiện chưa cung cấp API gia hạn dueAt cho nhiệm vụ sửa chữa.'
            : role === 'PROJECT_MANAGER'
             ? 'Backend hiện chưa cung cấp API gia hạn dueAt cho nhiệm vụ đo đạc. PM có thể dùng chức năng Phân công lại hoặc Hủy nhiệm vụ bên dưới nếu cần điều phối.'
             : 'Nhiệm vụ đã quá hạn hoàn thành (trạng thái nghiệp vụ được giữ nguyên, không tự hủy).'}
         </p>
        </div>
       )
      })()}
      {role === 'PROJECT_MANAGER' && (current.task as { fieldDiscoveryId?: string | null }).fieldDiscoveryId && (
       <>
        <dt className="text-[var(--text-muted)]">Hồ sơ lỗi phát sinh nguồn</dt>
        <dd>
         <Link
          to={`/pm/ai-inbox?tab=field-observations&projectId=${encodeURIComponent(projectId)}&observationId=${encodeURIComponent((current.task as { fieldDiscoveryId?: string }).fieldDiscoveryId!)}`}
          data-testid="field-discovery-backlink"
          className="font-semibold underline text-[var(--accent-ink)]"
         >
          Xem hồ sơ lỗi phát sinh nguồn
         </Link>
        </dd>
       </>
      )}
     </dl>
     {demo&&<span className="inline-block px-2 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">DEMO</span>}
     {latestReview&&<div className="space-y-1">
      <p className="font-semibold">Kết quả thẩm định bản nộp</p>
      <p>{reviewLabels[latestReview.decision]||'Chưa xác định quyết định'} · {fieldTime(latestReview.occurredAt)} · {name(latestReview.actorId)}</p>
      {latestReview.reason?.trim()&&<><p className="font-semibold">Nội dung của PM</p><p className="whitespace-pre-wrap break-words">{latestReview.reason}</p></>}
     </div>}
    </div>
   </div>
   <FieldSubmissionSummary submission={current.submission} phase={fieldMeasurementPhase(current.task.purpose)} />
   <details className="group/history rounded-lg border border-[var(--border)] p-3 space-y-2">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
     <span>Chỉ dẫn và lịch sử xử lý</span>
     <span className="flex items-center gap-1 text-[var(--text-muted)]">
      <span className="group-open/history:hidden">Xem thêm</span>
      <span className="hidden group-open/history:inline">Thu gọn</span>
      <Icon name="expand_more" size={16} className="group-open/history:rotate-180" />
     </span>
    </summary>
    {current.task.instructions&&<p>Chỉ dẫn: {current.task.instructions}</p>}
    {fieldGps(current.task.defectTarget)&&<p>Vị trí khiếm khuyết từ hồ sơ nhiệm vụ: {fieldGps(current.task.defectTarget)}</p>}

    <p className="font-semibold">Lịch sử phân công và xử lý</p>
    {current.history.assignments.map(a=><p key={a.id}>{fieldTime(a.assignedAt)}{a.endedAt?` – ${fieldTime(a.endedAt)}`:''} · {assigneeName(a.assignedToUserId,a.id)}{a.reason?` · ${a.reason}`:''}</p>)}
    {current.history.events.map(e=><p key={e.id}>{fieldTime(e.occurredAt)} · {taskLabel(e.kind)} · {name(e.actorId)}{e.reason?` · ${e.reason}`:''}</p>)}
    {reviews.filter(r=>r.id!==latestReview?.id).map(r=><p key={r.id}>{fieldTime(r.occurredAt)} · {reviewLabels[r.decision]||'Chưa xác định quyết định'} · {name(r.actorId)}{r.reason?` · ${r.reason}`:''}</p>)}
    <details className="space-y-1 break-all"><summary className="cursor-pointer">Thông tin kỹ thuật</summary>
     <p>Nhiệm vụ: {current.task.id} · Phiên bản: {current.task.version}</p>
     <p>Defect: {current.task.defectId} · Tuyến: {current.task.routeVersionId}</p>
     {role === 'SUPERVISOR' && (current.task as { fieldDiscoveryId?: string | null }).fieldDiscoveryId &&
      <p>Hồ sơ lỗi phát sinh nguồn: {(current.task as { fieldDiscoveryId?: string }).fieldDiscoveryId}</p>}
     {current.task.measurementScope&&current.task.measurementScope!=='{}'&&<p>Phạm vi nhiệm vụ: {current.task.measurementScope}</p>}
     {rb&&<p>Gói: {rb.packageId} · Hạng mục: {rb.itemId} · Phiên bản: {rb.version}</p>}
     {current.submission&&<><p>Bản nộp: {current.submission.id} · Hash: {current.submission.contentHash||'—'}</p><p>Tệp bằng chứng: {current.submission.evidence?.map(e=>e.fileId).filter(Boolean).join(', ')||'—'}</p></>}
    </details>
   </details>
  </>}
  {isRepairTask&&bindingError&&<p role="alert" className="text-[var(--danger)]">Không đọc được liên kết hạng mục sửa chữa: {bindingError}</p>}
  {isRepairTask&&current&&current.task.status?.toUpperCase()==='SUBMITTED'&&!bindingError&&(
   binding?.scope!==bindingScope?<p role="status" className="text-[var(--text-muted)]">Đang đối chiếu liên kết hạng mục sửa chữa…</p>
    :!canReviewRepair?(role==='PROJECT_MANAGER'||!rb||rb.state!=='Submitted'||!rb.submissionId)&&
     <div role="status" className="space-y-1 text-amber-700 dark:text-amber-300">
      <p>Đội thi công đã nộp kết quả. Hồ sơ sửa chữa chưa đủ điều kiện thẩm định.</p>
      {!rb?<p>Chưa tìm thấy hạng mục sửa chữa gắn với nhiệm vụ này.</p>:rb.state!=='Submitted'
       ?<p>Trạng thái hạng mục: {REPAIR_ITEM_STATE_LABEL[rb.state]||'Chưa xác định'}.</p>
       :<p>Chưa đối chiếu được bản nộp hiện hành đủ điều kiện thẩm định.</p>}
      {repairSubmission?.currentRepair&&<FieldRepairProjection submission={repairSubmission} showMissingDecisions={false}/>}
     </div>
    :openAction!=='review'?<ArcButton type="button" size="sm" variant="primary" disabled={actBusy} onClick={()=>setOpenAction('review')}>Thẩm định bản nộp sửa chữa</ArcButton>
    :<div ref={reviewSection} tabIndex={-1} className="border-t border-[var(--border)] pt-3 space-y-2 max-w-3xl">
   <p className="font-semibold text-[var(--foreground)]">PM thẩm định bản nộp sửa chữa hiện hành</p>
   <select aria-label="Quyết định review sửa chữa" disabled={rBusy} value={rDecision} onChange={e=>setRDecision(e.target.value as 'ACCEPT'|'SUPPLEMENT')} className="rg-field w-full"><option value="">Chọn quyết định</option><option value="ACCEPT">{rb.mode === 'FastTrack' ? 'Chấp nhận hồ sơ Fast Track' : 'Chấp nhận hồ sơ và trình Giám sát'}</option><option value="SUPPLEMENT">Yêu cầu bổ sung</option></select>
   <textarea aria-label="Ghi chú review sửa chữa" rows={2} maxLength={2000} disabled={rBusy} value={rReason} onChange={e=>setRReason(e.target.value)} placeholder="Lý do quyết định (bắt buộc)" className="rg-field w-full" />
   {rError&&<p role="alert" className="text-[var(--danger)]">{rError}</p>}
   <div className="flex flex-wrap gap-2"><ArcButton type="button" size="sm" variant="secondary" disabled={rBusy} onClick={()=>setOpenAction(null)}>Thu gọn</ArcButton><ArcButton type="button" size="sm" variant="primary" loading={rBusy} disabled={rBusy||!rDecision||!rReason.trim()} onClick={()=>{void repairReview()}}>{rBusy?'Đang gửi…':'Xác nhận thẩm định sửa chữa'}</ArcButton></div>
   <Link className="text-[var(--accent-ink)] underline" to={`/pm/acceptance/${rb.packageId}?${new URLSearchParams({projectId: rb.projectId, itemId: rb.itemId})}`}>Xem căn cứ Offline và xác nhận cuối tại Nghiệm thu</Link>
  </div>)}
  {rDone&&<p role="status" className="text-emerald-700 dark:text-emerald-300">{rDone}</p>}
  {role==='PROJECT_MANAGER'&&current&&!isRepairTask&&(current.task.status?.toUpperCase()==='SUBMITTED'||held)&&(openAction!=='review'?
   <ArcButton type="button" size="sm" variant="primary" disabled={actBusy} onClick={()=>setOpenAction('review')}>{held?'Mở yêu cầu thẩm định đang chờ':'Thẩm định kết quả đo'}</ArcButton>
   :<div ref={reviewSection} tabIndex={-1} className="border-t border-[var(--border)] pt-3 space-y-2 max-w-3xl">
   <p className="font-semibold text-[var(--foreground)]">PM thẩm định lần nộp hiện tại</p>
   <select ref={reviewDecisionRef} aria-label="Quyết định review FIELD" aria-invalid={!!reviewFields.decision} aria-describedby={reviewFields.decision?'field-review-decision-error':undefined} disabled={reviewing||!!held} value={held?.body.decision||decision} onChange={e=>{setDecision(e.target.value as FieldReviewInput['decision']);setReviewFields(fields=>({...fields,decision:undefined}))}} className="rg-field w-full"><option value="">Chọn quyết định</option><option value="CONFIRM">Xác nhận kết quả đo</option><option value="NO_DEFECT">Kết quả FIELD không có lỗi</option><option value="SUPPLEMENT">Yêu cầu bổ sung</option></select>
   {reviewFields.decision&&<p id="field-review-decision-error" role="alert" className="text-[var(--danger)]">{reviewFields.decision}</p>}
   <textarea ref={reviewReasonRef} aria-label="Lý do review FIELD" aria-invalid={!!reviewFields.reason} aria-describedby={reviewFields.reason?'field-review-reason-error':undefined} rows={2} maxLength={2000} disabled={reviewing||!!held} value={held?.body.reason||reason} onChange={e=>{setReason(e.target.value);setReviewFields(fields=>({...fields,reason:undefined}))}} className="rg-field w-full" />
   {reviewFields.reason&&<p id="field-review-reason-error" role="alert" className="text-[var(--danger)]">{reviewFields.reason}</p>}
   {(reviewError||journalError)&&<p role="alert" className="text-[var(--danger)]">{reviewError||journalError}</p>}
   <div className="flex flex-wrap gap-2"><ArcButton type="button" size="sm" variant="secondary" disabled={reviewing} onClick={()=>setOpenAction(null)}>Thu gọn</ArcButton><ArcButton type="button" size="sm" variant="primary" loading={reviewing} disabled={reviewing||!!journalError||!!held?.rejected} onClick={()=>{void review()}}>{held?.received?'Đọc lại kết quả thẩm định':held?'Đối chiếu đúng yêu cầu đang chờ':'Xác nhận thẩm định kết quả đo'}</ArcButton></div>
  </div>)}
  {hasPendingAction&&<div className="space-y-2">
   <ArcButton type="button" size="sm" variant="primary" disabled={actBusy} onClick={()=>void doAct(true)}>Đối soát yêu cầu đang chờ</ArcButton>
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
  </div>}
  {role==='PROJECT_MANAGER'&&!hasPendingAction&&current&&taskOpen&&current.task.mode&&current.task.mode!=='MEASURE_ONLY'&&<p className="border-t border-[var(--border)] pt-3 text-[var(--text-secondary)]">Nhiệm vụ sửa chữa gắn với hạng mục: giao/giao lại ở màn Giao đội thi công hoặc Điều phối nhanh, không thao tác ở đây.</p>}
  {current&&(canAssign||canCancel)&&(openAction!=='manage'?
   <ArcButton type="button" size="sm" variant="secondary" disabled={reviewing||rBusy} onClick={()=>setOpenAction('manage')}>Giao việc hoặc hủy nhiệm vụ đo</ArcButton>
   :<div className="border-t border-[var(--border)] pt-3 space-y-2 max-w-3xl">
   <p className="font-semibold text-[var(--foreground)]">PM giao lại hoặc hủy nhiệm vụ đo</p>
   {awaitingSupplement&&<p className="text-[var(--text-secondary)]">Đang chờ đội hiện trường được phân công bổ sung bản nộp.</p>}
   <select aria-label="Thao tác nhiệm vụ" disabled={actBusy} value={selectedAction} onChange={e=>{setAct(e.target.value ? e.target.value as 'reassign'|'cancel' : null);setActFields({})}} className="rg-field w-full">{awaitingSupplement&&<option value="">Chọn thao tác nếu cần</option>}{canAssign&&<option value="reassign">{reassign?'Giao lại nhiệm vụ':'Giao nhiệm vụ'}</option>}{canCancel&&<option value="cancel">Hủy nhiệm vụ</option>}</select>
   {selectedAction==='reassign'&&<select ref={actCrewRef} aria-label="Crew nhận việc" aria-invalid={!!actFields.crew} aria-describedby={actFields.crew?'field-action-crew-error':undefined} disabled={actBusy||noOtherCrew} value={actCrew} onChange={e=>{setActCrew(e.target.value);setActFields(fields=>({...fields,crew:undefined}))}} className="rg-field w-full"><option value="">{crewQuery.isError?'Không tải được đội thi công':!crewsLoaded?'Đang tải Crew của dự án…':noOtherCrew?'Chưa có Crew đủ điều kiện':'Chọn Crew nhận việc'}</option>{eligibleCrews.map(c=><option key={c.id} value={c.id}>{taskAssigneeDisplayName(c.name)}</option>)}</select>}
   {selectedAction==='reassign'&&actFields.crew&&<p id="field-action-crew-error" role="alert" className="text-[var(--danger)]">{actFields.crew}</p>}
   {selectedAction==='reassign'&&crewQuery.isError&&<p role="alert" className="text-[var(--danger)]">Không tải được danh sách đội thi công. <button type="button" className="underline" onClick={()=>void crewQuery.refetch()}>Thử lại</button></p>}
   {noOtherCrew&&<p role="alert" className="text-amber-700 dark:text-amber-300 bg-amber-500/12 border border-amber-500/25 rounded-lg p-2">Chưa có Crew đủ điều kiện nhận nhiệm vụ này.</p>}
   {selectedAction&&<>{current.task.firstStartOriginId&&<><select aria-label="Phần việc đã thực hiện" disabled={actBusy} value={actPortion} onChange={e=>setActPortion(e.target.value as typeof actPortion)} className="rg-field w-full"><option value="NONE">Chưa làm gì</option><option value="PARTIAL">Đã làm một phần</option><option value="CAPTURED_INTAKE">Đã ghi nhận số liệu/nộp</option><option value="UNKNOWN">Không rõ</option></select>
   <textarea ref={actSummaryRef} aria-label="Tóm tắt bàn giao" aria-invalid={!!actFields.summary} aria-describedby={actFields.summary?'field-action-summary-error':undefined} rows={2} maxLength={2000} disabled={actBusy} value={actSummary} onChange={e=>{setActSummary(e.target.value);setActFields(fields=>({...fields,summary:undefined}))}} placeholder="Tóm tắt phần việc đã làm để bàn giao" className="rg-field w-full" />
   {actFields.summary&&<p id="field-action-summary-error" role="alert" className="text-[var(--danger)]">{actFields.summary}</p>}</>}
   <textarea ref={actReasonRef} aria-label="Lý do thao tác nhiệm vụ" aria-invalid={!!actFields.reason} aria-describedby={actFields.reason?'field-action-reason-error':undefined} rows={2} maxLength={2000} disabled={actBusy} value={actReason} onChange={e=>{setActReason(e.target.value);setActFields(fields=>({...fields,reason:undefined}))}} placeholder="Lý do" className="rg-field w-full" />
   {actFields.reason&&<p id="field-action-reason-error" role="alert" className="text-[var(--danger)]">{actFields.reason}</p>}
   </>}
   <div className="flex flex-wrap gap-2">
    <ArcButton type="button" size="sm" variant="secondary" disabled={actBusy} onClick={()=>setOpenAction(null)}>Thu gọn</ArcButton>
    {selectedAction&&<ArcButton type="button" size="sm" variant={selectedAction==='cancel'?'danger':'primary'} loading={actBusy} disabled={actBusy||(selectedAction==='reassign'&&(!crewsLoaded||noOtherCrew))} onClick={()=>{void doAct()}}>{actBusy?'Đang gửi…':selectedAction==='cancel'?'Xác nhận hủy nhiệm vụ':'Xác nhận giao việc'}</ArcButton>}
   </div>
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
  </div>)}
  {role==='PROJECT_MANAGER'&&current&&taskOpen&&(!current.task.mode||current.task.mode==='MEASURE_ONLY')&&<FieldTaskImpactPanel projectId={projectId} taskId={taskId} started={!!current.task.firstStartOriginId} onDone={()=>setReload(n=>n+1)} />}
  {current && !isRepairTask && (
   <FieldObservationGrantsPanel
    projectId={projectId}
    taskId={taskId}
    assignments={current.history.assignments}
    resolveUserName={(uid, aid) => assigneeName(uid, aid)}
   />
  )}
  {current && isRepairTask && rb && (
   <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-3" data-testid="field-task-late-claims-section">
    <summary className="cursor-pointer font-semibold text-xs text-[var(--foreground)]">
     Hồ sơ khai báo muộn (Fast Track Late Claims)
    </summary>
    <div className="pt-2">
     <RepairLateClaimsPanel
      ctx={{ projectId, packageId: rb.packageId, itemId: rb.itemId, taskId }}
      taskCode={current.task.taskCode}
      formalRepairState={rb.state}
     />
    </div>
   </details>
  )}
 </section>
}
