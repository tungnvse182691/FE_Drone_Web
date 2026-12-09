import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectReportingService, type Metric, type ReportingFilters, type ReportingGeometry } from '../../../api/services/projectReportingService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { exportPeriod } from '../../../api/services/projectExportService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { Empty, Feedback, Loading, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { RgSelect } from '../../../components/ui/FormControls'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
const ReportingGeometryMap = lazy(() => import('./ReportingGeometryMap').then(m => ({ default: m.ReportingGeometryMap })))
import { ReportOverview } from './ReportOverview'
import { availabilityLabel, availabilityTone, explainReasons, label, matchedDefectsLabel, numberLabel, unitLabel } from './reportMenuLabels'

const card = '!p-4 !rounded-xl'
const listClass = 'divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]'
const auditOnly = new Set(['validationMetrics'])
const caseCodes = ['casesByStatus', 'repairItemsByStatus', 'matchedDistinctDefects']
const surveyCodes = ['surveyTasksByStatus', 'legacyUnclassified', 'baselineCoverageByBand', 'verifiedSourceBytes']
const headerClass = 'rg-holo-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4'

function Availability({ value }: { value: Pick<Metric, 'availability' | 'reasonCodes'> }) {
  if (value.availability === 'AVAILABLE' && !value.reasonCodes.length) return null
  return <div className="flex flex-wrap items-center gap-2 text-xs">
    {value.availability !== 'AVAILABLE' && <Pill tone={availabilityTone(value.availability)}>{availabilityLabel(value.availability)}</Pill>}
    {!!value.reasonCodes.length && <span className="text-amber-700 dark:text-amber-300">{explainReasons(value.reasonCodes)}</span>}
  </div>
}

function MetricEntry({ metric, title, geometry, hasPeriod, compact = false, grouped = false }: {
  metric: Metric; title: string; geometry?: ReportingGeometry; hasPeriod: boolean; compact?: boolean; grouped?: boolean
}) {
  const { dimensions: d } = metric
  const dimensions = [
    d.status && label(d.status),
    d.band && label(d.band),
    d.routeVersionId && geometry?.routes.find(row => row.id === d.routeVersionId)?.name,
    d.segmentSetId && metric.code !== 'baselineCoverageByBand' && 'Bộ phân đoạn',
  ].filter(Boolean).join(' · ')
  const coverage = metric.code === 'baselineCoverageByBand' && metric.numerator != null && metric.denominator != null

  return <div className={compact
    ? 'min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5'
    : 'min-w-0 px-3 py-2.5'}>
    <div className={compact ? 'space-y-1' : 'flex flex-wrap items-start justify-between gap-x-3 gap-y-1'}>
      <div className={compact ? '' : 'min-w-0 flex-[1_1_8rem]'}>
        {!grouped && <p className="text-xs font-semibold text-[var(--accent-ink)]" title={metric.periodApplicable ? (hasPeriod ? 'Theo kỳ đã chọn' : 'Theo thời gian thuộc phạm vi báo cáo') : 'Hiện trạng tại thời điểm đọc'}>{title}</p>}
        {dimensions && <p className="break-words text-xs text-[var(--text-secondary)]">{dimensions}</p>}
      </div>
      {(metric.value != null || coverage) && <p className={metric.value == null ? 'text-xs font-medium text-[var(--text-muted)]' : compact
        ? 'font-sansation text-xl font-bold tabular-nums text-[var(--foreground)]'
        : 'text-sm font-bold tabular-nums text-[var(--foreground)]'}>
        {metric.value != null && numberLabel(metric.value)}{metric.value != null && unitLabel(metric.unit) && ` ${unitLabel(metric.unit)}`}
        {coverage && <span className="ml-2 inline-block text-xs font-medium">{numberLabel(metric.numerator)}/{numberLabel(metric.denominator)} phân đoạn</span>}
      </p>}
    </div>
    {(metric.availability !== 'AVAILABLE' || !!metric.reasonCodes.length) && <div className="mt-1"><Availability value={metric} /></div>}
  </div>
}

function ReportFilter({ geometry, geometryError, onApply }: {
  geometry?: ReportingGeometry; geometryError?: string; onApply: (filters: ReportingFilters) => void
}) {
  const [from, setFrom] = useState(''), [to, setTo] = useState('')
  const [route, setRoute] = useState(''), [set, setSet] = useState(''), [segment, setSegment] = useState('')
  const [error, setError] = useState('')
  const sets = [...new Set(geometry?.segments.filter(s => s.routeVersionId === route).map(s => s.segmentSetId))]
  const submit = (event: FormEvent) => {
    event.preventDefault()
    try {
      onApply({ ...exportPeriod(from, to), ...(route && { routeVersionId: route }),
        ...(set && { segmentSetId: set }), ...(segment && { segmentIds: [segment] }) })
      setError('')
    } catch (err) { setError(aiApiErrorText(err)) }
  }
  return <form onSubmit={submit} className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 shadow-2xs" aria-label="Phạm vi báo cáo">
    <div className="grid grid-cols-1 items-end gap-2.5 text-xs sm:flex sm:flex-wrap">
      <span aria-hidden="true" className="material-symbols-outlined mb-2 hidden text-base text-[var(--accent-ink)] sm:inline">tune</span>
      <label className="grid min-w-0 gap-1">Từ thời điểm<input className="rg-field min-w-0" type="datetime-local" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="grid min-w-0 gap-1">Đến trước thời điểm<input className="rg-field min-w-0" type="datetime-local" value={to} onChange={e => setTo(e.target.value)} /></label>
      <PanelButton type="submit" variant="primary" className="justify-self-start">Áp dụng bộ lọc</PanelButton>
    </div>
    <details>
      <summary className="cursor-pointer py-1 text-xs font-semibold text-[var(--accent-ink)]">Bộ lọc nâng cao</summary>
      <div className="mt-2 grid grid-cols-1 items-end gap-2.5 text-xs sm:flex sm:flex-wrap">
      {!!geometry?.routes.length && (
        <div className="min-w-0 sm:w-48">
          <RgSelect
            label="Tuyến đường"
            value={route}
            onValueChange={val => { setRoute(val); setSet(''); setSegment('') }}
            options={[
              { value: '', label: 'Tất cả tuyến' },
              ...geometry.routes.map(row => ({ value: row.id, label: row.name })),
            ]}
          />
        </div>
      )}
      {!!sets.length && (
        <div className="min-w-0 sm:w-48">
          <RgSelect
            label="Bộ phân đoạn đã công bố"
            value={set}
            onValueChange={val => { setSet(val); setSegment('') }}
            options={[
              { value: '', label: 'Tất cả bộ phân đoạn' },
              ...sets.map((id, i) => ({ value: id, label: `Bộ phân đoạn ${i + 1}` })),
            ]}
          />
        </div>
      )}
      {set && (
        <div className="min-w-0 sm:w-48">
          <RgSelect
            label="Phân đoạn"
            value={segment}
            onValueChange={setSegment}
            options={[
              { value: '', label: 'Tất cả phân đoạn trong bộ' },
              ...(geometry?.segments.filter(row => row.segmentSetId === set).map(row => ({ value: row.id, label: row.name })) ?? []),
            ]}
          />
        </div>
      )}
      </div>
      {!geometry?.routes.length && !geometryError && <p className="text-xs text-[var(--text-muted)]">{geometry ? 'Chưa có tuyến để lọc.' : 'Đang tải danh mục tuyến…'}</p>}
    </details>
    <Feedback error={error || geometryError} />
  </form>
}

function ProjectReport({ projectId, projectName, epoch, pageHeading }: {
  projectId: string; projectName: string; epoch: number; pageHeading: ReactNode
}) {
  const [filters, setFilters] = useState<ReportingFilters>({})
  const { from, ...spatial } = filters
  const key = ['report-menu', epoch, projectId]
  const summary = useQuery({ queryKey: [...key, 'summary', filters], queryFn: ({ signal }) => projectReportingService.summary(projectId, filters, signal), retry: false })
  const geometry = useQuery({ queryKey: [...key, 'geometry'], queryFn: ({ signal }) => projectReportingService.geometry(projectId, signal), retry: false })
  const metrics = summary.isSuccess ? summary.data.metrics.filter(row => !auditOnly.has(row.code)) : []
  const spatialScope = !!(spatial.routeVersionId || spatial.segmentSetId || spatial.segmentIds?.length)
  const metricTitle = (code: string) => code === 'matchedDistinctDefects' ? matchedDefectsLabel(spatialScope) : label(code)
  const renderMetrics = (rows: Metric[], compact = false, grouped = false) => rows.map((row, i) =>
    <MetricEntry key={`${row.code}:${i}`} metric={row} title={metricTitle(row.code)} geometry={geometry.data} hasPeriod={!!from} compact={compact} grouped={grouped} />)

  return <>
    <header className={headerClass}>
      {pageHeading}
      <PanelButton disabled={summary.isFetching} onClick={() => { void summary.refetch() }}>
        <span aria-hidden="true" className="material-symbols-outlined text-base">refresh</span>
        Tải lại tổng hợp
      </PanelButton>
    </header>
    <ReportFilter geometry={geometry.data} geometryError={geometry.error ? aiApiErrorText(geometry.error, 'Không đọc được danh mục tuyến và phân đoạn') : undefined} onApply={setFilters} />
    <section className="space-y-3" aria-label="Tổng quan dự án">
      {summary.isLoading && <Loading>Đang tải chỉ số…</Loading>}
      {summary.error && <Feedback error={aiApiErrorText(summary.error, 'Không tải được báo cáo')} />}
      {summary.isSuccess && <>
        {!!summary.data.warnings.length && <p className="text-xs text-amber-500">{explainReasons(summary.data.warnings)}</p>}
        {metrics.length ? <ReportOverview metrics={metrics} hasPeriod={!!from} /> : <Empty>Chưa có chỉ số trong phạm vi này.</Empty>}
      </>}
    </section>
    <Suspense fallback={<Loading>Đang tải bản đồ báo cáo...</Loading>}>
      <ReportingGeometryMap projectName={projectName} geometry={geometry.data} filters={filters} loading={geometry.isLoading}
        error={geometry.error ? aiApiErrorText(geometry.error) : undefined}
        renderLayout={(map, segmentTable) => <div className="min-w-0 space-y-4">
          <div className="space-y-3">
            <section className="min-w-0 space-y-2">{map}</section>
            {segmentTable}
          </div>
        </div>} />
    </Suspense>
    {summary.isSuccess && !!metrics.length && <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      {([
        { title: 'Trạng thái hồ sơ', icon: 'assignment', codes: caseCodes },
        { title: 'Khảo sát và độ phủ mốc tham chiếu', icon: 'map', codes: surveyCodes },
      ]).map(group => {
        const sections = group.codes.map(code => ({
          code, rows: metrics.filter(row => row.code === code && row.availability !== 'UNAVAILABLE' && (
            row.value != null || row.numerator != null || row.denominator != null
          )),
        })).filter(section => section.rows.length > 0)
        return !!sections.length && <PanelShell key={group.title} icon={group.icon} title={group.title} className={`${card} min-w-0`}>
          {sections.map(({ code, rows }) => rows.length === 1 ? <div key={code} className={listClass}>{renderMetrics(rows)}</div> :
            <section key={code}>
              <h5 className="mb-1.5 text-xs font-semibold text-[var(--accent-ink)]">{metricTitle(code)}</h5>
              <div className={listClass}>{renderMetrics(rows, false, true)}</div>
            </section>)}
        </PanelShell>
      })}
    </div>}
  </>
}

export function ReportingMenu() {
  const userId = useAuthStore(s => s.user?.id), role = useAuthStore(s => s.user?.role), epoch = useAuthStore(s => s.authEpoch)
  const isPM = role === RoleCode.PROJECT_MANAGER
  const [selected, setSelected] = useState('')
  const projects = useQuery({
    ...projectCatalogQuery(epoch, userId, role),
    enabled: Boolean(userId && (isPM || role === RoleCode.SUPERVISOR)),
    retry: false,
  })
  const projectRows = projects.data?.map((row) => ({ projectId: row.id, name: row.name })) ?? []
  const projectId = projects.isSuccess
    ? projectRows.find(row => row.projectId === selected)?.projectId ?? projectRows[0]?.projectId : undefined

  const heading = <>
    <div className="min-w-0 flex-[1_1_12rem]">
      <h1 className="font-sansation text-2xl font-bold text-[var(--foreground)]">
        {isPM ? 'Báo cáo KPI' : 'Báo cáo KPI & Rủi ro'}
      </h1>
    </div>
    <div className="flex min-w-[14rem] max-w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] shadow-2xs">
      <span className="shrink-0">Dự án</span>
      <div className="min-w-0 flex-1">
        <RgSelect
          hideLabel
          label="Dự án"
          placeholder="Chọn dự án"
          value={projectId ?? ''}
          onValueChange={setSelected}
          options={[
            ...(!projectId ? [{ value: '', label: 'Chọn dự án' }] : []),
            ...projectRows.map(row => ({ value: row.projectId, label: row.name })),
          ]}
        />
      </div>
    </div>
  </>

  return <div className="space-y-4 break-words pb-16 text-[var(--foreground)]">
    {!projectId && <header className={headerClass}>{heading}</header>}
    {projects.isLoading && <Loading>Đang tải dự án…</Loading>}
    {projects.error && <Feedback error={aiApiErrorText(projects.error, 'Không đọc được dự án')} />}
    {projects.isSuccess && !projectId && <Empty>Chưa có dự án trong phạm vi tài khoản.</Empty>}
    {projectId && <ProjectReport key={`${epoch}:${role}:${projectId}`} projectId={projectId}
      projectName={projectRows.find(row => row.projectId === projectId)?.name || ''} epoch={epoch} pageHeading={heading} />}
  </div>
}
