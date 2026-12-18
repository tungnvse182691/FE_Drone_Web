import type { Metric } from '../../../api/services/projectReportingService'
import { formatQuantity } from '../../../utils/formatQuantity'
import { availabilityLabel, explainReasons, label } from './reportMenuLabels'
import { readAcceptanceRate, readStatusCount } from './reportOverviewMetrics'

export function ReportOverview({ metrics, hasPeriod }: { metrics: Metric[]; hasPeriod: boolean }) {
  const reports = metrics.find(row => row.code === 'reportsReceived')
  const defects = metrics.find(row => row.code === 'projectDistinctDefects')
  const defectStatuses = metrics.filter(row => row.code === 'defectsByStatus')
  const repairStatuses = metrics.filter(row => row.code === 'repairItemsByStatus')
  const acceptance = metrics.find(row => row.code === 'repairAcceptanceRate')
  const rate = readAcceptanceRate(acceptance)
  const period = hasPeriod ? 'Theo kỳ đã chọn' : 'Toàn bộ thời gian'
  const snapshot = 'Hiện trạng'
  const confirmed = readStatusCount(repairStatuses, 'CONFIRMED')
  const cards = [
    { title: 'Phản ánh tiếp nhận', scope: period, value: reports?.value, metric: reports },
    { title: 'Tổng khiếm khuyết', scope: 'Toàn dự án · Hiện trạng', value: defects?.value, metric: defects },
    { title: 'Khiếm khuyết đang mở', scope: snapshot, value: readStatusCount(defectStatuses, 'OPEN') },
    { title: 'Hạng mục đang sửa chữa', scope: snapshot, value: null, detail: 'Nguồn hiện tại chưa phân loại hạng mục đang thi công.' },
    { title: 'Hạng mục đã nghiệm thu', scope: snapshot, value: confirmed },
    { title: 'Tỷ lệ nghiệm thu', scope: period, value: rate, suffix: '%', metric: acceptance },
  ]
  const bars = defectStatuses.filter(row => row.dimensions.status && row.value != null && row.availability !== 'UNAVAILABLE')
  const maxCount = Math.max(1, ...bars.map(row => row.value ?? 0))
  const hasEmptyInventory = defectStatuses.length === 1 &&
    !defectStatuses[0].dimensions.status && defectStatuses[0].value === 0 && defectStatuses[0].availability === 'AVAILABLE'
  const incompleteDefects = defectStatuses.find(row => row.availability !== 'AVAILABLE')

  return <>
    <dl className="panel office-report-cards" aria-label="Chỉ số chính">
      {cards.map(({ title, scope, value, suffix, detail, metric }) => (
        <div key={title} className="min-w-0">
          <dt className="text-sm font-semibold text-[var(--muted)]">{title}</dt>
          <dd className={value == null ? 'mt-2 text-sm font-semibold text-[var(--muted)]' : 'mt-1 text-3xl font-bold tabular-nums text-[var(--ink)]'}>
            {formatQuantity(metric?.availability === 'UNAVAILABLE' ? null : value)}{value != null && suffix}
          </dd>
          <p className="mt-1 text-xs text-[var(--muted)]">{scope}</p>
          {detail && <p className="mt-1 text-xs text-[var(--muted)]">{detail}</p>}
          {!!metric?.reasonCodes.length && <p className="mt-1 text-xs text-[var(--warn)]">{explainReasons(metric.reasonCodes)}</p>}
          {metric?.availability === 'PARTIAL' && <p className="mt-1 text-xs text-[var(--warn)]">{availabilityLabel(metric.availability)}</p>}
        </div>
      ))}
    </dl>
    <div className="office-report-analysis">
      <section className="office-reporting-panel">
        <header className="office-reporting-section-head"><h2>Tình trạng khiếm khuyết</h2></header>
        <div className="p-4">
          {bars.length ? <ul className="mt-3 space-y-3">
            {bars.map((row, index) => <li key={index}>
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="text-[var(--muted)]">{label(row.dimensions.status)}</span>
                <span className="font-semibold tabular-nums text-[var(--ink)]">{formatQuantity(row.value)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--soft)]" aria-hidden="true">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(row.value ?? 0) / maxCount * 100}%` }} />
              </div>
            </li>)}
          </ul> : <p className="mt-2 text-sm text-[var(--muted)]">{hasEmptyInventory ? 'Chưa có khiếm khuyết trong phạm vi này.' : 'Chưa có dữ liệu theo trạng thái.'}</p>}
          {incompleteDefects && <p className="mt-2 text-xs text-[var(--warn)]">{explainReasons(incompleteDefects.reasonCodes) || availabilityLabel(incompleteDefects.availability)}</p>}
        </div>
      </section>
      <section className="office-reporting-panel">
        <header className="office-reporting-section-head"><h2>Tiến độ nghiệm thu</h2></header>
        <div className="p-4">
          {rate != null ? <>
            <p className="mt-2 text-xs text-[var(--muted)]">{period}</p>
            <progress className="mt-2 h-2 w-full accent-[var(--accent)]" aria-label="Tỷ lệ nghiệm thu" max={100} value={rate} />
          </> : <p className="mt-2 text-sm text-[var(--muted)]">{acceptance?.reasonCodes.length ? explainReasons(acceptance.reasonCodes) : 'Chưa có dữ liệu nghiệm thu.'}</p>}
        </div>
      </section>
    </div>
  </>
}
