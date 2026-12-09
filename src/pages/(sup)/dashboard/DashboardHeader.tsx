import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, FolderGit2, CheckSquare, ChevronDown, RefreshCw, RotateCcw } from 'lucide-react'
import type { SupDashboardProject } from '../../../api/services/supDashboardService'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface DashboardHeaderProps {
  projects: SupDashboardProject[]
  asOfText: string | null
  isLoading: boolean
  onResetFilters: () => void
  selectedProject: string
  setSelectedProject: (p: string) => void
  isRefreshing: boolean
  handleRefresh: () => void
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  projects,
  asOfText,
  isLoading,
  onResetFilters,
  selectedProject,
  setSelectedProject,
  isRefreshing,
  handleRefresh,
}) => {
  const navigate = useNavigate()

  const projectQuery = selectedProject !== 'ALL' ? `?projectId=${encodeURIComponent(selectedProject)}` : ''

  return (
    <PageHeader
      title="Tổng quan Giám sát bảo hành"
      subtitle="Theo dõi dự án, tiến độ sửa chữa và các hồ sơ cần phê duyệt hoặc nghiệm thu."
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-xs text-[var(--rg-text-secondary)] flex items-center gap-1.5 font-medium px-2.5 py-1.5 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
            <Clock className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
            <span>
              {asOfText
                ? `Cập nhật: ${asOfText}`
                : isLoading
                ? 'Đang tải...'
                : 'Chưa có mốc cập nhật'}
            </span>
          </div>

          <ArcButton
            variant="secondary"
            size="sm"
            loading={isRefreshing}
            onClick={handleRefresh}
            aria-label="Tải lại dữ liệu"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Làm mới</span>
          </ArcButton>

          <ArcButton variant="secondary" size="sm" onClick={() => navigate(`/sup/acceptance${projectQuery}`)}>
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>Nghiệm thu</span>
          </ArcButton>

          <ArcButton variant="primary" size="sm" onClick={() => navigate(`/sup/proposals${projectQuery}`)}>
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Thẩm duyệt đợt sửa</span>
          </ArcButton>
        </div>
      }
      filters={
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] px-3.5 py-2.5 text-xs">
          <div className="relative min-w-[220px]">
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              aria-label="Lọc theo dự án"
              className="w-full appearance-none pl-3 pr-8 py-1.5 bg-[var(--rg-surface)] border border-[var(--rg-border)] rounded-xl font-semibold text-[var(--rg-text)] focus:outline-none focus:ring-2 focus:ring-[#f97316]/30 focus:border-[#f97316] cursor-pointer"
            >
              <option value="ALL">Dự án: Tất cả</option>
              {projects.map((p) => (
                <option key={p.projectId} value={p.projectId}>
                  {p.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--rg-text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <ArcButton variant="ghost" size="sm" onClick={onResetFilters}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </ArcButton>
        </div>
      }
    />
  )
}
