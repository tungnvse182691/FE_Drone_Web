import type { Metric } from '../../../api/services/projectReportingService'
import { formatQuantity } from '../../../utils/formatQuantity'
import { explainReasons } from './reportMenuLabels'
import { readAcceptanceRate, readStatusCount } from './reportOverviewMetrics'

export function ReportOverview({ metrics, hasPeriod }: { metrics: Metric[]; hasPeriod: boolean }) {
  const repairStatuses = metrics.filter(row => row.code === 'repairItemsByStatus')
  const acceptance = metrics.find(row => row.code === 'repairAcceptanceRate')
  const acceptanceSupported = !!acceptance && acceptance.availability !== 'UNAVAILABLE'
  const rate = acceptanceSupported ? readAcceptanceRate(acceptance) : null
  const period = hasPeriod ? 'Theo kỳ đã chọn' : 'Toàn bộ thời gian'
  const snapshot = 'Hiện trạng'
  const confirmed = readStatusCount(repairStatuses, 'CONFIRMED')

  const rawCards: Array<{
    title: string
    scope: string
    value: number | null | undefined
    suffix?: string
    metric?: Metric
    supported: boolean
  }> = [
    { title: 'Hạng mục đã nghiệm thu', scope: snapshot, value: confirmed, supported: confirmed !== null },
    ...(acceptanceSupported
      ? [{ title: 'Tỷ lệ nghiệm thu', scope: period, value: rate, suffix: '%', metric: acceptance, supported: true }]
      : []),
  ]
  const cards = rawCards.filter(card => card.supported)
  return <>
    {cards.length > 0 && (
      <dl
        className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]"
        aria-label="Chỉ số chính"
      >
        {cards.map(({ title, scope, value, suffix, metric }) => (
          <div key={title} className="rg-holo-card min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3">
            <dt className="text-sm font-semibold text-[var(--text-secondary)]">{title}</dt>
            <dd className={value == null ? 'mt-2 text-sm font-semibold text-[var(--text-muted)]' : 'mt-1 font-sansation text-3xl font-bold tabular-nums text-[var(--foreground)]'}
              title={metric?.availability !== 'PARTIAL' && metric?.reasonCodes.length ? explainReasons(metric.reasonCodes) : undefined}>
              {formatQuantity(value)}{value != null && suffix}
            </dd>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{scope}</p>
          </div>
        ))}
      </dl>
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
