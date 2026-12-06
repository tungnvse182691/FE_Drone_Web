import React from 'react'
import { Plus, Sliders } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgInput, RgNumberField, StickyFormFooter } from '../../../components/ui/FormControls'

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
        <RgInput
          label="Mã / Tên phân đoạn"
          placeholder={`Phân đoạn #${String(segmentsCount + 1).padStart(2, '0')}`}
          value={newSegForm.code}
          onValueChange={(val) => onChangeNewSegForm({ ...newSegForm, code: val })}
          className="font-semibold"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <RgNumberField
            mode="input"
            label="Lý trình bắt đầu (Km)"
            required
            unit="Km"
            step={0.001}
            value={Number.isFinite(newSegForm.startKm) ? newSegForm.startKm : ''}
            onValueChange={(val) =>
              onChangeNewSegForm({ ...newSegForm, startKm: parseFloat(val) })
            }
          />
          <RgNumberField
            mode="input"
            label="Lý trình kết thúc (Km)"
            required
            unit="Km"
            step={0.001}
            value={Number.isFinite(newSegForm.endKm) ? newSegForm.endKm : ''}
            onValueChange={(val) =>
              onChangeNewSegForm({ ...newSegForm, endKm: parseFloat(val) })
            }
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Bề rộng mặt đường (m)</span>
            </span>
            <span className="text-xs font-mono font-bold text-[var(--accent-ink)]">
              {Number.isFinite(newSegForm.roadWidthM) && newSegForm.roadWidthM > 0
                ? `±${(newSegForm.roadWidthM / 2).toFixed(1)}m mỗi bên tim`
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
                value={Number.isFinite(newSegForm.roadWidthM) ? newSegForm.roadWidthM : ''}
                placeholder="Chưa có dữ liệu"
                onValueChange={(val) =>
                  onChangeNewSegForm({
                    ...newSegForm,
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
          <span className="rg-label mb-1.5 block">Màu sắc phân đoạn trên bản đồ</span>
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
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm phân đoạn</span>
          </ArcButton>
        </StickyFormFooter>
      </form>
    </PageModalSlot>
  )
}
