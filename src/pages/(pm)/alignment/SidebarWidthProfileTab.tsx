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
      <div className="bg-[var(--tint)] p-3 rounded-xl border border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[var(--brand)]" />
            <span>Hồ sơ bề rộng mặt đường</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]">
          <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--line)] flex flex-col">
            <span className="text-[10px] text-[var(--muted)] font-semibold">Tổng diện tích mặt đường</span>
            <span className="text-xs font-mono font-bold text-[var(--ink)]">
              {area === null ? 'Chưa có dữ liệu' : `${formatQuantity(area)} m²`}
            </span>
          </div>
          <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--line)] flex flex-col">
            <span className="text-[10px] text-[var(--muted)] font-semibold">Bề rộng bình quân</span>
            <span className="text-xs font-mono font-bold text-[var(--brand)]">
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
                  ? 'bg-[var(--tint)] border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] ring-1 ring-[color-mix(in_srgb,var(--brand)_35%,var(--line))] shadow-xs'
                  : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--control-line)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    style={{ backgroundColor: seg.color }}
                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs border border-[var(--surface)]"
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-[var(--ink)]">{seg.code}</span>
                    <span className="font-mono text-xs font-bold text-[var(--brand)]">
                      Km {seg.startKm.toFixed(3)} → Km {seg.endKm.toFixed(3)}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[var(--muted)] bg-[var(--soft)] px-2 py-0.5 rounded-full border border-[var(--line)]">
                  Dài: {displayRouteDistance(seg.lengthKm)}
                </span>
              </div>

              <div className="bg-[var(--soft)] p-2.5 rounded-lg border border-[var(--line)] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-[var(--muted)] flex items-center gap-1">
                    <span>Bề rộng mặt đường (W):</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-[var(--ink)] bg-[var(--surface)] px-2 py-0.5 rounded border border-[var(--line)]">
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
                      className="w-full h-8 pl-3 pr-10 bg-[var(--surface)] disabled:bg-[var(--soft)] disabled:text-[var(--muted)] rounded-lg border border-[var(--line)] text-xs font-mono font-bold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <span className="absolute right-2.5 top-2 text-[11px] font-bold text-[var(--muted)] pointer-events-none">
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
                              ? '[background:var(--brand)] text-[var(--surface)] border-transparent shadow-2xs'
                              : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)] hover:border-[var(--accent)]'
                          }`}
                          title={`Đặt bề rộng đoạn này là ${wVal}m`}
                        >
                          {wVal}m
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-[var(--muted)] pt-1 border-t border-[var(--line)]">
                  <span>Diện tích bề mặt bảo hành:</span>
                  <span className="font-mono font-bold text-[var(--muted)]">{Number.isFinite(areaM2) && width > 0 ? `${formatQuantity(areaM2)} m²` : 'Chưa có dữ liệu'}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Đặt nhanh tất cả các đoạn */}
      {!isReadOnly && (
        <div className="bg-[var(--soft)] p-2.5 rounded-lg border border-[var(--line)] flex items-center justify-between text-xs">
          <span className="text-[var(--muted)] font-medium">Đặt nhanh tất cả các đoạn:</span>
          <div className="flex items-center gap-1">
            {[3.0, 4.0, 6.0, 8.0, 10.0].map((wVal) => (
              <button
                key={wVal}
                type="button"
                onClick={() => onUpdateAllWidths(wVal)}
                className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] text-[var(--muted)] text-[10px] font-mono font-bold transition-all cursor-pointer"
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
