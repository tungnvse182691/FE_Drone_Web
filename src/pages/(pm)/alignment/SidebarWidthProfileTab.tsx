import React from 'react'
import { Sliders } from 'lucide-react'
import { SegmentItem } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { displayRouteDistance } from '../../../utils/projectDistanceDisplay'

export interface SidebarWidthProfileTabProps {
  segments: SegmentItem[]
  selectedSegmentId: string | null
  onUpdateSegmentWidth: (id: string, width: number) => void
  onUpdateAllWidths: (width: number) => void
  isReadOnly?: boolean
}

export const SidebarWidthProfileTab: React.FC<SidebarWidthProfileTabProps> = ({
  segments,
  selectedSegmentId,
  onUpdateSegmentWidth,
  onUpdateAllWidths,
  isReadOnly = false
}) => {
  const complete = segments.length > 0 && segments.every(s => Number.isFinite(s.lengthKm) && s.lengthKm > 0 && Number.isFinite(s.roadWidthM) && s.roadWidthM > 0)
  const area = complete ? segments.reduce((sum, s) => sum + s.lengthKm * 1000 * s.roadWidthM, 0) : null
  const average = complete ? area! / (segments.reduce((sum, s) => sum + s.lengthKm, 0) * 1000) : null
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-[var(--accent-subtle)] p-3 rounded-xl border border-[var(--accent-border)] flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>Hồ sơ bề rộng mặt đường</span>
          </span>
        </div>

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

      <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-0.5">
        {segments.map((seg) => {
          const width = seg.roadWidthM
          const halfWidth = Number.isFinite(width) && width > 0 ? formatQuantity(width / 2) : null
          const areaM2 = seg.lengthKm * 1000 * width

          return (
            <div
              key={seg.id}
              className={`p-3 rounded-xl border transition-all flex flex-col gap-2.5 ${
                seg.id === selectedSegmentId
                  ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)] shadow-xs'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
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
                      step="0.5"
                      min="2"
                      max="60"
                      disabled={isReadOnly}
                      value={Number.isFinite(width) ? width : ''} placeholder="Chưa có dữ liệu"
                      onChange={(e) => {
                        const val = parseFloat(e.target.value)
                        onUpdateSegmentWidth(seg.id, val)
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
