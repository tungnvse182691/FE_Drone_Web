import React from 'react'
import { CaseItem } from './types'
import { fieldMeasurementName } from '../../(pm)/field-tasks/FieldSubmissionBlock'
import { NO_DATA, fmtTime } from './acceptanceLabels'
import { Icon } from '../../../components/ui/Icon'

export interface TechnicalCriteriaCardProps {
  currentItem: CaseItem
  isSupervisorView: boolean
  onAcceptItem: () => void
}

export const TechnicalCriteriaCard: React.FC<TechnicalCriteriaCardProps> = ({
  currentItem
}) => {
  const measurements = currentItem.measurements || []
  const supplement = currentItem.pending_step === 'SUPPLEMENT'
  return (
    <section className="bg-[var(--surface-raised)] rounded-xl p-4 border border-[var(--border)] shadow-2xs space-y-3">
      {/* Tiêu đề: chỉ nêu dữ liệu đối chiếu có nguồn, không nêu kết luận đạt/không đạt */}
      <div className="pb-2 border-b border-[var(--border-subtle)]">
        <h2 className="font-bold text-base text-[var(--foreground)] flex items-center gap-2 font-sansation">
          <Icon name="description" size={18} className="text-[var(--accent-ink)] shrink-0" />
          <span>Đối chiếu bản nộp &amp; hồ sơ nghiệm thu</span>
        </h2>
      </div>

      {/* Cần bổ sung hồ sơ (PM review SUPPLEMENT) — khác với yêu cầu sửa lại */}
      {supplement && (
        <div className="p-3 bg-sky-500/10 border border-sky-500/25 rounded-lg text-xs space-y-1" role="status">
          <div className="flex items-center gap-1.5 text-sky-800 dark:text-sky-300 font-semibold">
            <Icon name="upload_file" size={16} className="shrink-0" />
            <span>PM đã yêu cầu bổ sung hồ sơ — đang chờ đội hiện trường nộp bản bổ sung</span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Đang xem bản nộp #{currentItem.submission_revision ?? '—'} (lần thi công #{currentItem.attempts_count ?? '—'}). Nội dung yêu cầu bổ sung do PM nhập đã được gửi cho đội hiện trường; BE chưa có API cho PM/Giám sát đọc lại nội dung này.
          </p>
        </div>
      )}

      {/* Cần sửa lại (hiệu chỉnh/correction sau quyết định) */}
      {currentItem.status === 'REWORK_REQUIRED' && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-lg space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--danger)] font-semibold">
            <Icon name="error" size={16} className="shrink-0" />
            <span>Hạng mục cần sửa lại (quyết định hiệu chỉnh của BE)</span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--foreground)]">Lý do:</strong> {currentItem.rework_reason || `${NO_DATA} (BE chưa trả lý do ở màn này)`}
          </p>
        </div>
      )}

      {currentItem.load_notes && currentItem.load_notes.length > 0 && (
        <div role="alert" className="p-2.5 text-[11px] text-[var(--danger)] bg-rose-500/10 border border-rose-500/25 rounded-lg space-y-0.5">
          {currentItem.load_notes.map((n, i) => (<div key={i}>{n}</div>))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {/* Số đo trong bản nộp */}
        <div className="bg-[var(--surface-subtle)] p-3 rounded-lg border border-[var(--border-subtle)] space-y-1.5">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] block">Số đo trong bản nộp</span>
          {!currentItem.submission_id ? (
            <p className="text-[var(--text-secondary)]">{NO_DATA}: chưa có bản nộp.</p>
          ) : measurements.length === 0 ? (
            <p className="text-[var(--text-secondary)]">Bản nộp không có số đo.</p>
          ) : (
            <ul className="space-y-1 text-[var(--foreground)]">
              {measurements.map((m, i) => (
                <li key={i} className="leading-snug">
                  <span className="font-medium">{fieldMeasurementName(undefined, m.type)}</span>:{' '}
                  {m.state === 'KNOWN' && m.value != null ? `${m.value} ${m.unit || ''}`.trim() : `Chưa xác định${m.unknownReason ? ` (${m.unknownReason})` : ''}`}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Mốc thời gian */}
        <div className="bg-[var(--surface-subtle)] p-3 rounded-lg border border-[var(--border-subtle)] space-y-1.5">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] block">Mốc thời gian</span>
          <div className="space-y-0.5 text-[var(--text-secondary)]">
            <div>Bắt đầu thi công: <strong className="font-medium text-[var(--foreground)]">{fmtTime(currentItem.construction_start)}</strong></div>
            <div>Kết thúc thi công: <strong className="font-medium text-[var(--foreground)]">{fmtTime(currentItem.construction_end)}</strong></div>
            <div>Thời điểm nộp: <strong className="font-medium text-[var(--foreground)]">{fmtTime(currentItem.submitted_at)}</strong></div>
          </div>
        </div>
      </div>
    </section>
  )
}
export default TechnicalCriteriaCard
