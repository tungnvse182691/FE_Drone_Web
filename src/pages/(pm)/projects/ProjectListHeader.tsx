import React from 'react'
import { FolderPlus } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

interface ProjectListHeaderProps {
  isSupervisor: boolean
  onNavigateHome: () => void
  onOpenCreateModal: () => void
}

export const ProjectListHeader: React.FC<ProjectListHeaderProps> = ({
  isSupervisor,
  onNavigateHome,
  onOpenCreateModal,
}) => {
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Tổng quan', onClick: onNavigateHome },
        { label: 'Danh mục dự án' },
      ]}
      title="Quản lý dự án bảo hành"
      subtitle="Theo dõi tuyến đường, thời hạn bảo hành và nhân sự phụ trách."
      actions={
        isSupervisor ? (
          <ArcButton variant="primary" size="sm" onClick={onOpenCreateModal}>
            <FolderPlus className="w-4 h-4" />
            <span>Thêm mới dự án</span>
          </ArcButton>
        ) : undefined
      }
    />
  )
}
