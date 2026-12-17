import { lazy, Suspense, useEffect, useRef } from 'react'
import { ArrowUpRight, CalendarDays, ChevronRight, CircleAlert, Clock3, ListTodo, MapPin, Package, PlaneTakeoff, Waypoints } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { projectNavigationPath } from '../../../components/layout/officeProjectScope'
import { OperationsCounters } from './OperationsCounters'
import { OperationsCalendar } from './OperationsCalendar'
import { WorkRows } from './OperationsWorkRows'
import { matchesPriority, officePath, officeTimeZone, sourceNames, type OfficeRole } from './operationsDashboardModel'
import { operationError, useOperationsDashboardState } from './useOperationsDashboardState'
import './operationsDashboard.css'

const PortfolioMap = lazy(() => import('./OperationsPortfolioMap'))

const DashboardDeadlineTools = lazy(() =>
  import('./DashboardDeadlineTools').then(module => ({ default: module.DashboardDeadlineTools })),
)

const snapshot = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: officeTimeZone })
const number = new Intl.NumberFormat('vi-VN')
const count = (value?: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? number.format(value) : '—'

const metricDefinitions = [
  { label: 'Tuyến', field: 'routes', icon: Waypoints },
  { label: 'Nhiệm vụ đang mở', field: 'openCrewTasks', icon: ListTodo },
  { label: 'Lỗi đang mở', field: 'openDefects', icon: CircleAlert },
  { label: 'Gói đang mở', field: 'openPackages', icon: Package },
] as const

export function OperationsDashboard({ role }: { role: OfficeRole }) {
  const state = useOperationsDashboardState(role)
  const { summary, schedule, priorities, priorityItems, session, projectId, updateFilters, retryPage, priorityFilter } = state
  const [params] = useSearchParams()
  const showClocks = role === 'pm' && !!projectId && !!session && params.has('clocks')
  const closeClocks = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (showClocks) closeClocks.current?.focus()
  }, [showClocks])
  const data = state.scopeDenied ? undefined : summary.data
  const projects = data?.projects?.filter(project => !!project?.projectId) ?? []
  const activeProject = projects.find(project => project.projectId?.toLowerCase() === projectId?.toLowerCase())
  const projectNames = new Map(projects.map(project => [
    project.projectId!.toLowerCase(), project.name || project.projectCode || project.projectId!,
  ]))
  const scopedLink = (section: string) => projectNavigationPath('/' + role + '/' + section, projectId ?? '')
  const metricLinks = [scopedLink('alignment'), scopedLink('field-tasks'), undefined, scopedLink('proposals')]
  const prioritySources = role === 'pm'
    ? ['CREW_TASK', 'CREW_RESULT', 'DEADLINE_CLOCK', 'REPAIR_PACKAGE']
    : ['DEADLINE_CLOCK', 'REPAIR_PACKAGE']
  const filter = ['all', 'overdue', ...prioritySources].includes(priorityFilter) ? priorityFilter : 'all'
  const visiblePriorityItems = priorityItems.filter(item => matchesPriority(item, filter))

  const scopeLink = (id?: string) => {
    const next = new URLSearchParams(params)
    next.delete('projectId')
    next.delete('clocks')
    next.delete('priority')
    next.delete('workQueue')
    next.delete('queueProject')
    if (id) next.set('projectId', id)
    return officePath(role, 'dashboard', next)
  }
  const openClock = (project: string, clockId: string) => {
    updateFilters({ projectId: project, clocks: clockId })
  }
  const readOperations = () => {
    void summary.refetch()
    retryPage('schedule')
    retryPage('priorities')
  }

  return <div className="operations-dashboard" data-operations-role={role}>
    <header className="operations-heading">
      <div>
        <h1>{role === 'pm' ? 'Tổng quan điều hành' : 'Tổng quan giám sát'}</h1>
        <div className="operations-context">
          <span><MapPin size={14} aria-hidden="true" />{activeProject?.name || activeProject?.projectCode || (projectId ? 'Dự án đang chọn' : 'Phạm vi dự án được cấp quyền')}</span>
          {data?.asOf && Number.isFinite(Date.parse(data.asOf)) &&
            <span><Clock3 size={14} aria-hidden="true" /> Cập nhật lúc {snapshot.format(new Date(data.asOf))}</span>}
        </div>
      </div>
      <div className="operations-actions">
        <a className="rg-btn" href="#work-calendar"><CalendarDays size={16} aria-hidden="true" /> Lịch công việc</a>
        {role === 'pm' && <Link className="rg-btn rg-btn-primary"
          to={'/pm/surveys/create' + (projectId ? '?' + new URLSearchParams({ project: projectId }) : '')}>
          <PlaneTakeoff size={16} aria-hidden="true" /> Lập kế hoạch bay
        </Link>}
        {projectId && <Link className="rg-btn" to={scopeLink()}>Tất cả dự án</Link>}
      </div>
    </header>

    {!session || state.scopeDenied ? <ErrorState message="Phiên hiện tại không có quyền đọc dữ liệu này."
      onRetry={session ? readOperations : undefined} /> : <>
      <section className="operations-panel" aria-label="Chỉ số điều hành" aria-busy={summary.isPending}>
        <div className="operations-metrics">
          {metricDefinitions.map(({ label, field, icon: Icon }, index) => {
            const contents = <>
              <span className="operations-metric-icon"><Icon size={16} aria-hidden="true" /></span>
              <strong>{count(data?.totals?.[field])}</strong>
              <span>{label}</span>
            </>
            const href = metricLinks[index]
            return href ? <Link key={field} to={href}>{contents}<ArrowUpRight size={14} aria-hidden="true" className="operations-external" /></Link>
              : <div key={field}>{contents}</div>
          })}
        </div>
        {summary.isPending && <p className="operations-message" role="status">Đang tải chỉ số…</p>}
        {summary.isError && <ErrorState className="operations-message" title="Không tải được chỉ số"
          message={operationError(summary.error)} onRetry={() => void summary.refetch()} />}
      </section>

      <OperationsCounters key={JSON.stringify([session, state.projectIds])} role={role} data={data} session={session}
        projectId={projectId} projects={projects} onRefresh={summary.refetch} />
      {showClocks && projectId && session && <section aria-label="Quản lý thời hạn">
        <button ref={closeClocks} type="button" className="rg-btn mb-2"
          onClick={() => updateFilters({ clocks: undefined })}>Đóng quản lý thời hạn</button>
        <Suspense fallback={<p role="status">Đang mở quản lý thời hạn…</p>}>
          <DashboardDeadlineTools projectId={projectId} clockId={params.get('clocks')} session={session} onChanged={readOperations} />
        </Suspense>
      </section>}

      <div className="operations-layout">
        <div className="operations-stack">
          <section className="operations-panel" aria-labelledby="operations-priorities">
            <header className="operations-panel-head">
              <h2 id="operations-priorities">Việc cần xử lý</h2>
              <select className="operations-filter" aria-label="Lọc việc ưu tiên đã tải" value={filter}
                onChange={event => updateFilters({ priority: event.target.value === 'all' ? undefined : event.target.value })}>
                <option value="all">Tất cả việc đã tải</option>
                <option value="overdue">Quá hạn</option>
                {prioritySources.map(source => <option key={source} value={source}>{sourceNames[source]}</option>)}
              </select>
            </header>
            {priorities.isPending && <p className="operations-message" role="status">Đang đọc việc ưu tiên…</p>}
            {priorities.isError && <ErrorState className="operations-message" title="Không tải được việc ưu tiên"
              message={operationError(priorities.error)} onRetry={() => retryPage('priorities')} />}
            {visiblePriorityItems.length > 0 && <WorkRows items={visiblePriorityItems} role={role} projectNames={projectNames} onClock={openClock} />}
            {priorities.isSuccess && !visiblePriorityItems.length &&
              <EmptyState embedded title={priorityItems.length || priorities.hasNextPage ? 'Không có việc khớp trong phần đã tải' : 'Chưa có việc cần xử lý'} />}
            {priorities.hasNextPage && !priorities.isError && <div className="operations-message">
              <button type="button" className="rg-btn" disabled={priorities.isFetching} onClick={() => void priorities.fetchNextPage()}>
                {priorities.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm việc ưu tiên'}
              </button>
            </div>}
          </section>

          {!projectId && data && <section className="operations-panel" aria-labelledby="operations-projects">
            <header className="operations-panel-head">
              <h2 id="operations-projects">Dự án trong phạm vi</h2>
              <Link className="rg-btn" to={'/' + role + '/projects'}>Danh mục dự án</Link>
            </header>
            {projects.length > 0 ? <>
              <div className="operations-column-label operations-project-columns" aria-hidden="true">
                <span>STT</span><span>Dự án</span><span>Lỗi đang mở</span>
              </div>
              <ol className="operations-rows">
                {projects.map((project, index) => <li key={project.projectId}>
                  <Link className="operations-row" to={scopeLink(project.projectId)}>
                    <span className="operations-row-number">{index + 1}</span>
                    <span className="operations-row-copy"><strong>{project.name || project.projectCode || project.projectId}</strong>
                      {project.name && project.projectCode && <small className="font-mono">{project.projectCode}</small>}
                    </span>
                    <span className="operations-row-state">{count(project.openDefects)} lỗi đang mở</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </li>)}
              </ol>
            </> : <EmptyState embedded title={data.totals?.projects === 0 ? 'Chưa có dự án trong phạm vi' : 'Chưa có chi tiết dự án'} />}
          </section>}
        </div>

        <div className="operations-stack">
          {role === 'sup' && projects.some(project => project.mapRoutes != null || project.warranties != null) &&
            <Suspense fallback={<p className="operations-message" role="status">Đang mở bản đồ…</p>}>
              <PortfolioMap key={JSON.stringify([session, state.projectIds])} role={role} projects={projects} session={session}
                onRefresh={() => void summary.refetch()} />
            </Suspense>}
          <OperationsCalendar state={state} role={role} projectNames={projectNames} onClock={openClock} />
          <nav className="operations-actions" aria-label="Đi tới công việc">
            {projectId && role === 'pm' && !showClocks && <button type="button" className="rg-btn"
              onClick={() => updateFilters({ clocks: 'all' })}>Quản lý thời hạn</button>}
            {role === 'pm' && <Link className="rg-btn" to={scopedLink('ai-inbox')}>Hộp thư tiếp nhận</Link>}
            {role === 'pm' && <Link className="rg-btn" to={scopedLink('proposals')}>Gói sửa chữa</Link>}
            {role === 'sup' && <>
              <Link className="rg-btn" to={scopedLink('proposals')}>Duyệt bản trình</Link>
              <Link className="rg-btn" to={scopedLink('acceptance')}>Nghiệm thu</Link>
              <Link className="rg-btn" to={scopedLink('cases')}>Điều phối phản ánh</Link>
            </>}
          </nav>
        </div>
      </div>
    </>}
  </div>
}
