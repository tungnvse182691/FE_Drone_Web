import React from 'react'
import { CheckCheck, Plus } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'

export interface ProposalHeaderProps {
  basePath: string
  totalPackagesCount?: number
  isPM: boolean
  onOpenBatchApproval?: () => void
  onOpenCreateModal: () => void
  projectName?: string
  projectCode?: string
}

export const ProposalHeader: React.FC<ProposalHeaderProps> = ({
  totalPackagesCount,
  isPM,
  onOpenBatchApproval,
  onOpenCreateModal,
  projectCode,
}) => {
  return (
    <PageHeader
      title="Danh mục gói đề xuất kỹ thuật"
      subtitle="Tổng hợp hồ sơ đề xuất sửa chữa, thẩm định và theo dõi trạng thái xử lý."
      badge={
        totalPackagesCount !== undefined ? (
          <span
            title={projectCode}
            className="px-3 py-1 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316] font-mono text-xs font-bold"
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
        ) : onOpenBatchApproval ? (
          <ArcButton variant="primary" size="sm" onClick={onOpenBatchApproval}>
            <CheckCheck className="w-4 h-4" />
            Duyệt theo lô NORMAL
          </ArcButton>
        ) : undefined
      }
    />
  )
}
