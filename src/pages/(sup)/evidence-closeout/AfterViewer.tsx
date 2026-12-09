import React from 'react'
import { CaseItem } from './types'
import { EvidencePhoto } from './EvidencePhoto'
import { NO_DATA, fmtTime } from './acceptanceLabels'
import { UNVERIFIED_CLAIM_LABEL } from '../../../api/services/acceptanceExecutionTime'
import { Users } from 'lucide-react'

export interface AfterViewerProps {
  currentItem: CaseItem
}

export const AfterViewer: React.FC<AfterViewerProps> = ({ currentItem }) => {
  const ref = currentItem.after_ref
  const execDisplay = currentItem.execution_time_display
  const finishInfo = execDisplay?.finish
  const isUnperformed = execDisplay?.performed === false
  const finished = finishInfo ? finishInfo.displayAt : currentItem.construction_end
  const finishUnverified = finishInfo?.status === 'CLAIMED_UNVERIFIED'
  const finishText = isUnperformed ? 'Chưa thực hiện thi công' : finished ? fmtTime(finished) : NO_DATA
  return (
    <section aria-label="Ảnh sau sửa chữa" data-evidence-purpose="AFTER" className="flex flex-col bg-[var(--surface-raised)] rounded-xl overflow-hidden border border-[var(--border)] shadow-2xs">
      {/* Tiêu đề cột */}
      <div className="px-4 py-3 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--success)]" />
          <span className="text-xs text-[var(--foreground)] font-semibold tracking-wide">
            Ảnh sau sửa chữa
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            Kết thúc thi công: {finishText}{finishUnverified ? ' (khai báo)' : ''}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
            Hồ sơ: {currentItem.status_label}
          </span>
        </div>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-slate-950">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Mặt đường sau khi sửa chữa (ảnh AFTER của bản nộp)" emptyText="Chưa có ảnh sau: bản nộp hiện hành không có ảnh AFTER" fit="contain" />
      </div>

      {/* Thông tin đối chứng phẳng */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface-raised)]">
        <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
          <Users aria-hidden size={15} className="text-[var(--text-muted)] shrink-0" />
          <span>
            Đội hiện trường: <strong className="text-[var(--foreground)] font-medium">{currentItem.after_crew}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
          <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Kết thúc thi công</span>
            <span className="font-medium text-[var(--foreground)] mt-0.5 block">{finishText}</span>
            {finishUnverified && (
              <span className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 block">{UNVERIFIED_CLAIM_LABEL}</span>
            )}
            {finishInfo?.status === 'SERVER_ONLY' && finishInfo.serverReceivedAt && (
              <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">
                Máy chủ tiếp nhận: {fmtTime(finishInfo.serverReceivedAt)}
              </span>
            )}
          </div>
          <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Thời điểm nộp</span>
            <span className="font-medium text-[var(--foreground)] mt-0.5 block">{currentItem.submitted_at ? fmtTime(currentItem.submitted_at) : NO_DATA}</span>
          </div>
          {currentItem.after_gps !== NO_DATA && currentItem.after_gps !== 'Chưa có tọa độ' && <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Tọa độ GPS</span>
            <span className="font-mono font-medium text-[var(--foreground)] mt-0.5 block truncate" title={currentItem.after_gps}>
              {currentItem.after_gps}
            </span>
          </div>}
        </div>
      </div>
    </section>
  )
}
export default AfterViewer
