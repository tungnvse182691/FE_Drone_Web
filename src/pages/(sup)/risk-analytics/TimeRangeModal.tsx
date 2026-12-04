import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface TimeRangeModalProps {
  isOpen: boolean
  onClose: () => void
  onApply: () => void
}

export const TimeRangeModal: React.FC<TimeRangeModalProps> = ({
  isOpen,
  onClose,
  onApply
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Báo cáo KPI' },
        { label: 'Khung thời gian báo cáo' }
      ]}
      title="Tùy chỉnh khung thời gian báo cáo"
      subtitle="Bộ lọc kỳ trên màn hình lọc theo thời gian tạo hồ sơ kết xuất"
      backLabel="Quay lại báo cáo KPI"
    >
      <div className="rg-holo-card p-6 space-y-4">
        <div className="space-y-3 text-xs">
          <p className="opacity-75">Chưa có nguồn chỉ số KPI theo khung tùy chỉnh. Bộ lọc kỳ trên màn hình chỉ lọc thời gian tạo hồ sơ xuất.</p>
          <div className="space-y-1">
            <label className="font-medium block">Từ ngày</label>
            <input
              type="date"
              disabled title="Chưa có nguồn KPI theo kỳ"
              className="rg-input w-full px-3 py-2 rounded-lg font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium block">Đến ngày</label>
            <input
              type="date"
              disabled title="Chưa có nguồn KPI theo kỳ"
              className="rg-input w-full px-3 py-2 rounded-lg font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium block">Chu kỳ phân tích định kỳ</label>
            <select disabled className="rg-input w-full px-3 py-2 rounded-lg font-medium">
              <option>Theo Quý (3 tháng)</option>
              <option>Theo Tháng (30 ngày)</option>
              <option>Lũy kế toàn bộ chu kỳ bảo hành (12 tháng)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
          <ArcButton onClick={onClose} type="button" variant="secondary" size="sm">
            Hủy
          </ArcButton>
          <ArcButton onClick={onApply} type="button" size="sm">
            Áp dụng
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
