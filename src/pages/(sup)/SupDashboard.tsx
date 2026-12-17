import { lazy, Suspense } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Inbox, Layers, MapPin } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { projectNavigationPath } from '../../components/layout/officeProjectScope'
import { EmptyState, ErrorState } from '../../components/ui/StateBlocks'
import { officeCalendarPath } from '../(pm)/dashboard/OfficeCalendarPage'
import { isCount, matchesPriority, officePath, officeTimeZone, sourceNames } from '../(pm)/dashboard/operationsDashboardModel'
import { operationError, useOperationsDashboardState } from '../(pm)/dashboard/useOperationsDashboardState'
import { DashboardPriorityRows } from './dashboard/DashboardPriorityRows'
import { DashboardTopMetrics } from './dashboard/DashboardTopMetrics'
import '../(pm)/dashboard/operationsDashboard.css'
import '../(pm)/dashboard/pmDashboard.css'
import './dashboard/supDashboard.css'

const PortfolioMap = lazy(() => import('../(pm)/dashboard/OperationsPortfolioMap'))
const timestamp = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: officeTimeZone })
const number = new Intl.NumberFormat('vi-VN')
const formatCount = (value?: number) => isCount(value) ? number.format(value) : '—'
const prioritySources = ['CREW_TASK', 'CREW_RESULT', 'DEADLINE_CLOCK', 'REPAIR_PACKAGE']

export function SupDashboard() {
  const [params] = useSearchParams()
  const showPriorities = params.get('tab') === 'priorities'
  const state = useOperationsDashboardState('sup', false, showPriorities ? true : 'project')
  const { summary, priorities, priorityItems, session, projectId, scopeDenied, updateFilters, retryPage, priorityFilter } = state
  const data = scopeDenied ? undefined : summary.data
  const projects = data?.projects?.filter(project => !!project?.projectId) ?? []
  const activeProject = projects.find(project => project.projectId?.toLowerCase() === projectId?.toLowerCase())
  const counts = summary.isError ? undefined : data?.totals?.supervisor ?? activeProject?.supervisor
  const projectNames = new Map(projects.map(project => [
    project.projectId!.toLowerCase(), project.name || project.projectCode || project.projectId!,
  ]))
  const filter = ['all', 'overdue', ...prioritySources].includes(priorityFilter) ? priorityFilter : 'all'
  const queue = priorityItems.filter(item => matchesPriority(item, filter))
  const scopeKey = JSON.stringify([session, state.projectIds])

  function dashboardTab(tab?: string) {
    const next = new URLSearchParams(params)
    if (tab) next.set('tab', tab)
    else next.delete('tab')
    return officePath('sup', 'dashboard', next)
  }

  function dashboardProject(id: string) {
    const next = new URLSearchParams(params)
    for (const key of ['projectId', 'tab', 'priority']) next.delete(key)
    next.set('projectId', id)
    return officePath('sup', 'dashboard', next)
  }

  const scoped = (section: string) => projectNavigationPath('/sup/' + section, projectId ?? '')
  const retry = () => {
    void summary.refetch()
    if (!showPriorities && !projectId) return
    retryPage('priorities')
  }

  const priorityPanel = <section className="operations-panel pm-priorities" aria-labelledby="sup-priorities-title" aria-busy={priorities.isPending}>
    <header className="operations-panel-head">
      <div className="pm-dashboard-line">
        <h2 id="sup-priorities-title">Việc cần xử lý</h2>
        {priorities.isSuccess && <span className="pm-priority-count">
          {formatCount(queue.length)}{filter === 'all' && priorities.hasNextPage && '+'}
          <span className="sr-only"> việc trong phần đã tải</span>
        </span>}
      </div>
      {!showPriorities && <Link className="pm-dashboard-link" to={dashboardTab('priorities')}>
        Xem tất cả <ArrowRight size={16} aria-hidden="true" />
      </Link>}
    </header>
    {priorities.isPending && <p className="operations-message" role="status">Đang đọc việc ưu tiên…</p>}
    {priorities.isError && <ErrorState className="operations-message" title="Không tải được việc ưu tiên"
      message={operationError(priorities.error)} onRetry={() => retryPage('priorities')} />}
    {queue.length > 0 && <DashboardPriorityRows items={queue} projectNames={projectNames} />}
    {priorities.isSuccess && !queue.length && <EmptyState embedded
      title={priorityItems.length || priorities.hasNextPage ? 'Không có việc khớp trong phần đã tải' : 'Chưa có việc cần xử lý'} />}
    {priorities.isSuccess && (priorityItems.length > 0 || priorities.hasNextPage) && showPriorities &&
      <div className="pm-priority-tools">
        <select className="operations-filter" aria-label="Lọc việc ưu tiên đã tải" value={filter}
          onChange={event => updateFilters({ priority: event.target.value === 'all' ? undefined : event.target.value })}>
          <option value="all">Tất cả việc đã tải</option>
          <option value="overdue">Quá hạn</option>
          {prioritySources.map(source => <option key={source} value={source}>{sourceNames[source]}</option>)}
        </select>
        {priorities.hasNextPage && <button type="button" className="rg-btn" disabled={priorities.isFetching}
          onClick={() => void priorities.fetchNextPage()}>
          {priorities.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm việc ưu tiên'}
        </button>}
      </div>}
  </section>

  const projectPanel = <section className="operations-panel pm-projects" aria-labelledby="sup-projects-title" aria-busy={summary.isPending}>
    <header className="operations-panel-head">
      <h2 id="sup-projects-title">Dự án trong phạm vi</h2>
      <Link className="pm-dashboard-link" to="/sup/projects">Danh mục <ArrowRight size={16} aria-hidden="true" /></Link>
    </header>
    {summary.isPending && <p className="operations-message" role="status">Đang tải dự án…</p>}
    {summary.isError && <ErrorState className="operations-message" title="Không tải được dự án"
      message={operationError(summary.error)} onRetry={() => void summary.refetch()} />}
    {projects.length > 0 && <ol className="operations-rows sup-project-list">
      {projects.map((project, index) => {
        const warranty = project.warranties?.find(row => row.scope === 'PROJECT')
        const status = warranty?.status === 'ACTIVE' ? 'Đang bảo hành'
          : warranty?.status === 'EXPIRED' ? 'Hết bảo hành'
            : warranty?.status === 'PENDING' ? 'Chưa hiệu lực' : '—'
        return <li key={project.projectId}>
          <Link className="sup-project-columns sup-project-row" to={dashboardProject(project.projectId!)}>
            <span className="operations-row-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="operations-row-copy">
              <strong>{project.name || project.projectCode || project.projectId}</strong>
              {project.name && project.projectCode && <small className="font-mono">{project.projectCode}</small>}
            </span>
            <small className="sup-warranty" data-status={warranty?.status} data-active={warranty?.status === 'ACTIVE'}>{status}</small>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </li>
      })}
    </ol>}
    {summary.isSuccess && !projects.length && <EmptyState embedded title="Chưa có dự án trong phạm vi" />}
  </section>

  const mapPanel = session && (projects.some(project => project.mapRoutes != null || project.warranties != null)
    ? <Suspense fallback={<p className="operations-message" role="status">Đang mở bản đồ…</p>}>
      <PortfolioMap key={scopeKey} role="sup" {...{ projectId, projects, session }} onRefresh={() => void summary.refetch()} />
    </Suspense>
    : <section className="operations-panel pm-dashboard-map">
      <header className="operations-panel-head">
        <h2>Bản đồ dự án</h2>
        <Link className="pm-dashboard-link" to={scoped('alignment')}>Tim tuyến <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </header>
      <p className="pm-map-placeholder" role="status">
        {summary.isPending ? 'Đang tải phạm vi bản đồ…' : summary.isError ? 'Không đọc được phạm vi bản đồ.' : 'Chưa có tuyến đã công bố.'}
      </p>
    </section>)

  return <div className="pm-dashboard-workspace">
    <div className="operations-dashboard pm-dashboard sup-overview" data-portfolio={!projectId}>
      <header className="operations-heading">
        <div>
          <h1>{showPriorities ? 'Việc ưu tiên' : 'Tổng quan giám sát'}</h1>
          {!showPriorities && <div className="operations-context">
            {projectId
              ? <span><MapPin size={14} aria-hidden="true" />{activeProject?.name || activeProject?.projectCode || 'Dự án đang chọn'}</span>
              : <span><Layers size={14} aria-hidden="true" />Chọn dự án để xem tiến độ và việc cần xử lý.</span>}
            {projectId && data?.asOf && Number.isFinite(Date.parse(data.asOf)) &&
              <span><Clock3 size={14} aria-hidden="true" />Cập nhật lúc {timestamp.format(new Date(data.asOf))}</span>}
          </div>}
        </div>
        {session && !scopeDenied && (showPriorities
          ? <Link className="rg-btn" to={dashboardTab()}><ChevronLeft size={16} aria-hidden="true" /> Tổng quan</Link>
          : <div className="operations-actions pm-dashboard-header-actions">
            <Link className="rg-btn" to={officeCalendarPath('sup', params.toString())}>
              <CalendarDays size={16} aria-hidden="true" /> Lịch công việc
            </Link>
            <Link className="rg-btn rg-btn-primary" to="/sup/cases">
              <Inbox size={16} aria-hidden="true" /> Điều phối phản ánh
            </Link>
          </div>)}
      </header>

      {!session || scopeDenied ? <ErrorState message="Phiên hiện tại không có quyền đọc dữ liệu này."
        onRetry={session ? retry : undefined} /> : showPriorities ? priorityPanel : <>
        {projectId && <section className="operations-panel" aria-label="Chỉ số giám sát" aria-busy={summary.isPending}>
          <DashboardTopMetrics key={scopeKey} {...{ counts, projectId, session }} />
          {summary.isPending && <p className="operations-message" role="status">Đang tải chỉ số…</p>}
          {summary.isError && <ErrorState className="operations-message" title="Không tải được chỉ số"
            message={operationError(summary.error)} onRetry={() => void summary.refetch()} />}
        </section>}

        <div className="operations-layout">
          {projectId ? priorityPanel : projectPanel}
          {projectId ? <div className="operations-stack">
            {mapPanel}
            <section className="operations-panel pm-progress" aria-labelledby="sup-progress-title">
              <header className="operations-panel-head">
                <h2 id="sup-progress-title">Tiến độ công việc</h2>
                <Link className="pm-dashboard-link" to={scoped('reports')}>Xem chỉ số <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </header>
              <DashboardTopMetrics key={scopeKey} {...{ counts, projectId, session }} progress />
            </section>
          </div> : mapPanel}
        </div>
      </>}
    </div>
  </div>
}
