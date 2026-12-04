import { SurveyOccurrenceSchedule } from './SurveyOccurrenceSchedule'
import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { SurveyRecordActions } from './SurveyRecordActions'
import { SurveyDatasetPanel } from './SurveyDatasetPanel'
import { SurveyCompleteCard } from './SurveyCompleteCard'
import { SurveyPlanCompleteCard } from './SurveyPlanCompleteCard'
import { SupSourceVideo } from './SupSourceVideo'
import { surveyStatusLabel, surveyFlightScheduleLabel, surveyPlannedAtLabel, surveyTypeLabel, type SurveyRecord, type SurveyPresentation } from '../../../api/services/surveyPlanningService'
import type { SurveyMissionItem } from '../../../api/services/surveyService'
import { useToastStore } from '../../../store/toastStore'
import { surveyCalendarPlacement } from './surveyCalendarDates'

function TaskCode({ id, code }: { id: string; code: string }) {
  const showToast = useToastStore(state => state.show)
  return <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
    <code title={id} className="min-w-0 break-all font-semibold text-[#1A1D20]">{code}</code>
    <button type="button" className="rg-btn rg-btn-secondary text-xs" aria-label={`Sao chép mã nhiệm vụ ${code}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code)
          showToast('success', 'Đã sao chép mã nhiệm vụ.', 'amber')
        } catch {
          showToast('error', 'Không sao chép được mã nhiệm vụ.', 'amber')
        }
      }}>Sao chép</button>
  </span>
}

export function SurveyRecordDetailModal({projectName,record,description,loading,error,onRetry,onClose,onChanged,target,onOpenRelated,planTasks,taskCodes,linkedPlan,refreshingAfterChange}: {
  projectName:string; record:SurveyRecord|null; description:SurveyPresentation|null; loading:boolean; error:string; onRetry:()=>void; onClose:()=>void; onChanged?:()=>void
  /** Dòng danh sách đã mở (mã rút gọn, quan hệ từ summary BE). */
  target?:SurveyMissionItem|null; onOpenRelated?:(id:string)=>void; planTasks?:{id:string;status:string}[]
  taskCodes: ReadonlyMap<string, string>
  linkedPlan?: SurveyMissionItem
  refreshingAfterChange: boolean
}) {
  const isPM=useAuthStore(s=>s.user?.role)===RoleCode.PROJECT_MANAGER
  const isSup=useAuthStore(s=>s.user?.role)===RoleCode.SUPERVISOR
  const isPlan = (record?.recordKind ?? target?.serverRecordKind) === 'PLAN'
  const isTask = (record?.recordKind ?? target?.serverRecordKind) === 'TASK'
  const ownSchedule = surveyFlightScheduleLabel(record?.plannedAt, record?.plannedEndAt)
  const planSchedule = isTask && linkedPlan && surveyFlightScheduleLabel(linkedPlan.plannedStartAt, linkedPlan.plannedEndAt)
  const showPlanSchedule = planSchedule && (!ownSchedule || surveyCalendarPlacement(linkedPlan?.plannedStartAt, linkedPlan?.plannedEndAt, []).kind === 'TIMED')
  const goldHeader = isPlan || isTask
  const displayProjectName = isTask ? target?.projectDisplayName?.trim() || 'Chưa có thông tin tên' : projectName
  const readError = goldHeader && error ? (isPlan ? 'Không đọc được chi tiết kế hoạch khảo sát.' : 'Không đọc được chi tiết nhiệm vụ khảo sát.') : error
  const heading = React.useRef<HTMLHeadingElement>(null)
  const title = isPlan ? 'Chi tiết kế hoạch khảo sát' : 'Chi tiết nhiệm vụ khảo sát'
  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [target?.id])
  return <section aria-labelledby="survey-record-title" className="min-w-0 space-y-3">
    <button type="button" onClick={onClose} className="rg-btn rg-btn-secondary">
      <Icon name="arrow_back" size={16} /> Đợt bay Drone
    </button>
    <div className="w-full min-w-0 rounded-xl border border-brand-border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-brand-border bg-[#FEF5EF] px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg border border-[#E9A77E] bg-white/50 text-[#A94109] flex items-center justify-center shrink-0"><Icon name="flight_takeoff" size={20} /></div>
          <div className="min-w-0"><h1 ref={heading} tabIndex={-1} id="survey-record-title" className="font-headline text-xl font-bold text-brand-dark">{title}</h1><p className="mt-0.5 break-words text-xs text-[#645B55]">{displayProjectName}</p></div>
        </div>
        {record && <span className="rounded-full border border-brand-border bg-white px-2.5 py-1 text-xs font-semibold text-brand-navy">{surveyStatusLabel(record.status)}</span>}
      </div>
      <div className="space-y-3 p-4">
        {loading&&<p role="status" className="text-xs text-slate-500 flex items-center gap-2"><Icon name="sync" size={16} className="animate-spin" />Đang tải chi tiết khảo sát…</p>}
        {readError&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{readError}<button type="button" onClick={onRetry} className="ml-3 underline">Thử lại</button></p>}
        {record&&<div className="space-y-3" inert={refreshingAfterChange} aria-busy={refreshingAfterChange && loading}>
          {isTask && <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Mã nhiệm vụ</span>
            <TaskCode id={record.id} code={taskCodes.get(record.id) ?? record.id} />
          </div>}
          {isPM && isTask && <SurveyDatasetPanel record={record} description={description} />}
          {isSup && isTask && <SupSourceVideo record={record} />}
          {record.recordKind === 'PLAN' && !!planTasks?.length &&
            <section className="rounded-xl border border-[#E2E5E9] p-4 space-y-2" aria-label="Mã nhiệm vụ trong kế hoạch">
              <h4 className="text-xs font-bold text-[#1A1D20]">Mã nhiệm vụ trong kế hoạch</h4>
              <ul className="divide-y divide-slate-100">
                {planTasks.map(task => <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-xs">
                  <TaskCode id={task.id} code={taskCodes.get(task.id) ?? task.id} />
                  <span className="text-slate-600">{surveyStatusLabel(task.status)}</span>
                  {onOpenRelated && <button type="button" className="ml-auto py-2 underline text-[#2D3748]"
                    onClick={() => onOpenRelated(task.id)}>Xem nhiệm vụ</button>}
                </li>)}
              </ul>
            </section>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-5 gap-y-3 rounded-xl border border-brand-border px-4 py-3">
            {(isTask || ownSchedule) && <div className="min-w-0">
              <p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="calendar_month" size={16} className="text-[#C9A227]" />{showPlanSchedule ? 'Lịch bay dự kiến theo kế hoạch' : 'Lịch bay dự kiến'}</p>
              <p className="mt-2 text-sm font-bold text-[#1A1D20]">{showPlanSchedule ? planSchedule : ownSchedule || 'Chưa xác định lịch bay'}</p>
            </div>}
            {record.recordKind==='PLAN'&&<div className="min-w-0"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="person" size={16} className="text-[#C9A227]" />Người điều khiển thiết bị bay</p><p className="mt-2 break-words text-sm font-bold text-[#1A1D20]">{target?.pilot_name||'Chưa có nhiệm vụ nào được giao'}</p></div>}
            {record.recordKind==='TASK'&&<div className="min-w-0"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="event" size={16} className="text-[#C9A227]" />Hạn hoàn thành</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{record.dueAt?surveyPlannedAtLabel(record.dueAt):'Không đặt hạn'}</p></div>}
            <div className="min-w-0"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="category" size={16} className="text-[#C9A227]" />Loại khảo sát</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{surveyTypeLabel(record.surveyType)}{(record.parentTaskId||target?.parent_task_id)?' · Bổ sung theo nhiệm vụ gốc':''}</p></div>
            {record.recordKind==='TASK'&&<div className="min-w-0"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="person" size={16} className="text-[#C9A227]" />Người điều khiển thiết bị bay</p><p className="mt-2 break-words text-sm font-bold text-[#1A1D20]">{loading && !description ? 'Đang tải thông tin người được giao…' : description?.operatorName || 'Chưa có thông tin tên'}</p></div>}
          </div>
          {onOpenRelated&&(()=>{
            const links:{label:string;id:string}[]=[]
            if(record.recordKind==='TASK'){
              const plan = record.planId || linkedPlan?.id || target?.plan_id
              if(plan)links.push({label:'Kế hoạch khảo sát',id:plan})
              const parent=record.parentTaskId||target?.parent_task_id;if(parent)links.push({label:'Nhiệm vụ gốc',id:parent})
              const child=record.supplementTaskId||target?.supplement_task_id;if(child)links.push({label:'Nhiệm vụ bổ sung',id:child})
            }
            return links.length?<section className="bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-4 space-y-2" aria-label="Bản ghi liên quan"><h4 className="text-xs font-bold text-[#1A1D20] flex gap-2 items-center"><Icon name="account_tree" size={16} className="text-[#C9A227]" />Bản ghi liên quan</h4><div className="flex flex-wrap gap-3">{links.map(l=><button key={l.id} type="button" onClick={()=>onOpenRelated(l.id)} className="text-xs underline text-[#2D3748] cursor-pointer">{l.label}</button>)}</div></section>:null
          })()}
          {description?.scopes.map((s,i)=><section key={i} className="bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-4 space-y-2"><h4 className="text-xs font-bold text-[#1A1D20] flex gap-2 items-center"><Icon name="route" size={16} className="text-[#C9A227]" />Phạm vi khảo sát</h4><p className="text-xs font-semibold text-[#2D3748] break-words">{isTask ? s.routeDisplayName?.trim() || 'Chưa có thông tin tên' : s.routeName}</p><div className="flex flex-wrap gap-3 text-xs text-slate-600"><span>{s.band}</span><span className="font-mono">{s.ranges}</span></div>{s.historical&&<span className="inline-block text-[10px] rounded-full border border-amber-200 bg-amber-50 text-amber-800 px-2 py-1">Bộ phân đoạn lịch sử</span>}</section>)}
          {record.recordKind==='PLAN'&&!!record.occurrences?.length&&<SurveyOccurrenceSchedule key={record.id} record={record} editable={isPM} onDone={()=>onChanged?.()} />}
          {isPM && <div className="flex flex-wrap items-start gap-2 [&>section]:w-full empty:hidden">
            {!record.occurrences?.length && <SurveyRecordActions key={record.id} record={record} description={description} onDone={() => onChanged?.()} />}
            {isPlan && <SurveyPlanCompleteCard key={`complete-plan:${record.id}`} record={record} planTasks={planTasks || []} onDone={() => onChanged?.()} />}
            {isTask && <SurveyCompleteCard key={`complete-task:${record.id}`} record={record} onDone={() => onChanged?.()} />}
          </div>}
        </div>}
      </div>
    </div>
  </section>
}
