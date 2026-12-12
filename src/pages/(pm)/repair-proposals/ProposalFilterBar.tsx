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
  }[] = [
    { key: 'ALL', label: 'Tất cả', count: stats?.total },
    { key: 'SUBMITTED', label: 'Chờ duyệt', count: stats?.submitted },
    { key: 'DECIDED', label: 'Có kết quả xử lý', count: stats?.decided },
    { key: 'DISPATCHED', label: 'Đã giao việc', count: stats?.dispatched },
    { key: 'DRAFT', label: 'Chờ chuẩn bị / giao', count: stats?.draft },
  ]

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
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

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => {
            const active = activeFilterTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onTabChange(t.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
                  active
                    ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                    : 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:border-[#f97316]/50'
                }`}
              >
                {t.label}{t.count !== undefined && ` (${t.count})`}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap text-xs">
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
