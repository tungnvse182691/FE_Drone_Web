import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { SurveyMissionItem } from '../../../api/services/surveyService'

interface SurveyKpiCardsProps {
  loading?: boolean
  readError?: string
  missions?: SurveyMissionItem[]
  serverReadOnly?: boolean
  projectScoped?: boolean
}

export const SurveyKpiCards: React.FC<SurveyKpiCardsProps> = ({ missions = [], serverReadOnly = false, loading = false, readError = '', projectScoped = false }) => {
  const totalMissions = missions.length
  const lockedCount = missions.filter((m) => m.status === 'BASELINE_LOCKED').length
  const pendingReviewMissions = missions.filter((m) => m.status === 'PENDING_AI_REVIEW')
  const scheduledMissions = missions.filter((m) => m.status === 'SCHEDULED')
  const totalAiDefects = missions.reduce((acc, m) => acc + (m.ai_defects_count || 0), 0)

  const unavailable = serverReadOnly ? readError ? 'Lỗi tải dữ liệu' : loading ? 'Đang tải…' : '' : ''

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${serverReadOnly ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-4`}>
      {/* KPI 1: Tổng đợt bay */}
      <div className="rg-holo-card p-4 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[var(--accent-subtle)] flex items-center justify-center text-[var(--accent-ink)] shrink-0 border border-[var(--accent-border)]">
          <Icon name="flight_takeoff" size={22} />
        </div>
        <div className="flex flex-col min-w-0">
          <span className={`text-xs text-[var(--text-muted)]${projectScoped ? '' : ' truncate'}`}>{projectScoped ? 'Hồ sơ kế hoạch và nhiệm vụ' : serverReadOnly ? 'Tổng hồ sơ khảo sát' : 'Tổng đợt bay'}</span>
          <span className="text-lg font-bold text-[var(--foreground)] font-mono">
            {unavailable || String(totalMissions).padStart(2, '0')}{' '}
            {!unavailable && <span className="text-xs font-normal text-[var(--text-muted)] font-sans">{serverReadOnly ? 'hồ sơ' : 'nhiệm vụ'}</span>}
          </span>
          {!projectScoped && <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
            <Icon name="check_circle" size={13} />
            <span className="truncate">{serverReadOnly ? 'Kế hoạch và nhiệm vụ' : `${String(lockedCount).padStart(2, '0')} đợt đã khóa Baseline`}</span>
          </div>}
        </div>
      </div>

      {/* KPI 2: Cần thẩm định AI */}
      <div className="rg-holo-card p-4 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0 border border-[var(--border)]">
          <Icon name="auto_awesome" size={22} />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-xs text-[var(--text-muted)] truncate">{serverReadOnly ? 'Kế hoạch khảo sát' : 'Cần thẩm định AI ngay'}</span>
          <span className="text-lg font-bold text-[var(--foreground)] font-mono">
            {unavailable || (serverReadOnly ? String(missions.filter(m=>m.serverRecordKind==='PLAN').length) : String(pendingReviewMissions.length).padStart(2, '0'))}{' '}
            {!unavailable && <span className="text-xs font-semibold text-[var(--text-secondary)] font-sans">{serverReadOnly ? 'kế hoạch' : 'đợt bay'}</span>}
          </span>
          {!serverReadOnly && <div className="text-[11px] text-rose-700 font-medium flex items-center gap-1 mt-0.5">
            <Icon name="warning" size={13} />
            <span className="truncate">{`${totalAiDefects} khiếm khuyết AI phát hiện`}</span>
          </div>}
        </div>
      </div>

      {/* KPI 3: Kế hoạch chờ bay */}
      <div className="rg-holo-card p-4 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0 border border-[var(--border)]">
          <Icon name="schedule" size={22} />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-xs text-[var(--text-muted)] truncate">{serverReadOnly ? 'Nhiệm vụ khảo sát' : 'Kế hoạch lên lịch'}</span>
          <span className="text-lg font-bold text-[var(--foreground)] font-mono">
            {unavailable || (serverReadOnly ? String(missions.filter(m=>m.serverRecordKind==='TASK').length) : String(scheduledMissions.length).padStart(2, '0'))}{' '}
            {!unavailable && <span className="text-xs font-normal text-[var(--text-muted)] font-sans">{serverReadOnly ? 'nhiệm vụ' : 'đợt bay'}</span>}
          </span>
          {!serverReadOnly && <div className="text-[11px] text-[var(--text-muted)] font-medium flex items-center gap-1 mt-0.5">
            <Icon name="flight_takeoff" size={13} />
            <span className="truncate">Sẵn sàng cất cánh khảo sát</span>
          </div>}
        </div>
      </div>

      {/* KPI 4: Đã khóa Baseline */}
      {!serverReadOnly && <div className="rg-holo-card p-4 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0 border border-[var(--border)]">
          <Icon name="verified" size={22} />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-xs text-[var(--text-muted)] truncate">Đã khóa Baseline</span>
          <span className="text-lg font-bold text-[var(--foreground)] font-mono">
            {String(lockedCount).padStart(2, '0')}{' '}
            <span className="text-xs font-normal text-[var(--text-muted)] font-sans">đợt bay</span>
          </span>
          <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
            <Icon name="check_circle" size={13} />
            <span className="truncate">Đạt tiêu chuẩn hoàn công số</span>
          </div>
        </div>
      </div>}
    </div>
  )
}
