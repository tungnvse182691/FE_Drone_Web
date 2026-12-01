import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { SEVERITY_OPTIONS } from '../../../utils/severity'
import type { TriageCase, ActiveTabFilter } from './types'

export interface ReviewFilterBarProps {
  citizenOnly?: boolean
  cases: TriageCase[]
  projectsList?: Array<{ id: string; code: string; name: string }>
  activeTab: ActiveTabFilter
  setActiveTab: (tab: ActiveTabFilter) => void
  pendingCount: number
  mergedCount: number
  surveyCount: number
  criticalCount: number
  sourceFilter: string
  setSourceFilter: (val: string) => void
  lineTypeFilter: string
  setLineTypeFilter: (val: string) => void
  projectFilter: string
  setProjectFilter: (val: string) => void
  priorityFilter: string
  setPriorityFilter: (val: string) => void
  setSearchQuery: (val: string) => void
  showToast: (msg: string) => void
}

export const ReviewFilterBar: React.FC<ReviewFilterBarProps> = ({
  citizenOnly = false,
  cases,
  projectsList,
  activeTab,
  setActiveTab,
  pendingCount,
  mergedCount,
  surveyCount,
  criticalCount,
  sourceFilter,
  setSourceFilter,
  lineTypeFilter,
  setLineTypeFilter,
  projectFilter,
  setProjectFilter,
  priorityFilter,
  setPriorityFilter,
  setSearchQuery,
  showToast,
}) => {
  return (
    <div className="bg-white rounded-xl border border-brand-border shadow-2xs p-4 space-y-3.5">
      {/* 1. Horizontal Status Tabs (Spec: bo tròn 999px, padding 10px 18px, viền #E2E5E9, tab active nền đen #1A1D20 chữ trắng) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 xl:grid xl:items-stretch">
        <button
          onClick={() => setActiveTab('ALL')}
          type="button"
          className={`px-[18px] py-[10px] rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'ALL'
              ? 'bg-[#FEE9D5] text-[#A94109] border-[#E9A77E] shadow-xs font-bold'
              : 'bg-white text-slate-700 hover:bg-[#FFF3E9] border-brand-border'
          }`}
        >
          Tất cả <span className="ml-1 opacity-75">({cases.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('PENDING')}
          type="button"
          className={`px-[18px] py-[10px] rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer border ${
            activeTab === 'PENDING'
              ? 'bg-brand-gold text-white border-brand-gold shadow-xs font-bold'
              : 'bg-white text-slate-700 hover:bg-slate-50 border-[#E2E5E9]'
          }`}
        >
          <span>Chưa kết luận</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeTab === 'PENDING' ? 'bg-amber-100 text-amber-900' : 'bg-amber-100 text-amber-800'
          }`}>
            {pendingCount}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('MERGED')}
          type="button"
          className={`px-[18px] py-[10px] rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'MERGED'
              ? 'bg-brand-gold text-white border-brand-gold shadow-xs font-bold'
              : 'bg-white text-slate-700 hover:bg-slate-50 border-[#E2E5E9]'
          }`}
        >
          Đã gộp trùng <span className="ml-1 opacity-75">({mergedCount})</span>
        </button>
        <button
          onClick={() => setActiveTab('NEED_SURVEY')}
          type="button"
          className={`px-[18px] py-[10px] rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'NEED_SURVEY'
              ? 'bg-brand-gold text-white border-brand-gold shadow-xs font-bold'
              : 'bg-white text-slate-700 hover:bg-slate-50 border-[#E2E5E9]'
          }`}
        >
          Cần đo đạc <span className="ml-1 opacity-75">({surveyCount})</span>
        </button>
        <button
          onClick={() => setActiveTab('CRITICAL')}
          type="button"
          className={`px-[18px] py-[10px] rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer border ${
            activeTab === 'CRITICAL'
              ? 'bg-brand-gold text-white border-brand-gold shadow-xs font-bold'
              : 'bg-white text-slate-700 hover:bg-slate-50 border-[#E2E5E9]'
          }`}
        >
          <span>Khẩn cấp</span>
          <span className="bg-red-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold shadow-2xs">
            {criticalCount}
          </span>
        </button>
      </div>

      {/* 2. Filter Selectors Grid */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${citizenOnly ? 'md:grid-cols-4' : 'md:grid-cols-5'} gap-3 pt-3 border-t border-brand-border xl:grid-cols-1`}>
        {/* Cột 1: Nguồn tiếp nhận */}
        {!citizenOnly && <div className="flex flex-col">
          <label className="text-[11px] font-semibold text-slate-500 mb-1">Nguồn tiếp nhận</label>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-gold font-medium"
          >
            <option value="ALL">Tất cả nguồn tiếp nhận</option>
            <option value="CITIZEN">Người dân phản ánh</option>
            <option value="PATROL">Đội tuần tra hiện trường</option>
          </select>
        </div>}

        {/* Cột 2: Phạm vi tuyến đường (Trục chính vs Tuyến nhánh) */}
        <div className="flex flex-col">
          <label className="text-[11px] font-semibold text-slate-500 mb-1">Phạm vi tuyến</label>
          <select
            value={lineTypeFilter}
            onChange={(e) => setLineTypeFilter(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-gold font-medium"
          >
            <option value="ALL">Tất cả phạm vi</option>
            <option value="MAIN_LINE">Tuyến trục chính</option>
            <option value="BRANCH_LINE">Tuyến nhánh phụ</option>
          </select>
        </div>

        {/* Cột 3: Mức độ ưu tiên */}
        <div className="flex flex-col">
          <label className="text-[11px] font-semibold text-slate-500 mb-1">Mức độ ưu tiên</label>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-gold font-medium"
          >
            <option value="ALL">Mọi cấp độ</option>
            {SEVERITY_OPTIONS.slice().reverse().map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {/* Cột 4: Tuyến quốc lộ / Dự án */}
        <div className="flex flex-col">
          <label className="text-[11px] font-semibold text-slate-500 mb-1">Dự án bảo hành</label>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-gold font-medium"
          >
            <option value="ALL">Tất cả dự án</option>
            {/* 1. Danh sách dự án thực tế từ CSDL */}
            {projectsList && projectsList.length > 0
              ? projectsList.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({p.code})
                  </option>
                ))
              : Array.from(
                  new Set(
                    cases
                      .map((c) => c.project_name)
                      .filter((name) => name && name !== 'Chưa phân công dự án')
                  )
                ).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
          </select>
        </div>

        {/* Cột 5: Đặt lại bộ lọc */}
        <div className="flex items-end">
          <button
            onClick={() => {
              setSourceFilter('ALL')
              setLineTypeFilter('ALL')
              setProjectFilter('ALL')
              setPriorityFilter('ALL')
              setSearchQuery('')
              setActiveTab('ALL')
              showToast('Đã đặt lại toàn bộ bộ lọc')
            }}
            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-slate-200 cursor-pointer"
            title="Đặt lại bộ lọc"
            type="button"
          >
            <Icon name="refresh" size={14} className="text-slate-500" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>
    </div>
  )
}
