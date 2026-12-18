import React from 'react'
import { CaseItem } from './types'
import { EvidencePhoto } from './EvidencePhoto'
import { NO_DATA, fmtTime } from './acceptanceLabels'

export interface AfterViewerProps {
  currentItem: CaseItem
}

export const AfterViewer: React.FC<AfterViewerProps> = ({ currentItem }) => {
  const ref = currentItem.after_ref
  const finished = currentItem.construction_end
  return (
    <section aria-label="Ảnh sau sửa chữa" data-evidence-purpose="AFTER" className="flex flex-col bg-white rounded-xl overflow-hidden border border-stone-200 shadow-2xs">
      {/* Tiêu đề cột */}
      <div className="px-4 py-3 bg-[var(--soft)] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--good)]"></span>
          <span className="text-xs text-stone-900 font-semibold uppercase tracking-wider">
            Ảnh sau sửa chữa
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--good)]/10 text-[var(--good)] border border-[var(--good)]/25">
            Kết thúc thi công: {finished ? fmtTime(finished) : NO_DATA}
          </span>
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--warn)]/10 text-[var(--warn)] border border-[var(--warn)]/25">
            Hồ sơ: {currentItem.status_label}
          </span>
        </div>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-stone-900">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Mặt đường sau khi sửa chữa (ảnh AFTER của bản nộp)" emptyText="Chưa có ảnh sau: bản nộp hiện hành không có ảnh AFTER" fit="contain" />

        {/* HUD Crew */}
        <div className="absolute top-3 left-3 bg-[var(--surface)]/95 backdrop-blur-xs px-2.5 py-1 rounded-md text-xs text-[var(--ink)] shadow-2xs flex items-center gap-1.5 border border-[var(--line)] font-medium max-w-[85%]">
          <span className="material-symbols-outlined text-[15px] text-[var(--brand)]">engineering</span>
          <span className="truncate">{currentItem.after_crew}</span>
        </div>
      </div>

      {/* Thông tin đối chứng phẳng (Minimalist Grid) */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface)]">
        <div className="flex items-center gap-1.5 text-stone-600">
          <span className="material-symbols-outlined text-[16px] text-stone-400 shrink-0">groups</span>
          <span>
            Đội hiện trường: <strong className="text-stone-900 font-medium">{currentItem.after_crew}</strong>
          </span>
        </div>

        <div className="grid gap-3 pt-2 border-t border-stone-100 text-xs grid-cols-3">
          <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Kết thúc thi công</span>
            <span className="font-medium text-stone-800 mt-0.5 block">{finished ? fmtTime(finished) : NO_DATA}</span>
          </div>
          <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Thời điểm nộp</span>
            <span className="font-medium text-stone-800 mt-0.5 block">{currentItem.submitted_at ? fmtTime(currentItem.submitted_at) : NO_DATA}</span>
          </div>
          {currentItem.after_gps !== NO_DATA && currentItem.after_gps !== 'Chưa có tọa độ' && <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Tọa độ GPS</span>
            <span className="font-mono font-medium text-stone-800 mt-0.5 block truncate" title={currentItem.after_gps}>
              {currentItem.after_gps}
            </span>
          </div>}
        </div>
      </div>
    </section>
  )
}
export default AfterViewer
