import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState } from '../../../components/ui/StateBlocks'
import { Icon } from '../../../components/ui/Icon'
import { type SurveyMissionItem as SurveyMission } from '../../../api/services'
import { SurveyCard } from './SurveyCard'
import { SurveyCalendar, type SurveyCalendarView } from './SurveyCalendar'
import type { surveyPlanRelations } from './surveyCalendarDates'

interface SurveyTableProps {
  relations: ReturnType<typeof surveyPlanRelations>
  taskCodes: ReadonlyMap<string, string>
  serverReadOnly?: boolean
  missions: SurveyMission[]
  filteredMissions: SurveyMission[]
  filterStatus?: React.ReactNode
  activeTab: 'ALL' | 'PENDING' | 'SCHEDULED' | 'COMPLETED'
  setActiveTab: (tab: 'ALL' | 'PENDING' | 'SCHEDULED' | 'COMPLETED') => void
  searchQuery: string
  highlightedCode?: string | null
  setSearchQuery: (query: string) => void
  basePath: string
  onNavigate: (path: string) => void
  onOpenSimulator: (mission: SurveyMission) => void
  onOpenRelated?: (id: string, projectId: string) => void
  calendarView: SurveyCalendarView | null
  setCalendarView: (view: SurveyCalendarView | null) => void
  anchor?: number
  onAnchorChange: (day: number) => void
  selectedRecord?: string
  selectedKind?: string
}

export const SurveyTable: React.FC<SurveyTableProps> = ({
  relations,
  taskCodes,
  serverReadOnly = false,
  missions,
  filteredMissions,
  filterStatus,
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery,
  highlightedCode,
  basePath,
  onNavigate,
  onOpenSimulator,
  onOpenRelated,
  calendarView,
  setCalendarView,
  anchor,
  onAnchorChange,
  selectedRecord,
  selectedKind
}) => {
  const pendingCount = missions.filter((m) => m.status === 'PENDING_AI_REVIEW').length
  const scheduledCount = missions.filter((m) => m.status === 'SCHEDULED').length
  const completedCount = missions.filter((m) => m.status === 'BASELINE_LOCKED').length
  const matchesHighlight = (survey: SurveyMission) => !!highlightedCode &&
    (survey.code.includes(highlightedCode.replace('#', '')) || survey.id.includes(highlightedCode))
  const visible = new Set(filteredMissions)
  const visibleCards = filteredMissions.filter(survey => {
    const plan = relations.planByTask.get(survey)
    return !plan || !visible.has(plan)
  })

  return (
    <div className="space-y-4">
      {/* TOOLBAR: Filter Tabs & Route / Search Controls */}
      <div className="rg-panel p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 1. Filter Tabs & View Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setCalendarView('WEEK')} className={`h-9 px-3 rounded-lg text-xs font-semibold border transition-colors ${calendarView ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] text-[var(--accent-ink)]' : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'}`}>Lịch</button>
            <button type="button" onClick={() => setCalendarView(null)} className={`h-9 px-3 rounded-lg text-xs font-semibold border transition-colors ${!calendarView ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] text-[var(--accent-ink)]' : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'}`}>Danh sách</button>
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`h-9 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                activeTab === 'ALL'
                  ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
              }`}
            >
              Tất cả ({missions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PENDING')}
              className={`h-9 px-3 rounded-full text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer border ${
                activeTab === 'PENDING'
                  ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
              }`}
            >
              <span>{serverReadOnly ? 'Nhiệm vụ khảo sát' : 'Chờ Thẩm Định AI'}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'PENDING'
                    ? 'bg-black/20 text-current'
                    : 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                }`}
              >
                {serverReadOnly ? missions.filter(m=>m.serverRecordKind==='TASK').length : pendingCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SCHEDULED')}
              className={`h-9 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                activeTab === 'SCHEDULED'
                  ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
              }`}
            >
              {serverReadOnly ? 'Kế hoạch khảo sát' : 'Kế hoạch lên lịch'} ({serverReadOnly ? missions.filter(m=>m.serverRecordKind==='PLAN').length : scheduledCount})
            </button>
            {!serverReadOnly && <button
              type="button"
              disabled={serverReadOnly}
              onClick={() => setActiveTab('COMPLETED')}
              className={`h-9 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                activeTab === 'COMPLETED'
                  ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
              }`}
            >
              {serverReadOnly ? 'Chưa đọc trạng thái Baseline' : `Đã khóa Baseline (${completedCount})`}
            </button>}
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="relative w-full sm:w-56">
              <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                <Icon name="search" size={15} />
              </div>
              <input
                type="text"
                placeholder="Tìm mã, loại, trạng thái, người bay…"
                aria-label="Tìm hồ sơ khảo sát"
                maxLength={255}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full pl-8 pr-3 text-xs bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-all"
              />
            </div>
          </div>
        </div>
      </div>

      {filterStatus}
      {!filterStatus && calendarView && (
        <div className="rg-holo-card rounded-2xl p-4 space-y-3">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            {(['DAY', 'WEEK', 'MONTH'] as const).map(view => (
              <ArcButton
                key={view}
                type="button"
                size="sm"
                variant={calendarView === view ? 'primary' : 'secondary'}
                onClick={() => setCalendarView(view)}
              >
                {view === 'DAY' ? 'Ngày' : view === 'WEEK' ? 'Tuần' : 'Tháng'}
              </ArcButton>
            ))}
          </div>
          <SurveyCalendar
            missions={filteredMissions}
            relations={relations}
            view={calendarView}
            onOpen={onOpenSimulator}
            onList={() => setCalendarView(null)}
            selectedId={selectedRecord}
            selectedKind={selectedKind}
            anchor={anchor}
            onAnchorChange={onAnchorChange}
          />
        </div>
      )}

      {!filterStatus && !calendarView && <>{/* CARD GRID */}
      {filteredMissions.length === 0 ? (
        <EmptyState
          title="Không tìm thấy đợt bay nào"
          description="Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm để xem kết quả khác."
          icon="flight_takeoff"
        />
      ) : (
        <section className="rg-panel pm-flight-ledger" aria-label="Danh sách hồ sơ khảo sát">
          <div className="pm-flight-ledger-label">STT</div>
          <ol role="list">{visibleCards.map((survey, index) => {
            const planTasks = survey.serverRecordKind === 'PLAN'
              ? (relations.tasksByPlan.get(survey) ?? []).filter(task => visible.has(task)) : undefined
            return (
              <li key={`${survey.project_id}:${survey.serverRecordKind}:${survey.id}`} className="pm-flight-card">
              <span className="pm-flight-meta pt-3">{index + 1}</span>
              <SurveyCard
                survey={survey}
                isHighlighted={matchesHighlight(survey) || planTasks?.some(matchesHighlight)}
                basePath={basePath}
                onNavigate={onNavigate}
                onOpenSimulator={onOpenSimulator}
                onOpenRelated={onOpenRelated && (id => onOpenRelated(id, survey.project_id))}
                planTasks={planTasks}
                taskCodes={taskCodes}
                missingPlanLink={survey.serverRecordKind === 'TASK' && !relations.planByTask.has(survey)}
              />
              </li>
            )
          })}</ol>
        </section>
      )}</>}

      {/* Footer Info Note */}
      {!filterStatus && <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-[var(--rg-text-muted)] pt-2 px-1 gap-2">
        {!serverReadOnly && (
          <div className="flex items-center gap-1.5">
            <Icon name="info" size={15} className="text-[var(--rg-text-muted)]" />
            <span>
              Mỗi đợt bay sau khi nạp ảnh sẽ tự động chạy pipeline Road-YOLOv9.
            </span>
          </div>
        )}
        <span className="font-mono text-[var(--accent-ink)] shrink-0 font-semibold">
          {calendarView
            ? `Hiển thị ${filteredMissions.length}/${missions.length} hồ sơ kế hoạch và nhiệm vụ`
            : `${visibleCards.length} mục sau gom nhóm · ${filteredMissions.length}/${missions.length} hồ sơ`}
        </span>
      </div>}
    </div>
  )
}
