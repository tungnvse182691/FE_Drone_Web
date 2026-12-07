import React, { useState, useEffect } from 'react'
import { CheckCheck } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'

export interface BatchApproveModalProps {
  isOpen: boolean
  onClose: () => void
  packageCode: string
  stats: {
    total: number
    approved: number
    totalProposedArea: number
  }
  onConfirm: (reason: string) => void | Promise<void>
}

export const BatchApproveModal: React.FC<BatchApproveModalProps> = ({
  isOpen,
  onClose,
  packageCode,
  stats,
  onConfirm,
}) => {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setReason('')
      setError('')
    }
  }, [isOpen])

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: `Gói ${packageCode}`, onClick: onClose },
        { label: 'Phê duyệt tất cả mục' },
      ]}
      title="Phê duyệt nhanh tất cả mục hợp lệ"
      subtitle={`Gói đề xuất ${packageCode} — PM có thể phát lệnh thi công ngay sau khi duyệt.`}
      backLabel="Quay lại gói đề xuất"
    >
      <div className="max-w-lg rg-holo-card p-6 space-y-5 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCheck className="w-5 h-5" />
          </div>
          <p className="text-[var(--rg-text-secondary)] leading-relaxed">
            Xác nhận phê duyệt thông qua toàn bộ các hạng mục chưa duyệt trong gói{' '}
            <strong className="text-[var(--rg-text)] font-mono">{packageCode}</strong>.
          </p>
        </div>

        <div className="bg-[var(--rg-surface-subtle)] p-4 rounded-xl border border-[var(--rg-border)] space-y-2">
          <div className="flex justify-between">
            <span className="text-[var(--rg-text-muted)]">Số hạng mục sẽ duyệt:</span>
            <span className="font-mono font-bold text-[var(--rg-text)]">
              {stats.total - stats.approved} mục
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--rg-text-muted)]">Tổng diện tích thi công hoàn tất:</span>
            <span className="font-mono font-bold text-[#f97316]">{stats.totalProposedArea} m²</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <RgTextarea
            label="Lý do phê duyệt *"
            rows={3}
            value={reason}
            onValueChange={(val) => {
              setReason(val)
              if (error && val.trim()) setError('')
            }}
            placeholder="Nhập lý do phê duyệt các hạng mục hợp lệ..."
          />
          {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ActionButton
            label="Xác nhận phê duyệt"
            pendingLabel="Đang phê duyệt"
            successLabel="Đã phê duyệt"
            onAction={async () => {
              if (!reason.trim()) {
                setError('Cần nhập lý do để phê duyệt.')
                return
              }
              await Promise.resolve(onConfirm(reason.trim()))
            }}
          />
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
export default BatchApproveModal
