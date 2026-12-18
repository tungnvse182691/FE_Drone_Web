import { ChevronRight } from 'lucide-react'
import { officeDateTime } from '../../../features/reporting-v2/presentation'
import { ProjectReportProgress } from '../../../features/reporting-v2/ProjectReportProgress'
import { useState, lazy, Suspense, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { readPm12, type Pm12Input } from '../../../api/pm12'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { projectService } from '../../../api/services/projectService'
import { hasProjectDossierAccess } from '../../../features/reporting-v2/dossierAccess'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { metricLabels, projectReportingService, type Metric, type ReportingFilters, type ReportingGeometry } from '../../../api/services/projectReportingService'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import { Empty, Feedback, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { collectReportItems } from '../audit-trail/reportingPages'
import { DossierMenuPanel } from './DossierMenuPanel'
import { ReportOverview } from './ReportOverview'
import { ReportItemSort, type ReportItemOrder } from './ReportingMetricsPanel'
import { readReportScope, ReportNavigation, reportScopeError, ReportScopeFilter, reportScopeSearch, writeReportScope } from './ReportScope'
import { StatisticsMenuPanel } from './StatisticsMenuPanel'
import { availabilityLabel, availabilityTone, explainReasons, label, matchedDefectsLabel, sourceTypeLabel } from './reportMenuLabels'
import './officeReporting.css'

const ReportingGeometryMap = lazy(() => import('./ReportingGeometryMap').then(module => ({ default: module.ReportingGeometryMap })))
type MetricCode = Pm12Input<'ReadProjectsReportsItems'>['metric']

function MetricAvailability({ value }: { value: Pick<Metric, 'availability' | 'reasonCodes'> }) {
  return <span className="flex flex-wrap items-center gap-2">
    <Pill tone={availabilityTone(value.availability)}>{availabilityLabel(value.availability)}</Pill>
    {!!value.reasonCodes.length && <span className="text-xs text-[var(--muted)]">{explainReasons(value.reasonCodes)}</span>}
  </span>
}

function MetricItems({ projectId, epoch, metric, title, scope, geometry, search, onSearch, sort, onSort, auditPath }: {
  projectId: string; epoch: number; metric: MetricCode; title: string; scope: ReportingFilters; geometry?: ReportingGeometry
  search: string; onSearch: (search: string) => void; auditPath: string
  sort: ReportItemOrder; onSort: (sort: ReportItemOrder) => void
}) {
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(search)
  const [cursors, setCursors] = useState<{ cursor: string; offset: number }[]>([])
  const activePage = cursors.at(-1)
  const cursor = activePage?.cursor
  const offset = activePage?.offset ?? 0
  const query = useQuery({
    queryKey: ['office-report-items', epoch, projectId, metric, scope, search, sort, cursor],
    queryFn: async ({ signal }) => {
      const page = await readPm12('ReadProjectsReportsItems', {
        projectId, metric, ...scope, search, sort: sort || undefined, cursor, pageSize: 25,
      }, signal)
      if (!page.readAt || !Number.isFinite(Date.parse(page.readAt))) throw new Error('Danh sách thiếu mốc đọc.')
      return { ...collectReportItems({ pages: [page], pageParams: [cursor] }, metric), readAt: page.readAt, next: page.nextCursor }
    },
    retry: false,
    gcTime: 0,
  })
  const data = query.isSuccess ? query.data : undefined
  const next = data?.next
  const repeated = !!next && cursors.some(page => page.cursor === next)
  const aggregateTypes = ['SurveyRequest', 'SurveyDataVersion', 'DatasetAssessment', 'BaselineSelection']
  const segmentName = (id?: string | null) => geometry?.segments.find(row => row.id === id)?.name

  return <section className="office-reporting-panel">
    <header className="office-reporting-section-head"><h2>{title}</h2>{data && <MetricAvailability value={data.availability} />}</header>
    <form className="office-report-inline-filters sup-reports-form" onSubmit={(event: FormEvent) => { event.preventDefault(); onSearch(draft.trim()) }}>
      <label>Tìm trong danh sách<input type="search" className="ux-field" value={draft} maxLength={255} onChange={event => setDraft(event.target.value)} /></label>
      <PanelButton type="submit">Lọc kết quả</PanelButton>
      <ReportItemSort value={sort} onChange={value => { onSort(value); setCursors([]) }} />
    </form>
    {query.isLoading && <div className="p-4"><Loading>Đang tải dòng chi tiết…</Loading></div>}
    {query.error && <div className="p-4"><Feedback error={aiApiErrorText(query.error, 'Không đọc được dòng chi tiết')} /></div>}
    {data && <div className="space-y-3 px-4 pb-4">
      <p className="text-xs text-[var(--muted)]">Mốc đọc {officeDateTime(data.readAt)} (UTC+7)</p>
      {!data.items.length && <Empty>{search
        ? 'Không có hồ sơ khớp với nội dung tìm kiếm.'
        : cursor || next ? 'Trang này chưa có hồ sơ.' : 'Chưa có hồ sơ trong phạm vi đã chọn.'}</Empty>}
      {!!data.items.length && <div className="rg-table-wrap sup-reports-table">
        <table className="rg-table" aria-label={title}>
          <thead><tr>
            <th scope="col">STT</th><th scope="col">Hồ sơ</th><th scope="col">Thời điểm nguồn</th>
            <th scope="col">Trạng thái</th><th scope="col"><span className="sr-only">Chi tiết</span></th>
          </tr></thead>
          <tbody>{data.items.map((row, index) => {
            const source = reportScopeSearch(params, projectId)
            source.set('aggregateType', row.type)
            source.set('aggregateId', row.id)
            const details = [
              ['Mã hồ sơ', row.displayCode], ['Loại nguồn', sourceTypeLabel(row.type)],
              ['Thời điểm nguồn (UTC+7)', row.sourceTime && officeDateTime(row.sourceTime)],
              ['Trạng thái', row.status && label(row.status)],
              ['Đoạn tuyến', segmentName(row.segmentId)], ['Phiên bản', row.version],
              ['Dải', row.band && label(row.band)],
            ].filter(([, value]) => value)
            return <tr key={row.id} className="office-remaining-columns">
              <td>{offset + index + 1}</td>
              <th scope="row"><strong>{row.displayCode || sourceTypeLabel(row.type)}</strong>
                {row.displayCode && <small>{sourceTypeLabel(row.type)}</small>}
              </th>
              <td>{row.sourceTime ? <time dateTime={row.sourceTime}>{officeDateTime(row.sourceTime)}</time> : '—'}</td>
              <td>{row.status ? <Pill>{label(row.status)}</Pill> : '—'}</td>
              <td><Dialog>
                <DialogTrigger asChild><button className="btn" type="button"
                  aria-label={'Mở hồ sơ ' + (row.displayCode || sourceTypeLabel(row.type))}><ChevronRight size={16} aria-hidden="true" /></button></DialogTrigger>
                <DialogContent title={sourceTypeLabel(row.type)}>
                  <dl className="sup-reports-detail">{details.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
                  {aggregateTypes.includes(row.type) && <Link className="btn mt-4" to={{ pathname: auditPath, search: source.toString() }}>Xem nhật ký nguồn</Link>}
                </DialogContent>
              </Dialog></td>
            </tr>
          })}</tbody>
        </table>
      </div>}
      {repeated && <Feedback error="Máy chủ trả lặp trang dữ liệu." />}
    </div>}
    {(cursor || next) && <div className="office-report-inline-filters">
      <PanelButton disabled={!cursor || query.isFetching} onClick={() => setCursors(values => values.slice(0, -1))}>Trang trước</PanelButton>
      <span>Trang {cursors.length + 1}</span>
      <PanelButton disabled={!next || repeated || query.isFetching} onClick={() => { if (next) setCursors(values => [...values, { cursor: next, offset: offset + (data?.items.length ?? 0) }]) }}>Trang sau</PanelButton>
    </div>}
  </section>
}

function ProjectReport({ projectId, isPM, epoch, geometry }: {
  projectId: string; isPM: boolean; epoch: number; geometry?: ReportingGeometry
}) {
  const [params, setParams] = useSearchParams()
  const [statisticsOpened, setStatisticsOpened] = useState(false)
  const [itemSort, setItemSort] = useState<ReportItemOrder>('')
  const scope = readReportScope(params)
  const summary = useQuery({
    queryKey: ['office-report-summary', epoch, projectId, scope],
    queryFn: ({ signal }) => projectReportingService.summary(projectId, scope, signal),
    enabled: !reportScopeError(scope), retry: false,
  })
  const metrics = summary.isSuccess ? summary.data.metrics.filter(row => row.code !== 'validationMetrics') : []
  const codes = [...new Set(metrics.filter(row => row.availability !== 'UNAVAILABLE' && Object.prototype.hasOwnProperty.call(metricLabels, row.code)).map(row => row.code))]
  const requested = params.get('metric') ?? ''
  const metric = codes.includes(requested) ? requested as MetricCode : undefined
  const itemSearch = params.get('q') ?? ''
  const metricTitle = (code: string) => code === 'matchedDistinctDefects' ? matchedDefectsLabel(!!scope.routeVersionId) : label(code)
  const selectMetric = (code: string) => setParams(current => {
    const next = new URLSearchParams(current)
    next.delete('q')
    if (code) next.set('metric', code)
    else next.delete('metric')
    return next
  })

  if (reportScopeError(scope)) return null
  if (summary.isLoading) return <Loading>Đang tải chỉ số…</Loading>
  if (!summary.isSuccess) return <div className="space-y-2">
    <Feedback error={aiApiErrorText(summary.error, 'Không tải được báo cáo')} />
    <PanelButton onClick={() => { void summary.refetch() }}>Tải lại</PanelButton>
  </div>

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]">
      <p>Mốc đọc {officeDateTime(summary.data.readAt)} (UTC+7)</p>
      <PanelButton disabled={summary.isFetching} onClick={() => { void summary.refetch() }}>Tải lại chỉ số</PanelButton>
    </div>
    {!!summary.data.warnings.length && <p role="status" className="text-sm text-[var(--muted)]">{explainReasons(summary.data.warnings)}</p>}
    {metric ? <>
      <Link className="btn" to={{ search: reportScopeSearch(params, projectId).toString() }}>Quay lại chỉ số</Link>
      <MetricItems key={JSON.stringify([metric, scope, itemSearch])} projectId={projectId} epoch={epoch} metric={metric}
        title={metricTitle(metric)} scope={scope} geometry={geometry} search={itemSearch} sort={itemSort} onSort={setItemSort}
        onSearch={search => setParams(current => {
          const next = new URLSearchParams(current)
          if (search) next.set('q', search)
          else next.delete('q')
          return next
        })}
        auditPath={(isPM ? '/pm' : '/sup') + '/audit-trail'} />
    </> : <>
      {requested && <Feedback error="Chỉ số được chọn chưa có dòng chi tiết trong phạm vi này." />}
      {metrics.length ? <>
        {isPM
          ? <ProjectReportProgress metrics={metrics} openItems={codes.includes('repairItemsByStatus') ? () => selectMetric('repairItemsByStatus') : undefined} />
          : <ReportOverview metrics={metrics} hasPeriod={!!scope.from} />}
        <section className="office-reporting-panel" aria-label="Chi tiết chỉ số">
          <header className="office-reporting-section-head"><h2>Chi tiết chỉ số</h2></header>
          <ul className="office-report-metric-list sup-reports-cards">
            {[...new Set(metrics.map(row => row.code))].map(code => {
              const rows = metrics.filter(row => row.code === code)
              return <li key={code} className="sup-reports-metric space-y-2">
                <h3 className="font-semibold">{metricTitle(code)}</h3>
                <ul className="space-y-2">{rows.map((row, index) => <li key={index} className="space-y-1">
                  {row.dimensions.status && <p className="text-sm">{
                    code === 'segmentRelatedDefects' || /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(row.dimensions.status)
                      ? geometry?.segments.find(segment => segment.id === row.dimensions.status)?.name || 'Chưa có tên phân đoạn'
                      : label(row.dimensions.status)
                  }</p>}
                  {row.availability !== 'UNAVAILABLE' && row.value != null && <p className="font-semibold tabular-nums">{row.value.toLocaleString('vi-VN')}</p>}
                  <MetricAvailability value={row} />
                </li>)}</ul>
                {codes.includes(code) && <PanelButton onClick={() => selectMetric(code)} aria-label={'Xem danh sách ' + metricTitle(code)}>Xem danh sách</PanelButton>}
              </li>
            })}
          </ul>
        </section>
      </> : <Empty>Chưa có chỉ số trong phạm vi này.</Empty>}
      {isPM && <details className="office-reporting-panel p-4" onToggle={event => { if (event.currentTarget.open) setStatisticsOpened(true) }}>
        <summary className="cursor-pointer font-semibold">Bản đồ và thống kê chi tiết</summary>
        {statisticsOpened && <div className="mt-3 space-y-4">
          <Suspense fallback={<Loading>Đang tải bản đồ báo cáo…</Loading>}>
            <ReportingGeometryMap projectName={projectId} geometry={geometry} filters={scope} loading={false} renderLayout={(map, table) => <div className="space-y-3">{map}{table}</div>} />
          </Suspense>
          <StatisticsMenuPanel projectId={projectId} epoch={epoch} isPM={isPM}
            spatial={{ routeVersionId: scope.routeVersionId, segmentSetId: scope.segmentSetId, segmentIds: scope.segmentIds }}
            segmentName={id => geometry?.segments.find(row => row.id === id)?.name || 'Chưa có tên phân đoạn'} />
        </div>}
      </details>}
    </>}
  </>
}

export function ReportingMenu() {
  const { pathname } = useLocation()
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const allowed = authenticated && (isPM || user?.role === RoleCode.SUPERVISOR)
  const [params, setParams] = useSearchParams()
  const standalone = pathname === '/sup/exports'
  const exportsPage = standalone || (isPM && params.get('reportTab') === 'export')
  const legacySupExport = !isPM && !standalone && (['export', 'exports'].includes(params.get('reportTab') ?? '') || params.get('tab') === 'exports')
  const selection = params.get('projectId') ?? ''
  const scope = readReportScope(params)
  const projects = useQuery({ ...projectCatalogQuery(epoch, user?.id, user?.role), enabled: allowed, retry: false })
  const rows = projects.isSuccess ? projects.data : []
  const project = rows.find(row => row.id.toLowerCase() === selection.toLowerCase())
  const projectId = project?.id ?? ''
  const geometry = useQuery({
    queryKey: ['office-report-geometry', epoch, user?.id, user?.role, projectId],
    queryFn: ({ signal }) => projectReportingService.geometry(projectId, signal),
    enabled: allowed && !!projectId, retry: false,
  })
  const membership = useQuery({
    queryKey: ['project-dossier-access', epoch, user?.id, user?.role, projectId],
    queryFn: async ({ signal }) => hasProjectDossierAccess(
      await projectService.fetchProjectMembers(projectId, false, signal), user?.id),
    enabled: allowed && exportsPage && !!projectId && !!user?.id,
    retry: false, gcTime: 0, staleTime: 0,
  })
  const title = exportsPage ? 'Xuất hồ sơ' : 'Chỉ số báo cáo'
  const setProject = (id: string) => setParams(current => {
    const next = reportScopeSearch(current, id)
    for (const key of ['routeVersionId', 'segmentSetId', 'segmentIds']) next.delete(key)
    if (isPM && exportsPage) next.set('reportTab', 'export')
    return next
  })

  if (!allowed) return <Feedback error="Bạn chưa có quyền đọc báo cáo dự án." />
  if (legacySupExport) return <Navigate replace to={{ pathname: '/sup/exports', search: reportScopeSearch(params, selection).toString() }} />

  return <div className={isPM ? "rg-records pm-reporting" : "rg-records sup-reports"}>
    <header className="office-reporting-page-head">
      <div><h1>{title}</h1>{project && <p>{project.name}</p>}</div>
      <label className="grid min-w-0 max-w-full gap-1 text-sm">Dự án
        <select className="ux-field max-w-full" value={projectId} onChange={event => setProject(event.target.value)} disabled={!rows.length}>
          <option value="">Chọn dự án</option>
          {rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </label>
    </header>
    {projects.isLoading && <Loading>Đang tải dự án…</Loading>}
    {projects.error && <Feedback error={aiApiErrorText(projects.error, 'Không đọc được dự án')} />}
    {projects.isSuccess && !project && <section className="office-reporting-panel p-4">
      {selection && selection.toLowerCase() !== 'all' && <Feedback error="Dự án được chọn nằm ngoài phạm vi tài khoản." />}
      <Empty>{rows.length ? 'Chọn dự án để mở ' + title.toLowerCase() + '.' : 'Chưa có dự án trong phạm vi tài khoản.'}</Empty>
    </section>}
    {project && <>
      <div className="sup-reports-tabs"><ReportNavigation projectId={projectId} isPM={isPM} /></div>
      <ReportScopeFilter scope={scope} geometry={geometry.isSuccess ? geometry.data : undefined}
        geometryError={geometry.error ? aiApiErrorText(geometry.error, 'Không tải được phạm vi tuyến') : undefined}
        title={exportsPage ? 'Kỳ và phạm vi xuất' : 'Kỳ và phạm vi tuyến'}
        onApply={next => setParams(current => writeReportScope(current, next))} />
      {exportsPage
        ? <section className="sup-reports-export-form" aria-label="Tác vụ xuất hồ sơ">
          {membership.isError ? <div className="office-reporting-panel p-4">
            <Feedback error="Không kiểm tra được quyền xuất hồ sơ của dự án." />
            <PanelButton onClick={() => void membership.refetch()}>Tải lại</PanelButton>
          </div> : !membership.isSuccess ? <Loading>Đang kiểm tra quyền xuất hồ sơ…</Loading>
            : !membership.data ? <div className="office-reporting-panel p-4" role="status">
              <h2>Chưa có quyền xuất hồ sơ toàn dự án</h2>
              <p>Tài khoản cần là thành viên đang hoạt động của dự án. Nếu được giao nghiệm thu, bạn có thể xuất từng hạng mục đủ điều kiện trong hồ sơ nghiệm thu.</p>
              <PanelButton disabled={membership.isFetching} onClick={() => void membership.refetch()}>Kiểm tra lại quyền</PanelButton>
            </div> : <DossierMenuPanel key={JSON.stringify([epoch, projectId])} projectId={projectId} epoch={epoch}
          scope={scope} geometry={geometry.isSuccess ? geometry.data : undefined} />}
        </section>
        : <ProjectReport key={JSON.stringify([epoch, projectId])} projectId={projectId} isPM={isPM} epoch={epoch}
          geometry={geometry.isSuccess ? geometry.data : undefined} />}
    </>}
  </div>
}
