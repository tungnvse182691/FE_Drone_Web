import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSearchField, RgSelect } from '../../../components/ui/FormControls'
import { ProjectConfig } from './types'
import { HubProject } from '../../../api/services/projectService'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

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
  const role = useAuthStore((s) => s.user?.role)
  const rolePrefix = role === RoleCode.PROJECT_MANAGER ? '/pm' : '/sup'

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: `${rolePrefix}/dashboard` },
          { label: 'Báo cáo KPI & Hồ sơ' }
        ]}
        title="Báo cáo KPI & Hồ sơ"
        subtitle="Danh mục export đọc lại định kỳ từ máy chủ"
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-700 dark:text-orange-400 font-mono text-xs font-semibold border border-orange-500/30">
              {currentProject.code}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] font-mono text-xs font-semibold border border-[var(--border)]">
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
            <div className="min-w-[260px]">
              <RgSelect
                hideLabel
                label="Chọn dự án báo cáo"
                value={selectedProject}
                onValueChange={(value) => {
                  setSelectedProject(value)
                  const pName = projectsConfig[value]?.name || projects.find((p) => p.id === value)?.name || 'Dự án'
                  showToast(`Đã chuyển bộ số liệu sang: ${pName}`)
                }}
                options={[
                  { value: 'ALL', label: `Toàn bộ danh mục (${projects.length} Dự án)` },
                  ...projects.map((p) => ({
                    value: p.id,
                    label: `${p.code} - ${p.name} (${p.stationing_text || (p.length_km ? `${p.length_km} km` : 'Chưa có tim tuyến')})`,
                  })),
                ]}
              />
            </div>

            {/* Time Period Selector */}
            <div className="min-w-[200px]">
              <RgSelect
                hideLabel
                label="Chọn khoảng thời gian"
                value={selectedTimeRange}
                onValueChange={(value) => {
                  setSelectedTimeRange(value)
                  showToast('Đã lọc ngày tạo hồ sơ xuất; dùng phạm vi báo cáo phía dưới để lọc KPI.')
                }}
                options={[
                  { value: 'ALL', label: 'Toàn bộ thời gian tạo hồ sơ' },
                  { value: 'Q3_2026', label: 'Quý 3 / 2026 (01/07/2026 - 30/09/2026)' },
                  { value: 'Q2_2026', label: 'Quý 2 / 2026 (01/04/2026 - 30/06/2026)' },
                  { value: 'MONTH_08_2026', label: 'Tháng 08/2026 (Kỳ giải trình thanh tra)' },
                  { value: 'YTD', label: 'Lũy kế 12 tháng gần nhất (Year-To-Date)' },
                ]}
              />
            </div>

            {/* Reset Button */}
            <ArcButton onClick={resetFilters} type="button" variant="ghost" size="sm" className="gap-1">
              <span className="material-symbols-outlined text-[15px]">restart_alt</span>
              <span>Đặt lại</span>
            </ArcButton>
          </div>
        </div>

        {/* Row 2: Sort, Status Filter & Search Controls */}
        <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)] font-medium flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px] text-[var(--accent-ink)]">swap_vert</span>
                <span>Sắp xếp:</span>
              </span>
              <div className="w-44">
                <RgSelect
                  hideLabel
                  label="Sắp xếp theo"
                  value={sortField}
                  onValueChange={(value) => setSortField(value as any)}
                  options={[
                    { value: 'as_of_timestamp', label: 'Thời gian chốt số liệu' },
                    { value: 'code', label: 'Mã hồ sơ' },
                    { value: 'scope_display', label: 'Lý trình đoạn tuyến' },
                    { value: 'file_size_mb', label: 'Dung lượng tệp (MB)' },
                    { value: 'status', label: 'Trạng thái xử lý' },
                  ]}
                />
              </div>

              <ArcButton
                onClick={() => setSortAsc(!sortAsc)}
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 gap-1"
                title={sortAsc ? 'Sắp xếp: Tăng dần (Bấm để đổi Giảm dần)' : 'Sắp xếp: Giảm dần (Bấm để đổi Tăng dần)'}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {sortAsc ? 'arrow_upward' : 'arrow_downward'}
                </span>
                <span className="font-medium text-[11px]">{sortAsc ? 'Tăng dần' : 'Giảm dần'}</span>
              </ArcButton>
            </div>

            {/* Trạng thái filter */}
            <div className="w-44">
              <RgSelect
                hideLabel
                label="Lọc trạng thái hồ sơ"
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as any)}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'COMPLETED', label: 'Đã hoàn thành' },
                  { value: 'PROCESSING', label: 'Đang xử lý' },
                  { value: 'FAILED', label: 'Thất bại' },
                ]}
              />
            </div>
          </div>

          {/* Quick Search Input */}
          <RgSearchField
            aria-label="Tìm mã hồ sơ, đoạn tuyến, biên bản"
            placeholder="Tìm mã hồ sơ, đoạn tuyến, biên bản..."
            value={searchQuery}
            onValueChange={setSearchQuery}
            className="min-w-[240px]"
          />
        </div>
      </div>
    </div>
  )
}
