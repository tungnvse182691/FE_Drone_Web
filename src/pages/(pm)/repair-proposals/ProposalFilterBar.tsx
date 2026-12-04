import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { HubProject } from '../../../api/services/projectService'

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
  advRoute: string
  onRouteFilterChange: (route: string) => void
  advScale: string
  onScaleFilterChange: (scale: string) => void
  advContractor: string
  onContractorFilterChange: (contractor: string) => void
  onResetFilters: () => void
  projects?: HubProject[]
}

export const ProposalFilterBar: React.FC<ProposalFilterBarProps> = ({
  searchTerm,
  onSearchChange,
  activeFilterTab,
  onTabChange,
  stats,
  onSetPage,
  advRoute,
  onRouteFilterChange,
  advScale,
  onScaleFilterChange,
  advContractor,
  onContractorFilterChange,
  onResetFilters,
  projects = [],
}) => {
  return (
    <div className="space-y-3 font-body">
      {/* Search & Filter Tab Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full sm:max-w-sm">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 flex items-center">
            <Icon name="search" size={16} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              onSearchChange(e.target.value)
              onSetPage(1)
            }}
            placeholder="Tìm theo mã gói, tên công việc hoặc lý trình..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#C9A227] transition-all"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onTabChange('ALL')}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilterTab === 'ALL'
                ? 'bg-[#C9A227] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả{stats && ` (${stats.total})`}
          </button>
          <button
            onClick={() => onTabChange('SUBMITTED')}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilterTab === 'SUBMITTED'
                ? 'bg-[#B45309] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Chờ duyệt{stats && ` (${stats.submitted})`}
          </button>
          <button
            onClick={() => onTabChange('DECIDED')}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilterTab === 'DECIDED'
                ? 'bg-[#047857] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Có kết quả xử lý{stats && ` (${stats.decided})`}
          </button>
          <button
            onClick={() => onTabChange('DISPATCHED')}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilterTab === 'DISPATCHED'
                ? 'bg-[#1E40AF] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Đã giao việc{stats && ` (${stats.dispatched})`}
          </button>
          <button
            onClick={() => onTabChange('DRAFT')}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilterTab === 'DRAFT'
                ? 'bg-[#1A1D20] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Chờ chuẩn bị / giao{stats && ` (${stats.draft})`}
          </button>
        </div>
      </div>

      {/* INLINE BỘ LỌC TRỰC TIẾP */}
      <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
        <span className="text-slate-500 font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 mr-1">
          <Icon name="filter_alt" size={14} className="text-[#C9A227]" />
          <span>Bộ lọc:</span>
        </span>

        {/* Tuyến đường / Dự án lấy từ CSDL thật */}
        <div className="flex max-w-full items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
          <span className="text-slate-400 text-[11px]">Dự án:</span>
          <select
            value={advRoute}
            onChange={(e) => {
              onRouteFilterChange(e.target.value)
              onSetPage(1)
            }}
            aria-label="Dự án"
            className="min-w-0 bg-transparent font-semibold text-slate-800 focus:outline-none cursor-pointer text-xs"
          >
            <option value="ALL">Tất cả dự án</option>
            {projects && projects.length > 0 ? (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            ) : null}
          </select>
        </div>


        {/* Nút reset nếu đang filter */}
        {(advRoute !== 'ALL' || advScale !== 'ALL' || advContractor !== 'ALL') && (
          <button
            onClick={onResetFilters}
            type="button"
            className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 transition-colors cursor-pointer px-2.5 py-1.5 rounded-lg hover:bg-red-50"
          >
            <Icon name="sync" size={13} />
            <span>Đặt lại</span>
          </button>
        )}
      </div>
    </div>
  )
}
export default ProposalFilterBar
