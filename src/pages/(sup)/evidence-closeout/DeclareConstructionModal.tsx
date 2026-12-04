import React, { useState } from 'react'
import { Send } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { CaseItem } from './types'
import { AcceptancePackage } from '../../../api/services/acceptanceService'
import { NO_DATA, fmtTime, missingReasonText, repairStateLabel } from './acceptanceLabels'

export type ReviewModalVariant = 'normal' | 'fast-track' | 'supervisor-final'

export interface DeclareConstructionModalProps {
  isOpen: boolean
  onClose: () => void
  currentPackage: AcceptancePackage | null
  currentItem: CaseItem
  variant?: ReviewModalVariant
  busy?: boolean
  error?: string
  onConfirmDeclaration: (notes: string) => void
}

const TITLE: Record<ReviewModalVariant, string> = {
  normal: 'Chấp nhận hồ sơ và trình Giám sát',
  'fast-track': 'Chấp nhận hồ sơ và đóng Fast Track',
  'supervisor-final': 'Giám sát xác nhận nghiệm thu',
}
const SUBTITLE: Record<ReviewModalVariant, string> = {
  normal: 'PM đánh giá: chấp nhận hồ sơ cho bản nộp hiện hành; sau đó Giám sát xác nhận cuối',
  'fast-track':
    'PM chấp nhận hồ sơ rồi xác nhận cuối Fast Track — hai bước tuần tự, đọc lại trạng thái giữa hai bước',
  'supervisor-final': 'Xác nhận cuối (final-confirmation) cho hồ sơ PM đã chấp nhận',
}
const CHECK_TEXT: Record<ReviewModalVariant, string> = {
  normal:
    'Tôi đã đối chiếu bản nộp hiện hành (ảnh, số đo, mốc thời gian) và quyết định chấp nhận hồ sơ này.',
  'fast-track':
    'Tôi đã đối chiếu bản nộp hiện hành và quyết định chấp nhận và đóng hạng mục Fast Track này.',
  'supervisor-final':
    'Tôi đã đối chiếu hồ sơ PM đã chấp nhận và quyết định xác nhận nghiệm thu cuối.',
}

export const DeclareConstructionModal: React.FC<DeclareConstructionModalProps> = ({
  isOpen,
  onClose,
  currentPackage,
  currentItem,
  variant = 'normal',
  busy = false,
  error = '',
  onConfirmDeclaration,
}) => {
  const [notes, setNotes] = useState('')
  const [checked, setChecked] = useState(false)

  const refs = [
    currentItem.before_ref,
    currentItem.after_ref,
    ...(currentItem.other_refs || []),
  ].filter(Boolean) as NonNullable<CaseItem['before_ref']>[]
  const alreadyAccepted = variant === 'fast-track' && currentItem.be_state === 'Reviewed'
  const noteRequired = variant !== 'normal'
  const canConfirm = checked && !busy && (!noteRequired || notes.trim().length > 0)

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hồ sơ nghiệm thu', onClick: busy ? undefined : onClose },
        { label: TITLE[variant] },
      ]}
      title={TITLE[variant]}
      subtitle={SUBTITLE[variant]}
      backLabel="Quay lại hồ sơ"
    >
      <div className="max-w-2xl rg-holo-card p-6 space-y-4 text-xs">
        <div className="bg-[var(--rg-surface-subtle)] p-4 rounded-xl border border-[var(--rg-border)] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--rg-text-secondary)]">
            <span>
              Gói:{' '}
              <strong className="text-[var(--rg-text)] font-mono">
                {currentPackage?.code || NO_DATA}
              </strong>
            </span>
            <span>
              Hạng mục:{' '}
              <strong className="text-[#f97316] font-mono">{currentItem.title}</strong>
            </span>
          </div>
          <div className="pt-2 border-t border-[var(--rg-border)] text-[11px] text-[var(--rg-text-secondary)] space-y-1">
            <div>
              Trạng thái hiện tại (BE):{' '}
              <strong className="text-[var(--rg-text)]">
                {repairStateLabel(currentItem.be_state)}
              </strong>
            </div>
            <div>
              Bản nộp hiện hành:{' '}
              <strong className="text-[var(--rg-text)]">
                #{currentItem.submission_revision ?? '—'}
              </strong>
            </div>
            <div>
              Đội hiện trường nộp lúc:{' '}
              <strong className="text-[var(--rg-text)]">
                {fmtTime(currentItem.submitted_at)}
              </strong>{' '}
              · Kết thúc thi công:{' '}
              <strong className="text-[var(--rg-text)]">
                {fmtTime(currentItem.construction_end)}
              </strong>
            </div>
            {currentItem.missing_reasons && currentItem.missing_reasons.length > 0 && (
              <div className="text-amber-400">
                Cảnh báo lúc tiếp nhận:{' '}
                {currentItem.missing_reasons.map(missingReasonText).join('; ')}
              </div>
            )}
          </div>
        </div>

        {alreadyAccepted && (
          <p
            role="status"
            className="text-xs text-sky-400 bg-sky-500/12 border border-sky-500/35 rounded-xl px-3.5 py-2.5"
          >
            Hồ sơ đã có PM ACCEPT hợp lệ (trạng thái Reviewed). Hệ thống sẽ chỉ thực hiện xác nhận cuối.
          </p>
        )}

        <div className="space-y-2">
          <label className="rg-label">Bằng chứng của bản nộp hiện hành ({refs.length})</label>
          {refs.length === 0 ? (
            <p className="text-[var(--rg-text-muted)] bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-xl px-3.5 py-2.5">
              {NO_DATA}: bản nộp chưa có ảnh/bằng chứng.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {refs.map((r) => (
                <li
                  key={`${r.source}:${r.fileId}`}
                  className="p-2.5 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[11px] flex flex-wrap items-center justify-between gap-1"
                >
                  <span className="font-semibold text-[var(--rg-text)]">
                    {r.source === 'DEFECT_SOURCE' ? 'Ảnh nguồn khiếm khuyết' : r.purpose || 'Ảnh'}
                  </span>
                  <span className="font-mono text-[#f97316] text-[10px]">
                    {r.fileId.slice(0, 8).toUpperCase()}
                    {r.checksum ? ` · ${r.checksum.slice(0, 10)}…` : ''}
                  </span>
                  <span className="text-[var(--rg-text-muted)] basis-full">
                    Chụp: {fmtTime(r.capturedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-[var(--rg-text-muted)]">
            Contract review chỉ nhận bản nộp hiện hành (fieldSubmissionId), quyết định và lý do.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="rg-label" htmlFor="review-notes">
            {variant === 'supervisor-final' ? 'Lý do xác nhận cuối' : 'Ghi chú của PM'}
            {noteRequired ? ' (bắt buộc)' : ' (không bắt buộc)'}
          </label>
          <textarea
            id="review-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={2000}
            disabled={busy}
            className="rg-field w-full"
            placeholder="Nhập nội dung do bạn tự đánh giá…"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[var(--rg-text-secondary)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={checked}
            disabled={busy}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 accent-[#f97316]"
          />
          <span className="leading-relaxed">{CHECK_TEXT[variant]}</span>
        </label>

        {error && <ErrorState title="Không gửi được xác nhận" message={error} />}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={!canConfirm}
            onClick={() => onConfirmDeclaration(notes)}
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {variant === 'normal'
                ? 'Chấp nhận và trình Giám sát'
                : variant === 'fast-track'
                ? 'Chấp nhận và đóng Fast Track'
                : 'Xác nhận nghiệm thu'}
            </span>
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
