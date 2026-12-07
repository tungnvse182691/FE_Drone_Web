import React from 'react'
import { Icon } from '../../../components/ui/Icon'

export const FastTrackBanner: React.FC = () => {
  return (
    <div
      className="rg-holo-card rounded-[20px] overflow-hidden relative animate-in fade-in transition-all duration-300 border-[var(--accent-border)]"
    >
      {/* 4px top gradient line */}
      <div
        className="h-1 w-full bg-gradient-to-r from-[#F97316] to-[#FB923C]"
      />

      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[var(--foreground)]">
        <div className="flex items-start gap-3.5">
          {/* Dot 10px + Halo 4px */}
          <div className="relative flex items-center justify-center w-5 h-5 shrink-0 mt-0.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
            <span className="absolute inset-0 rounded-full bg-[var(--accent)]/20" />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-xs text-[var(--foreground)]">
                Hồ sơ nguồn &amp; Điều kiện xử lý
              </span>
              <span className="font-bold text-xs bg-[var(--accent-subtle)] px-2.5 py-0.5 rounded-lg border border-[var(--accent-border)] text-[var(--accent-ink)] shadow-2xs">
                Chưa cập nhật
              </span>
              <span className="text-[11px] font-bold px-[14px] py-[5px] rounded-full bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border)]">Chưa cập nhật</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Hồ sơ: Chưa cập nhật • Lý trình: Chưa cập nhật. Chỉ sử dụng nguồn được xác nhận trên máy chủ, không tự chọn hoặc giao việc từ hộp thư.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled
          className="self-start sm:self-center px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-[#E2E5E9] hover:bg-slate-50 rounded-xl cursor-pointer transition-colors shadow-2xs shrink-0"
        >
          Chưa cập nhật
        </button>
      </div>
    </div>
  )
}
