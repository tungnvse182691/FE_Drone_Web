import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { ProjectFilterTab, ProjectViewMode } from './types'

interface ProjectListFiltersProps {
  filterTab: ProjectFilterTab
  onSelectFilterTab: (tab: ProjectFilterTab) => void
  scopedCount?: number
  activeCount?: number
  nearExpiryCount?: number
  pendingAlignmentCount?: number
  closedCount?: number
  searchQuery: string
  onChangeSearchQuery: (query: string) => void
  viewMode: ProjectViewMode
  onChangeViewMode: (mode: ProjectViewMode) => void
}

export const ProjectListFilters: React.FC<ProjectListFiltersProps> = ({
  filterTab,
  onSelectFilterTab,
  scopedCount,
  activeCount,
  nearExpiryCount,
  pendingAlignmentCount,
  closedCount,
  searchQuery,
  onChangeSearchQuery,
  viewMode,
  onChangeViewMode
}) => {
  return (
    <div className="bg-white p-3.5 rounded-xl border border-brand-border shadow-2xs flex flex-wrap items-center justify-between gap-3">
      {/* State Pills / Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectFilterTab('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            filterTab === 'ALL'
              ? 'bg-[#FEE9D5] text-[#A94109] border border-[#E9A77E] shadow-2xs'
              : 'bg-white hover:bg-[#FFF3E9] text-slate-700 border border-transparent'
          }`}
        >
          <span>Tất cả</span>
          {scopedCount !== undefined && <span className="px-1.5 rounded bg-black/10 text-[10px] font-mono">{scopedCount}</span>}
        </button>

        <button
          type="button"
          onClick={() => onSelectFilterTab('ACTIVE')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            filterTab === 'ACTIVE'
              ? 'bg-[#1B5E20] text-white shadow-2xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[#1B5E20]"></span>
          <span>Đang hoạt động</span>
          <span className="text-[11px] font-mono opacity-90">{activeCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFilterTab('NEAR_EXPIRY')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            filterTab === 'NEAR_EXPIRY'
              ? 'bg-rose-600 text-white shadow-2xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-rose-500"></span>
          <span>Sắp hết hạn</span>
          <span className="text-[11px] font-mono opacity-90">{nearExpiryCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFilterTab('PENDING_ALIGNMENT')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            filterTab === 'PENDING_ALIGNMENT'
              ? 'bg-[#D97706] text-white shadow-2xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[#D97706]"></span>
          <span>Chờ duyệt tuyến</span>
          <span className="text-[11px] font-mono opacity-90">{pendingAlignmentCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFilterTab('CLOSED')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
            filterTab === 'CLOSED'
              ? 'bg-slate-800 text-white shadow-2xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-slate-500"></span>
          <span>Đã đóng vận hành</span>
          <span className="text-[11px] font-mono opacity-90">{closedCount}</span>
        </button>
      </div>

      {/* Quick Search & View Toggle */}
      <div className="flex flex-[1_1_16rem] min-w-0 items-center gap-2 justify-end">
        <div className="relative w-full">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none flex items-center">
            <Icon name="search" size={16} />
          </span>
          <input
            type="text"
            aria-label="Tìm dự án"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="Tìm theo tên dự án, mã PRJ, hoặc PM phụ trách..."
            className="w-full pl-9 pr-3 py-1.5 bg-[#FEFDFC] text-[#241D19] placeholder-[#756A62] text-xs rounded-lg border border-brand-border focus:outline-none focus:ring-2 focus:ring-[#A94109] transition"
          />
        </div>

        <div className="shrink-0 flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => onChangeViewMode('grid')}
            className={`p-1.5 rounded transition cursor-pointer flex items-center justify-center ${
              viewMode === 'grid' ? 'bg-white text-brand-gold shadow-2xs font-bold' : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Dạng lưới"
          >
            <Icon name="grid_view" size={18} />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('table')}
            className={`p-1.5 rounded transition cursor-pointer flex items-center justify-center ${
              viewMode === 'table' ? 'bg-white text-brand-gold shadow-2xs font-bold' : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Dạng bảng"
          >
            <Icon name="table_chart" size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
