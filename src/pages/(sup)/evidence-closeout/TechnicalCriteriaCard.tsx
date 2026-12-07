import React from 'react'
import { CaseItem } from './types'
import { Icon } from '../../../components/ui/Icon'

export interface TechnicalCriteriaCardProps {
  currentItem: CaseItem
  isSupervisorView: boolean
  onAcceptItem: () => void
}

/**
 * Chỉ hiển thị cảnh báo ngắn gọn khi trạng thái hạng mục ảnh hưởng trực tiếp
 * đến quyết định nghiệm thu (cần bổ sung, cần sửa lại, hoặc cảnh báo thiếu dữ liệu).
 * Không hiển thị khối "Đối chiếu bản nộp & hồ sơ nghiệm thu" thường trực.
 */
export const TechnicalCriteriaCard: React.FC<TechnicalCriteriaCardProps> = ({
  currentItem
}) => {
  const supplement = currentItem.pending_step === 'SUPPLEMENT'
  const rework = currentItem.status === 'REWORK_REQUIRED'
  const hasNotes = Boolean(currentItem.load_notes && currentItem.load_notes.length > 0)

  if (!supplement && !rework && !hasNotes) return null

  return (
    <section className="space-y-2.5 text-xs" aria-label="Lưu ý nghiệm thu">
      {supplement && (
        <div className="p-3 bg-sky-500/10 border border-sky-500/25 rounded-xl space-y-1" role="status">
          <div className="flex items-center gap-1.5 text-sky-800 dark:text-sky-300 font-semibold">
            <Icon name="upload_file" size={15} className="shrink-0" />
            <span>Đang chờ đội hiện trường bổ sung hồ sơ</span>
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Bản nộp #{currentItem.submission_revision ?? '—'} (lần thi công #{currentItem.attempts_count ?? '—'}) đã được PM yêu cầu bổ sung.
          </p>
        </div>
      )}

      {rework && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl space-y-1">
          <div className="flex items-center gap-1.5 text-[var(--danger)] font-semibold">
            <Icon name="error" size={15} className="shrink-0" />
            <span>Hạng mục cần sửa lại</span>
          </div>
          {currentItem.rework_reason && (
            <p className="text-[var(--text-secondary)] leading-relaxed">
              <strong className="text-[var(--foreground)]">Lý do:</strong> {currentItem.rework_reason}
            </p>
          )}
        </div>
      )}

      {hasNotes && (
        <div role="alert" className="p-2.5 text-[11px] text-[var(--danger)] bg-rose-500/10 border border-rose-500/25 rounded-xl space-y-0.5">
          {currentItem.load_notes!.map((n, i) => (<div key={i}>{n}</div>))}
        </div>
      )}
    </section>
  )
}
export default TechnicalCriteriaCard
