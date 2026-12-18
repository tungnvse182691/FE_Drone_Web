import React from 'react'
import { Plus } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

export interface ProposalHeaderProps {
  basePath: string
  totalPackagesCount?: number
  isPM: boolean
  onOpenCreateModal: () => void
  projectName?: string
  projectCode?: string
}

export const ProposalHeader: React.FC<ProposalHeaderProps> = ({
  basePath,
  totalPackagesCount,
  isPM,
  onOpenCreateModal,
  projectName,
  projectCode,
}) => {
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Dự án', to: `${basePath}/projects` },
        { label: projectName || 'Tất cả dự án' },
        { label: 'Đề xuất sửa chữa' },
      ]}
      title="Danh mục gói đề xuất kỹ thuật"
      subtitle="Tổng hợp hồ sơ đề xuất sửa chữa, thẩm định và theo dõi trạng thái xử lý."
      badge={
        totalPackagesCount !== undefined ? (
          <span
            title={projectCode}
            className="px-3 py-1 rounded-full bg-[var(--brand)]/15 border border-[var(--brand)]/35 text-[var(--brand)] font-mono text-xs font-bold"
          >
            {projectCode ? `${projectCode} · ` : ''}
            {totalPackagesCount} gói sửa chữa
          </span>
        ) : undefined
      }
      actions={
        isPM ? (
          <ArcButton variant="primary" size="sm" onClick={onOpenCreateModal}>
            <Plus className="w-4 h-4" />
            <span>Tạo gói đề xuất mới</span>
          </ArcButton>
        ) : undefined
      }
    />
  )
}
