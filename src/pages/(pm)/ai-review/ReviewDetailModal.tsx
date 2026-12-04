import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import type { CaseEvidenceRequestState } from './useCaseEvidenceRequest'
import { ReviewDetailDrawer } from './ReviewDetailDrawer'
import { TriageCase } from './types'

export interface ReviewDetailModalProps {
  onCaseChanged?: () => void
  onDefectRecorded?: (message: string) => void
  evidenceRequest?: CaseEvidenceRequestState
  loading?: boolean
  error?: string
  onRetry?: () => void
  isOpen: boolean
  onClose: () => void
  selectedCase: TriageCase
  setSelectedCaseId: (id: string) => void
  cases: TriageCase[]
  currentSeverity: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  setCurrentSeverity: (s: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') => void
  currentUrgency: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY'
  setCurrentUrgency: (u: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY') => void
  currentArea: number
  setCurrentArea: (a: number) => void
  currentDepth: number
  setCurrentDepth: (d: number) => void
  currentNotes: string
  setCurrentNotes: (n: string) => void
  isSupervisor?: boolean
  onVerifyDefect: (c?: TriageCase) => void
  onOpenNoDefectModal: (c?: TriageCase) => void
  onConclusionOutOfScope: (c?: TriageCase) => void
  onResetConclusion: (c?: TriageCase) => void
  onOpenRequestSurveyModal: (c?: TriageCase) => void
  onOpenPublishModal: (c?: TriageCase) => void
  onNavigateFastTrack: (c?: TriageCase) => void
  onUnlinkReport: (code: string) => void
  onOpenTriageProject: (c: TriageCase) => void
  onOpenPhotoZoomModal: () => void
  onOpenMergeModal: (c: TriageCase) => void
  onToggleClusterItem: (code: string) => void
}

export const ReviewDetailModal: React.FC<ReviewDetailModalProps> = ({
  isOpen,
  loading = false,
  error = '',
  onRetry,
  onClose,
  ...drawerProps
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: onClose },
        { label: drawerProps.selectedCase?.code || 'Chi tiết hồ sơ' },
      ]}
      title={drawerProps.selectedCase?.defect_title || 'Chi tiết hồ sơ tiếp nhận'}
      subtitle={
        drawerProps.selectedCase?.code
          ? `${drawerProps.selectedCase.code} · ${drawerProps.selectedCase.stationing}`
          : undefined
      }
      backLabel="Quay lại danh sách"
    >
      <div className="rg-holo-card overflow-hidden">
        {loading || error || !drawerProps.selectedCase.id ? (
          <div className="p-6 space-y-4">
            {error ? (
              <ErrorState
                title="Không tải được chi tiết hồ sơ"
                message={error}
                onRetry={onRetry}
              />
            ) : (
              <SkeletonLayout variant="detail" />
            )}
            <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
              Đóng lại
            </ArcButton>
          </div>
        ) : (
          <ReviewDetailDrawer {...drawerProps} onClose={onClose} />
        )}
      </div>
    </PageModalSlot>
  )
}
