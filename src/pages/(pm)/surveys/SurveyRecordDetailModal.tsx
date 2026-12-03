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
import { surveyPlanPrimaryClass } from './surveyPlanAppearance'
import { surveyCalendarPlacement } from './surveyCalendarDates'

// Mobile operatorTaskDisplayCode uses the first eight characters of SurveyTask.id.
function TaskCode({ id }: { id: string }) {
  const showToast = useToastStore(state => state.show)
  const code = id.slice(0, 8)
  return <span className="inline-flex items-center gap-2">
    <code className="font-semibold text-[#1A1D20]">{code}</code>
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

export function SurveyRecordDetailModal({projectName,record,description,loading,error,onRetry,onClose,onChanged,target,onOpenRelated,planTasks,linkedPlan,inline=false}: {
  projectName:string; record:SurveyRecord|null; description:SurveyPresentation|null; loading:boolean; error:string; onRetry:()=>void; onClose:()=>void; onChanged?:()=>void
  /** Dòng danh sách đã mở (mã rút gọn, quan hệ từ summary BE). */
  target?:SurveyMissionItem|null; onOpenRelated?:(id:string)=>void; planTasks?:{id:string;status:string}[]
  linkedPlan?: SurveyMissionItem
  inline?: boolean
}) {
  const isPM=useAuthStore(s=>s.user?.role)===RoleCode.PROJECT_MANAGER
  const isSup=useAuthStore(s=>s.user?.role)===RoleCode.SUPERVISOR
  const isPlan = (record?.recordKind ?? target?.serverRecordKind) === 'PLAN'
  const showToast = useToastStore(s => s.show)
  const isTask = (record?.recordKind ?? target?.serverRecordKind) === 'TASK'
  const ownSchedule = surveyFlightScheduleLabel(record?.plannedAt, record?.plannedEndAt)
  const planSchedule = isTask && linkedPlan && surveyFlightScheduleLabel(linkedPlan.plannedStartAt, linkedPlan.plannedEndAt)
  const showPlanSchedule = planSchedule && (!ownSchedule || surveyCalendarPlacement(linkedPlan?.plannedStartAt, linkedPlan?.plannedEndAt, []).kind === 'TIMED')
  const goldHeader = isPlan || isTask
  const displayProjectName = isTask ? target?.projectDisplayName?.trim() || 'Chưa có thông tin tên' : projectName
  const readError = goldHeader && error ? (isPlan ? 'Không đọc được chi tiết kế hoạch khảo sát.' : 'Không đọc được chi tiết nhiệm vụ khảo sát.') : error
  React.useEffect(() => {
    if (goldHeader && readError) showToast('error', readError, 'amber')
  }, [goldHeader, readError, showToast])
  const panel = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (inline) {
      panel.current?.focus({ preventScroll: true })
      panel.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [inline, target?.id])
  return <div ref={panel} role={inline ? 'region' : 'dialog'} tabIndex={inline ? -1 : undefined} aria-modal={inline ? undefined : true} aria-label="Chi tiết khảo sát" className={inline ? 'min-w-0 self-start' : 'fixed inset-0 z-50 flex items-center justify-center bg-[rgba(36,29,25,0.36)] p-4 animate-in fade-in duration-180'}>
    <div className={`bg-white rounded-xl border border-brand-border w-full overflow-auto ${inline ? 'max-h-[70vh]' : 'shadow-xl max-w-3xl max-h-[90vh] animate-in zoom-in-95 duration-180'}`}>
      <div className={`px-6 py-4 flex items-center justify-between border-b ${goldHeader ? 'bg-[#FEE9D5] text-[#241D19] border-[#E9A77E]' : 'bg-[#FEF5EF] text-[#241D19] border-brand-border'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg border border-[#E9A77E] bg-white/50 text-[#A94109] flex items-center justify-center shrink-0"><Icon name="flight_takeoff" size={20} /></div>
          <div className="min-w-0"><h3 className="text-base font-bold tracking-tight font-headline">{record?.recordKind==='PLAN'?'Chi tiết kế hoạch khảo sát':record?.recordKind==='TASK'?'Chi tiết nhiệm vụ khảo sát':'Chi tiết khảo sát'}</h3><p className="text-xs mt-0.5 break-words text-[#645B55]">{displayProjectName}</p></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="p-1.5 rounded-lg text-[#645B55] hover:bg-white/60 focus-visible:ring-2 focus-visible:ring-[#A94109] transition-colors cursor-pointer"><Icon name="close" size={20} /></button>
      </div>
      <div className="p-6 space-y-5">
        {loading&&<p role="status" className="text-xs text-slate-500 flex items-center gap-2"><Icon name="sync" size={16} className="animate-spin" />Đang tải chi tiết khảo sát…</p>}
        {readError&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{readError}<button type="button" onClick={onRetry} className="ml-3 underline">Thử lại</button></p>}
        {record&&<>
          <div className="bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold text-[#1A1D20]">{displayProjectName}</p><p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2"><span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${record.recordKind==='PLAN'?'bg-sky-50 text-sky-800 border-sky-200':'bg-teal-50 text-teal-800 border-teal-200'}`}>{record.recordKind==='PLAN'?'KẾ HOẠCH':'NHIỆM VỤ'}</span>{(record.parentTaskId||target?.parent_task_id)&&<span className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200">Bổ sung</span>}{isPlan && <span className="font-mono">{`KH-${record.id.slice(0, 8).toUpperCase()}`}</span>}</p></div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold border bg-slate-100 text-[#2D3748] border-[#E2E5E9]">{surveyStatusLabel(record.status)}</span>
          </div>
          {record.recordKind === 'TASK' && <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">Mã nhiệm vụ</span><TaskCode id={record.id} />
          </div>}
          {record.recordKind === 'PLAN' && !!planTasks?.length &&
            <section className="rounded-xl border border-[#E2E5E9] p-4 space-y-2" aria-label="Mã nhiệm vụ trong kế hoạch">
              <h4 className="text-xs font-bold text-[#1A1D20]">Mã nhiệm vụ trong kế hoạch</h4>
              <ul className="divide-y divide-slate-100">
                {planTasks.map(task => <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-xs">
                  <TaskCode id={task.id} />
                  <span className="text-slate-600">{surveyStatusLabel(task.status)}</span>
                  {onOpenRelated && <button type="button" className="ml-auto py-2 underline text-[#2D3748]"
                    onClick={() => onOpenRelated(task.id)}>Xem nhiệm vụ</button>}
                </li>)}
              </ul>
            </section>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(isTask || ownSchedule) && <div className="rounded-xl border border-[#E2E5E9] p-4">
              <p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="calendar_month" size={16} className="text-[#C9A227]" />{showPlanSchedule ? 'Lịch bay dự kiến theo kế hoạch' : 'Lịch bay dự kiến'}</p>
              <p className="mt-2 text-sm font-bold text-[#1A1D20]">{showPlanSchedule ? planSchedule : ownSchedule || 'Chưa xác định lịch bay'}</p>
              <p className="mt-1 text-[10px] text-slate-400">Giờ Việt Nam</p>
            </div>}
            {record.recordKind==='PLAN'&&<div className="rounded-xl border border-[#E2E5E9] p-4"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="person" size={16} className="text-[#C9A227]" />Operator theo các nhiệm vụ của kế hoạch</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{target?.pilot_name||'Chưa có nhiệm vụ nào được giao'}</p></div>}
            {record.recordKind==='TASK'&&<div className="rounded-xl border border-[#E2E5E9] p-4"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="event" size={16} className="text-[#C9A227]" />Hạn hoàn thành</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{record.dueAt?surveyPlannedAtLabel(record.dueAt):'Không đặt hạn'}</p><p className="mt-1 text-[10px] text-slate-400">Giờ Việt Nam</p></div>}
            <div className="rounded-xl border border-[#E2E5E9] p-4"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="category" size={16} className="text-[#C9A227]" />Loại khảo sát</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{surveyTypeLabel(record.surveyType)}{(record.parentTaskId||target?.parent_task_id)?' · Bổ sung (theo nhiệm vụ gốc)':''}</p></div>
            {record.recordKind==='TASK'&&<div className="rounded-xl border border-[#E2E5E9] p-4"><p className="text-[11px] text-slate-500 flex gap-2 items-center"><Icon name="person" size={16} className="text-[#C9A227]" />Người điều khiển thiết bị bay</p><p className="mt-2 text-sm font-bold text-[#1A1D20]">{loading ? 'Đang tải thông tin người được giao…' : description?.operatorName || 'Chưa có thông tin tên'}</p><p className="mt-1 text-[11px] text-slate-500">Phi công thiết bị bay</p></div>}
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
          {isPM&&!record.occurrences?.length&&<SurveyRecordActions key={record.id} record={record} onDone={()=>onChanged?.()} />}
          {isPM&&record.recordKind==='PLAN'&&<SurveyPlanCompleteCard record={record} planTasks={planTasks||[]} onDone={()=>onChanged?.()} />}
          {isPM&&record.recordKind==='TASK'&&<SurveyCompleteCard record={record} onDone={()=>onChanged?.()} />}
          {isPM&&record.recordKind==='TASK'&&<SurveyDatasetPanel record={record} />}
          {isSup&&record.recordKind==='TASK'&&<SupSourceVideo record={record} />}
        </>}
      </div>
      <div className="border-t border-[#E2E5E9] px-6 py-4 flex justify-end"><button type="button" onClick={onClose} className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${isPlan ? surveyPlanPrimaryClass : 'bg-[#C9A227] hover:bg-[#8C6D1F] text-white'}`}>Đóng lại</button></div>
    </div>
  </div>
}
