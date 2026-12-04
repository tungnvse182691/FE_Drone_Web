import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ProjectConfig } from './types'
import { HubProject } from '../../../api/services/projectService'

interface RiskHeaderProps {
  currentProject: ProjectConfig
  isRefreshing: boolean
  handleRefresh: () => void
  setIsTimeRangeModalOpen: (open: boolean) => void
  setIsExportModalOpen: (open: boolean) => void
  selectedProject: string
  setSelectedProject: (val: string) => void
  selectedTimeRange: string
  setSelectedTimeRange: (val: string) => void
  sortField: 'as_of_timestamp' | 'code' | 'scope_display' | 'file_size_mb' | 'status'
  setSortField: (val: any) => void
  sortAsc: boolean
  setSortAsc: (val: boolean) => void
  statusFilter: 'ALL' | 'COMPLETED' | 'PROCESSING' | 'FAILED'
  setStatusFilter: (val: any) => void
  searchQuery: string
  setSearchQuery: (val: string) => void
  resetFilters: () => void
  showToast: (msg: string) => void
  projects: HubProject[]
  projectsConfig: Record<string, ProjectConfig>
}

export const RiskHeader: React.FC<RiskHeaderProps> = ({
  currentProject,
  isRefreshing,
  handleRefresh,
  setIsTimeRangeModalOpen,
  setIsExportModalOpen,
  selectedProject,
  setSelectedProject,
  selectedTimeRange,
  setSelectedTimeRange,
  sortField,
  setSortField,
  sortAsc,
  setSortAsc,
  statusFilter,
  setStatusFilter,
  searchQuery,
  setSearchQuery,
  resetFilters,
  showToast,
  projects,
  projectsConfig
}) => {
  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: '/sup/dashboard' },
          { label: 'Báo cáo KPI & Hồ sơ' }
        ]}
        title="Báo cáo KPI & Hồ sơ"
        subtitle="Danh mục export đọc lại định kỳ từ máy chủ"
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-400 font-mono text-xs font-semibold border border-orange-500/30">
              {currentProject.code}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] font-mono text-xs font-semibold border border-white/10">
              {currentProject.chainage}
            </span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <ArcButton
              onClick={() => setIsTimeRangeModalOpen(true)}
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">calendar_month</span>
              <span>Giới hạn nguồn KPI</span>
            </ArcButton>

            <ArcButton
              onClick={() => setIsExportModalOpen(true)}
              type="button"
              size="sm"
              className="gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">folder_zip</span>
              <span>Xuất báo cáo tổng hợp</span>
            </ArcButton>

            <ArcButton
              onClick={handleRefresh}
              type="button"
              variant="secondary"
              size="sm"
              title="Làm mới số liệu"
              className="px-2.5"
            >
              <span className={`material-symbols-outlined text-[17px] ${isRefreshing ? 'animate-spin text-orange-400' : ''}`}>
                refresh
              </span>
            </ArcButton>
          </div>
        }
      />

      {/* 3. MULTI-DIMENSIONAL FILTER CONTROLS */}
      <div className="rg-holo-card rounded-xl p-4 space-y-3">
        {/* Row 1: Primary Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Project Selector */}
            <div className="relative min-w-[260px]">
              <select
                value={selectedProject}
                onChange={(e) => {
                  setSelectedProject(e.target.value)
                  const pName = projectsConfig[e.target.value]?.name || projects.find((p) => p.id === e.target.value)?.name || 'Dự án'
                  showToast(`Đã chuyển bộ số liệu sang: ${pName}`)
                }}
                className="rg-input w-full pl-3 pr-8 py-2 rounded-lg text-xs cursor-pointer appearance-none font-medium"
              >
                <option value="ALL">Toàn bộ danh mục ({projects.length} Dự án)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} - {p.name} ({p.stationing_text || (p.length_km ? `${p.length_km} km` : 'Chưa có tim tuyến')})
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined text-[16px] opacity-60 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Time Period Selector */}
            <div className="relative min-w-[200px]">
              <select
                value={selectedTimeRange}
                onChange={(e) => {
                  setSelectedTimeRange(e.target.value)
                  showToast('Đã lọc ngày tạo hồ sơ xuất; dùng phạm vi báo cáo phía dưới để lọc KPI.')
                }}
                className="rg-input w-full pl-3 pr-8 py-2 rounded-lg text-xs cursor-pointer appearance-none font-medium"
              >
                <option value="ALL">Toàn bộ thời gian tạo hồ sơ</option>
                <option value="Q3_2026">Quý 3 / 2026 (01/07/2026 - 30/09/2026)</option>
                <option value="Q2_2026">Quý 2 / 2026 (01/04/2026 - 30/06/2026)</option>
                <option value="MONTH_08_2026">Tháng 08/2026 (Kỳ giải trình thanh tra)</option>
                <option value="YTD">Lũy kế 12 tháng gần nhất (Year-To-Date)</option>
              </select>
              <span className="material-symbols-outlined text-[16px] opacity-60 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Reset Button */}
            <ArcButton onClick={resetFilters} type="button" variant="ghost" size="sm" className="gap-1">
              <span className="material-symbols-outlined text-[15px]">restart_alt</span>
              <span>Đặt lại</span>
            </ArcButton>
          </div>
        </div>

        {/* Row 2: Sort, Status Filter & Search Controls */}
        <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rg-input flex items-center gap-1.5 px-2.5 py-1 rounded-lg">
              <span className="opacity-70 font-medium flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px] text-orange-400">swap_vert</span>
                <span>Sắp xếp:</span>
              </span>
              <select
                value={sortField}
                onChange={(e) => setSortField(e.target.value as any)}
                className="bg-transparent font-medium focus:outline-none cursor-pointer text-xs"
              >
                <option value="as_of_timestamp">Thời gian chốt số liệu</option>
                <option value="code">Mã hồ sơ</option>
                <option value="scope_display">Lý trình đoạn tuyến</option>
                <option value="file_size_mb">Dung lượng tệp (MB)</option>
                <option value="status">Trạng thái xử lý</option>
              </select>

              <ArcButton
                onClick={() => setSortAsc(!sortAsc)}
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 gap-1"
                title={sortAsc ? 'Sắp xếp: Tăng dần (Bấm để đổi Giảm dần)' : 'Sắp xếp: Giảm dần (Bấm để đổi Tăng dần)'}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {sortAsc ? 'arrow_upward' : 'arrow_downward'}
                </span>
                <span className="font-medium text-[11px]">{sortAsc ? 'Tăng dần' : 'Giảm dần'}</span>
              </ArcButton>
            </div>

            {/* Trạng thái filter */}
            <div className="rg-input flex items-center gap-1.5 px-2.5 py-1 rounded-lg">
              <span className="material-symbols-outlined text-[15px] opacity-60">filter_list</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-transparent font-medium focus:outline-none cursor-pointer text-xs"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="COMPLETED">Đã hoàn thành</option>
                <option value="PROCESSING">Đang xử lý</option>
                <option value="FAILED">Thất bại</option>
              </select>
            </div>
          </div>

          {/* Quick Search Input */}
          <div className="relative min-w-[240px]">
            <span className="material-symbols-outlined text-[16px] opacity-60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã hồ sơ, đoạn tuyến, biên bản..."
              className="rg-input w-full pl-8 pr-3 py-1.5 rounded-lg text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
