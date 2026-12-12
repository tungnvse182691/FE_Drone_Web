import React, { useState } from 'react'
import { ChevronDown, ChevronUp, MapPin } from 'lucide-react'

export const AlignmentMapLegend: React.FC = () => {
  const [isMinimized, setIsMinimized] = useState<boolean>(true)

  return (
    <div className="pointer-events-auto bg-[color-mix(in_oklab,var(--surface-raised)_62%,transparent)] backdrop-blur-md px-3 py-2 rounded-xl text-[var(--foreground)] shadow-md flex flex-col gap-1.5 min-w-[11.5rem] max-w-[14.5rem] border border-[color-mix(in_oklab,var(--border)_72%,transparent)] text-xs transition-all">
      <div className={`flex items-center justify-between gap-2 ${!isMinimized ? 'border-b border-[var(--border-subtle)] pb-1.5' : ''}`}>
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
          <span className="text-[10px] text-[var(--text-secondary)] uppercase tracking-wider font-semibold whitespace-nowrap">
            Chú giải bản đồ GIS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsMinimized(!isMinimized)}
          aria-expanded={!isMinimized}
          className="w-5 h-5 rounded hover:bg-[var(--hover-bg)] text-[var(--text-muted)] hover:text-[var(--foreground)] flex items-center justify-center transition-colors cursor-pointer"
          title={isMinimized ? 'Mở rộng chú giải' : 'Thu nhỏ chú giải'}
        >
          {isMinimized ? (
            <ChevronUp className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {!isMinimized && (
        <div className="flex flex-col gap-1.5 pt-0.5">
          <div className="flex items-center gap-2">
            <span className="w-4 h-1 border-b-2 border-dashed border-[#f97316]"></span>
            <span className="text-[var(--text-secondary)] text-[11px]">Tim tuyến chính</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-3 rounded-sm bg-[#64748B]/60 border-y-2 border-[#5EEAD4] inline-block"></span>
            <span className="text-[var(--text-secondary)] text-[11px]">Mặt đường &amp; hai mép</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-600"></span>
            <span className="text-[var(--text-secondary)] text-[11px]">Mốc phân đoạn</span>
          </div>
        </div>
      )}
    </div>
  )
}
