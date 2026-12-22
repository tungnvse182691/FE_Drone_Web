import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, FolderGit2, CheckSquare, RefreshCw } from 'lucide-react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface DashboardHeaderProps {
  asOfText: string | null
  isLoading: boolean
  selectedProject: string
  isRefreshing: boolean
  handleRefresh: () => void
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  asOfText,
  isLoading,
  selectedProject,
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
    />
  )
}
