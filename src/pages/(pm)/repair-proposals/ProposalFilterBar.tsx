import React from 'react'
import { RotateCcw, Search } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface ProposalFilterBarProps {
  searchTerm: string
  onSearchChange: (val: string) => void
  activeFilterTab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT'
  onTabChange: (tab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT') => void
  stats?: {
    total: number
    draft: number
    submitted: number
    decided: number
    dispatched: number
  }
  onSetPage: (page: number) => void
  advScale: string
  onScaleFilterChange: (scale: string) => void
  advContractor: string
  onContractorFilterChange: (contractor: string) => void
  onResetFilters: () => void
}

export const ProposalFilterBar: React.FC<ProposalFilterBarProps> = ({
  searchTerm,
  onSearchChange,
  activeFilterTab,
  onTabChange,
  stats,
  onSetPage,
  advScale,
  advContractor,
  onResetFilters,
}) => {
  const tabs: {
    key: ProposalFilterBarProps['activeFilterTab']
    label: string
    count?: number
    dot?: string
  }[] = [
    { key: 'ALL', label: 'Tất cả', count: stats?.total },
    { key: 'DRAFT', label: 'Chờ chuẩn bị / giao', count: stats?.draft, dot: 'bg-slate-400' },
    { key: 'SUBMITTED', label: 'Chờ duyệt', count: stats?.submitted, dot: 'bg-amber-500' },
    { key: 'DECIDED', label: 'Có kết quả xử lý', count: stats?.decided, dot: 'bg-emerald-500' },
    { key: 'DISPATCHED', label: 'Đã giao việc', count: stats?.dispatched, dot: 'bg-sky-500' },
  ]

  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => {
          const active = activeFilterTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={active}
              onClick={() => onTabChange(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 transition cursor-pointer border ${
                active
                  ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                  : 'bg-[var(--rg-surface-subtle)] hover:bg-[var(--rg-brand-soft)] text-[var(--rg-text-secondary)] border-[var(--rg-border)]'
              }`}
            >
              {t.dot && <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : t.dot}`} />}
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--rg-surface)] text-[var(--rg-text-muted)]'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-2.5 flex-1 xl:max-w-md justify-end min-w-0">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-[var(--rg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              onSearchChange(e.target.value)
              onSetPage(1)
            }}
            placeholder="Tìm theo mã gói, tên công việc hoặc lý trình..."
            aria-label="Tìm kiếm gói đề xuất"
            className="rg-field w-full !pl-9"
          />
        </div>

        {(advScale !== 'ALL' || advContractor !== 'ALL') && (
          <ArcButton variant="ghost" size="sm" onClick={onResetFilters}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </ArcButton>
        )}
      </div>
    </div>
  )
}

export default ProposalFilterBar
