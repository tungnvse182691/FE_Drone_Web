import React from 'react'
import { Search } from 'lucide-react'

export interface ItemsFilterBarProps {
  isSupervisor: boolean
  filterTab: 'ALL' | 'PENDING' | 'APPROVED' | 'REQUEST_EVIDENCE' | 'REJECTED'
  setFilterTab: (tab: 'ALL' | 'PENDING' | 'APPROVED' | 'REQUEST_EVIDENCE' | 'REJECTED') => void
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>
  searchTerm: string
  setSearchTerm: (term: string) => void
  stats: {
    total: number
    approved: number
    evidence: number
    reconsider: number
    rejected: number
    pending: number
  }
  displayedCount: number
  filteredCount: number
}

export const ItemsFilterBar: React.FC<ItemsFilterBarProps> = ({
  isSupervisor,
  filterTab,
  setFilterTab,
  setCurrentPage,
  searchTerm,
  setSearchTerm,
  stats,
}) => {
  const tabs: {
    key: ItemsFilterBarProps['filterTab']
    label: string
    count: number
  }[] = [
    { key: 'ALL', label: 'Tất cả', count: stats.total },
    { key: 'PENDING', label: 'Chờ thẩm định', count: stats.pending },
    { key: 'APPROVED', label: 'Đã duyệt', count: stats.approved },
    {
      key: 'REQUEST_EVIDENCE',
      label: 'Cần minh chứng',
      count: stats.evidence + stats.reconsider,
    },
    { key: 'REJECTED', label: 'Từ chối', count: stats.rejected },
  ]

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-base text-[var(--rg-text)]">
            Danh sách hạng mục kỹ thuật
          </h2>
          <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
            {isSupervisor
              ? 'Thẩm định hồ sơ hư hỏng, khối lượng kỹ thuật và giải pháp đề xuất'
              : 'Kiểm tra giải pháp kỹ thuật và phân công tổ thi công'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {tabs.map((t) => {
            const active = filterTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setFilterTab(t.key)
                  setCurrentPage(1)
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
                  active
                    ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                    : 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:border-[#f97316]/50'
                }`}
              >
                {t.label} ({t.count})
              </button>
            )
          })}
        </div>
      </div>

      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 text-[var(--rg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value)
            setCurrentPage(1)
          }}
          placeholder="Tìm theo mã hạng mục, hư hỏng, lý trình, giải pháp..."
          aria-label="Tìm kiếm hạng mục kỹ thuật"
          className="rg-field w-full !pl-9"
        />
      </div>
    </div>
  )
}
