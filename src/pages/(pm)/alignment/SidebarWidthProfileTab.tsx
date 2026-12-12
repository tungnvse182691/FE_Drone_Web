import React, { useState } from 'react'
import { Sliders, SlidersHorizontal, Check, X } from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'

export interface SidebarWidthProfileTabProps {
  segments: SegmentItem[]
  selectedSegmentId: string | null
  onUpdateSegmentWidth: (id: string, width: number) => void
  onUpdateAllWidths: (width: number) => void
  isReadOnly?: boolean
  surveyWidthMeters?: number | null
  widthEdit?: ReturnType<typeof useInteractiveWidthEdit>
}

export const SidebarWidthProfileTab: React.FC<SidebarWidthProfileTabProps> = ({
  segments,
  selectedSegmentId,
  onUpdateSegmentWidth,
  onUpdateAllWidths,
  isReadOnly = false,
  surveyWidthMeters = null,
  widthEdit,
}) => {
  const [batchWidth, setBatchWidth] = useState<string>('')
  const [batchError, setBatchError] = useState<string>('')
  const maxWidth = typeof surveyWidthMeters === 'number' && Number.isFinite(surveyWidthMeters) && surveyWidthMeters > 0 ? surveyWidthMeters : 60
  const canEdit = !isReadOnly && (widthEdit ? widthEdit.canEditWidth : true)
  const complete = segments.length > 0 && segments.every(s => Number.isFinite(s.lengthKm) && s.lengthKm > 0 && Number.isFinite(s.roadWidthM) && s.roadWidthM > 0)
  const area = complete ? segments.reduce((sum, s) => sum + s.lengthKm * 1000 * s.roadWidthM, 0) : null
  const average = complete ? area! / (segments.reduce((sum, s) => sum + s.lengthKm, 0) * 1000) : null
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-[var(--accent-subtle)] p-3 rounded-xl border border-[var(--accent-border)] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>Hồ sơ bề rộng mặt đường</span>
          </span>
          {canEdit && widthEdit?.canEditWidth && (
            <button
              type="button"
              data-testid="sidebar-interactive-width-btn"
              onClick={() => (widthEdit.active ? widthEdit.cancelWidthEdit() : widthEdit.startWidthEdit())}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#f97316] hover:bg-[#ea580c] text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{widthEdit.active ? 'Đang chỉnh trên bản đồ' : 'Chỉnh trên bản đồ'}</span>
            </button>
          )}
        </div>
        {isReadOnly && (
          <p className="text-[11px] text-[var(--text-secondary)]">
            Hình học đã trình duyệt hoặc đã xác nhận — khóa thao tác chỉnh bề rộng.
          </p>
        )}
        {!isReadOnly && surveyWidthMeters && (
          <p className="text-[11px] text-[var(--text-secondary)]">
            Giới hạn bề rộng hợp lệ: &gt; 0 m và ≤ <strong className="font-mono">{formatQuantity(surveyWidthMeters)} m</strong> (bề rộng khảo sát).
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--accent-border)]">
          <div className="bg-[var(--surface-raised)] p-2 rounded-lg border border-[var(--border)] flex flex-col">
            <span className="text-[10px] text-[var(--text-muted)] font-semibold">Tổng diện tích mặt đường</span>
            <span className="text-xs font-mono font-bold text-[var(--foreground)]">
              {area === null ? 'Chưa có dữ liệu' : `${formatQuantity(area)} m²`}
            </span>
          </div>
          <div className="bg-[var(--surface-raised)] p-2 rounded-lg border border-[var(--border)] flex flex-col">
            <span className="text-[10px] text-[var(--text-muted)] font-semibold">Bề rộng bình quân</span>
            <span className="text-xs font-mono font-bold text-[var(--accent-ink)]">
              {average === null ? 'Chưa có dữ liệu' : `${formatQuantity(average)} m`}
            </span>
          </div>
        </div>
      </div>

      {/* Thanh chỉnh đồng loạt nhiều khoảng đã chọn */}
      {canEdit && widthEdit && widthEdit.selectedIntervalIndices.length > 0 && (
        <div
          data-testid="width-batch-edit-bar"
          className="p-2.5 rounded-xl border border-[#f97316]/40 bg-[#f97316]/10 space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[var(--foreground)]">
              Đã chọn {widthEdit.selectedIntervalIndices.length} khoảng bề rộng
            </span>
            <button
              type="button"
              onClick={() => {
                widthEdit.clearIntervalSelection()
                setBatchError('')
              }}
              className="text-[11px] text-[var(--text-secondary)] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Bỏ chọn</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              min="0.1"
              max={maxWidth}
              aria-label="Bề rộng áp dụng cho các khoảng đã chọn (m)"
              value={batchWidth}
              onChange={(e) => {
                setBatchWidth(e.target.value)
                setBatchError('')
              }}
              placeholder={`Nhập bề rộng (≤ ${formatQuantity(maxWidth)} m)`}
              className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-mono font-bold text-[var(--foreground)]"
            />
            <button
              type="button"
              onClick={() => {
                const res = widthEdit.applyBatchSelectedWidth(parseFloat(batchWidth))
                if (!res.ok) setBatchError(res.error || 'Giá trị bề rộng không hợp lệ.')
                else {
                  setBatchWidth('')
                  setBatchError('')
                }
              }}
              className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#f97316] hover:bg-[#ea580c] text-white font-bold text-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Xác nhận</span>
            </button>
          </div>
          {batchError && <p role="alert" className="text-[11px] font-semibold text-[var(--danger)]">{batchError}</p>}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {segments.map((seg, idx) => {
          const width = seg.roadWidthM
          const halfWidth = Number.isFinite(width) && width > 0 ? formatQuantity(width / 2) : null
          const areaM2 = seg.lengthKm * 1000 * width
          const isChecked = widthEdit?.selectedIntervalIndices.includes(idx) ?? false

          return (
            <div
              key={seg.id}
              className={`p-3 rounded-xl border transition-all flex flex-col gap-2.5 ${
                seg.id === selectedSegmentId || isChecked
                  ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)] shadow-xs'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {canEdit && widthEdit && (
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${seg.code}`}
                      checked={isChecked}
                      onChange={() => widthEdit.toggleIntervalSelection(idx)}
                      className="w-3.5 h-3.5 accent-[#f97316] cursor-pointer"
                    />
                  )}
                  <span
                    style={{ backgroundColor: seg.color }}
                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs border border-[var(--surface-raised)]"
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-[var(--foreground)]">{seg.code}</span>
                    <span className="font-mono text-xs font-bold text-[var(--accent-ink)]">
                      Km {seg.startKm.toFixed(3)} → Km {seg.endKm.toFixed(3)}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[var(--text-secondary)] bg-[var(--surface-subtle)] px-2 py-0.5 rounded-full border border-[var(--border)]">
                  Dài: {displayRouteDistance(seg.lengthKm)}
                </span>
              </div>

              <div className="bg-[var(--surface-subtle)] p-2.5 rounded-lg border border-[var(--border)] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1">
                    <span>Bề rộng mặt đường (W):</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-[var(--foreground)] bg-[var(--surface-raised)] px-2 py-0.5 rounded border border-[var(--border)]">
                    {halfWidth === null ? 'Chưa có dữ liệu' : `Trái ±${halfWidth} m | Phải ±${halfWidth} m`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max={maxWidth}
                      disabled={!canEdit}
                      value={Number.isFinite(width) ? width : ''} placeholder="Chưa có dữ liệu"
                      onChange={(e) => {
                        if (!canEdit) return
                        const val = parseFloat(e.target.value)
                        if (Number.isFinite(val) && val > 0 && val <= maxWidth) {
                          onUpdateSegmentWidth(seg.id, val)
                        }
                      }}
                      className="w-full h-8 pl-3 pr-10 bg-[var(--surface-raised)] disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)] rounded-lg border border-[var(--border)] text-xs font-mono font-bold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <span className="absolute right-2.5 top-2 text-[11px] font-bold text-[var(--text-muted)] pointer-events-none">
                      mét
                    </span>
                  </div>

                  {!isReadOnly && (
                    <div className="flex items-center gap-1">
                      {[3.0, 4.0, 6.0, 8.0, 10.0].map((wVal) => (
                        <button
                          key={wVal}
                          type="button"
                          onClick={() => onUpdateSegmentWidth(seg.id, wVal)}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer transition-all border ${
                            width === wVal
                              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-2xs'
                              : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                          }`}
                          title={`Đặt bề rộng đoạn này là ${wVal}m`}
                        >
                          {wVal}m
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
                  <span>Diện tích bề mặt bảo hành:</span>
                  <span className="font-mono font-bold text-[var(--text-secondary)]">{Number.isFinite(areaM2) && width > 0 ? `${formatQuantity(areaM2)} m²` : 'Chưa có dữ liệu'}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Đặt nhanh tất cả các đoạn */}
      {!isReadOnly && (
        <div className="bg-[var(--surface-subtle)] p-2.5 rounded-lg border border-[var(--border)] flex items-center justify-between text-xs">
          <span className="text-[var(--text-secondary)] font-medium">Đặt nhanh tất cả các đoạn:</span>
          <div className="flex items-center gap-1">
            {[3.0, 4.0, 6.0, 8.0, 10.0].map((wVal) => (
              <button
                key={wVal}
                type="button"
                onClick={() => onUpdateAllWidths(wVal)}
                className="px-2 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-secondary)] text-[10px] font-mono font-bold transition-all cursor-pointer"
              >
                Đồng loạt {wVal}m
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
