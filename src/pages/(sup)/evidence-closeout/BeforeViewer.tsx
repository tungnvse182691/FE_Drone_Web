import React from 'react'
import { CaseItem } from './types'
import { EvidencePhoto } from './EvidencePhoto'
import { NO_DATA, fmtTime } from './acceptanceLabels'

export interface BeforeViewerProps {
  currentItem: CaseItem
}

export const BeforeViewer: React.FC<BeforeViewerProps> = ({ currentItem }) => {
  const ref = currentItem.before_ref
  const dimensions = [
    currentItem.depth_cm != null ? `Sâu ${currentItem.depth_cm} cm` : null,
    currentItem.area_m2 != null ? `S = ${currentItem.area_m2} m²` : null,
  ].filter(Boolean).join(' • ')
  return (
    <section aria-label="Ảnh trước sửa chữa" data-evidence-purpose="BEFORE" className="flex flex-col bg-[var(--surface-raised)] rounded-xl overflow-hidden border border-[var(--border)] shadow-2xs">
      {/* Tiêu đề cột */}
      <div className="px-4 py-3 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--danger)]" />
          <span className="text-xs text-[var(--foreground)] font-semibold tracking-wide">
            Ảnh trước sửa chữa
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25">
          Khiếm khuyết ban đầu
        </span>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-slate-950">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Hiện trạng hư hỏng mặt đường trước khi sửa chữa" emptyText="Bản nộp hiện hành chưa có ảnh trước" fit="contain" />

        {/* HUD Định vị trên ảnh (chỉ hiện khi có dữ liệu) */}
        {currentItem.chainage && currentItem.chainage !== NO_DATA && (
          <div className="absolute top-3 left-3 bg-[var(--surface-raised)]/95 px-2.5 py-1 rounded-md text-xs text-[var(--foreground)] shadow-2xs flex items-center gap-1.5 border border-[var(--border)] font-medium">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            <span>{currentItem.chainage}</span>
          </div>
        )}
      </div>

      {/* Thông tin đối chứng phẳng */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface-raised)]">
        <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
          <span>
            Nguồn ảnh: <strong className="text-[var(--foreground)] font-medium">{currentItem.before_source}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
          <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Thời gian ghi nhận</span>
            <span className="font-medium text-[var(--foreground)] mt-0.5 block">{ref?.capturedAt ? fmtTime(ref.capturedAt) : NO_DATA}</span>
          </div>
          {currentItem.before_gps !== NO_DATA && currentItem.before_gps !== 'Chưa có tọa độ' && <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Tọa độ GPS</span>
            <span className="font-mono font-medium text-[var(--foreground)] mt-0.5 block truncate" title={currentItem.before_gps}>
              {currentItem.before_gps}
            </span>
          </div>}
          {dimensions && <div>
            <span className="text-[var(--text-muted)] block text-[11px] font-medium">Kích thước ban đầu</span>
            <span className="font-medium text-[var(--foreground)] mt-0.5 block">{dimensions}</span>
          </div>}
        </div>
      </div>
    </section>
  )
}
export default BeforeViewer
