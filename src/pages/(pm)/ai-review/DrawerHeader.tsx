import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'

export interface DrawerHeaderProps {
  sourceLabel?: string
  selectedCase: TriageCase
  onOpenPhotoZoomModal: () => void
  handleClose?: () => void
}

export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  selectedCase,
  sourceLabel = selectedCase.source_label,
  onOpenPhotoZoomModal,
  handleClose,
}) => {
  const isLinkedCase = selectedCase.case_status === 'LINKED'
  const formattedSourceDetail = (selectedCase.source_detail || 'Phản ánh sự cố mặt đường')
    .replace('EXISTING_EVIDENCE', 'Bằng chứng hiện trường')
    .replace('FIELD', 'Đo đạc thực địa')
    .replace('DRONE', 'Khảo sát bay Drone')

  return (
    <div className="flex items-center justify-between p-5 border-b border-brand-goldMuted bg-brand-gold sticky top-0 z-10 shrink-0">
      <div className="flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/90 flex items-center justify-center text-brand-gold shadow-2xs shrink-0">
          <Icon name="description" size={20} className="text-brand-gold" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-base text-brand-dark">{isLinkedCase ? `Lịch sử hồ sơ ${selectedCase.code}` : 'Hồ Sơ Thẩm Định'}</span>
            {(isLinkedCase || selectedCase.master_case_id) && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                Đã gộp trùng
              </span>
            )}
            {selectedCase.linked_report_ids && selectedCase.linked_report_ids.length > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                Hồ sơ gốc ({selectedCase.linked_report_ids.length})
              </span>
            )}
          </div>
          <p className="text-xs text-brand-dark mt-0.5">
            Tạo hồ sơ lúc {selectedCase.created_at && Number.isFinite(Date.parse(selectedCase.created_at)) ? new Date(selectedCase.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'chưa có thời gian'}
            {!isLinkedCase && ` • ${sourceLabel} • ${formattedSourceDetail}`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-slate-400">
        {!isLinkedCase && <button
          onClick={onOpenPhotoZoomModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          title="Mở rộng chi tiết"
          type="button"
        >
          <Icon name="fullscreen" size={16} />
          <span>Phóng to ảnh</span>
        </button>}
        {handleClose && (
          <button
            onClick={handleClose}
            className="p-1.5 rounded-xl hover:bg-white/40 text-brand-dark focus-visible:ring-2 focus-visible:ring-brand-dark transition-colors cursor-pointer"
            title="Đóng hồ sơ thẩm định"
            type="button"
          >
            <Icon name="close" size={20} />
          </button>
        )}
      </div>
    </div>
  )
}
