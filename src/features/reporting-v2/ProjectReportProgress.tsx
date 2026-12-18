import { ArrowUpRight, ClipboardCheck } from 'lucide-react'
import type { Metric } from '../../api/services/projectReportingService'
import { formatQuantity } from '../../utils/formatQuantity'
import { availabilityLabel, explainReasons } from '../../pages/(sup)/risk-analytics/reportMenuLabels'
import { acceptanceProgress } from './presentation'

export function ProjectReportProgress({ metrics, openItems }: {
  metrics: Metric[]
  openItems?: () => void
}) {
  const metric = metrics.find(row => row.code === 'repairAcceptanceRate')
  const progress = acceptanceProgress(metric)
  const percent = progress ? formatQuantity(progress.percent) + '%' : '—'
  const note = metric?.reasonCodes.length
    ? explainReasons(metric.reasonCodes)
    : metric && metric.availability !== 'AVAILABLE' ? availabilityLabel(metric.availability) : ''

  return <div className="office-report-layout">
    <section className="office-reporting-panel">
      <header className="office-reporting-section-head"><h2>Tiến độ nghiệm thu</h2></header>
      <div className="office-ring-body">
        <div className="office-ring" style={{ background: progress
          ? 'conic-gradient(var(--accent) ' + progress.percent + '%, var(--line) 0)'
          : undefined }}>
          <strong>{percent}</strong><small>Tỷ lệ nghiệm thu</small>
        </div>
        {progress?.total != null ? <dl className="office-ring-legend">
          <div><dt>Đã nghiệm thu / Tổng hạng mục</dt><dd>{formatQuantity(progress.accepted)} / {formatQuantity(progress.total)}</dd></div>
          <div><dt>Còn lại</dt><dd>{formatQuantity(progress.remaining)}</dd></div>
        </dl> : <p className="office-report-note">{note || 'Chưa có số liệu tổng hợp về hạng mục nghiệm thu.'}</p>}
      </div>
      {note && progress?.total != null && <p className="office-report-note px-5 pb-4" role="status">{note}</p>}
    </section>
    <section className="office-reporting-panel">
      <header className="office-reporting-section-head"><h2>Hạng mục sửa chữa</h2></header>
      <div className="office-report-row">
        <span className="office-report-icon"><ClipboardCheck size={17} aria-hidden="true" /></span>
        <div>
          <div className="office-report-row-title"><h3>Nghiệm thu sửa chữa</h3><strong>{percent}</strong></div>
          {progress && <div className="office-progress-track" aria-hidden="true"><span style={{ width: progress.percent + '%' }} /></div>}
          {progress?.total != null && <small>Đã nghiệm thu {formatQuantity(progress.accepted)} · Còn lại {formatQuantity(progress.remaining)}</small>}
          {openItems && <button type="button" className="btn mt-2" onClick={openItems}>Xem hạng mục <ArrowUpRight size={15} aria-hidden="true" /></button>}
        </div>
      </div>
    </section>
  </div>
}
