import React from 'react'
import { MapPin } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RepairItemDetail } from './types'

export interface DefectPhotoModalProps {
  viewingPhotoItem: RepairItemDetail | null
  onClose: () => void
}

export const DefectPhotoModal: React.FC<DefectPhotoModalProps> = ({
  viewingPhotoItem,
  onClose,
}) => {
  return (
    <PageModalSlot
      isOpen={Boolean(viewingPhotoItem)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Chi tiết gói đề xuất', onClick: onClose },
        { label: viewingPhotoItem ? `Ảnh ${viewingPhotoItem.item_code}` : 'Ảnh hiện trường' },
      ]}
      title={viewingPhotoItem ? `${viewingPhotoItem.item_code} · ${viewingPhotoItem.defect_title}` : 'Ảnh hiện trường'}
      subtitle={viewingPhotoItem ? `Lý trình ${viewingPhotoItem.chainage}` : undefined}
      backLabel="Quay lại bảng hạng mục"
      actions={
        <ArcButton variant="secondary" size="sm" onClick={onClose}>
          Đóng ảnh
        </ArcButton>
      }
    >
      {viewingPhotoItem && (
        <div className="rg-holo-card overflow-hidden">
          <div className="relative bg-black flex items-center justify-center overflow-hidden min-h-[380px] max-h-[600px]">
            {viewingPhotoItem.image_url ? (
              <img
                src={viewingPhotoItem.image_url}
                alt={viewingPhotoItem.defect_title}
                className="max-h-[600px] max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-[var(--rg-text-muted)]">
                Chưa có ảnh từ máy chủ cho hạng mục này
              </span>
            )}

            <div className="absolute top-1/4 left-1/3 w-36 h-24 border border-[#f97316] bg-[#f97316]/15 rounded pointer-events-none">
              <span className="absolute -top-5 left-0 bg-[#f97316] text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded shadow">
                {viewingPhotoItem.defect_measurements}
              </span>
            </div>
          </div>

          <div className="p-4 border-t border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--rg-text-secondary)] font-mono text-[11px]">
              <span className="flex items-center gap-1 text-[#f97316] font-semibold">
                <MapPin className="w-3.5 h-3.5" /> GPS: {viewingPhotoItem.gps_coords}
              </span>
              <span>File: {viewingPhotoItem.ortho_code}</span>
              <span>Độ phân giải: {viewingPhotoItem.resolution}</span>
              {viewingPhotoItem.pilot_name && (
                <span>
                  {viewingPhotoItem.pilot_name} ({viewingPhotoItem.drone_model})
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </PageModalSlot>
  )
}
export default DefectPhotoModal
