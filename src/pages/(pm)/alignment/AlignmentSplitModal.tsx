import React, { useState, useEffect } from 'react'
import { SplitSquareVertical } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgNumberField, StickyFormFooter } from '../../../components/ui/FormControls'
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
    <PageModalSlot presentation="dialog" size="md"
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
      <form onSubmit={onSubmit} className="max-w-lg panel p-6 space-y-4 text-xs">
        <RgNumberField
          mode="input"
          label="Nhập mốc lý trình cần tách (Km)"
          required
          unit="Km"
          step={0.001}
          min={segment.startKm + 0.001}
          max={segment.endKm - 0.001}
          value={splitText}
          onValueChange={handleInputChange}
        />

        <div className="p-3.5 rounded-xl bg-[var(--tint)] border border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] space-y-1.5">
          <div className="font-bold text-[var(--brand)] text-[11px] uppercase tracking-wider">
            Kết quả sau khi tách
          </div>
          <div className="flex justify-between text-[var(--ink)]">
            <span>{segment.code}A:</span>
            <span className="font-mono font-semibold">
              Km {segment.startKm.toFixed(3)} – Km {currentSplitNum.toFixed(3)}
            </span>
          </div>
          <div className="flex justify-between text-[var(--ink)]">
            <span>{segment.code}B:</span>
            <span className="font-mono font-semibold">
              Km {currentSplitNum.toFixed(3)} – Km {segment.endKm.toFixed(3)}
            </span>
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm">
            <SplitSquareVertical className="w-3.5 h-3.5" />
            <span>Xác nhận tách phân đoạn</span>
          </ArcButton>
        </StickyFormFooter>
      </form>
    </PageModalSlot>
  )
}
