import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { RgSelect } from '../../../components/ui/FormControls'
import { SEVERITY_OPTIONS } from '../../../utils/severity'
import type { TriageCase, ActiveTabFilter } from './types'

export interface ReviewFilterBarProps {
  cases: TriageCase[]
  projectsList?: Array<{ id: string; code: string; name: string }>
  activeTab: ActiveTabFilter
  setActiveTab: (tab: ActiveTabFilter) => void
  pendingCount: number
  mergedCount: number
  surveyCount: number
  criticalCount: number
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
  cases,
  projectsList,
  activeTab,
  setActiveTab,
  pendingCount,
  mergedCount,
  surveyCount,
  criticalCount,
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
    <div className="rg-holo-surface rounded-xl p-4 space-y-3.5">
      {/* 1. Horizontal Status Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setActiveTab('ALL')}
          type="button"
          className={`h-9 rounded-full px-4 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'ALL'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs font-bold'
              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
          }`}
        >
          Tất cả <span className="ml-1 opacity-75">({cases.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('PENDING')}
          type="button"
          className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'PENDING'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs font-bold'
              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
          }`}
        >
          <span>Chưa kết luận</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeTab === 'PENDING' ? 'bg-black/20 text-current' : 'bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
          }`}>
            {pendingCount}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('MERGED')}
          type="button"
          className={`h-9 rounded-full px-4 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'MERGED'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs font-bold'
              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
          }`}
        >
          Đã liên kết trùng <span className="ml-1 opacity-75">({mergedCount})</span>
        </button>
        <button
          onClick={() => setActiveTab('NEED_SURVEY')}
          type="button"
          className={`h-9 rounded-full px-4 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'NEED_SURVEY'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs font-bold'
              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
          }`}
        >
          Cần đo đạc <span className="ml-1 opacity-75">({surveyCount})</span>
        </button>
        <button
          onClick={() => setActiveTab('CRITICAL')}
          type="button"
          className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeTab === 'CRITICAL'
              ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-xs font-bold'
              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] border-[var(--border)]'
          }`}
        >
          <span>Khẩn cấp</span>
          <span className="bg-rose-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold shadow-2xs">
            {criticalCount}
          </span>
        </button>
      </div>

      {/* 2. Filter Selectors Grid */}
      <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_auto]">
        <RgSelect
          label="Phạm vi tuyến"
          aria-label="Phạm vi tuyến"
          value={lineTypeFilter}
          onValueChange={setLineTypeFilter}
          options={[
            { value: 'ALL', label: 'Tất cả phạm vi' },
            { value: 'MAIN_LINE', label: 'Tuyến trục chính' },
            { value: 'BRANCH_LINE', label: 'Tuyến nhánh phụ' },
          ]}
        />

        <RgSelect
          label="Mức độ ưu tiên"
          aria-label="Mức độ ưu tiên"
          value={priorityFilter}
          onValueChange={setPriorityFilter}
          options={[
            { value: 'ALL', label: 'Mọi cấp độ' },
            ...SEVERITY_OPTIONS.slice().reverse().map(o => ({ value: o.value, label: o.label })),
          ]}
        />

        <RgSelect
          label="Dự án bảo hành"
          aria-label="Dự án bảo hành"
          value={projectFilter}
          onValueChange={setProjectFilter}
          options={[
            { value: 'ALL', label: 'Tất cả dự án' },
            ...(projectsList && projectsList.length > 0
              ? projectsList.map((p) => ({
                  value: p.id,
                  label: (p.name || '').trim() || (p.code || '').trim() || 'Dự án chưa có tên',
                }))
              : Array.from(
                  new Set(
                    cases
                      .map((c) => c.project_name)
                      .filter((name) => name && name !== 'Chưa phân công dự án'),
                  ),
                ).map((name) => ({ value: name, label: name }))),
          ]}
        />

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
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--hover-bg)] cursor-pointer"
            title="Đặt lại bộ lọc"
            type="button"
          >
            <Icon name="refresh" size={14} className="text-[var(--text-muted)]" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>
    </div>
  )
}
