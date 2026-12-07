import React from 'react'
import { type SurveyMissionItem as SurveyMission } from '../../../api/services'

interface SurveyCardProps {
  survey: SurveyMission
  taskCodes: ReadonlyMap<string, string>
  isHighlighted?: boolean
  basePath: string
  onNavigate: (path: string) => void
  onOpenSimulator: (mission: SurveyMission) => void
  planTasks?: SurveyMission[]
  missingPlanLink?: boolean
  /** Mở bản ghi liên quan (kế hoạch ↔ nhiệm vụ, nhiệm vụ gốc ↔ bổ sung) theo ID. */
  onOpenRelated?: (id: string) => void
}

export const SurveyCard: React.FC<SurveyCardProps> = ({
  survey,
  taskCodes,
  isHighlighted = false,
  basePath,
  onNavigate,
  onOpenSimulator,
  planTasks,
  missingPlanLink = false,
  onOpenRelated
}) => {

  const isCompleted = survey.serverRecordKind ? survey.serverStatus === 'COMPLETED' : survey.status === 'BASELINE_LOCKED'
  const isNeedReview = survey.status === 'PENDING_AI_REVIEW'
  const isScheduled = survey.serverRecordKind ? survey.serverRecordKind === 'PLAN' : survey.status === 'SCHEDULED'

  // Semantic status styling using theme-safe translucent tokens (Light & Dark compatible)
  const styleConfig = (() => {
    if (isCompleted) {
      return {
        accentBar: 'bg-emerald-600',
        dot: 'bg-emerald-600 ring-4 ring-emerald-500/20',
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        badgeLabel: 'Đã khóa Baseline'
      }
    }
    if (isScheduled) {
      return {
        accentBar: 'bg-sky-600',
        dot: 'bg-sky-600 ring-4 ring-sky-500/20',
        badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
        badgeLabel: 'Kế hoạch lên lịch'
      }
    }
    return {
      accentBar: 'bg-[var(--accent)]',
      dot: 'bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]',
      badgeClass: 'bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]',
      badgeLabel: 'Chờ Thẩm Định AI'
    }
  })()

  const pilotClean = survey.pilot_name
    .replace(' (Drone Pilot)', '')
    .replace(' (Phi công thiết bị bay)', '')
  const isPlanGroup = planTasks !== undefined

  return (
    <div
      onClick={() => {
        if (survey.serverRecordKind || isScheduled) {
          onOpenSimulator(survey)
        } else {
          onNavigate(`${basePath}/surveys/${survey.id}/review`)
        }
      }}
      className={`rg-holo-card rg-holo-interactive rounded-[20px] overflow-hidden flex flex-col justify-between cursor-pointer select-none transition-all duration-200 hover:-translate-y-0.5 ${
        isHighlighted ? 'ring-2 ring-[var(--accent)] border-[var(--accent)]' : ''
      }`}
    >
      {/* 1. Thanh trạng thái 3px trên cùng */}
      <div className={`h-[3px] w-full shrink-0 ${styleConfig.accentBar}`} />

      {/* 2. Thân thẻ */}
      <div className="p-[20px_22px] flex flex-col justify-between flex-1 gap-3.5">
        {/* Hàng 1: Chấm màu tròn + Tiêu đề + Badge trạng thái */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${styleConfig.dot}`} />
            <h3 className="text-sm font-bold text-[var(--foreground)] break-words tracking-tight font-sansation">
              {isPlanGroup && survey.survey_type !== 'PERIODIC' ? 'Đợt khảo sát' : survey.title}
            </h3>
            {survey.serverRecordKind && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 border ${survey.serverRecordKind === 'PLAN' ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-teal-50 text-teal-800 border-teal-200'}`}>{survey.serverRecordKind === 'PLAN' ? 'KẾ HOẠCH' : 'NHIỆM VỤ'}</span>
            )}
            {survey.parent_task_id && <span className="text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 border bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200">Bổ sung</span>}
            {survey.survey_type && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 border bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]">
                {survey.survey_type === 'BASELINE'
                  ? 'Cơ sở'
                  : survey.survey_type === 'AD_HOC'
                  ? 'Đột xuất'
                  : 'Định kỳ'}
              </span>
            )}
          </div>
          <span className={`rounded-full text-[11px] font-bold px-3.5 py-1 whitespace-nowrap shrink-0 ${styleConfig.badgeClass}`}>
            {survey.serverRecordKind ? survey.status_label : styleConfig.badgeLabel}
          </span>
        </div>

        {/* Hàng 2: Meta (Tuyến • Phi công phụ trách • Ngày bay) — Không icon thừa */}
        <div className="text-xs text-[var(--text-muted)] font-medium flex items-center flex-wrap gap-x-2 gap-y-1">
          <span className="text-[var(--foreground)] font-semibold">{survey.project_name}</span>
          {survey.serverRecordKind ? <>
            {!isPlanGroup && survey.pilot_name && <span>Operator: {pilotClean}</span>}
            {!isPlanGroup && survey.serverRecordKind === 'PLAN' && !survey.pilot_name && <span>Operator: chưa có nhiệm vụ giao</span>}
            {survey.flight_date && <span>Lịch bay dự kiến: {survey.flight_date}</span>}
            {survey.serverRecordKind === 'TASK' && <span>Hạn hoàn thành: {survey.due_label || 'không đặt'}</span>}
          </> : <><span>•</span>
          <span className="font-mono text-[var(--text-secondary)]">{survey.start_km} → {survey.end_km}</span>
          <span>•</span>
          <span>Phi công thiết bị bay: {pilotClean}</span>
          <span>•</span>
          <span>{survey.flight_date}</span></>}
        </div>

        {/* Hàng 3: Mô tả ngắn (độ phủ ảnh %, số khiếm khuyết, số ảnh) */}
        <p role={survey.read_error ? 'alert' : undefined} className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
          {survey.serverRecordKind ? survey.read_error || survey.scope_summary : <>Nhiệm vụ bay khảo sát trắc địa mặt đường • {Number.isFinite(survey.ai_defects_count) ? `Ghi nhận ${survey.ai_defects_count} khiếm khuyết AI` : 'Chưa đọc được số khiếm khuyết AI'} • Thiết bị: {survey.drone_model}.</>}
        </p>
        {missingPlanLink && <p className="text-[11px] text-[var(--text-muted)]">
          {survey.plan_id ? 'Kế hoạch liên kết chưa có trong danh sách đã tải.' : 'Chưa có liên kết kế hoạch trong dữ liệu nhiệm vụ.'}
        </p>}

        {isPlanGroup && <div className="space-y-2 text-xs" onClick={event => event.stopPropagation()}>
          {planTasks.length > 0 && <ul className="divide-y divide-[var(--row-border)] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            {planTasks.map(task => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-[var(--foreground)]">{task.title}</p>
                <p className="break-all font-mono text-[var(--text-secondary)]" title={task.id}>{taskCodes.get(task.id) ?? task.id}</p>
                <p className="text-[var(--text-secondary)]">Người điều khiển: {task.pilot_name}</p>
                <p className="text-[var(--text-secondary)]">{task.status_label} · Hạn hoàn thành: {task.due_label || 'không đặt'}</p>
                <p role={task.read_error ? 'alert' : undefined} className="break-words text-[var(--text-secondary)]">{task.read_error || task.scope_summary}</p>
              </div>
              <button type="button" onClick={() => onOpenSimulator(task)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 font-semibold text-[var(--foreground)] hover:bg-[var(--hover-bg)] transition-colors">
                Xem nhiệm vụ
              </button>
            </li>)}
          </ul>}
          {planTasks.length === 0 && <p className="text-[var(--text-muted)]">Chưa có nhiệm vụ liên kết trong kết quả đang xem.</p>}
          <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--text-secondary)]">
            <summary className="cursor-pointer font-semibold text-[var(--foreground)]">Chi tiết kế hoạch và tham chiếu</summary>
            <p className="mt-2 break-all">Mã kế hoạch: {survey.id}</p>
            {planTasks.map(task => <p key={task.id} className="break-all">Mã nhiệm vụ: {task.id}</p>)}
            <button type="button" onClick={() => onOpenSimulator(survey)} className="mt-2 font-semibold text-[var(--accent-ink)] underline">Xem chi tiết kế hoạch</button>
          </details>
        </div>}

        {survey.serverRecordKind && !isPlanGroup && (
          <div className="text-[11px] text-[var(--text-muted)] flex items-center flex-wrap gap-x-3 gap-y-1">
            <span>Loại khảo sát: {survey.survey_type_label}{survey.parent_task_id ? ' · Bổ sung (theo nhiệm vụ gốc)' : ''}</span>
            {survey.plan_id && onOpenRelated && <button type="button" title={survey.plan_id} onClick={e => { e.stopPropagation(); onOpenRelated(survey.plan_id!) }} className="underline text-[var(--accent-ink)] cursor-pointer">Kế hoạch</button>}
            {survey.parent_task_id && onOpenRelated && <button type="button" title={survey.parent_task_id} onClick={e => { e.stopPropagation(); onOpenRelated(survey.parent_task_id!) }} className="underline text-[var(--accent-ink)] cursor-pointer">Nhiệm vụ gốc</button>}
            {survey.supplement_task_id && onOpenRelated && <button type="button" title={survey.supplement_task_id} onClick={e => { e.stopPropagation(); onOpenRelated(survey.supplement_task_id!) }} className="underline text-[var(--accent-ink)] cursor-pointer">Nhiệm vụ bổ sung</button>}
          </div>
        )}

        {/* Khối chỉ số nghiệp vụ thực tế */}
        {!survey.serverRecordKind && <div className="flex items-center gap-2 flex-wrap pt-0.5">
          <span
            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
              survey.status === 'BASELINE_LOCKED'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : (survey.reviewed_count || 0) >= survey.ai_defects_count && survey.ai_defects_count > 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : survey.status === 'PENDING_AI_REVIEW'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border)]'
            }`}
          >
            {survey.status === 'BASELINE_LOCKED'
              ? 'Đã khóa Baseline'
              : (survey.reviewed_count || 0) >= survey.ai_defects_count && survey.ai_defects_count > 0
              ? 'Đã thẩm định 100%'
              : survey.status === 'PENDING_AI_REVIEW'
              ? 'Chờ thẩm định AI'
              : 'Chưa cập nhật trạng thái bay'}
          </span>

          {(survey.approved_count || 0) > 0 ? (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              {survey.approved_count} khiếm khuyết hợp lệ
            </span>
          ) : survey.ai_defects_count > 0 ? (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
              {survey.ai_defects_count} khiếm khuyết AI
            </span>
          ) : (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] text-[var(--text-muted)] border border-[var(--border)]">
              {Number.isFinite(survey.ai_defects_count) ? `${survey.ai_defects_count} phát hiện AI` : 'Chưa cập nhật phát hiện AI'}
            </span>
          )}
        </div>}

        {/* 3. Đường kẻ phân cách */}
        {!isPlanGroup && <div className="border-t border-[var(--border-subtle)] pt-3 flex items-center justify-between gap-3 mt-auto">
          {/* Mã đợt bay monospace */}
          <span className="min-w-0 break-all font-mono font-bold text-xs text-[var(--foreground)] tracking-wider" title={survey.code}>
            {survey.serverRecordKind === 'TASK' ? taskCodes.get(survey.id) ?? survey.code : survey.code}
          </span>

          {/* Nút hành động */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              if (survey.serverRecordKind || isScheduled) onOpenSimulator(survey)
              else onNavigate(`${basePath}/surveys/${survey.id}/review`)
            }}
            className="px-4 py-2 rounded-xl [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
          >
            {!survey.serverRecordKind && isScheduled
              ? 'Theo dõi trực tiếp'
              : !survey.serverRecordKind && isNeedReview
              ? 'Xem chi tiết'
              : 'Xem chi tiết'}
          </button>
        </div>}
      </div>
    </div>
  )
}
