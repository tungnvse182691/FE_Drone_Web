import React, { useState, useEffect } from 'react'
import { SplitSquareVertical } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { SegmentItem } from './types'

export interface AlignmentSplitModalProps {
  segment: SegmentItem | null
  customSplitKm: number
  onClose: () => void
  onChangeCustomSplitKm: (km: number) => void
  onSubmit: (e: React.FormEvent) => void
}

export const AlignmentSplitModal: React.FC<AlignmentSplitModalProps> = ({
  segment,
  customSplitKm,
  onClose,
  onChangeCustomSplitKm,
  onSubmit,
}) => {
  const [splitText, setSplitText] = useState<string>(customSplitKm.toString())

  useEffect(() => {
    setSplitText(customSplitKm.toString())
  }, [customSplitKm, segment])

  if (!segment) return null

  const handleInputChange = (val: string) => {
    setSplitText(val)
    const parsed = parseFloat(val)
    if (!isNaN(parsed)) {
      onChangeCustomSplitKm(parsed)
    }
  }

  const currentSplitNum = parseFloat(splitText) || customSplitKm

  return (
    <PageModalSlot
      isOpen={Boolean(segment)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: `Tách phân đoạn ${segment.code}` },
      ]}
      title={`Tách phân đoạn: ${segment.code}`}
      subtitle={`Từ Km ${segment.startKm.toFixed(3)} đến Km ${segment.endKm.toFixed(3)} (dài ${segment.lengthKm.toFixed(3)} km)`}
      backLabel="Quay lại"
    >
      <form onSubmit={onSubmit} className="max-w-lg rg-holo-card p-6 space-y-4 text-xs">
        <div>
          <label className="rg-label">Nhập mốc lý trình cần tách (Km) *</label>
          <input
            type="number"
            step="0.001"
            min={segment.startKm + 0.001}
            max={segment.endKm - 0.001}
            value={splitText}
            onChange={(e) => handleInputChange(e.target.value)}
            className="rg-field w-full font-mono text-sm font-bold"
            required
          />
        </div>

        <div className="p-3.5 rounded-xl bg-[#f97316]/10 border border-[#f97316]/35 space-y-1.5">
          <div className="font-bold text-[#f97316] text-[11px] uppercase tracking-wider">
            Kết quả sau khi tách
          </div>
          <div className="flex justify-between text-[var(--rg-text)]">
            <span>{segment.code}A:</span>
            <span className="font-mono font-semibold">
              Km {segment.startKm.toFixed(3)} – Km {currentSplitNum.toFixed(3)}
            </span>
          </div>
          <div className="flex justify-between text-[var(--rg-text)]">
            <span>{segment.code}B:</span>
            <span className="font-mono font-semibold">
              Km {currentSplitNum.toFixed(3)} – Km {segment.endKm.toFixed(3)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm">
            <SplitSquareVertical className="w-3.5 h-3.5" />
            <span>Xác nhận tách phân đoạn</span>
          </ArcButton>
        </div>
      </form>
    </PageModalSlot>
  )
}
