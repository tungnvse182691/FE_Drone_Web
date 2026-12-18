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
    <section aria-label="Ảnh trước sửa chữa" data-evidence-purpose="BEFORE" className="flex flex-col bg-white rounded-xl overflow-hidden border border-stone-200 shadow-2xs">
      {/* Tiêu đề cột */}
      <div className="px-4 py-3 bg-[var(--soft)] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--bad)]"></span>
          <span className="text-xs text-stone-900 font-semibold uppercase tracking-wider">
            Ảnh trước sửa chữa
          </span>
        </div>
        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--bad)]/10 text-[var(--bad)] border border-rose-200">
          Khiếm khuyết ban đầu
        </span>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-stone-900">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Hiện trạng hư hỏng mặt đường trước khi sửa chữa" emptyText="Bản nộp hiện hành chưa có ảnh trước" fit="contain" />

        {/* HUD Định vị trên ảnh (chỉ hiện khi có dữ liệu) */}
        {currentItem.chainage && currentItem.chainage !== NO_DATA && (
          <div className="absolute top-3 left-3 bg-[var(--surface)]/95 backdrop-blur-xs px-2.5 py-1 rounded-md text-xs text-[var(--ink)] shadow-2xs flex items-center gap-1.5 border border-[var(--line)] font-medium">
            <span className="material-symbols-outlined text-[15px] text-[var(--brand)]">location_on</span>
            <span>{currentItem.chainage}</span>
          </div>
        )}
      </div>

      {/* Thông tin đối chứng phẳng (Minimalist Grid) */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface)]">
        <div className="flex items-center gap-1.5 text-stone-600">
          <span className="material-symbols-outlined text-[16px] text-stone-400 shrink-0">camera</span>
          <span>
            Nguồn ảnh: <strong className="text-stone-900 font-medium">{currentItem.before_source}</strong>
          </span>
        </div>

        <div className="grid gap-3 pt-2 border-t border-stone-100 text-xs grid-cols-3">
          <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Thời gian ghi nhận</span>
            <span className="font-medium text-stone-800 mt-0.5 block">{ref?.capturedAt ? fmtTime(ref.capturedAt) : NO_DATA}</span>
          </div>
          {currentItem.before_gps !== NO_DATA && currentItem.before_gps !== 'Chưa có tọa độ' && <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Tọa độ GPS</span>
            <span className="font-mono font-medium text-stone-800 mt-0.5 block truncate" title={currentItem.before_gps}>
              {currentItem.before_gps}
            </span>
          </div>}
          {dimensions && <div>
            <span className="text-stone-400 block text-[11px] uppercase tracking-wider font-medium">Kích thước ban đầu</span>
            <span className="font-medium text-stone-800 mt-0.5 block">{dimensions}</span>
          </div>}
        </div>
      </div>
    </section>
  )
}
export default BeforeViewer
