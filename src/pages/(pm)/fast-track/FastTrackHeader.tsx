import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Send, SlidersHorizontal } from 'lucide-react'

export interface FastTrackHeaderProps {
  basePath: string
  isSupervisor?: boolean
  onNavigateDashboard: () => void
  onOpenPolicyModal: () => void
  onScrollToDispatch: () => void
}

export const FastTrackHeader: React.FC<FastTrackHeaderProps> = ({
  isSupervisor = false,
  onOpenPolicyModal,
  onScrollToDispatch
}) => {
  return (
    <PageHeader
      title="Chính sách & Điều phối xử lý nhanh"
      badge={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-orange-500/15 text-orange-400 border border-orange-500/30">
          <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
          Dự án bảo hành
        </span>
      }
      actions={
        !isSupervisor ? (
          <div className="flex items-center gap-2 flex-wrap">
            <ArcButton
              onClick={onOpenPolicyModal}
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              title="Lập dự thảo hoặc điều chỉnh chính sách xử lý nhanh"
            >
              <SlidersHorizontal aria-hidden size={15} />
              <span>Điều chỉnh chính sách</span>
            </ArcButton>
            <ArcButton
              onClick={onScrollToDispatch}
              type="button"
              size="sm"
              className="gap-1.5"
            >
              <Send aria-hidden size={15} />
              <span>Tạo lệnh giao việc</span>
            </ArcButton>
          </div>
        ) : undefined
      }
    />
  )
}
