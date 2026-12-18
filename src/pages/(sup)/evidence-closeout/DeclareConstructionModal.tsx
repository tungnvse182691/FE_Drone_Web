import { businessLabel } from '../../../lib/businessLabel'
import React, { useState } from 'react'
import { CaseItem } from './types'
import { AcceptancePackage } from '../../../api/services/acceptanceService'
import { NO_DATA, fmtTime, missingReasonText, repairStateLabel } from './acceptanceLabels'

/**
 * Hộp thoại xác nhận thao tác nghiệm thu theo vai trò (dữ liệu từ bản nộp hiện hành):
 *  - normal: PM chấp nhận hồ sơ (chấp nhận hồ sơ và trình Giám sát)
 *  - fast-track: PM chấp nhận hồ sơ (nếu chưa có) rồi final-confirmation
 *  - supervisor-final: Giám sát final-confirmation (Normal)
 * Không có bằng chứng/lời khai/cam kết điền sẵn. Contract review chỉ nhận fieldSubmissionId + decision + reason.
 */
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
  'fast-track': 'PM chấp nhận (chấp nhận hồ sơ) rồi xác nhận cuối Fast Track — hai bước tuần tự, đọc lại trạng thái giữa hai bước',
  'supervisor-final': 'Xác nhận cuối (final-confirmation) cho hồ sơ PM đã chấp nhận',
}
const CHECK_TEXT: Record<ReviewModalVariant, string> = {
  normal: 'Tôi đã đối chiếu bản nộp hiện hành (ảnh, số đo, mốc thời gian) và quyết định chấp nhận hồ sơ này.',
  'fast-track': 'Tôi đã đối chiếu bản nộp hiện hành và quyết định chấp nhận và đóng hạng mục Fast Track này.',
  'supervisor-final': 'Tôi đã đối chiếu hồ sơ PM đã chấp nhận và quyết định xác nhận nghiệm thu cuối.',
}

export const DeclareConstructionModal: React.FC<DeclareConstructionModalProps> = ({
  isOpen,
  onClose,
  currentPackage,
  currentItem,
  variant = 'normal',
  busy = false,
  error = '',
  onConfirmDeclaration
}) => {
  const [notes, setNotes] = useState('')
  const [checked, setChecked] = useState(false)

  if (!isOpen) return null

  const refs = [currentItem.before_ref, currentItem.after_ref, ...(currentItem.other_refs || [])].filter(Boolean) as NonNullable<CaseItem['before_ref']>[]
  const warnings = currentItem.missing_reasons?.filter(reason => reason !== 'AFTER_ATTEMPT_BINDING_UNAVAILABLE')
  const alreadyAccepted = variant === 'fast-track' && currentItem.be_state === 'Reviewed'
  // BE bắt buộc lý do cho final-confirmation; chấp nhận hồ sơ thì ghi chú là tùy chọn.
  const noteRequired = variant !== 'normal'
  const canConfirm = checked && !busy && (!noteRequired || notes.trim().length > 0)

  return (
    <div role="dialog" aria-modal="true" aria-label={TITLE[variant]} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/65 backdrop-blur-xs">
      <div className="panel bg-[var(--surface)] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[var(--line)] space-y-4 relative overflow-hidden max-h-[92vh] overflow-y-auto text-[var(--ink)]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-[var(--accent)]" />

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--brand)]/12 border border-[var(--brand)]/30 flex items-center justify-center text-[var(--brand)]">
              <span className="material-symbols-outlined text-[20px]">assignment_turned_in</span>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--ink)]">{TITLE[variant]}</h3>
              <p className="text-[11px] text-[var(--muted)]">{SUBTITLE[variant]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng"
            className="p-1.5 text-[var(--muted)] hover:text-[var(--ink)] rounded-lg cursor-pointer transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Thông tin gói, hạng mục, bản nộp hiện hành */}
        <div className="bg-[var(--soft)] p-3.5 rounded-xl border border-[var(--line)] text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[var(--muted)] font-medium">
            {currentPackage?.code?.trim() && currentPackage.code !== NO_DATA && <span>Gói: <strong className="text-[var(--ink)] font-mono">{currentPackage.code}</strong></span>}
            <span>Hạng mục: <strong className="text-[var(--brand)] font-mono">{currentItem.title}</strong></span>
          </div>
          <div className="pt-1.5 border-t border-[var(--line)] text-[11px] text-[var(--muted)] space-y-1">
            <div>Trạng thái hiện tại (BE): <strong className="text-[var(--ink)]">{repairStateLabel(currentItem.be_state)}</strong></div>
            <div>
              Bản nộp hiện hành: <strong className="text-[var(--ink)]">#{currentItem.submission_revision ?? '—'}</strong>{' '}
            </div>
            <div>Đội hiện trường nộp lúc: <strong className="text-[var(--ink)]">{fmtTime(currentItem.submitted_at)}</strong> • Kết thúc thi công: <strong className="text-[var(--ink)]">{fmtTime(currentItem.construction_end)}</strong></div>
            {!!warnings?.length && (
              <div className="text-amber-500">Cảnh báo lúc tiếp nhận: {warnings.map(missingReasonText).join('; ')}</div>
            )}
          </div>
        </div>

        {alreadyAccepted && (
          <p role="status" className="text-xs text-sky-400 bg-sky-500/12 border border-sky-500/35 rounded-xl px-3.5 py-2">
            Hồ sơ đã có PM ACCEPT hợp lệ (trạng thái Reviewed). Hệ thống sẽ KHÔNG gửi review trùng, chỉ thực hiện xác nhận cuối.
          </p>
        )}

        {/* Bằng chứng thật của bản nộp hiện hành (chỉ đọc) */}
        <div className="space-y-1.5 text-xs">
          <label className="rg-label block">Bằng chứng của bản nộp hiện hành ({refs.length})</label>
          {refs.length === 0 ? (
            <p className="text-[var(--muted)] bg-[var(--soft)] border border-[var(--line)] rounded-xl px-3 py-2">{NO_DATA}: bản nộp chưa có ảnh/bằng chứng.</p>
          ) : (
            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {refs.map((r) => (
                <li key={`${r.source}:${r.fileId}`} className="p-2.5 rounded-xl border border-[var(--line)] bg-[var(--soft)] text-[11px] flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-[var(--ink)]">{r.source === 'DEFECT_SOURCE' ? 'Ảnh nguồn khiếm khuyết' : r.purpose || 'Ảnh'}</span>
                  <span className="font-mono text-[var(--brand)] text-[10px]">{businessLabel(r.fileId, r, 'fileId')}{r.checksum ? ` · ${r.checksum.slice(0, 10)}…` : ''}</span>
                  <span className="text-[var(--muted)] basis-full">Chụp: {fmtTime(r.capturedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ghi chú của người thao tác */}
        <div className="space-y-1.5 text-xs">
          <label className="rg-label" htmlFor="review-notes">
            {variant === 'supervisor-final' ? 'Lý do xác nhận cuối' : 'Ghi chú của PM'}{noteRequired ? ' (bắt buộc)' : ' (không bắt buộc)'}:
          </label>
          <textarea
            id="review-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={2000}
            disabled={busy}
            className="ux-field w-full"
            placeholder="Nhập nội dung do bạn tự đánh giá…"
          />
        </div>

        {/* Xác nhận của người thao tác (không tích sẵn) */}
        <label className="flex items-start gap-2.5 text-xs text-[var(--muted)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={checked}
            disabled={busy}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 accent-[var(--brand)]"
          />
          <span className="leading-relaxed">{CHECK_TEXT[variant]}</span>
        </label>

        {error && (
          <div role="alert" className="text-xs text-rose-500 bg-rose-500/12 border border-rose-500/35 rounded-xl px-3.5 py-2 break-words">{error}</div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--soft)] border border-[var(--line)] text-[var(--ink)] hover:border-[var(--brand)]/60 cursor-pointer transition-colors disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirmDeclaration(notes)}
            className="px-4 py-2 bg-[var(--brand)] hover:bg-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">send</span>
            <span>{busy ? 'Đang gửi…' : variant === 'normal' ? 'Chấp nhận và trình Giám sát' : variant === 'fast-track' ? 'Chấp nhận và đóng Fast Track' : 'Xác nhận nghiệm thu'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
