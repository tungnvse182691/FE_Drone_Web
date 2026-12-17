import { useRef, useState } from 'react'
import { LayoutGrid, Search, SlidersHorizontal, Table2 } from 'lucide-react'
import { AppDialog } from '../../../components/ui/OverlayKit'
import type { ProjectFilterTab, ProjectViewMode } from './types'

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

export function ProjectListFilters({
  filterTab, onSelectFilterTab, scopedCount, activeCount, nearExpiryCount, pendingAlignmentCount, closedCount,
  searchQuery, onChangeSearchQuery, catalogStatus, onChangeCatalogStatus, onReset, viewMode, onChangeViewMode,
}: ProjectListFiltersProps) {
  const [filterOpen, setFilterOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const tabs: { key: ProjectFilterTab; label: string; count?: number }[] = [
    { key: 'ALL', label: 'Tất cả', count: scopedCount },
    { key: 'ACTIVE', label: 'Đang hoạt động', count: activeCount },
    { key: 'NEAR_EXPIRY', label: 'Sắp hết hạn', count: nearExpiryCount },
    { key: 'PENDING_ALIGNMENT', label: 'Chờ duyệt tuyến', count: pendingAlignmentCount },
    { key: 'CLOSED', label: 'Đã đóng vận hành', count: closedCount },
  ]

  function closeFilters() {
    setFilterOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  return (
    <div className="office-catalog-tools">
      <div className="office-line office-catalog-fields">
        <label className="office-member-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" maxLength={255} value={searchQuery}
            onChange={event => onChangeSearchQuery(event.target.value)}
            placeholder="Tên hoặc mã dự án" aria-label="Tìm kiếm dự án" className="rg-field w-full" />
        </label>
        <select aria-label="Tình trạng dự án" value={catalogStatus}
          onChange={event => onChangeCatalogStatus(event.target.value as ProjectCatalogStatus)}
          className="rg-field max-w-full">
          <option value="">Mọi tình trạng</option>
          <option value="PLANNING">Đang lập kế hoạch</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="CLOSED">Đã đóng hồ sơ</option>
        </select>
        <button ref={trigger} type="button" className="rg-btn" aria-haspopup="dialog" aria-expanded={filterOpen}
          onClick={() => setFilterOpen(true)}>
          <SlidersHorizontal size={16} aria-hidden="true" /> Bộ lọc{filterTab !== 'ALL' && ' (1)'}
        </button>
        {(searchQuery || catalogStatus || filterTab !== 'ALL') &&
          <button type="button" className="rg-btn" onClick={onReset}>Xóa lọc</button>}
        <div className="office-line" role="group" aria-label="Chế độ hiển thị dự án">
          <button type="button" className="rg-btn" aria-label="Danh sách và bản đồ"
            title="Danh sách và bản đồ" aria-pressed={viewMode === 'grid'} onClick={() => onChangeViewMode('grid')}>
            <LayoutGrid size={16} aria-hidden="true" />
          </button>
          <button type="button" className="rg-btn" aria-label="Bảng" title="Bảng"
            aria-pressed={viewMode === 'table'} onClick={() => onChangeViewMode('table')}>
            <Table2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {filterOpen && <AppDialog open title="Bộ lọc dự án" size="sm"
        onOpenChange={open => { if (!open) closeFilters() }}>
        <div className="office-catalog-filter-options" role="group" aria-label="Vòng đời dự án">
          {tabs.map(tab => <button type="button" className="rg-btn" key={tab.key} aria-pressed={filterTab === tab.key}
            onClick={() => { onSelectFilterTab(tab.key); closeFilters() }}>
            {tab.label}{tab.count !== undefined && <span className="tabular-nums">{tab.count}</span>}
          </button>)}
        </div>
      </AppDialog>}
    </div>
  )
}
