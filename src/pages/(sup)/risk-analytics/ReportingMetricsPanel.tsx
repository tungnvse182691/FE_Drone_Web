import './officeReporting.css'
import React, { useEffect, useState } from 'react'
import { type QueryFunctionContext, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, selectPm12Session, type Pm12Input } from '../../../api/pm12'
import { collectReportItems, collectTimeline, timelineActorName, timelineEventKey } from '../audit-trail/reportingPages'
import { reportTime } from './ReportScope'
import { useAuthStore } from '../../../store/authStore'
import { readProjectSummary } from '../../../api/services/projectSummaryQuery'
import {
  projectReportingService,
  metricLabels,
  type ReportingFilters,
  type Metric,
  type Summary,
} from '../../../api/services/projectReportingService'
import { exportPeriod, exportError } from '../../../api/services/projectExportService'

const reasons: Record<string, string> = {
  EMPTY_DENOMINATOR: 'Chưa có mẫu số để tính tỷ lệ',
  PER_RUN_VALUES_IN_DRILLDOWN: 'Xem kết quả riêng của từng lần kiểm định',
  HUY02_REPAIR_FACTS_UNAVAILABLE: 'Chưa có nguồn dữ liệu nghiệm thu sửa chữa',
  REPAIR_OBLIGATION_INVENTORY_NOT_VERIFIED: 'Danh mục nghĩa vụ sửa chữa chưa được xác minh',
  DEFECT_SHARED_IDENTITY_OR_SCOPE_UNKNOWN: 'Chưa đủ dữ liệu đối chiếu danh tính hoặc phạm vi Defect',
  DEFECT_SEGMENT_RELATION_UNKNOWN: 'Chưa xác định quan hệ Defect với phân đoạn',
  VALIDATION_GEOMETRY_FILTER_UNSUPPORTED: 'Kiểm định chưa hỗ trợ lọc hình học',
  REPORTER_SPATIAL_SCOPE_UNAVAILABLE: 'Phản ánh chưa đủ dữ liệu lọc theo hình học',
  MAPPED_ANH01_AUDITS_ONLY: 'Lịch sử hiện chỉ gồm sự kiện đã được ánh xạ',
  HUY_TIMELINE_READER_UNAVAILABLE: 'Chưa có đầy đủ nguồn lịch sử',
  REPAIR_PROJECT_AUTHORITY_NOT_VERIFIED: 'Chưa xác minh quyền đọc dữ liệu sửa chữa'
}

export const reasonText = (codes: string[]) => codes.map(c => reasons[c] || `Nguồn chưa đầy đủ: ${c}`).join('; ')
export const availabilityText = (a: string) => a === 'AVAILABLE' ? 'Có dữ liệu' : a === 'PARTIAL' ? 'Dữ liệu một phần' : 'Chưa có dữ liệu'

export function metricValue(m: Metric) {
  if (m.availability === 'UNAVAILABLE' || m.value === null) return '—'
  return `${m.value.toLocaleString('vi-VN')} ${m.unit === 'count' ? '' : m.unit === 'percent' ? '%' : m.unit === 'bytes' ? 'byte' : m.unit}`.trim()
}

const statusLabels: Record<string, string> = {
  OPEN: 'Đang mở',
  UNASSIGNED: 'Chưa phân công',
  AWAITING_EVIDENCE: 'Chờ bằng chứng',
  CONCLUDED: 'Đã kết luận',
  LINKED: 'Đã liên kết Defect',
  VERIFIED: 'Đã xác minh',
  REJECTED: 'Đã từ chối',
  RESOLVED: 'Đã xử lý',
  NEW_ASSIGNED: 'Mới phân công',
  PLANNED: 'Lên kế hoạch',
  IN_FLIGHT: 'Đang bay',
  UPLOADED: 'Đã nạp dữ liệu',
  PROCESSING: 'AI đang xử lý',
  COMPLETED: 'Đã hoàn thành',
  FAILED: 'Thất bại',
  SURFACE: 'Mặt đường',
  LEFT_EDGE: 'Mép trái',
  RIGHT_EDGE: 'Mép phải'
}

export function metricDimensions(m: Metric) {
  const d = m.dimensions
  return [
    d.status && (m.code === 'segmentRelatedDefects' ? `Phân đoạn ${d.status}` : `Trạng thái ${statusLabels[d.status] || d.status}`),
    d.band && `Dải ${d.band === 'SURFACE' ? 'mặt đường' : d.band === 'LEFT_EDGE' ? 'mép trái' : d.band === 'RIGHT_EDGE' ? 'mép phải' : d.band}`,
    d.routeVersionId && `Tuyến ${d.routeVersionId}`,
    d.segmentSetId && `Bộ ${d.segmentSetId}`
  ].filter(Boolean).join(' · ') || 'Toàn phạm vi đã lọc'
}

type Snapshot<T> = { scope: string; value?: T; error?: string; loading: boolean }

export const reportGeometryQuery = (epoch: number, projectId: string, actor?: string, role?: string) => ({
  queryKey: ['report-menu', epoch, projectId, 'geometry', actor, role] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => projectReportingService.geometry(projectId, signal),
  retry: false,
})

type ReportMetric = Pm12Input<'ReadProjectsReportsItems'>['metric']
export type ReportItemOrder = NonNullable<Pm12Input<'ReadProjectsReportsItems'>['sort']> | ''

export function ReportItemSort({ value, onChange }: {
  value: ReportItemOrder
  onChange: (value: ReportItemOrder) => void
}) {
  return <label className="office-report-sort">Thứ tự dòng chỉ số
    <select className="rg-field" value={value} onChange={event => onChange(event.target.value as ReportItemOrder)}>
      <option value="">Mặc định</option>
      <option value="newest">Mới nhất trước</option>
      <option value="oldest">Cũ nhất trước</option>
      <option value="codeAsc">Mã tăng dần</option>
      <option value="codeDesc">Mã giảm dần</option>
    </select>
  </label>
}

const defaultReportingSettings: {
  filters: ReportingFilters; metric: ReportMetric; itemSearch: string; itemSort: ReportItemOrder
  timelineSearch: string; timelineAction: string
} = {
  filters: {},
  metric: 'reportsReceived',
  itemSearch: '',
  itemSort: '',
  timelineSearch: '',
  timelineAction: '',
}

export function useProjectReporting(project: string) {
  const epoch = useAuthStore(s => s.authEpoch), actor = useAuthStore(s => s.user?.id), role = useAuthStore(s => s.user?.role)
  const session = selectPm12Session(useAuthStore.getState())
  const base = JSON.stringify([epoch, actor, role, project])
  const [settings, setSettings] = useState({ base, ...defaultReportingSettings })
  const active = settings.base === base ? settings : { base, ...defaultReportingSettings }
  const { filters, metric, itemSearch, itemSort, timelineSearch, timelineAction } = active
  const [revision, setRevision] = useState(0)
  const [itemRevision, setItemRevision] = useState(0)
  const [timelineRevision, setTimelineRevision] = useState(0)
  const scope = JSON.stringify([base, filters, revision])
  const geometry = useQuery({ ...reportGeometryQuery(epoch, project, actor, role), enabled: project !== 'ALL' })
  const [summary, setSummary] = useState<Snapshot<Summary>>({ scope: '', loading: false })
  const allowed = role === 'PROJECT_MANAGER' || role === 'SUPERVISOR'
  const itemsOptions = pm12InfiniteQueryOptions(allowed ? session : null, 'ReadProjectsReportsItems', {
    projectId: project, metric, ...filters, search: itemSearch, sort: itemSort || undefined, pageSize: 50,
  })
  const timelineOptions = pm12InfiniteQueryOptions(allowed ? session : null, 'ReadProjectsReportsTimeline', {
    projectId: project, aggregateType: 'Project', aggregateId: project,
    from: filters.from, to: filters.to, sort: 'newest', search: timelineSearch, action: timelineAction.trim() || undefined, pageSize: 50,
  })
  const items = useInfiniteQuery({
    queryKey: [...itemsOptions.queryKey, revision, itemRevision] as const,
    enabled: itemsOptions.enabled === true,
    retry: itemsOptions.retry,
    initialPageParam: itemsOptions.initialPageParam,
    getNextPageParam: itemsOptions.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      itemsOptions.queryFn!({ ...context, queryKey: itemsOptions.queryKey }),
    gcTime: 0,
    select: data => collectReportItems(data, metric),
  })
  const timeline = useInfiniteQuery({
    queryKey: [...timelineOptions.queryKey, revision, timelineRevision] as const,
    enabled: timelineOptions.enabled === true,
    retry: timelineOptions.retry,
    initialPageParam: timelineOptions.initialPageParam,
    getNextPageParam: timelineOptions.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      timelineOptions.queryFn!({ ...context, queryKey: timelineOptions.queryKey }),
    gcTime: 0,
    select: collectTimeline,
  })
  const geometryFiltered = !!(filters.routeVersionId || filters.segmentSetId || filters.segmentIds?.length)

  useEffect(() => {
    const controller = new AbortController()
    if (project !== 'ALL') {
      setSummary({ scope, loading: true })
      readProjectSummary(project, filters, controller.signal, revision > 0).then(value => {
        if (!controller.signal.aborted) setSummary({ scope, value, loading: false })
      }).catch(error => {
        if (!controller.signal.aborted) setSummary({ scope, error: exportError(error), loading: false })
      })
    }
    return () => controller.abort()
  }, [scope])

  return {
    filters,
    setFilters: (value: ReportingFilters) => {
      setSettings({ ...active, filters: value })
      setItemRevision(n => n + 1)
      setTimelineRevision(n => n + 1)
    },
    metric,
    setMetric: (value: ReportMetric) => { setSettings({ ...active, metric: value }); setItemRevision(n => n + 1) },
    itemSearch,
    setItemSearch: (value: string) => { setSettings({ ...active, itemSearch: value }); setItemRevision(n => n + 1) },
    itemSort,
    setItemSort: (value: ReportItemOrder) => { setSettings({ ...active, itemSort: value }); setItemRevision(n => n + 1) },
    timelineSearch,
    setTimelineSearch: (value: string) => { setSettings({ ...active, timelineSearch: value }); setTimelineRevision(n => n + 1) },
    timelineAction,
    setTimelineAction: (value: string) => { setSettings({ ...active, timelineAction: value }); setTimelineRevision(n => n + 1) },
    refresh: () => {
      setRevision(n => n + 1)
      if (project !== 'ALL') void geometry.refetch({ cancelRefetch: false })
    },
    summary: summary.scope === scope ? summary : { scope, loading: project !== 'ALL' },
    geometry: {
      value: geometry.isSuccess ? geometry.data : undefined,
      error: geometry.error ? exportError(geometry.error) : undefined,
      loading: geometry.isFetching,
    },
    items: {
      loading: items.isLoading, error: items.error ? exportError(items.error) : undefined,
      value: items.isSuccess ? items.data : undefined, fetching: items.isFetching, hasMore: items.hasNextPage,
      loadMore: () => items.fetchNextPage({ cancelRefetch: false }),
    },
    timeline: {
      loading: timeline.isLoading, error: timeline.error ? exportError(timeline.error) : undefined,
      value: timeline.isSuccess ? { ...timeline.data, geometryFiltered } : undefined, fetching: timeline.isFetching,
      hasMore: timeline.hasNextPage, loadMore: () => timeline.fetchNextPage({ cancelRefetch: false }),
    },
  }
}

export function ReportingMetricsPanel({ project, data }: { project: string; data: ReturnType<typeof useProjectReporting> }) {
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [route, setRoute] = useState(''), [set, setSet] = useState(''), [segment, setSegment] = useState(''), [error, setError] = useState('')
  useEffect(() => { setFrom(''); setTo(''); setRoute(''); setSet(''); setSegment(''); setError('') }, [project])

  const geometry = data.geometry.value
  const segments = geometry?.segments.filter(s => (!route || s.routeVersionId === route) && (!set || s.segmentSetId === set)) || []

  const apply = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      data.setFilters({
        ...exportPeriod(from, to),
        ...(route ? { routeVersionId: route } : {}),
        ...(set ? { segmentSetId: set } : {}),
        ...(segment ? { segmentIds: [segment] } : {})
      })
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const state = (s: { loading: boolean; error?: string }, empty: string) =>
    s.error ? (
      <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-medium">
        {s.error}
      </div>
    ) : s.loading ? (
      <div role="status" className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] text-xs font-medium flex items-center gap-2">
        <span className="material-symbols-outlined text-[16px] animate-spin text-[var(--accent-ink)]">sync</span>
        <span>Đang tải {empty}…</span>
      </div>
    ) : null

  return (
    <section className="space-y-5 text-xs">
      {/* Form bộ lọc phạm vi báo cáo */}
      <form onSubmit={apply} className="office-reporting-panel p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="office-reporting-subtitle">
              Bộ lọc phạm vi dữ liệu báo cáo &amp; KPI
            </h2>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1.5 font-semibold text-[var(--text-secondary)]">
            <span>Từ ngày giờ (giờ trình duyệt)</span>
            <input
              aria-label="Báo cáo từ"
              type="datetime-local"
              value={from}
              onChange={e => setFrom(e.target.value)}
              className="w-full bg-[var(--surface-subtle)] text-[var(--foreground)] border border-[var(--border)] rounded-xl p-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
            />
          </label>

          <label className="flex flex-col gap-1.5 font-semibold text-[var(--text-secondary)]">
            <span>Đến ngày giờ (không gồm thời điểm này)</span>
            <input
              aria-label="Báo cáo đến"
              type="datetime-local"
              value={to}
              onChange={e => setTo(e.target.value)}
              className="w-full bg-[var(--surface-subtle)] text-[var(--foreground)] border border-[var(--border)] rounded-xl p-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
            />
          </label>

          <div className="flex flex-col gap-1.5 font-semibold text-[var(--text-secondary)]">
            <span>Tuyến đường</span>
            <select
              aria-label="Lọc báo cáo theo tuyến"
              value={route}
              onChange={e => { setRoute(e.target.value); setSet(''); setSegment('') }}
              className="w-full bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-xl h-9 px-3 text-xs font-medium focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-50 cursor-pointer"
            >
              <option value="">Tất cả tuyến được cấp</option>
              {(geometry?.routes ?? []).map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 font-semibold text-[var(--text-secondary)]">
            <span>Bộ phân đoạn PUBLISHED</span>
            <select
              aria-label="Lọc báo cáo theo bộ"
              value={set}
              disabled={!route}
              onChange={e => { setSet(e.target.value); setSegment('') }}
              className="w-full bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-xl h-9 px-3 text-xs font-medium focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-50 cursor-pointer"
            >
              <option value="">Tất cả bộ của tuyến</option>
              {[...new Set((geometry?.segments || []).filter(s => s.routeVersionId === route).map(s => s.segmentSetId))].map((id, idx) => (
                <option key={id} value={id}>{`Bộ đã công bố ${idx + 1}`}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 font-semibold text-[var(--text-secondary)]">
            <span>Phân đoạn cụ thể</span>
            <select
              aria-label="Lọc báo cáo theo đoạn"
              disabled={!set}
              value={segment}
              onChange={e => setSegment(e.target.value)}
              className="w-full bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-xl h-9 px-3 text-xs font-medium focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-50 cursor-pointer"
            >
              <option value="">Tất cả đoạn của bộ</option>
              {segments.map(s => (
                <option key={s.id} value={s.id}>{`${s.name} · ${s.from}–${s.to} m`}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2 pt-1 sm:pt-0">
            <button
              disabled={project === 'ALL'}
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] rounded-xl font-semibold text-xs shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">filter_alt</span>
              <span>Áp dụng phạm vi báo cáo</span>
            </button>
            <button
              type="button"
              onClick={data.refresh}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-[var(--surface-subtle)] hover:bg-[var(--row-hover)] text-[var(--foreground)] border border-[var(--border)] rounded-xl font-semibold text-xs transition cursor-pointer"
              title="Đọc lại dữ liệu KPI"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Đọc lại</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-[var(--text-muted)] gap-1 pt-1 border-t border-[var(--border-subtle)]">
          <p className="md:col-span-3">
            Chọn khoảng thời gian hoặc để trống cả hai mốc. Phạm vi này lọc báo cáo, không thay đổi yêu cầu xuất hồ sơ.
          </p>
          {error && <p role="alert" className="text-[var(--danger)] font-semibold">{error}</p>}
        </div>
      </form>

      {project === 'ALL' ? (
        <div className="bg-[var(--accent-subtle)] border border-[var(--accent-border)] rounded-[20px] p-6 text-center text-[var(--accent-ink)] font-medium space-y-1">
          <span className="material-symbols-outlined text-3xl text-[var(--accent-ink)]">folder_supervised</span>
          <p>Chọn một dự án để đọc KPI và phân đoạn thật.</p>
        </div>
      ) : (
        <>
          {/* Grid thẻ KPI chính tổng hợp theo chuẩn nghiệp vụ */}
          {state(data.summary, 'chỉ số')}
          {data.summary.value && (() => {

            // Nhãn tiêu đề chính cho từng loại mã chỉ số
            const getCardTitle = (code: string) => {
              switch (code) {
                case 'surveyTasksByStatus': return 'NHIỆM VỤ KHẢO SÁT THEO TRẠNG THÁI'
                case 'baselineCoverageByBand': return 'ĐỘ PHỦ BASELINE THEO DẢI'
                case 'reportsReceived': return 'PHẢN ÁNH TIẾP NHẬN'
                case 'casesByStatus': return 'CASE THEO TRẠNG THÁI'
                case 'defectsByStatus': return 'DEFECT THEO TRẠNG THÁI'
                case 'verifiedSourceBytes': return 'DUNG LƯỢNG NGUỒN XÁC MINH'
                case 'repairItemsByStatus': return 'HẠNG MỤC SỬA CHỮA'
                case 'repairAcceptanceRate': return 'TỶ LỆ NGHIỆM THU'
                default: return (metricLabels[code] || code).toUpperCase()
              }
            }

            // Subtitle kích thước / trạng thái hiển thị dưới tiêu đề
            const getCardSubtitle = (m: Metric) => {
              if (m.dimensions.band) {
                return m.dimensions.band === 'SURFACE' ? 'Mặt đường' : m.dimensions.band === 'LEFT_EDGE' ? 'Mép trái' : m.dimensions.band === 'RIGHT_EDGE' ? 'Mép phải' : m.dimensions.band
              }
              if (m.dimensions.status) {
                return statusLabels[m.dimensions.status] || m.dimensions.status
              }
              return null
            }

            // Danh sách metrics hiển thị trên Grid
            const displayMetrics = data.summary.value.metrics.filter(m =>
              ['surveyTasksByStatus', 'baselineCoverageByBand', 'reportsReceived', 'casesByStatus', 'defectsByStatus'].includes(m.code)
            )

            if (!displayMetrics.length) return (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-[var(--text-muted)]">Không có chỉ số tổng quan trong phạm vi này.</p>
            )

            return (
              <div data-testid="reporting-metric-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {displayMetrics.map((m, idx) => {
                  const title = getCardTitle(m.code)
                  const subtitle = getCardSubtitle(m)
                  const isAvailable = m.availability === 'AVAILABLE'
                  const isPartial = m.availability === 'PARTIAL'

                  return (
                    <article
                      key={`${m.code}-${idx}-${m.dimensions.status || ''}-${m.dimensions.band || ''}`}
                      className="office-reporting-panel office-reporting-metric"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="office-reporting-metric-label">
                              {title}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isAvailable
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : isPartial
                              ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border)]'
                          }`}>
                            {availabilityText(m.availability)}
                          </span>
                        </div>

                        {subtitle && (
                          <p className="text-xs text-[var(--text-muted)] font-semibold">
                            {subtitle}
                          </p>
                        )}

                        <div className="pt-1">
                          <p className="office-reporting-metric-value">
                            {metricValue(m)}
                          </p>
                        </div>

                        {isPartial && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">Dữ liệu một phần</p>
                        )}
                        {m.reasonCodes.length > 0 && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">{reasonText(m.reasonCodes)}</p>
                        )}
                      </div>

                      <details className="text-xs text-[var(--text-muted)] mt-3 pt-3 border-t border-[var(--border-subtle)]">
                        <summary className="cursor-pointer font-medium hover:text-[var(--accent-ink)] transition select-none flex items-center gap-1">
                          <span className="text-[10px]">▶</span>
                          <span>Nguồn và phạm vi</span>
                        </summary>
                        <div className="mt-2 space-y-1 bg-[var(--surface-subtle)] p-2.5 rounded-lg border border-[var(--border-subtle)] text-[11px]">
                          <p className="text-[var(--text-secondary)]">
                            {m.periodApplicable ? 'Trong kỳ đã chọn' : 'Hiện trạng tại thời điểm đọc'}
                          </p>
                          {m.numerator != null && m.denominator != null && (
                            <p className="text-[var(--text-secondary)] font-medium">
                              Số đo phân đoạn: {m.numerator}/{m.denominator} đoạn
                            </p>
                          )}
                          {m.reasonCodes.length > 0 && (
                            <p className="text-amber-700 dark:text-amber-300">{reasonText(m.reasonCodes)}</p>
                          )}
                          <p className="text-[var(--text-muted)] font-mono text-[10px]">
                            {m.sourceRefs.length} tham chiếu nguồn
                          </p>
                        </div>
                      </details>
                    </article>
                  )
                })}
              </div>
            )
          })()}

          {/* Khối xem chi tiết chỉ số và timeline */}
          <details className="office-reporting-panel p-4 space-y-4">
            <summary className="font-sansation font-bold text-sm text-[var(--foreground)] cursor-pointer hover:text-[var(--accent-ink)] transition select-none flex items-center justify-between">
              <span>Xem thêm chỉ số và nguồn dữ liệu</span>
              <span className="text-xs font-normal text-[var(--text-muted)]">Mở rộng bảng số đo &amp; lịch sử kiểm định</span>
            </summary>

            <div className="space-y-5 pt-3">
              {/* Toàn bộ chỉ số */}
              <div className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-4 overflow-x-auto space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <h3 className="font-bold text-sm text-[var(--foreground)]">Toàn bộ chỉ số</h3>
                  {data.summary.value && (
                    <span className="text-[11px] text-[var(--text-muted)] font-mono">
                      Đọc lúc {data.summary.value.readAt} · Định nghĩa {data.summary.value.definitionVersion}
                    </span>
                  )}
                </div>
                {state(data.summary, 'chỉ số')}
                {data.summary.value && (
                  <>
                    {data.summary.value.warnings.length > 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">{reasonText(data.summary.value.warnings)}</p>
                    )}
                    {!data.summary.value.metrics.length ? (
                      <p className="text-[var(--text-muted)] py-3">Không có chỉ số trong dữ liệu máy chủ.</p>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-bold uppercase tracking-wider text-[11px] border-b border-[var(--border)]">
                          <tr>
                            <th className="p-2.5">Chỉ số / phạm vi</th>
                            <th className="p-2.5">Giá trị / đơn vị</th>
                            <th className="p-2.5">Tình trạng nguồn</th>
                            <th className="p-2.5">Kỳ / nguồn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {data.summary.value.metrics.map((m, i) => (
                            <tr key={i} className="hover:bg-[var(--surface-hover)] transition">
                              <td className="p-2.5 font-medium text-[var(--foreground)]">
                                {metricLabels[m.code] || m.code}
                                <small className="block text-[var(--text-muted)] font-normal">{metricDimensions(m)}</small>
                              </td>
                              <td className="p-2.5 font-bold font-sansation text-[var(--foreground)]">
                                {metricValue(m)}
                                {m.numerator != null && m.denominator != null && (
                                  <small className="block text-[var(--text-muted)] font-normal font-sans">{m.numerator}/{m.denominator} theo nguồn</small>
                                )}
                              </td>
                              <td className="p-2.5">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  m.availability === 'AVAILABLE'
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                }`}>
                                  {availabilityText(m.availability)}
                                </span>
                                {m.reasonCodes.length > 0 && (
                                  <small className="block text-amber-700 dark:text-amber-300 font-medium mt-0.5">{reasonText(m.reasonCodes)}</small>
                                )}
                              </td>
                              <td className="p-2.5 text-[var(--text-secondary)]">
                                <span>{m.periodApplicable ? 'Có áp dụng khoảng thời gian' : 'Hiện trạng, không áp dụng kỳ'}</span>
                                <span className="block text-[11px] text-[var(--text-muted)] font-mono">· {m.sourceRefs.length} tham chiếu</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
              </div>

              {/* Chi tiết chỉ số */}
              <div className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-4 overflow-x-auto space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[var(--foreground)]">Chi tiết chỉ số</span>
                    <div className="min-w-[220px]">
                      <select
                        aria-label="Metric chi tiết"
                        value={data.metric}
                        onChange={e => data.setMetric(e.target.value as ReportMetric)}
                        className="w-full bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-xl h-9 px-3 text-xs font-medium focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:opacity-50 cursor-pointer"
                      >
                        {Object.entries(metricLabels).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {data.items.value && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {availabilityText(data.items.value.availability.availability)}
                      {data.items.value.availability.reasonCodes.length > 0 && ` · ${reasonText(data.items.value.availability.reasonCodes)}`}
                    </span>
                  )}
                </div>

                <input type="search" aria-label="Tìm dòng chỉ số" placeholder="Tìm theo mã, loại hoặc trạng thái"
                  className="rg-field w-full sm:w-auto" maxLength={255} value={data.itemSearch}
                  onChange={e => data.setItemSearch(e.target.value)} />
                <ReportItemSort value={data.itemSort} onChange={data.setItemSort} />
                {state(data.items, 'chi tiết')}
                {data.items.value && (
                  <>
                    {!data.items.value.items.length ? (
                      <p className="text-[var(--text-muted)] py-3">Chưa có bản ghi chi tiết trong phạm vi này; không suy thành số đo 0.</p>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-bold uppercase tracking-wider text-[11px] border-b border-[var(--border)]">
                          <tr>
                            <th className="p-2.5">STT</th>
                            <th className="p-2.5">Nguồn / mã tham chiếu</th>
                            <th className="p-2.5">Trạng thái</th>
                            <th className="p-2.5">Số đo từ nguồn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {data.items.value.items.map((r, index) => (
                            <tr key={r.id} className="hover:bg-[var(--surface-hover)] transition">
                              <td className="p-2.5 tabular-nums">{index + 1}</td>
                              <td className="break-all p-2.5 font-medium text-[var(--foreground)]">
                                <span>{r.type}</span>
                                {r.displayCode && <span className="block">{r.displayCode}</span>}
                                {r.sourceTime && <small className="block text-[var(--text-muted)]">{reportTime(r.sourceTime)} (UTC+7)</small>}
                                <details className="mt-0.5">
                                  <summary className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--accent-ink)]">Tham chiếu</summary>
                                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">{r.id}</span>
                                </details>
                                <small className="block text-[var(--text-muted)]">{r.band || ''}</small>
                              </td>
                              <td className="p-2.5">
                                <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-semibold text-[11px] border border-[var(--border)]">
                                  {r.status || 'Chưa có trạng thái'}
                                </span>
                                <details className="mt-0.5">
                                  <summary className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--accent-ink)]">Phiên bản nguồn</summary>
                                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">{r.version}</span>
                                </details>
                              </td>
                              <td className="p-2.5 text-[var(--text-secondary)] font-medium">
                                {r.sizeBytes != null ? (
                                  <span>{r.sizeBytes.toLocaleString('vi-VN')} byte</span>
                                ) : r.measurementType ? (
                                  <span>
                                    {r.measurementType} · {r.unit || 'Chưa có đơn vị'} · Bias {r.bias ?? '—'} · MAE {r.mae ?? '—'} · RMSE {r.rmse ?? '—'} · Dùng {r.used ?? '—'} · Loại {r.excluded ?? '—'}
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)] italic">Chưa có số đo trong bản ghi</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
                {data.items.value?.repeatedCursor && <p role="alert">Máy chủ trả lại trang chỉ số đã đọc. Hãy tải lại.</p>}
                {data.items.value && data.items.hasMore && !data.items.value.repeatedCursor && <button type="button"
                  className="rg-field" disabled={data.items.fetching} onClick={() => { void data.items.loadMore() }}>Tải thêm dòng chỉ số</button>}
              </div>

              {/* Lịch sử nguồn */}
              <details className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-4 space-y-3">
                <summary className="font-bold text-xs text-[var(--foreground)] cursor-pointer hover:text-[var(--accent-ink)] transition select-none">
                  Lịch sử nguồn báo cáo
                </summary>
                <div className="flex flex-wrap gap-2">
                  <input type="search" aria-label="Tìm lịch sử nguồn báo cáo" placeholder="Tìm người thực hiện, hành động hoặc mã nguồn"
                    className="rg-field w-full sm:w-auto" maxLength={255} value={data.timelineSearch}
                    onChange={e => data.setTimelineSearch(e.target.value)} />
                  <label>Mã hành động (đúng hoa thường)
                    <input className="rg-field" maxLength={100} autoCapitalize="none" spellCheck={false}
                      value={data.timelineAction} onChange={e => data.setTimelineAction(e.target.value)} />
                  </label>
                </div>
                {state(data.timeline, 'lịch sử')}
                {data.timeline.value && (
                  <div className="pt-2 space-y-2">
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {availabilityText(data.timeline.value.availability.availability)} · {reasonText(data.timeline.value.availability.reasonCodes)}
                    </p>
                    {data.timeline.value.geometryFiltered && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 p-2 rounded-lg border border-amber-500/25">
                        Lịch sử là toàn dự án trong kỳ; không lọc theo tuyến/bộ/đoạn.
                      </p>
                    )}
                    {data.timeline.value.items.length ? (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {data.timeline.value.items.map((r, index) => (
                          <div key={timelineEventKey(r)} className="py-2.5 text-xs text-[var(--foreground)] flex flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="w-7 shrink-0 tabular-nums text-[var(--text-muted)]" aria-label={`STT ${index + 1}`}>{index + 1}.</span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">{reportTime(r.occurredAt)} (UTC+7)</span>
                              <span className="font-semibold text-[var(--foreground)]">{timelineActorName(r)}</span>
                              <span className="px-1.5 py-0.5 rounded bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)] text-[10px] font-bold">
                                {r.action}
                              </span>
                            </div>
                            {r.displayCode && <span>{r.displayCode}</span>}
                            {r.previousState && <span>Trạng thái trước · {r.previousState}</span>}
                            {r.nextState && <span>Trạng thái sau · {r.nextState}</span>}
                            <span className="text-[var(--text-secondary)] pl-2">
                              {r.summary || 'Chưa có mô tả'} · <span className="font-mono text-[11px]">{r.source.type}: {r.source.id}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--text-muted)] py-2">Chưa có sự kiện từ nguồn lịch sử được hỗ trợ trong kỳ.</p>
                    )}
                  </div>
                )}
                {data.timeline.value?.repeatedCursor && <p role="alert">Máy chủ trả lại trang lịch sử đã đọc. Hãy tải lại.</p>}
                {data.timeline.value && data.timeline.hasMore && !data.timeline.value.repeatedCursor && <button type="button"
                  className="rg-field" disabled={data.timeline.fetching} onClick={() => { void data.timeline.loadMore() }}>Tải thêm sự kiện</button>}
              </details>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
