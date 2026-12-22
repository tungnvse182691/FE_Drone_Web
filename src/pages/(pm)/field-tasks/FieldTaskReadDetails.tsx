import { AppDialog } from '../../../components/ui/OverlayKit'
import { FieldTaskMapButton } from '../../../components/maps/FieldTaskMapButton'
import { TaskLocationSummary } from './TaskLocationSummary'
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
import {RepairLateClaimsPanel} from '../repair-proposals/RepairLateClaimsPanel'
import {Link} from 'react-router-dom'
import {useFieldActionCrews} from './useFieldActionCrews'
import {useSubmitGuard} from '../../../hooks/useSubmitGuard'
import {resolveRepairTaskBinding,type RepairTaskBinding} from '../../../api/services/acceptanceService'
import {beErrorText,REPAIR_ITEM_STATE_LABEL} from '../../(sup)/evidence-closeout/acceptanceLabels'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { evaluateTaskDeadline } from '../../../utils/taskDeadline'
import { isTaskStatusEligibleForGrant } from '../../../api/services/fieldObservationGrantService'
import { FieldObservationGrantsPanel } from './FieldObservationGrantsPanel'
import { FieldRepairPoints } from './FieldRepairPoints'

export type FieldRead=Awaited<ReturnType<typeof fieldTaskReadService.read>>
const taskLabels: Record<string, string> = {
 NEWASSIGNED:'Đã giao', ASSIGNED:'Đã giao', ACCEPTED:'Đã nhận việc', REASSIGNED:'Đã giao lại',
 INPROGRESS:'Đang thực hiện', STARTED:'Đã bắt đầu', SUBMITTED:'Đã nộp', REVIEWED:'Đã thẩm định',
 COMPLETED:'Đã hoàn thành', SUPPLEMENTREQUIRED:'Cần bổ sung', REJECTED:'Đã từ chối', CANCELLED:'Đã hủy',
}
const taskLabel = (value?: string | null) => taskLabels[String(value || '').toUpperCase().replace(/_/g,'')] || 'Chưa xác định'
const defectLabels: Record<string, string> = { OPEN:'Đang mở', VERIFIED:'Đã xác minh', RESOLVED:'Đã xử lý', CLOSED:'Đã đóng', REJECTED:'Đã từ chối' }
const reviewLabels: Record<string, string> = { CONFIRM:'Đã xác nhận kết quả đo', NO_DEFECT:'Kết quả đo không có lỗi', SUPPLEMENT:'Đã yêu cầu bổ sung', ACCEPT:'PM đã chấp nhận hồ sơ sửa chữa' }

export function repairTaskDestination(binding: RepairTaskBinding | null, role: string | undefined, projectId: string, taskId: string) {
 if ((role !== 'PROJECT_MANAGER' && role !== 'SUPERVISOR') || !binding || binding.projectId !== projectId || binding.taskId !== taskId || !binding.packageId || !binding.itemId) return null
 const eligible = ['Submitted','Reviewed','CorrectionRequired','Confirmed'].includes(binding.state)
 const waiting = ['Assigned','InProgress'].includes(binding.state)
 if (!eligible && !waiting) return null
 const base = role === 'SUPERVISOR' ? '/sup' : '/pm'
 return { to: `${base}/${eligible ? 'acceptance' : 'work-packages'}/${binding.packageId}?${new URLSearchParams({projectId:binding.projectId,itemId:binding.itemId,taskId})}`, label: eligible ? 'Mở hồ sơ nghiệm thu' : 'Xem gói sửa chữa' }
}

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
 useEffect(()=>{
  if(detail.error){
   console.error('Lỗi đọc hồ sơ nhiệm vụ hiện trường',{projectId,taskId,error:detail.error})
  }
 },[detail.error,projectId,taskId])
 const reloadDetail=()=>{setReload(n=>n+1);void detail.refetch()}
 const role=user?.role
 const [decision,setDecision]=useState<FieldReviewInput['decision']|''>(''),[reason,setReason]=useState(''),[reviewError,setReviewError]=useState(''),[reviewing,setReviewing]=useState(false)
 const [reviewFields,setReviewFields]=useState<{decision?:string;reason?:string}>({})
 const reviewDecisionRef=useRef<HTMLSelectElement>(null)
 const reviewReasonRef=useRef<HTMLTextAreaElement>(null)
 const latest=useRef(scope);latest.current=scope
 const actGuard=useSubmitGuard()
 const [actFields,setActFields]=useState<{crew?:string;portion?:string;reason?:string}>({})
 const actCrewRef=useRef<HTMLSelectElement>(null)
 const actPortionRef=useRef<HTMLSelectElement>(null)
 const actReasonRef=useRef<HTMLTextAreaElement>(null)
 const [act,setAct]=useState<'reassign'|'cancel'|null>(null),[actCrew,setActCrew]=useState(''),[actReason,setActReason]=useState(''),[actPortion,setActPortion]=useState<''|'NONE'|'PARTIAL'|'CAPTURED_INTAKE'|'UNKNOWN'>(''),[actError,setActError]=useState(''),[actBusy,setActBusy]=useState(false)
 const [openAction,setOpenAction]=useState<'review'|'manage'|null>(null)
 useEffect(()=>setOpenAction(null),[scope])
 useEffect(()=>{setAct(null);setActReason('');setActPortion('');setActError('');setActFields({});setActCrew('')},[scope])
 useEffect(()=>{setDecision('');setReason('');setReviewError('');setReviewFields({});setReviewing(false)},[scope])
 // Task sửa chữa gắn hạng mục: chỉ đọc tiến độ tại đây; thẩm định và nghiệm thu chính thức thực hiện duy nhất tại màn Nghiệm thu.
 const [binding,setBinding]=useState<{scope:string;value:RepairTaskBinding|null}|null>(null),[bindingError,setBindingError]=useState('')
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
   setDecision('');setReason('');setOpenAction(null);onReviewed?.(value.task)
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
 const pointOnly=role==='PROJECT_MANAGER' && !!current?.task.measurementExecutionMode && !current.submission
 const isRepairTask=!!current?.task.mode&&current.task.mode!=='MEASURE_ONLY'
 const bindingScope=current?`${scope}:${current.task.version}:${current.task.latestSubmissionId}`:''
 const rb=binding?.scope===bindingScope?binding.value:null
 const repairSubmission=current?.submission
 const repairDestination=repairTaskDestination(rb,role,projectId,taskId)
 const isFastTrackRepair=!!rb&&(rb.mode==='FastTrack'||rb.mode==='CONDITIONAL_FT')
 useEffect(()=>{
  if(!isRepairTask||!current)return
  const c=new AbortController()
  setBinding(null);setBindingError('')
  resolveRepairTaskBinding(projectId,taskId,current.task.defectId,c.signal)
   .then(value=>{if(!c.signal.aborted)setBinding({scope:bindingScope,value})})
   .catch(e=>{if(!c.signal.aborted)setBindingError(beErrorText(e))})
  return()=>c.abort()
 },[isRepairTask,bindingScope,reload])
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
 const selectedAction=act
 const validSubmission=!!current?.task.latestSubmissionId&&current.submission?.id===current.task.latestSubmissionId&&current.submission?.taskId===taskId
 const doAct=async(resume=false)=>{
  const allowed=resume?hasPendingAction:selectedAction==='cancel'?canCancel:selectedAction==='reassign'&&canAssign
  if(!current||!allowed)return
  if(!resume){
   const fields={
    crew:selectedAction==='reassign'&&!eligibleCrews.some(crew=>crew.id===actCrew)?'Vui lòng chọn đội nhận việc.':undefined,
    portion:current.task.firstStartOriginId&&(!actPortion||(actPortion==='CAPTURED_INTAKE'&&!validSubmission))?'Vui lòng chọn tình trạng công việc hợp lệ.':undefined,
    reason:!actReason.trim()?'Vui lòng nhập lý do và nội dung cần thiết.':actReason.trim().length>2000?'Nội dung không được vượt quá 2000 ký tự.':undefined,
   }
   setActFields(fields)
   if(fields.crew||fields.portion||fields.reason){
    (fields.crew?actCrewRef:fields.portion?actPortionRef:actReasonRef).current?.focus()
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
    handover: current.task.firstStartOriginId ? {performedPortionState: actPortion as 'NONE'|'PARTIAL'|'CAPTURED_INTAKE'|'UNKNOWN', summary: actReason} : undefined,
   })
   if (latest.current !== start) return
   onReviewed?.(updated)
   setActReason(''); setActPortion(''); setOpenAction(null); reloadDetail()
  } catch (error) {
   if (latest.current !== start) return
   setActFields(extractServerFieldErrors(error,{crew:['assignedToUserId'],portion:['performedPortionState','handover.performedPortionState'],reason:['reason','summary','handover.summary']}))
   const review = isAxiosError(error) && error.response?.status === 409 &&
    error.response.data?.code === 'field_submission_review_required'
   const pendingPoint = isAxiosError(error) && error.response?.status === 409 && error.response.data?.code === 'field_point_work_pending'
   setActError(pendingPoint ? 'Nhiệm vụ còn điểm sửa chữa đang mở. Hãy xem mục Điểm phát hiện trong nhiệm vụ trước khi tiếp tục.' : review ? 'Hãy đánh giá bản nộp hiện hành trước khi giao lại.'
    : error instanceof FieldTaskReadbackPending ? 'Nhiệm vụ đã thay đổi sau khi nhận biên nhận. Chưa đủ căn cứ để đối soát yêu cầu.'
    : 'Chưa xác nhận được kết quả cập nhật nhiệm vụ.')
   if (review || pendingPoint) reloadDetail()
  } finally {
   actGuard.release()
   if (latest.current === start) setActBusy(false)
  }
 }
 useEffect(()=>{
  if(!actBusy&&(actFields.crew||actFields.portion||actFields.reason)){
   (actFields.crew?actCrewRef:actFields.portion?actPortionRef:actReasonRef).current?.focus()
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
   {current && <FieldTaskMapButton task={current.task} submission={current.submission} repair={rb?.projectId===projectId && rb.taskId===taskId ? {packageId:rb.packageId,itemId:rb.itemId,submissionId:rb.submissionId,attemptId:current.submission?.currentRepair?.attemptId ?? null} : undefined}/>}
  </div>
  {error&&<p role="alert" className="text-[var(--danger)]">{error}</p>}
  {!current?!error&&<p role="status" className="text-[var(--text-muted)]">Đang đọc nhiệm vụ, lịch sử và lần nộp gần nhất…</p>:<>
   <div className="grid items-start grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <div className="space-y-2 min-w-0">
     {pointOnly ? <FieldRepairPoints key={scope} projectId={projectId} taskId={taskId} /> : <>
      <h3 className="text-[11px] font-semibold text-[var(--text-muted)] tracking-wide">Hình ảnh kỹ thuật đối chứng</h3>
      <FieldSubmissionPhotos read={current} />
     </>}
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
          to={`/pm/defect-stock?tab=pending&projectId=${encodeURIComponent(projectId)}&observationId=${encodeURIComponent((current.task as { fieldDiscoveryId?: string }).fieldDiscoveryId!)}`}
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
   {current.task.measurementExecutionMode && <p className="text-sm">Chế độ giao · {current.task.measurementExecutionMode === 'MEASURE_ONLY' ? 'Chỉ đo' : 'Đo và sửa nếu đủ điều kiện'} {current.task.policySetRevisionId && ' · Bộ ' + current.task.policySetRevisionId.slice(0,8)}</p>}
   {role === 'PROJECT_MANAGER' && !pointOnly && <FieldRepairPoints key={scope} projectId={projectId} taskId={taskId} />}
   {!current.task.measurementExecutionMode && !current.task.policySetRevisionId && role === 'PROJECT_MANAGER' && !held && isTaskStatusEligibleForGrant(current.task.status) && <FieldObservationGrantsPanel pointExecution key={scope} projectId={projectId} taskId={taskId}
     taskCode={current.task.taskCode} taskStatus={current.task.status} taskDueAt={current.task.dueAt}
     taskRouteVersionId={current.task.routeVersionId} taskSegmentSetId={current.task.segmentSetId} assignments={current.history.assignments} />}
   {current.submission && <FieldSubmissionSummary submission={current.submission} phase={fieldMeasurementPhase(current.task.purpose)} />}
   <details className="group/history rounded-lg border border-[var(--border)] p-3 space-y-2">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
     <span>Chỉ dẫn và lịch sử xử lý</span>
     <span className="flex items-center gap-1 text-[var(--text-muted)]">
      <span className="group-open/history:hidden">Xem thêm</span>
      <span className="hidden group-open/history:inline">Thu gọn</span>
      <Icon name="expand_more" size={16} className="group-open/history:rotate-180" />
     </span>
    </summary>
    <TaskLocationSummary task={current.task} submission={current.submission} itemId={rb?.projectId===projectId && rb.taskId===taskId ? rb.itemId : null} />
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
  {isRepairTask&&current&&!bindingError&&(
   binding?.scope!==bindingScope
    ?<p role="status" className="text-[var(--text-muted)]">Đang đối chiếu liên kết hồ sơ nghiệm thu…</p>
    :<div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2.5 text-xs" data-testid="repair-acceptance-redirect">
      <div className="space-y-1">
       <p className="font-semibold text-[var(--foreground)]">Thẩm định &amp; nghiệm thu hồ sơ sửa chữa</p>
       <p className="text-[var(--text-secondary)]">
        {rb && ['Assigned','InProgress'].includes(rb.state) ? 'Đang chờ Crew nộp kết quả sửa chữa.' : repairDestination ? 'Đối chiếu bằng chứng và thẩm định bản nộp tại hồ sơ nghiệm thu.' : 'Chưa có liên kết hạng mục đủ điều kiện để mở hồ sơ nghiệm thu.'}
       </p>
       {rb&&<p className="text-[var(--text-secondary)]">Trạng thái hạng mục hiện hành: <strong className="text-[var(--foreground)]">{REPAIR_ITEM_STATE_LABEL[rb.state]||'Chưa xác định'}</strong></p>}
       {repairSubmission?.currentRepair&&<FieldRepairProjection submission={repairSubmission} showMissingDecisions={false}/>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
       {repairDestination && <Link to={repairDestination.to}>
        <ArcButton type="button" size="sm" variant="primary">{repairDestination.label}</ArcButton>
       </Link>}
      </div>
     </div>
  )}
  {role==='PROJECT_MANAGER'&&current&&!isRepairTask&&(current.task.status?.toUpperCase()==='SUBMITTED'||held)&&
   <ArcButton type="button" size="sm" variant="primary" disabled={actBusy} onClick={()=>setOpenAction('review')}>{held?'Mở yêu cầu thẩm định đang chờ':'Thẩm định kết quả đo'}</ArcButton>}
  {role==='PROJECT_MANAGER'&&current&&!isRepairTask&&
   <AppDialog open={openAction==='review'} onOpenChange={open=>{if(!open)setOpenAction(null)}} preventClose={reviewing} size="sm" title="Thẩm định kết quả đo">
   <div ref={reviewSection} tabIndex={-1} className="space-y-2">
   <select ref={reviewDecisionRef} aria-label="Quyết định review FIELD" aria-invalid={!!reviewFields.decision} aria-describedby={reviewFields.decision?'field-review-decision-error':undefined} disabled={reviewing||!!held} value={held?.body.decision||decision} onChange={e=>{setDecision(e.target.value as FieldReviewInput['decision']);setReviewFields(fields=>({...fields,decision:undefined}))}} className="rg-field w-full"><option value="">Chọn quyết định</option><option value="CONFIRM">Xác nhận kết quả đo</option><option value="NO_DEFECT">Kết quả FIELD không có lỗi</option><option value="SUPPLEMENT">Yêu cầu bổ sung</option></select>
   {reviewFields.decision&&<p id="field-review-decision-error" role="alert" className="text-[var(--danger)]">{reviewFields.decision}</p>}
   <textarea ref={reviewReasonRef} aria-label="Lý do review FIELD" aria-invalid={!!reviewFields.reason} aria-describedby={reviewFields.reason?'field-review-reason-error':undefined} rows={2} maxLength={2000} disabled={reviewing||!!held} value={held?.body.reason||reason} onChange={e=>{setReason(e.target.value);setReviewFields(fields=>({...fields,reason:undefined}))}} className="rg-field w-full" />
   {reviewFields.reason&&<p id="field-review-reason-error" role="alert" className="text-[var(--danger)]">{reviewFields.reason}</p>}
   {(reviewError||journalError)&&<p role="alert" className="text-[var(--danger)]">{reviewError||journalError}</p>}
   <div className="flex flex-wrap gap-2"><ArcButton type="button" size="sm" variant="secondary" disabled={reviewing} onClick={()=>setOpenAction(null)}>Hủy</ArcButton><ArcButton type="button" size="sm" variant="primary" loading={reviewing} disabled={reviewing||!!journalError||!!held?.rejected} onClick={()=>{void review()}}>{held?.received?'Đọc lại kết quả thẩm định':held?'Đối chiếu đúng yêu cầu đang chờ':'Xác nhận thẩm định kết quả đo'}</ArcButton></div>
  </div>
  </AppDialog>}
  {hasPendingAction&&<div className="space-y-2">
   <ArcButton type="button" size="sm" variant="primary" disabled={actBusy} onClick={()=>void doAct(true)}>Đối soát yêu cầu đang chờ</ArcButton>
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
  </div>}
  {current&&(canAssign||canCancel)&&<div className="flex flex-wrap gap-2">
   {canAssign&&<ArcButton type="button" size="sm" variant="secondary" disabled={reviewing||actBusy} onClick={()=>{setAct('reassign');setOpenAction('manage');setActReason('');setActPortion('');setActCrew('');setActFields({});setActError('')}}>{reassign?'Giao lại nhiệm vụ':'Giao nhiệm vụ'}</ArcButton>}
   {canCancel&&<ArcButton type="button" size="sm" variant="danger" disabled={reviewing||actBusy} onClick={()=>{setAct('cancel');setOpenAction('manage');setActReason('');setActPortion('');setActCrew('');setActFields({});setActError('')}}>Hủy nhiệm vụ</ArcButton>}
  </div>}
  {role==='PROJECT_MANAGER'&&current&&selectedAction&&
  <AppDialog open={openAction==='manage'} onOpenChange={open=>{if(!open)setOpenAction(null)}} preventClose={actBusy} size="sm"
   title={selectedAction==='cancel'?'Hủy nhiệm vụ':reassign?'Giao lại nhiệm vụ':'Giao nhiệm vụ'}>
   {awaitingSupplement&&<p className="text-[var(--text-secondary)]">Đang chờ đội hiện trường được phân công bổ sung bản nộp.</p>}
   {selectedAction==='reassign'&&<select ref={actCrewRef} aria-label="Crew nhận việc" aria-invalid={!!actFields.crew} aria-describedby={actFields.crew?'field-action-crew-error':undefined} disabled={actBusy||noOtherCrew} value={actCrew} onChange={e=>{setActCrew(e.target.value);setActFields(fields=>({...fields,crew:undefined}))}} className="rg-field w-full"><option value="">{crewQuery.isError?'Không tải được đội thi công':!crewsLoaded?'Đang tải Crew của dự án…':noOtherCrew?'Chưa có Crew đủ điều kiện':'Chọn Crew nhận việc'}</option>{eligibleCrews.map(c=><option key={c.id} value={c.id}>{taskAssigneeDisplayName(c.name)}</option>)}</select>}
   {selectedAction==='reassign'&&actFields.crew&&<p id="field-action-crew-error" role="alert" className="text-[var(--danger)]">{actFields.crew}</p>}
   {selectedAction==='reassign'&&crewQuery.isError&&<p role="alert" className="text-[var(--danger)]">Không tải được danh sách đội thi công. <button type="button" className="underline" onClick={()=>void crewQuery.refetch()}>Thử lại</button></p>}
   {noOtherCrew&&<p role="alert" className="text-amber-700 dark:text-amber-300 bg-amber-500/12 border border-amber-500/25 rounded-lg p-2">Chưa có Crew đủ điều kiện nhận nhiệm vụ này.</p>}
   {current.task.firstStartOriginId&&<>
    <label className="block" htmlFor="field-action-portion">Tình trạng công việc</label>
    <select id="field-action-portion" ref={actPortionRef} aria-label="Phần việc đã thực hiện" aria-invalid={!!actFields.portion} aria-describedby={actFields.portion?'field-action-portion-error':undefined} disabled={actBusy} value={actPortion} onChange={e=>{setActPortion(e.target.value as typeof actPortion);setActFields(fields=>({...fields,portion:undefined}))}} className="rg-field w-full">
     <option value="">Chọn tình trạng thực tế</option>
     <option value="NONE">Chưa thực hiện đo đạc</option><option value="PARTIAL">Đã thực hiện một phần</option><option value="CAPTURED_INTAKE" disabled={!validSubmission}>Đã nộp kết quả đo</option><option value="UNKNOWN">Chưa xác định được tiến độ</option>
    </select>
    {actFields.portion&&<p id="field-action-portion-error" role="alert" className="text-[var(--danger)]">{actFields.portion}</p>}
   </>}
   <label className="block" htmlFor="field-action-reason">{current.task.firstStartOriginId?'Lý do và nội dung bàn giao':selectedAction==='cancel'?'Lý do hủy nhiệm vụ':'Lý do giao lại'}</label>
   <textarea id="field-action-reason" ref={actReasonRef} aria-label={current.task.firstStartOriginId?'Lý do và nội dung bàn giao':selectedAction==='cancel'?'Lý do hủy nhiệm vụ':'Lý do giao lại'} aria-invalid={!!actFields.reason} aria-describedby={actFields.reason?'field-action-reason-error':undefined} rows={3} maxLength={2000} disabled={actBusy} value={actReason} onChange={e=>{setActReason(e.target.value);setActFields(fields=>({...fields,reason:undefined}))}} placeholder={current.task.firstStartOriginId?'Ghi rõ lý do và nội dung công việc bàn giao':'Nhập lý do'} className="rg-field w-full" />
   {actFields.reason&&<p id="field-action-reason-error" role="alert" className="text-[var(--danger)]">{actFields.reason}</p>}
   <div className="flex flex-wrap gap-2">
    <ArcButton type="button" size="sm" variant="secondary" disabled={actBusy} onClick={()=>setOpenAction(null)}>Hủy</ArcButton>
    {selectedAction&&<ArcButton type="button" size="sm" variant={selectedAction==='cancel'?'danger':'primary'} loading={actBusy} disabled={actBusy||(!hasPendingAction&&(selectedAction==='cancel'?!canCancel:!canAssign||!crewsLoaded||noOtherCrew))} onClick={()=>{void doAct(hasPendingAction)}}>{actBusy?'Đang gửi…':hasPendingAction?'Đối soát yêu cầu đang chờ':selectedAction==='cancel'?'Xác nhận hủy nhiệm vụ':'Xác nhận giao việc'}</ArcButton>}
   </div>
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
   {actError && taskStatus === 'SUBMITTED' && !isRepairTask &&
    <ArcButton type="button" size="sm" variant="secondary" onClick={()=>{setOpenAction('review');setReviewTarget(scope)}}>Mở thẩm định bản nộp</ArcButton>}
  </AppDialog>}
  {role==='PROJECT_MANAGER'&&current&&taskOpen&&(!current.task.mode||current.task.mode==='MEASURE_ONLY')&&<FieldTaskImpactPanel projectId={projectId} taskId={taskId} started={!!current.task.firstStartOriginId} onDone={()=>setReload(n=>n+1)} />}
  {current && isRepairTask && isFastTrackRepair && rb && (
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
