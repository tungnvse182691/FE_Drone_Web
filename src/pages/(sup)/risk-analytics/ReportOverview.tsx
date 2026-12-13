import type { Metric } from '../../../api/services/projectReportingService'
import { formatQuantity } from '../../../utils/formatQuantity'
import { availabilityLabel, explainReasons } from './reportMenuLabels'
import { readAcceptanceRate, readStatusCount } from './reportOverviewMetrics'

export function ReportOverview({ metrics, hasPeriod }: { metrics: Metric[]; hasPeriod: boolean }) {
  const reports = metrics.find(row => row.code === 'reportsReceived')
  const defects = metrics.find(row => row.code === 'projectDistinctDefects')
  const defectStatuses = metrics.filter(row => row.code === 'defectsByStatus')
  const repairStatuses = metrics.filter(row => row.code === 'repairItemsByStatus')
  const acceptance = metrics.find(row => row.code === 'repairAcceptanceRate')
  const acceptanceSupported = !!acceptance && acceptance.availability !== 'UNAVAILABLE'
  const rate = acceptanceSupported ? readAcceptanceRate(acceptance) : null
  const period = hasPeriod ? 'Theo kỳ đã chọn' : 'Toàn bộ thời gian'
  const snapshot = 'Hiện trạng'
  const confirmed = readStatusCount(repairStatuses, 'CONFIRMED')
  const openDefects = readStatusCount(defectStatuses, 'OPEN')

  const rawCards: Array<{
    title: string
    scope: string
    value: number | null | undefined
    suffix?: string
    metric?: Metric
    supported: boolean
  }> = [
    { title: 'Phản ánh tiếp nhận', scope: period, value: reports?.value, metric: reports, supported: !reports || reports.availability !== 'UNAVAILABLE' },
    { title: 'Tổng khiếm khuyết', scope: 'Toàn dự án · Hiện trạng', value: defects?.value, metric: defects, supported: !defects || defects.availability !== 'UNAVAILABLE' },
    { title: 'Khiếm khuyết đang mở', scope: snapshot, value: openDefects, supported: openDefects !== null },
    { title: 'Hạng mục đã nghiệm thu', scope: snapshot, value: confirmed, supported: confirmed !== null },
    ...(acceptanceSupported
      ? [{ title: 'Tỷ lệ nghiệm thu', scope: period, value: rate, suffix: '%', metric: acceptance, supported: true }]
      : []),
  ]
  const cards = rawCards.filter(card => card.supported)
  return <>
    {cards.length > 0 ? (
      <dl
        className={`grid grid-cols-2 gap-3 ${cards.length >= 5 ? 'lg:grid-cols-3 2xl:grid-cols-5' : 'lg:grid-cols-4'}`}
        aria-label="Chỉ số chính"
      >
        {cards.map(({ title, scope, value, suffix, metric }) => (
          <div key={title} className="rg-holo-card min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3">
            <dt className="text-sm font-semibold text-[var(--text-secondary)]">{title}</dt>
            <dd className={value == null ? 'mt-2 text-sm font-semibold text-[var(--text-muted)]' : 'mt-1 font-sansation text-3xl font-bold tabular-nums text-[var(--foreground)]'}
              title={metric?.reasonCodes.length ? explainReasons(metric.reasonCodes) : undefined}>
              {formatQuantity(value)}{value != null && suffix}
            </dd>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{scope}</p>
            {metric?.availability === 'PARTIAL' && <p className="mt-1 text-xs text-amber-500">{availabilityLabel(metric.availability)}</p>}
          </div>
        ))}
      </dl>
    ) : (
      <div className="rg-holo-card rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3 text-sm text-[var(--text-secondary)]">
        Các chỉ số KPI chính của dự án này hiện chưa có dữ liệu khả dụng từ máy chủ trong phạm vi đã chọn.
      </div>
    )}
    {acceptanceSupported && (
        <section className="rg-holo-card min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
          <h2 className="font-sansation text-base font-bold text-[var(--foreground)]">Tiến độ nghiệm thu</h2>
          {rate != null ? <>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">{period}</p>
            <progress className="mt-2 h-2 w-full accent-[#f97316]" aria-label="Tỷ lệ nghiệm thu" max={100} value={rate} />
          </> : <p className="mt-2 text-sm text-[var(--text-secondary)]">{acceptance?.reasonCodes.length ? explainReasons(acceptance.reasonCodes) : 'Chưa có dữ liệu nghiệm thu.'}</p>}
        </section>
    )}
  </>
}
