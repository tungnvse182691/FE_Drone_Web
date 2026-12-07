import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Radio } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'
import type { TriageCase } from './types'

export interface ReviewHeaderProps {
  basePath: string
  isSupervisor: boolean
  cases: TriageCase[]
  pendingCount: number
  selectedCase: TriageCase
  onNavigateFastTrack: (c: TriageCase) => void
  showToast: (msg: string) => void
}

export const ReviewHeader: React.FC<ReviewHeaderProps> = ({
  basePath,
  isSupervisor,
  pendingCount,
  selectedCase,
  onNavigateFastTrack,
}) => {
  const navigate = useNavigate()

  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Tổng quan', onClick: () => navigate(`${basePath}/dashboard`) },
        { label: isSupervisor ? 'Khiếm khuyết AI' : 'Sàng lọc phản ánh' },
      ]}
      title={isSupervisor ? 'Hộp thư giám sát khiếm khuyết AI' : 'Hộp thư tiếp nhận & sàng lọc lỗi'}
      subtitle={
        isSupervisor
          ? 'Theo dõi luồng khiếm khuyết từ Drone AI và phản ánh hiện trường.'
          : 'Tiếp nhận, liên kết trùng lặp và kết luận phản ánh từ người dân.'
      }
      badge={
        isSupervisor ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/35">
              {pendingCount} ca chờ xác minh
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/12 text-emerald-400 border border-emerald-500/35">
              <Radio className="w-3 h-3" />
              <span>Trực tuyến</span>
            </span>
          </div>
        ) : undefined
      }
      actions={
        isSupervisor ? (
          <ArcButton variant="primary" size="sm" onClick={() => onNavigateFastTrack(selectedCase)}>
            <span>Theo dõi ca cấp bách</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </ArcButton>
        ) : undefined
      }
    />
  )
}
