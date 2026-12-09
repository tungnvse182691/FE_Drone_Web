import { lazy, Suspense, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectReportingService, type Metric, type ReportingFilters, type ReportingGeometry } from '../../../api/services/projectReportingService'
import { reportingMenuService } from '../../../api/services/reportingMenuService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { exportPeriod } from '../../../api/services/projectExportService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { Empty, Feedback, Loading, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { RgSelect } from '../../../components/ui/FormControls'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { StatisticsMenuPanel } from './StatisticsMenuPanel'
import { DossierMenuPanel } from './DossierMenuPanel'
const ReportingGeometryMap = lazy(() => import('./ReportingGeometryMap').then(m => ({ default: m.ReportingGeometryMap })))
import { ReportOverview } from './ReportOverview'
import { availabilityLabel, availabilityTone, dateLabel, explainReasons, label, matchedDefectsLabel, numberLabel, sourceTypeLabel, unitLabel } from './reportMenuLabels'

const card = '!p-4 !rounded-xl'
const listClass = 'divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]'
const auditOnly = new Set(['validationMetrics'])
const caseCodes = ['casesByStatus', 'repairItemsByStatus', 'matchedDistinctDefects']
const surveyCodes = ['surveyTasksByStatus', 'legacyUnclassified', 'baselineCoverageByBand', 'verifiedSourceBytes']
const reportTabs = { sources: 'Nguồn & lịch sử', export: 'Xuất hồ sơ' } as const
const headerClass = 'rg-holo-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4'

function Availability({ value }: { value: Pick<Metric, 'availability' | 'reasonCodes'> }) {
  if (value.availability === 'AVAILABLE' && !value.reasonCodes.length) return null
  return <div className="flex flex-wrap items-center gap-2 text-xs">
    {value.availability !== 'AVAILABLE' && <Pill tone={availabilityTone(value.availability)}>{availabilityLabel(value.availability)}</Pill>}
    {!!value.reasonCodes.length && <span className="text-amber-700 dark:text-amber-300">{explainReasons(value.reasonCodes)}</span>}
  </div>
}

function SourceReference({ source }: { source: { type: string; id: string; version: string } }) {
  return <p className="text-xs text-[var(--text-secondary)]">{sourceTypeLabel(source.type)}</p>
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
  const sources = [...new Set(metric.sourceRefs.map(ref => sourceTypeLabel(ref.type)))]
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
    {!!sources.length &&
      <details className="mt-1 text-[11px] text-[var(--text-muted)]">
        <summary className="cursor-pointer">Nguồn chỉ số</summary>
        <p className="break-words pt-1">{sources.join(' · ')}</p>
      </details>}
  </div>
}

function ReportPages<T>({ title, children, queryKey, load }: {
  title: string; children: (row: T) => ReactNode; queryKey: readonly unknown[]
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<{
    items: T[]; readAt: string; nextCursor?: string | null; availability: Pick<Metric, 'availability' | 'reasonCodes'>
  }>
}) {
  const [cursors, setCursors] = useState<string[]>([])
  const current = cursors.at(-1)
  const query = useQuery({ queryKey: [...queryKey, current], queryFn: ({ signal }) => load(current, signal), retry: false })
  const next = query.data?.nextCursor
  const repeated = !!next && cursors.includes(next)
  return <PanelShell icon="list_alt" title={title} className={card}>
    {query.isLoading && <Loading>Đang tải dữ liệu…</Loading>}
    {query.error && <Feedback error={aiApiErrorText(query.error, 'Không đọc được dữ liệu')} />}
    {query.isSuccess && <>
      <Availability value={query.data.availability} />
      <p className="text-xs text-[var(--text-muted)]">Thời điểm đọc trang {dateLabel(query.data.readAt)}</p>
      {query.data.items.length ? <ul className={listClass}>{query.data.items.map(children)}</ul> : <Empty>Chưa có bản ghi trong phạm vi đã chọn.</Empty>}
    </>}
    {repeated && <Feedback error="Máy chủ trả lặp trang dữ liệu." />}
    {(current || next) && (
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <ButtonGroup
          label="Phân trang danh sách"
          variant="outline"
          size="sm"
          items={[
            {
              id: 'prev',
              label: 'Trang trước',
              disabled: !current || query.isFetching,
              onSelect: () => setCursors(rows => rows.slice(0, -1)),
            },
            {
              id: 'current',
              label: `Trang ${cursors.length + 1}`,
              disabled: true,
            },
            {
              id: 'next',
              label: 'Trang sau',
              disabled: !next || repeated || query.isFetching,
              onSelect: () => { if (next) setCursors(rows => [...rows, next]) },
            },
          ]}
        />
      </div>
    )}
  </PanelShell>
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

function ProjectReport({ projectId, projectName, isPM, epoch, pageHeading }: {
  projectId: string; projectName: string; isPM: boolean; epoch: number; pageHeading: ReactNode
}) {
  const [filters, setFilters] = useState<ReportingFilters>({})
  const [metric, setMetric] = useState('')
  const [showTimeline, setShowTimeline] = useState(false)
  const [statisticsOpened, setStatisticsOpened] = useState(false)
  const [exportOpened, setExportOpened] = useState(false)
  const [tab, setTab] = useState<keyof typeof reportTabs>('sources')
  const tabsId = useId()
  const { from, to, ...spatial } = filters
  const key = ['report-menu', epoch, projectId]
  const summary = useQuery({ queryKey: [...key, 'summary', filters], queryFn: ({ signal }) => projectReportingService.summary(projectId, filters, signal), retry: false })
  const geometry = useQuery({ queryKey: [...key, 'geometry'], queryFn: ({ signal }) => projectReportingService.geometry(projectId, signal), retry: false })
  const segmentName = (id: string) => geometry.data?.segments.find(row => row.id === id)?.name || 'Chưa có tên phân đoạn'
  const metrics = summary.isSuccess ? summary.data.metrics.filter(row => !auditOnly.has(row.code)) : []
  const metricCodes = [...new Set(metrics.map(row => row.code))].filter(code => code !== 'explicitSharedParts' && code !== 'segmentRelatedDefects')
  const selectedMetric = metricCodes.includes(metric) ? metric : ''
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
    <details className="rg-holo-card rounded-xl px-4 py-3"
      onToggle={event => { if (event.currentTarget.open) setStatisticsOpened(true) }}>
      <summary className="cursor-pointer text-sm font-semibold text-[var(--foreground)]">Thống kê chi tiết và quan hệ nguồn</summary>
      {statisticsOpened && <div className="mt-3">
        <StatisticsMenuPanel projectId={projectId} epoch={epoch} isPM={isPM} spatial={spatial} segmentName={segmentName} />
      </div>}
    </details>
    {summary.isSuccess && !!metrics.length && <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      {([
        { title: 'Trạng thái hồ sơ', icon: 'assignment', codes: caseCodes },
        { title: 'Khảo sát và độ phủ mốc tham chiếu', icon: 'map', codes: surveyCodes },
      ]).map(group => {
        const sections = group.codes.map(code => ({
          code, rows: metrics.filter(row => row.code === code && (
            row.value != null || row.numerator != null || row.denominator != null || row.reasonCodes.length > 0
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
    <details className="rg-holo-card rounded-xl px-4 py-3" data-testid="kpi-advanced-tools">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--foreground)]">
        Công cụ nâng cao (Nguồn đối chiếu, lịch sử &amp; xuất hồ sơ)
      </summary>
      <div className="mt-3 space-y-3">
        <div role="tablist" aria-label="Chi tiết báo cáo" className="flex flex-wrap gap-x-5 border-b border-brand-border px-1"
          onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const next = event.key === 'Home' ? 'sources' : event.key === 'End' ? 'export' : tab === 'sources' ? 'export' : 'sources'
            setTab(next)
            if (next === 'export') setExportOpened(true)
            event.currentTarget.querySelector<HTMLButtonElement>(`[data-report-tab="${next}"]`)?.focus()
          }}>
          {(Object.keys(reportTabs) as (keyof typeof reportTabs)[]).map(name =>
            <button key={name} id={`${tabsId}-${name}-tab`} data-report-tab={name} type="button" role="tab"
              aria-selected={tab === name} aria-controls={`${tabsId}-${name}`} tabIndex={tab === name ? 0 : -1} onClick={() => { setTab(name); if (name === 'export') setExportOpened(true) }}
              className={`border-b-2 px-1 py-2.5 text-sm font-semibold ${tab === name ? 'border-[var(--accent)] text-[var(--accent-ink)]' : 'border-transparent text-[var(--text-secondary)]'}`}>
              {reportTabs[name]}
            </button>)}
        </div>
        <div id={`${tabsId}-sources`} role="tabpanel" aria-labelledby={`${tabsId}-sources-tab`} hidden={tab !== 'sources'}>
          <section className={`rg-panel ${card}`}>
            {summary.data && <details className="text-xs text-[var(--text-secondary)]">
              <summary className="cursor-pointer">Thông tin chỉ số</summary>
              <p className="mt-2">Thời điểm đọc {dateLabel(summary.data.readAt)}</p>
              {renderMetrics(metrics)}
            </details>}
            {!!metricCodes.length && (
              <div className="max-w-xl">
                <RgSelect
                  label="Chỉ số cần đối chiếu"
                  placeholder="Chọn chỉ số"
                  value={selectedMetric}
                  onValueChange={setMetric}
                  options={[
                    { value: '', label: 'Chọn chỉ số' },
                    ...metricCodes.map(code => ({ value: code, label: metricTitle(code) })),
                  ]}
                />
              </div>
            )}
            <PanelButton aria-expanded={showTimeline} onClick={() => setShowTimeline(value => !value)}>{showTimeline ? 'Ẩn lịch sử dự án' : 'Xem lịch sử dự án'}</PanelButton>
            {selectedMetric && <ReportPages key={`${selectedMetric}:${JSON.stringify(filters)}`} title={metricTitle(selectedMetric)}
              queryKey={[...key, 'items', selectedMetric, filters]} load={(cursor, signal) => reportingMenuService.items(projectId, selectedMetric, filters, cursor, signal)}>
              {(row) => <li key={row.id} className="space-y-1 p-3">
                <SourceReference source={row} />
                <p className="text-xs text-[var(--text-secondary)]">{[row.status && label(row.status), row.band && label(row.band), row.segmentId && segmentName(row.segmentId),
                  row.measurementType && label(row.measurementType), row.sizeBytes != null && `${numberLabel(row.sizeBytes)} byte`, row.unit && unitLabel(row.unit)].filter(Boolean).join(' · ')}</p>
              </li>}
            </ReportPages>}
            {showTimeline && <>
              <p className="text-xs text-[var(--text-secondary)]">Lịch sử cấp dự án theo khoảng thời gian đã chọn.</p>
              <ReportPages key={`timeline:${from}:${to}`} title="Lịch sử dự án" queryKey={[...key, 'timeline', from, to]}
                load={(cursor, signal) => reportingMenuService.timeline(projectId, { from, to }, cursor, signal)}>
                {(row) => <li key={row.eventId} className="space-y-1 p-3 text-xs">
                  <p className="text-[var(--text-secondary)]">{dateLabel(row.occurredAt)} · {row.actorDisplay || 'Chưa có tên người thực hiện'}</p>
                  <p className="font-semibold text-[var(--foreground)]">{row.summary || label(row.action)}</p>
                  <SourceReference source={row.source} />
                </li>}
              </ReportPages>
            </>}
          </section>
        </div>
        <div id={`${tabsId}-export`} role="tabpanel" aria-labelledby={`${tabsId}-export-tab`} hidden={tab !== 'export'}>
          {exportOpened && <DossierMenuPanel projectId={projectId} epoch={epoch} geometry={geometry.data} />}
        </div>
      </div>
    </details>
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
      projectName={projectRows.find(row => row.projectId === projectId)?.name || ''} isPM={isPM} epoch={epoch} pageHeading={heading} />}
  </div>
}
