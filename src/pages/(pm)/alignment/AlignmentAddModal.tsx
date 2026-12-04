import React from 'react'
import { Plus, Sliders } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'

export interface AlignmentAddModalProps {
  isOpen: boolean
  colors: string[]
  segmentsCount: number
  newSegForm: {
    code: string
    startKm: number
    endKm: number
    roadWidthM: number
    laneCount: number
    surfaceMaterial: string
    color: string
  }
  onClose: () => void
  onChangeNewSegForm: (form: any) => void
  onCreateNewSegment: (e: React.FormEvent) => void
}

export const AlignmentAddModal: React.FC<AlignmentAddModalProps> = ({
  isOpen,
  colors,
  segmentsCount,
  newSegForm,
  onClose,
  onChangeNewSegForm,
  onCreateNewSegment,
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: 'Thêm phân đoạn tuyến' },
      ]}
      title="Thêm mới phân đoạn tuyến"
      subtitle="Khai báo lý trình, bề rộng mặt đường và màu hiển thị bản đồ."
      backLabel="Quay lại"
    >
      <form onSubmit={onCreateNewSegment} className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        <div>
          <label className="rg-label">Mã / Tên phân đoạn</label>
          <input
            type="text"
            placeholder={`Phân đoạn #${String(segmentsCount + 1).padStart(2, '0')}`}
            value={newSegForm.code}
            onChange={(e) => onChangeNewSegForm({ ...newSegForm, code: e.target.value })}
            className="rg-field w-full font-semibold"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="rg-label">Lý trình bắt đầu (Km)</label>
            <input
              type="number"
              step="0.001"
              value={Number.isFinite(newSegForm.startKm) ? newSegForm.startKm : ''}
              onChange={(e) =>
                onChangeNewSegForm({ ...newSegForm, startKm: parseFloat(e.target.value) })
              }
              className="rg-field w-full font-mono font-bold"
              required
            />
          </div>
          <div>
            <label className="rg-label">Lý trình kết thúc (Km)</label>
            <input
              type="number"
              step="0.001"
              value={Number.isFinite(newSegForm.endKm) ? newSegForm.endKm : ''}
              onChange={(e) =>
                onChangeNewSegForm({ ...newSegForm, endKm: parseFloat(e.target.value) })
              }
              className="rg-field w-full font-mono font-bold"
              required
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[var(--rg-text-secondary)] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#f97316]" />
              <span>Bề rộng mặt đường (m)</span>
            </label>
            <span className="text-xs font-mono font-bold text-[#f97316]">
              {Number.isFinite(newSegForm.roadWidthM) && newSegForm.roadWidthM > 0
                ? `±${(newSegForm.roadWidthM / 2).toFixed(1)}m mỗi bên tim`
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
                value={Number.isFinite(newSegForm.roadWidthM) ? newSegForm.roadWidthM : ''}
                placeholder="Chưa có dữ liệu"
                onChange={(e) =>
                  onChangeNewSegForm({
                    ...newSegForm,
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
                  variant={newSegForm.roadWidthM === w ? 'primary' : 'secondary'}
                  onClick={() => onChangeNewSegForm({ ...newSegForm, roadWidthM: w })}
                >
                  {w}m
                </ArcButton>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="rg-label mb-1.5">Màu sắc phân đoạn trên bản đồ</label>
          <div className="flex flex-wrap items-center gap-2.5">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeNewSegForm({ ...newSegForm, color: c })}
                aria-label={`Chọn màu ${c}`}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-full transition-all cursor-pointer ${
                  newSegForm.color === c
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
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm phân đoạn</span>
          </ArcButton>
        </div>
      </form>
    </PageModalSlot>
  )
}
