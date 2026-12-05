import { fieldTaskCodeLabel, fieldTaskStatusLabel } from '../../../api/services/fieldTaskService'
import {fieldReviewCommands,type FieldReviewInput} from '../../../api/services/fieldReviewCommands'
import React,{useEffect,useState,useRef} from 'react'
import { isAxiosError } from 'axios'
import {useAuthStore} from '../../../store/authStore'
import {fieldTaskReadService,fieldReadError,fieldSubmissionQuery} from '../../../api/services/fieldTaskReadService'
import {fieldTaskActions,FieldTaskReadbackPending,type TaskAction} from '../../../api/services/fieldTaskActions'
import {fastTrackService} from '../../../api/services/fastTrackService'
import {useQueryClient} from '@tanstack/react-query'
import {Icon} from '../../../components/ui/Icon'
import {apiClient} from '../../../api/client'
import {taskAssigneeDisplayName,taskAssigneeService, type TaskAssignee} from '../../../api/services/taskAssigneeService'
import {useFastTrackPeople} from '../fast-track/useFastTrackPeople'
import {FieldSubmissionPhotos,FieldSubmissionSummary,fieldTime,gpsText,fieldMeasurementName,fieldChainageLabel,fieldMeasurementPhase,fieldTaskKindLabel} from './FieldSubmissionBlock'
import {FieldTaskImpactPanel} from './FieldTaskImpactPanel'
import {useSubmitGuard} from '../../../hooks/useSubmitGuard'
import {AcceptanceStaleError,resolveRepairTaskBinding,reviewRepairTaskSubmission,type RepairTaskBinding} from '../../../api/services/acceptanceService'
import {beErrorText,REPAIR_ITEM_STATE_LABEL} from '../../(sup)/evidence-closeout/acceptanceLabels'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
export type FieldRead=Awaited<ReturnType<typeof fieldTaskReadService.read>>
const taskLabels: Record<string, string> = {
 NEWASSIGNED:'Đã giao', ASSIGNED:'Đã giao', ACCEPTED:'Đã nhận việc', REASSIGNED:'Đã giao lại',
 INPROGRESS:'Đang thực hiện', STARTED:'Đã bắt đầu', SUBMITTED:'Đã nộp', REVIEWED:'Đã thẩm định',
 COMPLETED:'Đã hoàn thành', SUPPLEMENTREQUIRED:'Cần bổ sung', REJECTED:'Đã từ chối', CANCELLED:'Đã hủy',
}
const taskLabel = (value?: string | null) => taskLabels[String(value || '').toUpperCase().replace(/_/g,'')] || 'Chưa xác định'
const defectLabels: Record<string, string> = { OPEN:'Đang mở', VERIFIED:'Đã xác minh', RESOLVED:'Đã xử lý', REJECTED:'Đã từ chối' }
const reviewLabels: Record<string, string> = { CONFIRM:'Đã xác nhận kết quả đo', NO_DEFECT:'Kết quả đo không có lỗi', SUPPLEMENT:'Đã yêu cầu bổ sung', ACCEPT:'PM đã chấp nhận hồ sơ sửa chữa' }

export function FieldTaskReadDetails({projectId,taskId,defectCode,onReviewed,children}:{
 projectId:string;taskId:string;defectCode:string
 onReviewed?:(task:FieldRead['task'])=>void;children?:React.ReactNode
}){
 const epoch=useAuthStore(s=>s.authEpoch),scope=`${epoch}:${projectId}:${taskId}`
 const [data,setData]=useState<{scope:string;value:FieldRead}|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0)
 const queryClient=useQueryClient()
 useEffect(()=>{
  const c=new AbortController()
  setData(null);setError('')
  const load=async()=>{
   const task=await fieldTaskReadService.detail(projectId,taskId,c.signal)
   const [history,submission]=await Promise.all([
    fieldTaskReadService.history(projectId,taskId,c.signal),
    task.latestSubmissionId ? queryClient.fetchQuery({
     ...fieldSubmissionQuery(epoch,projectId,taskId,task.latestSubmissionId),
     ...(reload ? {staleTime:0} : {}),
    }) : Promise.resolve(null),
   ])
   if(!c.signal.aborted)setData({scope,value:{task,history,submission}})
  }
  load().catch(e=>{if(!c.signal.aborted)setError(fieldReadError(e))})
  return()=>c.abort()
 },[scope,reload,epoch,projectId,taskId,queryClient])
 const role=useAuthStore(s=>s.user?.role)
 const [decision,setDecision]=useState<FieldReviewInput['decision']|''>(''),[reason,setReason]=useState(''),[reviewError,setReviewError]=useState(''),[reviewing,setReviewing]=useState(false)
 const latest=useRef(scope);latest.current=scope
 const actGuard=useSubmitGuard()
 const [act,setAct]=useState<'reassign'|'cancel'>('reassign'),[actCrew,setActCrew]=useState(''),[actReason,setActReason]=useState(''),[actPortion,setActPortion]=useState<'NONE'|'PARTIAL'|'CAPTURED_INTAKE'|'UNKNOWN'>('NONE'),[actSummary,setActSummary]=useState(''),[actError,setActError]=useState(''),[actBusy,setActBusy]=useState(false),[crews,setCrews]=useState<Array<{id:string;name:string}>>([]),[crewsLoaded,setCrewsLoaded]=useState(false)
 useEffect(()=>{if(role!=='PROJECT_MANAGER')return;let on=true;setCrewsLoaded(false);fastTrackService.getCrews(projectId).then(r=>{if(on){setCrews(r.map(c=>({id:c.id,name:c.name})));setCrewsLoaded(true)}}).catch(e=>{if(on)setActError(fieldReadError(e))});return()=>{on=false}},[projectId,role])
 useEffect(()=>{setActReason('');setActSummary('');setActError('');setActCrew('')},[scope])
 useEffect(()=>{setDecision('');setReason('');setReviewError('');setReviewing(false)},[scope])
 // Task sửa chữa có binding: review qua repair attempts/reviews (ACCEPT/SUPPLEMENT), không chặn bằng readiness của FIELD.
 const [binding,setBinding]=useState<{scope:string;value:RepairTaskBinding|null}|null>(null),[bindingError,setBindingError]=useState(''),[rDecision,setRDecision]=useState<'ACCEPT'|'SUPPLEMENT'|''>(''),[rReason,setRReason]=useState(''),[rBusy,setRBusy]=useState(false),[rError,setRError]=useState(''),[rDone,setRDone]=useState('')
 useEffect(()=>{setRDecision('');setRReason('');setRError('');setRDone('')},[scope])
 let held:ReturnType<typeof fieldReviewCommands.pending>=null,journalError=''
 try{if(role==='PROJECT_MANAGER')held=fieldReviewCommands.pending(projectId,taskId)}catch(e){journalError=(e as Error).message}
 const review=async()=>{
  if(reviewing||!current||isRepairTask||role!=='PROJECT_MANAGER')return
  const start=scope;setReviewing(true);setReviewError('')
  try{const input=held?.body||{submissionId:current.task.latestSubmissionId||'',decision:decision as FieldReviewInput['decision'],reason};const value=await fieldReviewCommands.request(projectId,taskId,input,held?.version||current.task.version||'');if(latest.current!==start)return;setData({scope:start,value});setDecision('');setReason('');onReviewed?.(value.task)}catch(e){if(latest.current===start)setReviewError(fieldReadError(e))}finally{if(latest.current===start)setReviewing(false)}
 }
 const current=data?.scope===scope?data.value:null
 const isRepairTask=!!current?.task.mode&&current.task.mode!=='MEASURE_ONLY'
 const bindingScope=current?`${scope}:${current.task.version}:${current.task.latestSubmissionId}`:''
 const rb=binding?.scope===bindingScope?binding.value:null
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
  if(rBusy||!current||!rb||rb.state!=='Submitted'||!rDecision||!current.task.latestSubmissionId||rb.submissionId!==current.task.latestSubmissionId)return
  const start=scope;setRBusy(true);setRError('');setRDone('')
  try {
   await reviewRepairTaskSubmission(rb,current.task.latestSubmissionId,rDecision,rReason)
   if(latest.current!==start)return
   setRDone(rDecision==='ACCEPT'?'PM đã chấp nhận hồ sơ. Xác nhận cuối thực hiện riêng tại màn Nghiệm thu.':'Đã yêu cầu bổ sung. Đang chờ Crew nộp lại.')
   setRDecision('');setRReason('')
   void queryClient.invalidateQueries({queryKey:['field-current-submission',epoch,projectId,taskId]})
   setReload(n=>n+1)
   const t=await fieldTaskReadService.detail(projectId,taskId)
   if(latest.current===start)onReviewed?.(t)
  } catch(e) {
   if(latest.current!==start)return
   setRError(beErrorText(e))
   if(e instanceof AcceptanceStaleError) { setRDecision('');setReload(n=>n+1) }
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
 const hasPendingAction=role==='PROJECT_MANAGER'&&fieldTaskActions.hasPending(projectId,taskId)
 const canManageTask=role==='PROJECT_MANAGER'&&!!current&&!!taskStatus&&!hasPendingAction&&
  (!current.task.mode||current.task.mode==='MEASURE_ONLY')
 const taskAllowsChange=!['CANCELLED','COMPLETED','REVIEWED'].includes(taskStatus)
 const canCancel=canManageTask&&taskAllowsChange
 const canAssign=canManageTask&&taskAllowsChange&&taskStatus!=='SUBMITTED'
 const reassign=taskStatus==='REJECTED'||!!current?.task.assignedToUserId
 const selectedAction=canAssign?act:'cancel'
 const doAct=async(resume=false)=>{
  const allowed=resume?hasPendingAction:selectedAction==='cancel'?canCancel:canAssign
  if(!current||!allowed||!actGuard.acquire())return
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
   setActReason(''); setActSummary(''); setReload(n => n + 1)
  } catch (error) {
   if (latest.current !== start) return
   const review = isAxiosError(error) && error.response?.status === 409 &&
    error.response.data?.code === 'field_submission_review_required'
   setActError(review ? 'Hãy đánh giá bản nộp hiện hành trước khi giao lại.'
    : error instanceof FieldTaskReadbackPending ? 'Nhiệm vụ đã thay đổi sau khi nhận biên nhận. Chưa đủ căn cứ để đối soát yêu cầu.'
    : 'Chưa xác nhận được kết quả cập nhật nhiệm vụ.')
   if (review) {
    setReviewTarget(start)
    setReload(n => n + 1)
   }
  } finally {
   actGuard.release()
   if (latest.current === start) setActBusy(false)
  }
 }
 const taskOpen=!!current&&!['CANCELLED','COMPLETED','REVIEWED','REJECTED'].includes(String(current.task.status||'').toUpperCase())
 // Giao lại: loại Crew đang được giao khỏi danh sách; lịch sử Crew cũ vẫn giữ nguyên ở phần lịch sử bên dưới.
 const currentAssignee=current?.task.assignedToUserId||''
 const eligibleCrews=crews.filter(c=>c.id!==currentAssignee)
 const noOtherCrew=selectedAction==='reassign'&&reassign&&crewsLoaded&&eligibleCrews.length===0
 return <section className="space-y-3 text-xs">
  <div className="flex justify-end"><button type="button" onClick={()=>setReload(n=>n+1)} className="underline">Đọc lại hồ sơ</button></div>
  {error?<p role="alert" className="text-rose-700">{error}</p>:!current?<p role="status">Đang đọc nhiệm vụ, lịch sử và lần nộp gần nhất…</p>:<>
   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div className="space-y-2 min-w-0">
     <h3 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">Hình ảnh kỹ thuật đối chứng</h3>
     <FieldSubmissionPhotos read={current} />
     {children}
    </div>
    <div className="space-y-3 bg-[var(--surface-subtle)] p-4 rounded-xl border border-[var(--border)] min-w-0">
     <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
      <dt className="text-[var(--text-muted)]">Mã khiếm khuyết</dt><dd className="font-semibold">{defectCode}</dd>
      <dt className="text-[var(--text-muted)]">Mã nhiệm vụ</dt><dd className="break-all">{fieldTaskCodeLabel(current.task.taskCode)}</dd>
      <dt className="text-[var(--text-muted)]">Loại nhiệm vụ</dt><dd>{fieldTaskKindLabel(current.task.mode ?? rb?.mode)}</dd>
      {rb&&<><dt className="text-[var(--text-muted)]">Hồ sơ sửa chữa</dt><dd>Hạng mục sửa chữa liên quan</dd></>}
      <dt className="text-[var(--text-muted)]">Trạng thái nhiệm vụ</dt><dd>{fieldTaskStatusLabel(current.task.status)}</dd>
      <dt className="text-[var(--text-muted)]">Trạng thái khiếm khuyết</dt><dd>{defectStatus||'Đang đọc…'}</dd>
      {rb&&<><dt className="text-[var(--text-muted)]">Trạng thái hạng mục</dt><dd>{REPAIR_ITEM_STATE_LABEL[rb.state]||'Chưa xác định'}</dd></>}
      <dt className="text-[var(--text-muted)]">Loại đo yêu cầu</dt><dd>{fieldMeasurementName(current.task.requiredMeasurementType)}</dd>
      <dt className="text-[var(--text-muted)]">Crew phụ trách</dt><dd>{currentAssignee?assigneeName(currentAssignee):'Chưa phân công'}</dd>
      <dt className="text-[var(--text-muted)]">Hạn xử lý</dt><dd>{fieldTime(current.task.dueAt)}</dd>
     </dl>
     {demo&&<span className="inline-block px-2 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">DEMO</span>}
     <FieldSubmissionSummary submission={current.submission} phase={fieldMeasurementPhase(current.task.purpose)} />
     <div className="space-y-1">
      <p className="font-semibold">Kết quả thẩm định bản nộp</p>
      {latestReview ? <><p>{reviewLabels[latestReview.decision]||'Chưa xác định quyết định'} · {fieldTime(latestReview.occurredAt)} · {name(latestReview.actorId)}</p><p className="font-semibold">Nội dung của PM</p><p className="whitespace-pre-wrap break-words">{latestReview.reason || 'Không có ghi chú cho lần thẩm định này.'}</p></>
       : <p className="text-[var(--text-muted)]">{isRepairTask&&!rb
        ? bindingError ? 'Chưa đọc được kết quả thẩm định sửa chữa.' : binding?.scope===bindingScope ? 'Chưa tìm thấy liên kết sửa chữa.' : 'Đang đọc kết quả thẩm định sửa chữa…'
        : 'Chưa có kết quả thẩm định cho bản nộp.'}</p>}
     </div>
    </div>
   </div>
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
    <p>Vị trí khiếm khuyết từ hồ sơ nhiệm vụ: {gpsText(current.task.defectTarget)}</p>
    <p>Lý trình thực địa: {fieldChainageLabel(current.submission)}</p>
    <p className="font-semibold">Lịch sử phân công và xử lý</p>
    {current.history.assignments.map(a=><p key={a.id}>{fieldTime(a.assignedAt)}{a.endedAt?` – ${fieldTime(a.endedAt)}`:''} · {assigneeName(a.assignedToUserId,a.id)}{a.reason?` · ${a.reason}`:''}</p>)}
    {current.history.events.map(e=><p key={e.id}>{fieldTime(e.occurredAt)} · {taskLabel(e.kind)} · {name(e.actorId)}{e.reason?` · ${e.reason}`:''}</p>)}
    {reviews.filter(r=>r.id!==latestReview?.id).map(r=><p key={r.id}>{fieldTime(r.occurredAt)} · {reviewLabels[r.decision]||'Chưa xác định quyết định'} · {name(r.actorId)}{r.reason?` · ${r.reason}`:''}</p>)}
    <details className="space-y-1 break-all"><summary className="cursor-pointer">Thông tin kỹ thuật</summary>
     <p>Nhiệm vụ: {current.task.id} · Phiên bản: {current.task.version}</p>
     <p>Defect: {current.task.defectId} · Tuyến: {current.task.routeVersionId}</p>
     {current.task.measurementScope&&current.task.measurementScope!=='{}'&&<p>Phạm vi nhiệm vụ: {current.task.measurementScope}</p>}
     {rb&&<p>Gói: {rb.packageId} · Hạng mục: {rb.itemId} · Phiên bản: {rb.version}</p>}
     {current.submission&&<><p>Bản nộp: {current.submission.id} · Hash: {current.submission.contentHash||'—'}</p><p>Tệp bằng chứng: {current.submission.evidence?.map(e=>e.fileId).filter(Boolean).join(', ')||'—'}</p></>}
    </details>
   </details>
  </>}
  {isRepairTask&&bindingError&&<p role="alert" className="text-rose-700">Không đọc được liên kết hạng mục sửa chữa: {bindingError}</p>}
  {role==='PROJECT_MANAGER'&&isRepairTask&&current&&current.task.status?.toUpperCase()==='SUBMITTED'&&!bindingError&&(
   binding?.scope!==bindingScope?<p role="status">Đang đối chiếu liên kết hạng mục sửa chữa…</p>
    :!rb?<p role="alert" className="text-amber-800">Chưa tìm thấy liên kết hạng mục sửa chữa của nhiệm vụ để thẩm định.</p>
    :rb.state!=='Submitted'?null
    :rb.submissionId!==current.submission?.id||!current.submission?<p role="alert" className="text-amber-800">Bản nộp không còn khớp liên kết sửa chữa. Hãy đọc lại hồ sơ.</p>
    :<div ref={reviewSection} tabIndex={-1} className="border-t border-[var(--border)] pt-3 space-y-2.5">
   <p className="font-semibold">PM thẩm định bản nộp sửa chữa hiện hành</p>
   <RgSelect
     hideLabel
     label="Quyết định review sửa chữa"
     placeholder="Chọn quyết định"
     disabled={rBusy}
     value={rDecision}
     onValueChange={val=>setRDecision(val as 'ACCEPT'|'SUPPLEMENT')}
     options={[
       { value: '', label: 'Chọn quyết định' },
       { value: 'ACCEPT', label: 'Chấp nhận hồ sơ và trình Giám sát' },
       { value: 'SUPPLEMENT', label: 'Yêu cầu bổ sung' },
     ]}
   />
   <RgTextarea hideLabel label="Ghi chú review sửa chữa" rows={2} maxLength={2000} disabled={rBusy} value={rReason} onChange={e=>setRReason(e.target.value)} placeholder="Ghi chú/lý do (bắt buộc khi yêu cầu bổ sung)" />
   {rError&&<p role="alert" className="text-[var(--danger)]">{rError}</p>}
   <button type="button" disabled={rBusy||!rDecision||(rDecision==='SUPPLEMENT'&&!rReason.trim())} onClick={()=>{void repairReview()}} className="rg-btn">{rBusy?'Đang gửi…':'Xác nhận review sửa chữa'}</button>
   <p>Xác nhận cuối thực hiện riêng tại màn Nghiệm thu.</p>
  </div>)}
  {rDone&&<p role="status" className="text-emerald-700 dark:text-emerald-300">{rDone}</p>}
  {role==='PROJECT_MANAGER'&&current&&!isRepairTask&&(current.task.status?.toUpperCase()==='SUBMITTED'||held)&&<div ref={reviewSection} tabIndex={-1} className="border-t border-[var(--border)] pt-3 space-y-2.5">
   <p className="font-semibold">PM thẩm định lần nộp hiện tại</p>
   <RgSelect
     hideLabel
     label="Quyết định review FIELD"
     placeholder="Chọn quyết định"
     disabled={reviewing||!!held}
     value={held?.body.decision||decision}
     onValueChange={val=>setDecision(val as FieldReviewInput['decision'])}
     options={[
       { value: '', label: 'Chọn quyết định' },
       { value: 'CONFIRM', label: 'Xác nhận kết quả đo' },
       { value: 'NO_DEFECT', label: 'Kết quả FIELD không có lỗi' },
       { value: 'SUPPLEMENT', label: 'Yêu cầu bổ sung' },
     ]}
   />
   <RgTextarea hideLabel label="Lý do review FIELD" rows={2} maxLength={2000} disabled={reviewing||!!held} value={held?.body.reason||reason} onChange={e=>setReason(e.target.value)} />
   {(reviewError||journalError)&&<p role="alert" className="text-[var(--danger)]">{reviewError||journalError}</p>}
   <button type="button" disabled={reviewing||!!journalError||!!held?.rejected||!held&&(!decision||!reason.trim())} onClick={()=>{void review()}} className="rg-btn">{held?.received?'Đọc lại kết quả review':held?'Đối chiếu đúng yêu cầu đang chờ':'Xác nhận review FIELD'}</button>
  </div>}
  {hasPendingAction&&<div className="space-y-2">
   <button type="button" disabled={actBusy} className="rg-btn" onClick={()=>void doAct(true)}>Đối soát yêu cầu đang chờ</button>
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
  </div>}
  {role==='PROJECT_MANAGER'&&!hasPendingAction&&current&&taskOpen&&current.task.mode&&current.task.mode!=='MEASURE_ONLY'&&<p className="border-t border-[var(--border)] pt-3">Nhiệm vụ sửa chữa gắn với hạng mục: giao/giao lại ở màn Giao đội thi công hoặc Điều phối nhanh, không thao tác ở đây.</p>}
  {current&&(canAssign||canCancel)&&<div className="border-t border-[var(--border)] pt-3 space-y-2.5">
   <p className="font-semibold">PM giao lại hoặc hủy nhiệm vụ đo</p>
   <RgSelect
     hideLabel
     label="Thao tác nhiệm vụ"
     disabled={actBusy}
     value={selectedAction}
     onValueChange={val=>setAct(val as 'reassign'|'cancel')}
     options={[
       ...(canAssign ? [{ value: 'reassign', label: reassign ? 'Giao lại nhiệm vụ' : 'Giao nhiệm vụ' }] : []),
       ...(canCancel ? [{ value: 'cancel', label: 'Hủy nhiệm vụ' }] : []),
     ]}
   />
   {selectedAction==='reassign'&&(
     <RgSelect
       hideLabel
       label="Crew nhận việc"
       placeholder={!crewsLoaded?'Đang tải Crew của dự án…':noOtherCrew?'Chưa có Crew đủ điều kiện':'Chọn Crew nhận việc'}
       disabled={actBusy||noOtherCrew}
       value={actCrew}
       onValueChange={setActCrew}
       options={[
         { value: '', label: !crewsLoaded?'Đang tải Crew của dự án…':noOtherCrew?'Chưa có Crew đủ điều kiện':'Chọn Crew nhận việc' },
         ...eligibleCrews.map(c=>({ value: c.id, label: taskAssigneeDisplayName(c.name) })),
       ]}
     />
   )}
   {noOtherCrew&&<p role="alert" className="text-amber-700 dark:text-amber-300 bg-amber-500/12 border border-amber-500/25 rounded-lg p-2">Chưa có Crew đủ điều kiện nhận nhiệm vụ này.</p>}
   {current.task.firstStartOriginId&&<>
     <RgSelect
       hideLabel
       label="Phần việc đã thực hiện"
       disabled={actBusy}
       value={actPortion}
       onValueChange={val=>setActPortion(val as typeof actPortion)}
       options={[
         { value: 'NONE', label: 'Chưa làm gì' },
         { value: 'PARTIAL', label: 'Đã làm một phần' },
         { value: 'CAPTURED_INTAKE', label: 'Đã ghi nhận số liệu/nộp' },
         { value: 'UNKNOWN', label: 'Không rõ' },
       ]}
     />
     <RgTextarea hideLabel label="Tóm tắt bàn giao" rows={2} maxLength={2000} disabled={actBusy} value={actSummary} onChange={e=>setActSummary(e.target.value)} placeholder="Tóm tắt phần việc đã làm để bàn giao" />
   </>}
   <RgTextarea hideLabel label="Lý do thao tác nhiệm vụ" rows={2} maxLength={2000} disabled={actBusy} value={actReason} onChange={e=>setActReason(e.target.value)} placeholder="Lý do" />
   {actError&&<p role="alert" className="text-[var(--danger)]">{actError}</p>}
   <button type="button" disabled={actBusy||!actReason.trim()||(selectedAction==='reassign'&&(!crewsLoaded||!eligibleCrews.some(c=>c.id===actCrew)))} onClick={()=>{void doAct()}} className="rg-btn">{actBusy?'Đang gửi…':selectedAction==='cancel'?'Xác nhận hủy nhiệm vụ':'Xác nhận giao việc'}</button>
  </div>}
  {role==='PROJECT_MANAGER'&&current&&taskOpen&&(!current.task.mode||current.task.mode==='MEASURE_ONLY')&&<FieldTaskImpactPanel projectId={projectId} taskId={taskId} started={!!current.task.firstStartOriginId} onDone={()=>setReload(n=>n+1)} />}
 </section>
}
