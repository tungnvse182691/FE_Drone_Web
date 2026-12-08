import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect } from '../../../components/ui/FormControls'
import { EmptyState } from '../../../components/ui/StateBlocks'
import { Icon } from '../../../components/ui/Icon'
import { type SurveyMissionItem as SurveyMission, type HubProject } from '../../../api/services'
import { SurveyCard } from './SurveyCard'
import { SurveyCalendar, type SurveyCalendarView } from './SurveyCalendar'
import type { surveyPlanRelations } from './surveyCalendarDates'

interface SurveyTableProps {
  relations: ReturnType<typeof surveyPlanRelations>
  taskCodes: ReadonlyMap<string, string>
  serverReadOnly?: boolean
  projects?: HubProject[]
  missions: SurveyMission[]
  filteredMissions: SurveyMission[]
  activeTab: 'ALL' | 'PENDING' | 'SCHEDULED' | 'COMPLETED'
  setActiveTab: (tab: 'ALL' | 'PENDING' | 'SCHEDULED' | 'COMPLETED') => void
  selectedRouteFilter: string
  setSelectedRouteFilter: (route: string) => void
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
  projects = [],
  missions,
  filteredMissions,
  activeTab,
  setActiveTab,
  selectedRouteFilter,
  setSelectedRouteFilter,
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

  // Danh mục Tuyến đường / Dự án trích xuất động theo BR-32 & DA05
  const routeOptions = React.useMemo(() => {
    const list = [
      { value: 'ALL', label: 'Toàn bộ tuyến đường' }
    ]
    if (projects.length > 0) {
      projects.forEach((p) => {
        const displayName = (p.name || '').trim() || (p.code || '').trim() || 'Dự án chưa có tên'
        list.push({ value: p.id, label: displayName })
      })
    } else {
      const map = new Map<string, string>()
      missions.forEach((m) => {
        if (m.project_id && !map.has(m.project_id)) {
          map.set(m.project_id, m.project_name)
        }
      })
      map.forEach((label, value) => {
        list.push({ value, label })
      })
    }
    return list
  }, [projects, missions])

  return (
    <div className="space-y-4">
      {/* TOOLBAR: Filter Tabs & Route / Search Controls */}
      <div className="rg-holo-surface rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 1. Separated View Mode Toggle (Lịch/Danh sách) & Record Type Filter */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Chế độ xem"
              className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 gap-1"
            >
              <button
                type="button"
                aria-pressed={Boolean(calendarView)}
                onClick={() => setCalendarView('WEEK')}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${calendarView ? 'bg-[var(--selected-bg)] text-[var(--accent-ink)] ring-1 ring-[var(--accent-border)]' : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'}`}
              >
                Lịch
              </button>
              <button
                type="button"
                aria-pressed={!calendarView}
                onClick={() => setCalendarView(null)}
                className={`h-7 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${!calendarView ? 'bg-[var(--selected-bg)] text-[var(--accent-ink)] ring-1 ring-[var(--accent-border)]' : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'}`}
              >
                Danh sách
              </button>
            </div>
            <span aria-hidden="true" className="hidden sm:inline-block h-5 w-px bg-[var(--border)]" />
            <div role="group" aria-label="Lọc theo loại hồ sơ" className="flex flex-wrap items-center gap-2">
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
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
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
          </div>

          {/* 2. Filter Controls: Route Select Dropdown & Search Input */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {/* Route Filter Dropdown (BR-32 & DA05) */}
            <div className="w-full sm:w-60" data-testid="survey-project-filter">
              <RgSelect
                hideLabel
                aria-label="Lọc danh mục đợt bay theo tuyến đường"
                value={selectedRouteFilter}
                onValueChange={setSelectedRouteFilter}
                options={routeOptions}
              />
            </div>

            {/* Search Box */}
            <div className="relative w-full sm:w-56">
              <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                <Icon name="search" size={15} />
              </div>
              <input
                type="text"
                placeholder="Tìm dự án, tên tuyến, lý trình..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full pl-8 pr-3 text-xs bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-all"
              />
            </div>
          </div>
        </div>
      </div>

      {calendarView && (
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

      {!calendarView && <>{/* CARD GRID */}
      {filteredMissions.length === 0 ? (
        <EmptyState
          title="Không tìm thấy đợt bay nào"
          description="Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm để xem kết quả khác."
          icon="flight_takeoff"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleCards.map((survey) => {
            const planTasks = survey.serverRecordKind === 'PLAN'
              ? (relations.tasksByPlan.get(survey) ?? []).filter(task => visible.has(task)) : undefined
            return (
              <SurveyCard
                key={`${survey.project_id}:${survey.serverRecordKind}:${survey.id}`}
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
            )
          })}
        </div>
      )}</>}

      {/* Footer Info Note */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-[var(--rg-text-muted)] pt-2 px-1 gap-2">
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
      </div>
    </div>
  )
}
