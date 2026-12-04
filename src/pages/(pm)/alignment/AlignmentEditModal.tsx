import React from 'react'
import { Save, Sliders } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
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
        <div>
          <label className="rg-label">Mã / Tên phân đoạn</label>
          <input
            type="text"
            value={segment.code}
            onChange={(e) => onChangeSegment({ ...segment, code: e.target.value })}
            className="rg-field w-full font-semibold"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="rg-label">Lý trình bắt đầu (Km)</label>
            <input
              type="number"
              step="0.001"
              value={Number.isFinite(segment.startKm) ? segment.startKm : ''}
              onChange={(e) => {
                const val = parseFloat(e.target.value)
                onChangeSegment({
                  ...segment,
                  startKm: val,
                  lengthKm: parseFloat(Math.max(0, segment.endKm - val).toFixed(3)),
                })
              }}
              className="rg-field w-full font-mono font-bold"
              required
            />
          </div>
          <div>
            <label className="rg-label">Lý trình kết thúc (Km)</label>
            <input
              type="number"
              step="0.001"
              value={Number.isFinite(segment.endKm) ? segment.endKm : ''}
              onChange={(e) => {
                const val = parseFloat(e.target.value)
                onChangeSegment({
                  ...segment,
                  endKm: val,
                  lengthKm: parseFloat(Math.max(0, val - segment.startKm).toFixed(3)),
                })
              }}
              className="rg-field w-full font-mono font-bold"
              required
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] flex items-center justify-between text-xs">
          <span className="text-[var(--rg-text-secondary)] font-medium">Chiều dài tính toán:</span>
          <span className="font-mono font-bold text-[#f97316]">
            {!Number.isFinite(segment.startKm) || !Number.isFinite(segment.endKm)
              ? 'Chưa có dữ liệu'
              : segment.endKm - segment.startKm >= 1
              ? `${(segment.endKm - segment.startKm).toFixed(3)} km`
              : `${Math.round((segment.endKm - segment.startKm) * 1000)} mét`}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[var(--rg-text-secondary)] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#f97316]" />
              <span>Bề rộng mặt đường (m)</span>
            </label>
            <span className="text-xs font-mono font-bold text-[#f97316]">
              {Number.isFinite(segment.roadWidthM) && segment.roadWidthM > 0
                ? `±${(segment.roadWidthM / 2).toFixed(1)}m mỗi bên tim`
                : 'Chưa có dữ liệu'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[140px]">
              <input
                type="number"
                step="0.5"
                min="2"
                max="60"
                value={Number.isFinite(segment.roadWidthM) ? segment.roadWidthM : ''}
                placeholder="Chưa có dữ liệu"
                onChange={(e) =>
                  onChangeSegment({
                    ...segment,
                    roadWidthM: parseFloat(e.target.value),
                  })
                }
                className="rg-field w-full font-mono font-bold pr-12"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[var(--rg-text-muted)] pointer-events-none">
                mét
              </span>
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
          <p className="text-[11px] text-[var(--rg-text-muted)] mt-1.5">
            {Number.isFinite(segment.roadWidthM) &&
            segment.roadWidthM > 0 &&
            Number.isFinite(segment.lengthKm)
              ? `Đoạn này rộng ${segment.roadWidthM}m (±${(segment.roadWidthM / 2).toFixed(1)}m). Diện tích: ${Math.round(segment.lengthKm * 1000 * segment.roadWidthM).toLocaleString()} m².`
              : 'Chưa có dữ liệu bề rộng hoặc chiều dài.'}
          </p>
        </div>

        <div>
          <label className="rg-label mb-1.5">Màu sắc phân đoạn trên bản đồ</label>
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
                    ? 'ring-2 ring-offset-2 ring-[#f97316] scale-110'
                    : 'hover:scale-105 opacity-80 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm">
            <Save className="w-3.5 h-3.5" />
            <span>Áp dụng bản chỉnh</span>
          </ArcButton>
        </div>
      </form>
    </PageModalSlot>
  )
}
