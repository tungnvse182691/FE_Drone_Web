import React, { useEffect, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea } from '../../../components/ui/FormControls'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { RepairItemDetail } from './types'
import { BatchApproveModal } from './BatchApproveModal'
import { DefectPhotoModal } from './DefectPhotoModal'

export interface ApprovalModalsProps {
  packageCode: string
  stats: { total: number; approved: number; evidence: number; reconsider: number; rejected: number; pending: number; percent: number; approvedArea: number; totalProposedArea: number }
  onViewPhoto: (item: RepairItemDetail) => void

  isBatchApproveConfirmOpen: boolean
  onCloseBatchApproveConfirm: () => void
  onBatchApproveAll: (reason: string) => void | Promise<void>

  pendingApproveItemId: string | null
  onCloseQuickApprove: () => void
  onConfirmQuickApprove: (itemId: string, reason: string) => void | Promise<void>

  viewingPhotoItem: RepairItemDetail | null
  onCloseViewingPhoto: () => void
}

export const ApprovalModals: React.FC<ApprovalModalsProps> = ({
  packageCode,
  stats,
  isBatchApproveConfirmOpen,
  onCloseBatchApproveConfirm,
  onBatchApproveAll,
  pendingApproveItemId,
  onCloseQuickApprove,
  onConfirmQuickApprove,
  viewingPhotoItem,
  onCloseViewingPhoto
}) => {
  const [quickReason, setQuickReason] = useState('')
  const [quickError, setQuickError] = useState('')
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
            rows={3}
            value={quickReason}
            onValueChange={(val) => {
              setQuickReason(val)
              if (quickError && val.trim()) setQuickError('')
            }}
            placeholder="Nhập lý do phê duyệt hạng mục..."
          />
          {quickError && <p className="text-xs text-rose-500 font-medium">{quickError}</p>}
        </div>
      </AppDialog>

      {/* MODAL 3: BATCH APPROVE ALL CONFIRMATION MODAL */}
      <BatchApproveModal
        isOpen={isBatchApproveConfirmOpen}
        onClose={onCloseBatchApproveConfirm}
        packageCode={packageCode}
        stats={stats}
        onConfirm={onBatchApproveAll}
      />

      {/* MODAL 4: DEFECT ORIGINAL PHOTO & EXIF LIGHTBOX MODAL */}
      <DefectPhotoModal
        viewingPhotoItem={viewingPhotoItem}
        onClose={onCloseViewingPhoto}
      />
    </>
  )
}
export default ApprovalModals
