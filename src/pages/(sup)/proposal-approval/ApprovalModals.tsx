import React, { useEffect, useRef, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea } from '../../../components/ui/FormControls'
import { AppDialog } from '../../../components/ui/OverlayKit'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { RepairItemDetail } from './types'
import { BatchApproveModal } from './BatchApproveModal'
import { DefectPhotoModal } from './DefectPhotoModal'

export interface ApprovalModalsProps {
  packageCode: string
  projectId: string
  packageId: string
  sourceItem?: RepairItem

  isBatchApproveConfirmOpen: boolean
  onCloseBatchApproveConfirm: () => void
  batchPendingCount: number
  batchResults: React.ComponentProps<typeof BatchApproveModal>['results']
  onBatchApproveAll: (reason: string) => void | Promise<void>

  pendingApproveItemId: string | null
  approvalError: string
  onCloseQuickApprove: () => void
  onConfirmQuickApprove: (itemId: string, reason: string) => void | Promise<void>

  viewingPhotoItem: RepairItemDetail | null
  onCloseViewingPhoto: () => void
}

export const ApprovalModals: React.FC<ApprovalModalsProps> = ({
  packageCode,
  projectId,
  packageId,
  sourceItem,
  isBatchApproveConfirmOpen,
  onCloseBatchApproveConfirm,
  onBatchApproveAll,
  batchPendingCount,
  batchResults,
  pendingApproveItemId,
  approvalError,
  onCloseQuickApprove,
  onConfirmQuickApprove,
  viewingPhotoItem,
  onCloseViewingPhoto
}) => {
  const [quickReason, setQuickReason] = useState('')
  const [quickError, setQuickError] = useState('')
  const reasonField = useRef<HTMLTextAreaElement>(null)
  const [quickSubmitting, setQuickSubmitting] = useState(false)

  useEffect(() => {
    if (pendingApproveItemId) {
      setQuickReason('')
      setQuickError('')
      setQuickSubmitting(false)
    }
  }, [pendingApproveItemId])

  const submitQuickApprove = async () => {
    if (!pendingApproveItemId) return
    if (!quickReason.trim()) {
      setQuickError('Cần nhập lý do để phê duyệt.')
      reasonField.current?.focus()
      return
    }
    setQuickSubmitting(true)
    try {
      await Promise.resolve(onConfirmQuickApprove(pendingApproveItemId, quickReason.trim()))
    } finally {
      setQuickSubmitting(false)
    }
  }

  return (
    <>
      <AppDialog
        open={Boolean(pendingApproveItemId)}
        onOpenChange={(open) => { if (!open && !quickSubmitting) onCloseQuickApprove() }}
        title="Phê duyệt hạng mục sửa chữa"
        description={pendingApproveItemId ? `Nhập lý do phê duyệt hạng mục #${pendingApproveItemId.slice(0, 8).toUpperCase()}.` : undefined}
        size="sm"
        preventClose={quickSubmitting}
        footer={
          <>
            <ArcButton type="button" variant="secondary" size="sm" disabled={quickSubmitting} onClick={onCloseQuickApprove}>
              Hủy bỏ
            </ArcButton>
            <ArcButton type="button" size="sm" disabled={quickSubmitting} onClick={() => void submitQuickApprove()}>
              {quickSubmitting ? 'Đang phê duyệt...' : 'Xác nhận phê duyệt'}
            </ArcButton>
          </>
        }
      >
        <div className="space-y-1.5">
          <RgTextarea
            label="Lý do phê duyệt hạng mục *"
            ref={reasonField}
            rows={3}
            aria-invalid={Boolean(quickError)}
            aria-describedby={quickError ? 'repair-approval-reason-error' : undefined}
            value={quickReason}
            onValueChange={(val) => {
              setQuickReason(val)
              if (quickError && val.trim()) setQuickError('')
            }}
            placeholder="Nhập lý do phê duyệt hạng mục..."
          />
          {quickError && <p id="repair-approval-reason-error" role="alert" className="text-xs text-rose-500 font-medium">{quickError}</p>}
          {approvalError && <p role="alert" className="text-xs text-rose-500 font-medium">{approvalError}</p>}
        </div>
      </AppDialog>

      {/* MODAL 3: BATCH APPROVE ALL CONFIRMATION MODAL */}
      <BatchApproveModal
        isOpen={isBatchApproveConfirmOpen}
        onClose={onCloseBatchApproveConfirm}
        packageCode={packageCode}
        stats={{ pending: batchPendingCount }}
        results={batchResults}
        onConfirm={onBatchApproveAll}
      />

      {/* MODAL 4: DEFECT ORIGINAL PHOTO & EXIF LIGHTBOX MODAL */}
      <DefectPhotoModal
        viewingPhotoItem={viewingPhotoItem}
        projectId={projectId}
        packageId={packageId}
        sourceItem={sourceItem}
        onClose={onCloseViewingPhoto}
      />
    </>
  )
}
export default ApprovalModals
