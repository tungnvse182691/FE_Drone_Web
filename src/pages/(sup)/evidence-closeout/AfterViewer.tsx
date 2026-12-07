import React from 'react'
import { CaseItem } from './types'
import { EvidencePhoto } from './EvidencePhoto'
import { NO_DATA, fmtTime } from './acceptanceLabels'
import { Icon } from '../../../components/ui/Icon'

export interface AfterViewerProps {
  currentItem: CaseItem
}

export const AfterViewer: React.FC<AfterViewerProps> = ({ currentItem }) => {
  const ref = currentItem.after_ref
  const finished = currentItem.construction_end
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
            Kết thúc thi công: {finished ? fmtTime(finished) : NO_DATA}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
            Hồ sơ: {currentItem.status_label}
          </span>
        </div>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-slate-950">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Mặt đường sau khi sửa chữa (ảnh AFTER của bản nộp)" emptyText="Chưa có ảnh sau: bản nộp hiện hành không có ảnh AFTER" fit="contain" />

        {/* HUD Crew */}
        <div className="absolute top-3 left-3 bg-[var(--surface-raised)]/95 px-2.5 py-1 rounded-md text-xs text-[var(--foreground)] shadow-2xs flex items-center gap-1.5 border border-[var(--border)] font-medium max-w-[85%]">
          <Icon name="engineering" size={14} className="text-[var(--accent-ink)] shrink-0" />
          <span className="truncate">{currentItem.after_crew}</span>
        </div>
      </div>

      {/* Thông tin đối chứng phẳng */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface-raised)]">
        <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
          <Icon name="groups" size={15} className="text-[var(--text-muted)] shrink-0" />
          <span>
            Đội hiện trường: <strong className="text-[var(--foreground)] font-medium">{currentItem.after_crew}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
          <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Kết thúc thi công</span>
            <span className="font-medium text-[var(--foreground)] mt-0.5 block">{finished ? fmtTime(finished) : NO_DATA}</span>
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
