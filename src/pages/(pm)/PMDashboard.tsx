import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, CircleAlert, Clock3, Layers, ListTodo, MapPin, Package, Plus, Users, Video, Waypoints } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { projectCatalogOptions } from '../../api/services/projectCatalog'
import type { OperationsProjectTotals } from '../../api/pm12'
import { projectNavigationPath } from '../../components/layout/officeProjectScope'
import { EmptyState, ErrorState } from '../../components/ui/StateBlocks'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../../components/arc/dialog/dialog'
import { OperationsCounters } from './dashboard/OperationsCounters'
import { WorkRows } from './dashboard/OperationsWorkRows'
import { matchesPriority, officePath, officeTimeZone, sourceNames } from './dashboard/operationsDashboardModel'
import { operationError, useOperationsDashboardState } from './dashboard/useOperationsDashboardState'
import './dashboard/operationsDashboard.css'
import './dashboard/pmDashboard.css'

const Calendar = lazy(() => import('./dashboard/OperationsCalendar').then(module => ({ default: module.OperationsCalendar })))
const DeadlineTools = lazy(() => import('./dashboard/DashboardDeadlineTools').then(module => ({ default: module.DashboardDeadlineTools })))
const ProjectMap = lazy(() => import('./dashboard/PmDashboardMap'))
const PortfolioMap = lazy(() => import('./dashboard/OperationsPortfolioMap'))
const Progress = lazy(() => import('./dashboard/PmDashboardProgress'))

const number = new Intl.NumberFormat('vi-VN')
const snapshot = new Intl.DateTimeFormat('vi-VN', {
  timeZone: officeTimeZone, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit',
})
const count = (value?: number) => typeof value === 'number' && Number.isFinite(value) ? number.format(value) : '—'

const metrics = [
  { label: 'Tuyến', field: 'routes', icon: Waypoints, section: 'alignment' },
  { label: 'Nhiệm vụ đang mở', field: 'openCrewTasks', icon: ListTodo, section: 'field-tasks' },
  { label: 'Lỗi đang mở', field: 'openDefects', icon: CircleAlert, section: 'defects' },
  { label: 'Gói đang mở', field: 'openPackages', icon: Package, section: 'proposals' },
] as const
const prioritySources = ['CREW_TASK', 'CREW_RESULT', 'DEADLINE_CLOCK', 'REPAIR_PACKAGE']
const previewLength = 6

export function PMDashboard() {
  const [params] = useSearchParams()
  const { hash, search } = useLocation()
  const [calendarOpened, setCalendarOpened] = useState(false)
  const calendarRequested = hash === '#work-calendar'
  const showCalendar = calendarOpened || calendarRequested || params.has('day') || params.has('period')
  const state = useOperationsDashboardState('pm', showCalendar)
  const { session, projectId, scopeDenied, summary, priorities, priorityItems, priorityFilter, retryPage, updateFilters } = state
  const data = scopeDenied ? undefined : summary.data
  // Summary can fail for an entire portfolio while the authorized catalog remains available.
  const catalog = useQuery({
    ...projectCatalogOptions(session?.[0] ?? -1, session?.[1], session?.[2]),
    enabled: !!session && !scopeDenied && summary.isError,
  })
  const projects: OperationsProjectTotals[] = data?.projects?.filter(project => !!project?.projectId) ??
    (session && summary.isError && !scopeDenied && !catalog.isError
      ? catalog.data?.items.filter(row => !state.projectIds.length ||
        state.projectIds.some(id => id.toLowerCase() === row.projectId.toLowerCase())) ?? []
      : [])
  const [projectSearch, setProjectSearch] = useState('')
  const keyword = projectSearch.trim().toLocaleLowerCase('vi')
  const visibleProjects = projects.filter(row =>
    [row.name, row.projectCode].some(value => value?.toLocaleLowerCase('vi').includes(keyword)) || !keyword)
  const activeProject = projects.find(project => project.projectId?.toLowerCase() === projectId?.toLowerCase())
  const projectNames = new Map(projects.map(project => [
    project.projectId!.toLowerCase(), project.name || project.projectCode || project.projectId!,
  ]))
  const filter = ['all', 'overdue', ...prioritySources].includes(priorityFilter) ? priorityFilter : 'all'
  const [expandedQueue, setExpandedQueue] = useState<string>()
  const queueKey = JSON.stringify([session, projectId, params.getAll('projectId'), filter])
  const queueExpanded = expandedQueue === queueKey
  const queue = priorityItems.filter(item => matchesPriority(item, filter))
    .sort((first, second) => Number(second.overdue === true) - Number(first.overdue === true))
  const visibleQueue = queueExpanded ? queue : queue.slice(0, previewLength)
  const showClocks = !!projectId && !!session && params.has('clocks')
  const closeClocks = useRef<HTMLButtonElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)
  const [quickProjectId, setQuickProjectId] = useState('')
  const hasMapSummary = projects.some(project => project.mapRoutes != null || project.warranties != null)
  const quickProject = projectId ?? projects.find(project => project.projectId === quickProjectId)?.projectId
  useEffect(() => {
    if (showClocks) closeClocks.current?.focus()
  }, [showClocks])
  useEffect(() => {
    if (calendarRequested && session && !scopeDenied) {
      setCalendarOpened(true)
      calendarRef.current?.focus({ preventScroll: true })
      calendarRef.current?.scrollIntoView({ block: 'start' })
    }
  }, [calendarRequested, session, scopeDenied])

  const scopedLink = (section: string, id = projectId) => projectNavigationPath('/pm/' + section, id ?? '')
  const scopeLink = (id?: string) => {
    const next = new URLSearchParams(params)
    next.delete('projectId')
    next.delete('clocks')
    next.delete('workQueue')
    next.delete('queueProject')
    if (id) next.set('projectId', id)
    return officePath('pm', 'dashboard', next)
  }
  const openClock = (project: string, clockId: string) => updateFilters({ projectId: project, clocks: clockId })
  const readOperations = () => {
    void summary.refetch()
    if (showCalendar) retryPage('schedule')
    retryPage('priorities')
  }

  const priorityPanel = <section className="operations-panel pm-priorities" aria-labelledby="pm-priorities-title" aria-busy={priorities.isPending}>
    <header className="operations-panel-head">
      <div className="pm-dashboard-line">
        <h2 id="pm-priorities-title">Việc cần xử lý</h2>
        {priorities.isSuccess && <span className="pm-priority-count">{count(queue.length)}{filter === 'all' && priorities.hasNextPage && '+'}
          <span className="sr-only"> việc trong phần đã tải</span></span>}
      </div>
      <Link className="pm-dashboard-link" to={scopedLink('notifications')}>Xem tất cả <ArrowRight size={16} aria-hidden="true" /></Link>
    </header>
    {priorities.isPending && <p className="operations-message" role="status">Đang đọc việc ưu tiên…</p>}
    {priorities.isError && <ErrorState className="operations-message" title="Không tải được việc ưu tiên"
      message={operationError(priorities.error)} onRetry={() => retryPage('priorities')} />}
    {visibleQueue.length > 0 && <WorkRows items={visibleQueue} role="pm" projectNames={projectNames} onClock={openClock} />}
    {priorities.isSuccess && !visibleQueue.length && <EmptyState embedded
      title={priorityItems.length || priorities.hasNextPage ? 'Không có việc khớp trong phần đã tải' : 'Chưa có việc cần xử lý'} />}
    <div className="pm-priority-tools">
      <select className="operations-filter" aria-label="Lọc việc ưu tiên đã tải" value={filter}
        onChange={event => updateFilters({ priority: event.target.value === 'all' ? undefined : event.target.value })}>
        <option value="all">Tất cả việc đã tải</option>
        <option value="overdue">Quá hạn</option>
        {prioritySources.map(source => <option key={source} value={source}>{sourceNames[source]}</option>)}
      </select>
      {!queueExpanded && queue.length > previewLength
        ? <button type="button" className="rg-btn" onClick={() => setExpandedQueue(queueKey)}>Hiện các việc đã tải</button>
        : priorities.hasNextPage && !priorities.isError && <button type="button" className="rg-btn" disabled={priorities.isFetching}
          onClick={() => { setExpandedQueue(queueKey); void priorities.fetchNextPage() }}>
          {priorities.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm việc ưu tiên'}
        </button>}
    </div>
  </section>

  const projectPanel = <section className="operations-panel pm-projects" aria-labelledby="pm-projects-title" aria-busy={summary.isPending}>
    <header className="operations-panel-head">
      <h2 id="pm-projects-title">Dự án trong phạm vi</h2>
      <Link className="pm-dashboard-link" to="/pm/projects">Danh mục dự án <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </header>
    {summary.isPending && <p className="operations-message" role="status">Đang tải dự án…</p>}
    {summary.isError && <ErrorState className="operations-message" title={projects.length ? "Chưa tải được số liệu tổng quan" : "Không tải được dự án"}
      message={operationError(summary.error)} onRetry={() => void summary.refetch()} />}
    {projects.length > 0 && <>
      <input type="search" className="operations-filter pm-project-search" aria-label="Tìm theo tên hoặc mã dự án"
        placeholder="Tìm theo tên hoặc mã dự án" value={projectSearch} onChange={event => setProjectSearch(event.target.value)} />
      {!visibleProjects.length && <p className="operations-message" role="status">Không có dự án phù hợp.</p>}
      <div className="pm-project-columns operations-column-label" aria-hidden="true">
        <span>STT</span><span>Dự án / Bảo hành</span><span>Lỗi đang mở</span>
      </div>
      <ol className="operations-rows">
        {visibleProjects.map((project, index) => <li key={project.projectId}>
          <Link className="pm-project-columns pm-project-row" to={scopeLink(project.projectId)}>
            <span className="operations-row-number">{index + 1}</span>
            <span className="pm-dashboard-line">
              <b>{project.name || project.projectCode || project.projectId}</b>
              {project.name && project.projectCode && <small className="font-mono">{project.projectCode}</small>}
              {project.warranties?.filter(w => w.scope === 'PROJECT' && w.warrantyEndDate).map(w =>
                <small className="pm-warranty" key={w.warrantyId}>Bảo hành đến {w.warrantyEndDate.slice(0, 10).split('-').reverse().join('/')}</small>)}
            </span>
            <strong>{count(project.openDefects)}<span className="sr-only"> lỗi đang mở</span></strong>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </li>)}
      </ol>
    </>}
    {summary.isSuccess && !projects.length && <EmptyState embedded
      title={data?.totals?.projects === 0 ? 'Chưa có dự án trong phạm vi' : 'Chưa có chi tiết dự án'} />}
  </section>

  return <div className="pm-dashboard-workspace">
    <div className="operations-dashboard pm-dashboard" data-portfolio={!projectId}>
      <header className="operations-heading">
        <div>
          <h1>Tổng quan điều hành</h1>
          <div className="operations-context">
            {projectId
              ? <span><MapPin size={14} aria-hidden="true" />{activeProject?.name || activeProject?.projectCode || 'Dự án đang chọn'}</span>
              : <span><Layers size={14} aria-hidden="true" />Chọn dự án để xem tiến độ và việc cần xử lý.</span>}
            {projectId && data?.asOf && Number.isFinite(Date.parse(data.asOf)) &&
              <span><Clock3 size={14} aria-hidden="true" /> Cập nhật lúc {snapshot.format(new Date(data.asOf))}</span>}
          </div>
        </div>
        {session && !scopeDenied && <div className="operations-actions pm-dashboard-header-actions">
          <Link to={{ search, hash: '#work-calendar' }} className="rg-btn" onClick={() => {
            setCalendarOpened(true)
            calendarRef.current?.focus({ preventScroll: true })
            calendarRef.current?.scrollIntoView({ block: 'start' })
          }}><CalendarDays size={16} aria-hidden="true" /> Lịch công việc</Link>
          <Dialog onOpenChange={open => { if (!open) setQuickProjectId('') }}>
            <DialogTrigger asChild>
              <button type="button" className="rg-btn rg-btn-primary"><Plus size={16} aria-hidden="true" /> Tạo công việc</button>
            </DialogTrigger>
            <DialogContent title="Tạo công việc" description="Chọn công việc cho dự án.">
              <div className="pm-quick-actions">
                {!projectId && <label>Dự án
                  <select className="operations-filter" value={quickProject ?? ''} onChange={event => setQuickProjectId(event.target.value)}>
                    <option value="">Chọn dự án</option>
                    {projects.map(project => <option key={project.projectId} value={project.projectId}>
                      {project.name || project.projectCode || project.projectId}
                    </option>)}
                  </select>
                </label>}
                {!projectId && !projects.length && <p role="status">
                  {summary.isPending ? 'Đang tải dự án…' : summary.isError ? 'Không tải được dự án.' : 'Chưa có dự án trong phạm vi.'}
                </p>}
                {quickProject && <>
                  <DialogClose asChild>
                    <Link className="rg-btn" to={scopedLink('field-tasks?view=create', quickProject)}>
                      <Users size={16} aria-hidden="true" /> Giao việc hiện trường <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </DialogClose>
                  <DialogClose asChild>
                    <Link className="rg-btn" to={'/pm/surveys/create?' + new URLSearchParams({ mode: 'b6', projectId: quickProject })}>
                      <Video size={16} aria-hidden="true" /> Lập kế hoạch bay <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </DialogClose>
                  <DialogClose asChild>
                    <Link className="rg-btn" to={scopedLink('proposals', quickProject)}>
                      <Package size={16} aria-hidden="true" /> Gói sửa chữa <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </DialogClose>
                </>}
              </div>
            </DialogContent>
          </Dialog>
        </div>}
      </header>

      {!session || scopeDenied ? <ErrorState message="Phiên hiện tại không có quyền đọc dữ liệu này."
        onRetry={session ? readOperations : undefined} /> : <>
        {projectId && !data?.totals?.pm && <section className="operations-panel" aria-label="Chỉ số dự án" aria-busy={summary.isPending}>
          <nav className="operations-metrics" aria-label="Chỉ số điều hành">
            {metrics.map(({ label, field, icon: Icon, section }) => <Link key={field}
              to={scopedLink(section)}>
              <span className="operations-metric-icon"><Icon size={16} aria-hidden="true" /></span>
              <strong>{count(data?.totals?.[field])}</strong>
              <span>{label}</span>
              <ArrowUpRight size={15} aria-hidden="true" className="operations-external" />
            </Link>)}
          </nav>
          {summary.isPending && <p className="operations-message" role="status">Đang tải chỉ số…</p>}
          {summary.isError && <ErrorState className="operations-message" title="Không tải được chỉ số"
            message={operationError(summary.error)} onRetry={() => void summary.refetch()} />}
        </section>}

        {(projectId || params.has('workQueue')) && <OperationsCounters key={JSON.stringify([session, state.projectIds])} role="pm" data={data} session={session}
          projectId={projectId} projects={projects} onRefresh={summary.refetch} />}
        {showClocks && projectId && <section aria-label="Quản lý thời hạn">
          <button ref={closeClocks} type="button" className="rg-btn mb-2"
            onClick={() => updateFilters({ clocks: undefined })}>Đóng quản lý thời hạn</button>
          <Suspense fallback={<p role="status">Đang mở quản lý thời hạn…</p>}>
            <DeadlineTools projectId={projectId} clockId={params.get('clocks')} session={session} onChanged={readOperations} />
          </Suspense>
        </section>}

        <div className="operations-layout pm-dashboard-layout">
          {projectId ? priorityPanel : projectPanel}
          <div className="operations-stack">
            {hasMapSummary ? <Suspense fallback={<p className="operations-message" role="status">Đang mở bản đồ…</p>}>
              <PortfolioMap key={JSON.stringify([session, state.projectIds])} role="pm" projects={projects} session={session}
                onRefresh={() => void summary.refetch()} />
            </Suspense> : <section className="operations-panel pm-dashboard-map" aria-labelledby="pm-map-title">
              <header className="operations-panel-head">
                <h2 id="pm-map-title">Bản đồ dự án</h2>
                {projectId && <Link className="pm-dashboard-link" to={scopedLink('map', projectId)}>
                  Bản đồ tuyến <ArrowUpRight size={16} aria-hidden="true" />
                </Link>}
              </header>
              {projectId && activeProject ? <Suspense fallback={<p className="pm-map-placeholder" role="status">Đang mở bản đồ…</p>}>
                <ProjectMap key={JSON.stringify([...session, projectId])} projectId={projectId} session={session} />
              </Suspense> : <p className="pm-map-placeholder" role="status">
                {summary.isPending ? 'Đang tải phạm vi bản đồ…' : summary.isError ? 'Không đọc được phạm vi bản đồ.' : 'Chưa có dự án để hiển thị trên bản đồ.'}
              </p>}
            </section>}
            {projectId && data?.totals?.pm && <Suspense fallback={<p className="operations-message" role="status">Đang mở tiến độ…</p>}>
              <Progress key={JSON.stringify([session, state.projectIds])} projectId={projectId} projectIds={state.projectIds}
                session={session} progress={data.totals.pm} />
            </Suspense>}
          </div>
        </div>

        {!projectId && summary.isError && priorityPanel}
        <nav className="operations-actions" aria-label="Đi tới công việc">
          {projectId && <Link className="rg-btn" to={scopeLink()}>Tất cả dự án</Link>}
          {projectId && !showClocks && <button type="button" className="rg-btn"
            onClick={() => updateFilters({ clocks: 'all' })}>Quản lý thời hạn</button>}
          <Link className="rg-btn" to={scopedLink('ai-inbox')}>Hộp thư tiếp nhận</Link>
          <Link className="rg-btn" to={scopedLink('fast-track?view=results')}>Kết quả hiện trường</Link>
          <Link className="rg-btn" to={scopedLink('proposals')}>Gói sửa chữa</Link>
        </nav>
        {showCalendar && <div ref={calendarRef} className="pm-calendar-target" tabIndex={-1} aria-label="Lịch công việc">
          <Suspense fallback={<p role="status">Đang mở lịch công việc…</p>}>
            <Calendar state={state} role="pm" projectNames={projectNames} onClock={openClock} />
          </Suspense>
        </div>}
      </>}
    </div>
  </div>
}

export default PMDashboard
