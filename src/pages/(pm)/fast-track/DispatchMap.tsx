import React from 'react'
import { Icon } from '../../../components/ui/Icon'

export const DispatchMap: React.FC = () => {
  const mapLayer = null
  return (
    <div className="rg-holo-card rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Icon name="location_on" size={16} className="text-[var(--accent-ink)]" />
          <span className="text-xs font-bold text-[var(--foreground)]">
            Bản đồ hiện trường &amp; Lộ trình tuyến
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--surface-subtle)] p-0.5 border border-[var(--border)] text-[11px] shadow-2xs gap-0.5">
            <button
              type="button"
              disabled
              className={`px-2 py-0.5 rounded font-medium transition-colors ${
                mapLayer === 'SATELLITE' ? '[background:var(--cta-bg)] text-[var(--cta-fg)] font-bold' : 'text-[var(--text-secondary)]'
              }`}
            >
              Vệ tinh
            </button>
            <button
              type="button"
              disabled
              className={`px-2 py-0.5 rounded font-medium transition-colors ${
                mapLayer === 'VECTOR' ? '[background:var(--cta-bg)] text-[var(--cta-fg)] font-bold' : 'text-[var(--text-secondary)]'
              }`}
            >
              Vector OSM
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full h-72 rounded-xl overflow-hidden shadow-inner border border-[var(--border)] bg-slate-950">
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-400"><Icon name="map" size={36} /><p className="text-sm">Chưa cập nhật</p></div>
        <div className="absolute top-2.5 left-2.5 bg-[var(--surface)]/92 backdrop-blur-md text-[var(--foreground)] px-3 py-1.5 rounded-lg text-[10px] border border-[var(--border)] pointer-events-none z-10 shadow-md">
          <div className="flex items-center gap-1.5 text-[var(--accent-ink)] font-bold">
            <Icon name="groups" size={14} className="text-[var(--accent-ink)]" />
            <span>Lộ trình tuyến: Chưa cập nhật</span>
          </div>
          <div className="text-[var(--text-secondary)] mt-0.5">
            Chưa có vị trí đã xác minh để hiển thị
          </div>
        </div>
      </div>
    </div>
  )
}
