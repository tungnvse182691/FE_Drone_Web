import React from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Icon } from '../../../components/ui/Icon'
import { MissionQualitySection } from './MissionQualitySection'

export interface MissionHeaderProps {
  droneModel?: string
  totalPhotos?: number
  aiDetectionsCount?: number
  basePath: string
  missionTitle?: string
  taskCode?: string
  missionStatus?: 'PENDING_AI_REVIEW' | 'BASELINE_LOCKED' | 'SCHEDULED' | 'PROCESSING_AI'
  showToast: (msg: string) => void
  coveragePercentage?: number
  hasBlindspot?: boolean
  baseline?: string
  statisticsComplete?: boolean
  pendingCount: number
  detailHref?: string
  reviewedCount?: number
  totalCount?: number
  approvedCount?: number
  rejectedCount?: number
  reviewProgressPercent?: number
}

export const MissionHeader: React.FC<MissionHeaderProps> = ({
  basePath,
  missionTitle = 'Nhiệm vụ bay khảo sát trắc địa',
  taskCode,
  missionStatus = 'PENDING_AI_REVIEW',
  showToast,
  coveragePercentage,
  hasBlindspot,
  baseline,
  pendingCount,
  statisticsComplete = true,
  detailHref,
  reviewedCount = 0,
  totalCount = 0,
  approvedCount = 0,
  rejectedCount = 0,
  reviewProgressPercent = 0
}) => {

  const statusBadge =
    missionStatus === 'PENDING_AI_REVIEW' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
        <span>Chờ thẩm định AI</span>
      </span>
    ) : missionStatus === 'PROCESSING_AI' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
        <span>Đang nhận diện AI</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
        <span>Kế hoạch lên lịch</span>
      </span>
    )

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: `${basePath}/dashboard` },
          { label: 'Khảo sát', to: `${basePath}/surveys` },
          { label: missionTitle }
        ]}
        title={missionTitle}
        subtitle={taskCode ? `Mã nhiệm vụ: ${taskCode}` : undefined}
        badge={statusBadge}
        actions={
          basePath === '/sup' ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/5 text-slate-300 border border-white/10">
              <Icon name="visibility" size={14} className="text-orange-400" />
              <span>Chế độ Giám sát (Chỉ xem)</span>
            </span>
          ) : (
            detailHref ? (
              <Link to={detailHref}>
                <ArcButton variant="secondary" size="sm" className="gap-1.5">
                  <Icon name="open_in_new" size={14} />
                  <span>Chi tiết nhiệm vụ &amp; Baseline</span>
                </ArcButton>
              </Link>
            ) : null
          )
        }
      />

      {/* 3-DIMENSIONAL DATA QUALITY INGEST ASSESSMENT & ASYNC AI JOB PROGRESS BAR */}
      <MissionQualitySection
        coveragePercentage={coveragePercentage}
        hasBlindspot={hasBlindspot}
        showToast={showToast}
        aiDetectionsCount={totalCount}
        reviewedCount={reviewedCount}
        totalCount={totalCount}
        approvedCount={approvedCount}
        rejectedCount={rejectedCount}
        pendingCount={pendingCount}
        reviewProgressPercent={reviewProgressPercent}
        statisticsComplete={statisticsComplete}
        baseline={baseline}
      />
    </>
  )
}
