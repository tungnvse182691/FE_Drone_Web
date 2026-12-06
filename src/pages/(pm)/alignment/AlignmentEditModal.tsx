import React from 'react'
import { Save, Sliders } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgInput, RgNumberField, StickyFormFooter } from '../../../components/ui/FormControls'
import { SegmentItem } from './types'

export interface AlignmentEditModalProps {
  segment: SegmentItem | null
  colors: string[]
  onClose: () => void
  onChangeSegment: (seg: SegmentItem) => void
  onSave: (e: React.FormEvent) => void
}

export const AlignmentEditModal: React.FC<AlignmentEditModalProps> = ({
  segment,
  colors,
  onClose,
  onChangeSegment,
  onSave,
}) => {
  if (!segment) return null

  return (
    <PageModalSlot
      isOpen={Boolean(segment)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: `Chỉnh sửa ${segment.code}` },
      ]}
      title={`Chỉnh sửa phân đoạn: ${segment.code}`}
      subtitle={`Km ${segment.startKm.toFixed(3)} – Km ${segment.endKm.toFixed(3)}`}
      backLabel="Quay lại"
    >
      <form onSubmit={onSave} className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        <RgInput
          label="Mã / Tên phân đoạn"
          required
          value={segment.code}
          onValueChange={(val) => onChangeSegment({ ...segment, code: val })}
          className="font-semibold"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <RgNumberField
            mode="input"
            label="Lý trình bắt đầu (Km)"
            required
            unit="Km"
            step={0.001}
            value={Number.isFinite(segment.startKm) ? segment.startKm : ''}
            onValueChange={(v) => {
              const val = parseFloat(v)
              onChangeSegment({
                ...segment,
                startKm: val,
                lengthKm: parseFloat(Math.max(0, segment.endKm - val).toFixed(3)),
              })
            }}
          />
          <RgNumberField
            mode="input"
            label="Lý trình kết thúc (Km)"
            required
            unit="Km"
            step={0.001}
            value={Number.isFinite(segment.endKm) ? segment.endKm : ''}
            onValueChange={(v) => {
              const val = parseFloat(v)
              onChangeSegment({
                ...segment,
                endKm: val,
                lengthKm: parseFloat(Math.max(0, val - segment.startKm).toFixed(3)),
              })
            }}
          />
        </div>

        <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-between text-xs">
          <span className="text-[var(--text-secondary)] font-medium">Chiều dài tính toán:</span>
          <span className="font-mono font-bold text-[var(--accent-ink)]">
            {!Number.isFinite(segment.startKm) || !Number.isFinite(segment.endKm)
              ? 'Chưa có dữ liệu'
              : segment.endKm - segment.startKm >= 1
              ? `${(segment.endKm - segment.startKm).toFixed(3)} km`
              : `${Math.round((segment.endKm - segment.startKm) * 1000)} mét`}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Bề rộng mặt đường (m)</span>
            </span>
            <span className="text-xs font-mono font-bold text-[var(--accent-ink)]">
              {Number.isFinite(segment.roadWidthM) && segment.roadWidthM > 0
                ? `±${(segment.roadWidthM / 2).toFixed(1)}m mỗi bên tim`
                : 'Chưa có dữ liệu'}
            </span>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[140px]">
              <RgNumberField
                mode="input"
                required
                unit="mét"
                step={0.5}
                min={2}
                max={60}
                value={Number.isFinite(segment.roadWidthM) ? segment.roadWidthM : ''}
                placeholder="Chưa có dữ liệu"
                onValueChange={(val) =>
                  onChangeSegment({
                    ...segment,
                    roadWidthM: parseFloat(val),
                  })
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[3.0, 4.0, 6.0, 8.0, 10.0, 12.0].map((w) => (
                <ArcButton
                  key={w}
                  type="button"
                  size="sm"
                  variant={segment.roadWidthM === w ? 'primary' : 'secondary'}
                  onClick={() => onChangeSegment({ ...segment, roadWidthM: w })}
                >
                  {w}m
                </ArcButton>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
            {Number.isFinite(segment.roadWidthM) &&
            segment.roadWidthM > 0 &&
            Number.isFinite(segment.lengthKm)
              ? `Đoạn này rộng ${segment.roadWidthM}m (±${(segment.roadWidthM / 2).toFixed(1)}m). Diện tích: ${Math.round(segment.lengthKm * 1000 * segment.roadWidthM).toLocaleString()} m².`
              : 'Chưa có dữ liệu bề rộng hoặc chiều dài.'}
          </p>
        </div>

        <div>
          <span className="rg-label mb-1.5 block">Màu sắc phân đoạn trên bản đồ</span>
          <div className="flex flex-wrap items-center gap-2.5">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Chọn màu ${c}`}
                onClick={() => onChangeSegment({ ...segment, color: c })}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-full transition-all cursor-pointer ${
                  segment.color === c
                    ? 'ring-2 ring-offset-2 ring-[var(--accent)] scale-110'
                    : 'hover:scale-105 opacity-80 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm">
            <Save className="w-3.5 h-3.5" />
            <span>Áp dụng bản chỉnh</span>
          </ArcButton>
        </StickyFormFooter>
      </form>
    </PageModalSlot>
  )
}
