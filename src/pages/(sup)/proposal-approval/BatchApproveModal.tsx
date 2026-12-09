import React, { useState, useEffect, useRef } from 'react'
import { CheckCheck } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'

export interface BatchApproveModalProps {
  isOpen: boolean
  onClose: () => void
  packageCode: string
  stats: {
    pending: number
  }
  results: { id: string; label: string; outcome: string; detail?: string }[]
  onConfirm: (reason: string) => void | Promise<void>
}

export const BatchApproveModal: React.FC<BatchApproveModalProps> = ({
  isOpen,
  onClose,
  packageCode,
  stats,
  results,
  onConfirm,
}) => {
  const [reason, setReason] = useState('')
  const reasonField = useRef<HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false)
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
      onClose={() => { if (!busy) onClose() }}
      breadcrumbs={[
        { label: `Gói ${packageCode}`, onClick: () => { if (!busy) onClose() } },
        { label: 'Phê duyệt tất cả mục' },
      ]}
      title="Phê duyệt nhanh tất cả mục hợp lệ"
      subtitle={`Gói đề xuất ${packageCode}`}
      backLabel="Quay lại gói đề xuất"
    >
      <div className="max-w-lg rg-holo-card p-6 space-y-5 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCheck className="w-5 h-5" />
          </div>
          <p className="text-[var(--rg-text-secondary)] leading-relaxed">
            Xác nhận phê duyệt thông qua các hạng mục thông thường đang chờ duyệt trong gói{' '}
            <strong className="text-[var(--rg-text)] font-mono">{packageCode}</strong>.
          </p>
        </div>

        <div className="bg-[var(--rg-surface-subtle)] p-4 rounded-xl border border-[var(--rg-border)] space-y-2">
          <div className="flex justify-between">
            <span className="text-[var(--rg-text-muted)]">Số hạng mục sẽ duyệt:</span>
            <span className="font-mono font-bold text-[var(--rg-text)]">
              {stats.pending} mục
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <RgTextarea
            label="Lý do phê duyệt *"
            ref={reasonField}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'batch-approval-reason-error' : undefined}
            disabled={busy}
            rows={3}
            value={reason}
            onValueChange={(val) => {
              setReason(val)
              if (error && val.trim()) setError('')
            }}
            placeholder="Nhập lý do phê duyệt các hạng mục hợp lệ..."
          />
          {error && <p id="batch-approval-reason-error" role="alert" className="text-xs text-[var(--danger)] font-medium">{error}</p>}
        </div>

        {!!results.length && <ul aria-label="Kết quả từng hạng mục" className="space-y-2 break-words">
          {results.map(result => <li key={result.id}>
            <span className="font-mono">{result.label}</span> · <strong>{result.outcome}</strong>
            {result.detail && <p>{result.detail}</p>}
          </li>)}
        </ul>}
        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="button" size="sm" disabled={busy || stats.pending === 0} onClick={async () => {
            if (!reason.trim()) {
              setError('Cần nhập lý do để phê duyệt.')
              reasonField.current?.focus()
              return
            }
            setBusy(true)
            try {
              await onConfirm(reason.trim())
            } finally {
              setBusy(false)
            }
          }}>
            {busy ? 'Đang phê duyệt…' : results.length ? 'Tiếp tục phê duyệt' : 'Xác nhận phê duyệt'}
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
export default BatchApproveModal
