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
    <section aria-label="Ảnh trước sửa chữa" data-evidence-purpose="BEFORE" className="flex flex-col bg-white rounded-xl overflow-hidden border border-slate-200 shadow-2xs">
      {/* Tiêu đề cột */}
      <div className="px-4 py-3 bg-[#F8F9FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#E5484D]"></span>
          <span className="text-xs text-slate-900 font-semibold uppercase tracking-wider">
            Ảnh trước sửa chữa
          </span>
        </div>
        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#FDECEC] text-[#E5484D] border border-rose-200">
          Khiếm khuyết ban đầu
        </span>
      </div>

      {/* Vùng hiển thị ảnh */}
      <div className="relative group aspect-video w-full overflow-hidden bg-slate-900">
        <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt="Hiện trạng hư hỏng mặt đường trước khi sửa chữa" emptyText="Bản nộp hiện hành chưa có ảnh trước" fit="contain" />

        {/* HUD Định vị trên ảnh (chỉ hiện khi có dữ liệu) */}
        {currentItem.chainage && currentItem.chainage !== NO_DATA && (
          <div className="absolute top-3 left-3 bg-[var(--surface-raised)]/95 backdrop-blur-xs px-2.5 py-1 rounded-md text-xs text-[var(--foreground)] shadow-2xs flex items-center gap-1.5 border border-[var(--border)] font-medium">
            <span className="material-symbols-outlined text-[15px] text-[var(--accent-ink)]">location_on</span>
            <span>{currentItem.chainage}</span>
          </div>
        )}
      </div>

      {/* Thông tin đối chứng phẳng (Minimalist Grid) */}
      <div className="p-4 space-y-3 text-xs bg-[var(--surface-raised)]">
        <div className="flex items-center gap-1.5 text-slate-600">
          <span className="material-symbols-outlined text-[16px] text-slate-400 shrink-0">camera</span>
          <span>
            Nguồn ảnh: <strong className="text-slate-900 font-medium">{currentItem.before_source}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px] uppercase tracking-wider font-medium">Thời gian ghi nhận</span>
            <span className="font-medium text-slate-800 mt-0.5 block">{ref?.capturedAt ? fmtTime(ref.capturedAt) : NO_DATA}</span>
          </div>
          {currentItem.before_gps !== NO_DATA && currentItem.before_gps !== 'Chưa có tọa độ' && <div>
            <span className="text-slate-400 block text-[11px] uppercase tracking-wider font-medium">Tọa độ GPS</span>
            <span className="font-mono font-medium text-slate-800 mt-0.5 block truncate" title={currentItem.before_gps}>
              {currentItem.before_gps}
            </span>
          </div>}
          {dimensions && <div>
            <span className="text-slate-400 block text-[11px] uppercase tracking-wider font-medium">Kích thước ban đầu</span>
            <span className="font-medium text-slate-800 mt-0.5 block">{dimensions}</span>
          </div>}
        </div>
      </div>
    </section>
  )
}
export default BeforeViewer
