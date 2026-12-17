import React from 'react'
import { LayoutGrid, Search, Table2 } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { ProjectFilterTab, ProjectViewMode } from './types'

export type ProjectCatalogStatus = '' | 'PLANNING' | 'ACTIVE' | 'CLOSED'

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
  catalogStatus: ProjectCatalogStatus
  onChangeCatalogStatus: (status: ProjectCatalogStatus) => void
  onReset: () => void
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
  catalogStatus,
  onChangeCatalogStatus,
  onReset,
  viewMode,
  onChangeViewMode,
}) => {
  const tabs: {
    key: ProjectFilterTab
    label: string
    count?: number
    dot?: string
  }[] = [
    { key: 'ALL', label: 'Tất cả', count: scopedCount },
    { key: 'ACTIVE', label: 'Đang hoạt động', count: activeCount, dot: 'bg-emerald-500' },
    { key: 'NEAR_EXPIRY', label: 'Sắp hết hạn', count: nearExpiryCount, dot: 'bg-rose-500' },
    { key: 'PENDING_ALIGNMENT', label: 'Chờ duyệt tuyến', count: pendingAlignmentCount, dot: 'bg-amber-500' },
    { key: 'CLOSED', label: 'Đã đóng vận hành', count: closedCount, dot: 'bg-slate-400' },
  ]

  return (
    <div className="office-panel flex min-w-0 flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => {
          const active = filterTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectFilterTab(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 transition cursor-pointer border ${
                active
                  ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                  : 'bg-[var(--rg-surface-subtle)] hover:bg-[var(--rg-brand-soft)] text-[var(--rg-text-secondary)] border-[var(--rg-border)]'
              }`}
            >
              {t.dot && (
                <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : t.dot}`} />
              )}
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

      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-[var(--rg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            maxLength={255}
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="Tìm theo tên hoặc mã dự án"
            aria-label="Tìm kiếm dự án"
            className="w-full pl-9 pr-3 py-2 bg-[var(--rg-surface)] text-[var(--rg-text)] placeholder-[var(--rg-text-muted)] text-xs rounded-xl border border-[var(--rg-border)] focus:outline-none focus:ring-2 focus:ring-[#f97316]/30 focus:border-[#f97316] transition"
          />
        </div>

        <select
          aria-label="Trạng thái dự án"
          value={catalogStatus}
          onChange={(event) => onChangeCatalogStatus(event.target.value as ProjectCatalogStatus)}
          className="rg-field max-w-full"
        >
          <option value="">Mọi trạng thái dự án</option>
          <option value="PLANNING">Đang lập kế hoạch</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="CLOSED">Đã đóng hồ sơ</option>
        </select>
        <ArcButton type="button" variant="secondary" size="sm" onClick={onReset}
          disabled={!searchQuery && !catalogStatus && filterTab === 'ALL'}>
          Đặt lại
        </ArcButton>
        <div className="shrink-0">
          <ButtonGroup
          label="Chế độ hiển thị dự án"
          size="sm"
          collapseLabels={false}
          items={[
            {
              id: 'grid',
              label: 'Danh sách',
              icon: <LayoutGrid className={viewMode === 'grid' ? 'text-[#f97316]' : ''} />,
              iconOnly: true,
              onSelect: () => onChangeViewMode('grid'),
            },
            {
              id: 'table',
              label: 'Bảng',
              icon: <Table2 className={viewMode === 'table' ? 'text-[#f97316]' : ''} />,
              iconOnly: true,
              onSelect: () => onChangeViewMode('table'),
            },
          ]}
        />
        </div>
      </div>
    </div>
  )
}
