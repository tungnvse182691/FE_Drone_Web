import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgDatePicker, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'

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
          <p className="text-[var(--text-secondary)]">Chưa có nguồn chỉ số KPI theo khung tùy chỉnh. Bộ lọc kỳ trên màn hình chỉ lọc thời gian tạo hồ sơ xuất.</p>
          <RgDatePicker label="Từ ngày" disabled />
          <RgDatePicker label="Đến ngày" disabled />
          <RgSelect
            label="Chu kỳ phân tích định kỳ"
            disabled
            defaultValue="quarterly"
            options={[
              { value: 'quarterly', label: 'Theo Quý (3 tháng)' },
              { value: 'monthly', label: 'Theo Tháng (30 ngày)' },
              { value: 'yearly', label: 'Lũy kế toàn bộ chu kỳ bảo hành (12 tháng)' },
            ]}
          />
        </div>

        <StickyFormFooter>
          <ArcButton onClick={onClose} type="button" variant="secondary" size="sm">
            Hủy
          </ArcButton>
          <ArcButton onClick={onApply} type="button" size="sm">
            Áp dụng
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
