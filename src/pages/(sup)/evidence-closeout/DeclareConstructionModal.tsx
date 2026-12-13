import { AppDialog } from '../../../components/ui/OverlayKit'
import { PanelButton } from '../../../components/ui/PanelKit'
import React, { useId, useRef, useState } from 'react'
import { CaseItem } from './types'
import { offlineReviewOptions, type AcceptancePackage, type OfflineReviewBasis, type OfflineReviewInput } from '../../../api/services/acceptanceService'
import { NO_DATA, fmtTime, missingReasonText, repairStateLabel } from './acceptanceLabels'

/**
 * Hộp thoại xác nhận thao tác nghiệm thu theo vai trò (dữ liệu từ bản nộp hiện hành):
 *  - normal: PM chấp nhận hồ sơ (chấp nhận hồ sơ và trình Giám sát)
 *  - fast-track: PM chấp nhận hồ sơ (nếu chưa có) rồi final-confirmation
 *  - supervisor-final: Giám sát final-confirmation (Normal)
 * Không có bằng chứng/lời khai/cam kết điền sẵn. Contract review chỉ nhận fieldSubmissionId + decision + reason.
 */
export type ReviewModalVariant = 'normal' | 'fast-track-review' | 'fast-track' | 'supervisor-final'

export interface DeclareConstructionModalProps {
  isOpen: boolean
  onClose: () => void
  currentPackage: AcceptancePackage | null
  currentItem: CaseItem
  variant?: ReviewModalVariant
  busy?: boolean
  error?: string
  onConfirmDeclaration: (notes: string, offline?: OfflineReviewInput) => void
}

const TITLE: Record<ReviewModalVariant, string> = {
  normal: 'Chấp nhận hồ sơ và trình Giám sát',
  'fast-track-review': 'Thẩm định hồ sơ Fast Track',
  'fast-track': 'Xác nhận hoàn thành Fast Track',
  'supervisor-final': 'Giám sát xác nhận nghiệm thu',
}
const SUBTITLE: Record<ReviewModalVariant, string> = {
  normal: 'PM đánh giá: chấp nhận hồ sơ cho bản nộp hiện hành; sau đó Giám sát xác nhận cuối',
  'fast-track-review': 'PM đánh giá bản nộp hiện hành.',
  'fast-track': 'PM xác nhận hoàn thành hồ sơ đã được chấp nhận.',
  'supervisor-final': 'Xác nhận hồ sơ PM đã chấp nhận.',
}
const CHECK_TEXT: Record<ReviewModalVariant, string> = {
  normal: 'Tôi đã đối chiếu bản nộp hiện hành (ảnh, số đo, mốc thời gian) và quyết định chấp nhận hồ sơ này.',
  'fast-track-review': 'Tôi đã đối chiếu và chấp nhận bản nộp hiện hành.',
  'fast-track': 'Tôi đã đối chiếu bản nộp đã được chấp nhận và xác nhận hoàn thành.',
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
  const [basis, setBasis] = useState<OfflineReviewBasis | ''>('')
  const [acknowledgements, setAcknowledgements] = useState<boolean[]>([])
  const [validation, setValidation] = useState('')
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const reasonId = useId()

  if (!isOpen) return null

  const refs = [currentItem.before_ref, currentItem.after_ref, ...(currentItem.other_refs || [])].filter(Boolean) as NonNullable<CaseItem['before_ref']>[]
  const warnings = currentItem.missing_reasons?.filter(reason => reason !== 'AFTER_ATTEMPT_BINDING_UNAVAILABLE')
  const alreadyAccepted = variant === 'fast-track' && currentItem.be_state === 'Reviewed'
  // BE bắt buộc lý do cho final-confirmation; chấp nhận hồ sơ thì ghi chú là tùy chọn.
  const reviewing = variant === 'normal' || variant === 'fast-track-review'
  const options = reviewing ? offlineReviewOptions(variant === 'normal' ? 'Normal' : 'FastTrack', currentItem.execution_time) : []
  const selected = options.find(([key, value]) => key === basis && value?.eligible === true)
  const labels = [
    'Đã đối chiếu hồ sơ và chứng cứ.',
    'Hiểu thời gian thi công gốc chưa được xác minh.',
    'Xác nhận chứng cứ sau sửa chữa thuộc đúng kết quả này.',
    ...(basis !== 'NORMAL_OFFLINE_EVIDENCE_V1' ? ['Đã đối chiếu căn cứ và cửa sổ cấp quyền gốc.'] : []),
    ...(basis === 'FT_RECONCILED_EVIDENCE_REVIEW_V2' ? ['Đã đối chiếu và xác nhận ngoại lệ thời gian.'] : []),
  ]
  const submit = () => {
    const reason = notes.trim()
    const message = reason.length > 2000 ? 'Lý do tối đa 2.000 ký tự.'
      : selected && (reason.match(/[\p{L}\p{Nd}]/gu)?.length ?? 0) < 10 ? 'Lý do cần ít nhất 10 ký tự chữ hoặc số.'
      : !reason ? 'Nhập lý do cho quyết định này.' : ''
    if (!canConfirm) return
    if (message) {
      setValidation(message)
      reasonRef.current?.focus()
      return
    }
    onConfirmDeclaration(notes, selected ? { basis: selected[0], acknowledgements } : undefined)
  }
  const canConfirm = !busy && (basis ? !!selected && labels.every((_, index) => acknowledgements[index] === true) : checked)

  return (
    <AppDialog open={isOpen} onOpenChange={open => { if (!open) onClose() }}
      title={TITLE[variant]} description={SUBTITLE[variant]} preventClose={busy} size="md"
      footer={<>
        <PanelButton disabled={busy} onClick={onClose}>Hủy</PanelButton>
        <PanelButton variant="primary" loading={busy} disabled={!canConfirm} onClick={submit}>
          {busy ? 'Đang gửi…' : variant === 'normal' ? 'Chấp nhận và trình Giám sát' : variant === 'fast-track-review' ? 'Chấp nhận hồ sơ' : 'Xác nhận nghiệm thu'}
        </PanelButton>
      </>}>
      <div className="space-y-4 text-xs">
        {/* Thông tin gói, hạng mục, bản nộp hiện hành */}
        <div className="bg-[var(--rg-surface-subtle)] p-3.5 rounded-xl border border-[var(--rg-border)] text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[var(--rg-text-secondary)] font-medium">
            {currentPackage?.code?.trim() && currentPackage.code !== NO_DATA && <span>Gói: <strong className="text-[var(--rg-text)] font-mono">{currentPackage.code}</strong></span>}
            <span>Hạng mục: <strong className="text-[#f97316] font-mono">{currentItem.title}</strong></span>
          </div>
          <div className="pt-1.5 border-t border-[var(--rg-border)] text-[11px] text-[var(--rg-text-secondary)] space-y-1">
            <div>Trạng thái hiện tại: <strong className="text-[var(--rg-text)]">{repairStateLabel(currentItem.be_state)}</strong></div>
            <div>
              Bản nộp hiện hành: <strong className="text-[var(--rg-text)]">#{currentItem.submission_revision ?? '—'}</strong>{' '}
            </div>
            <div>Đội hiện trường nộp lúc: <strong className="text-[var(--rg-text)]">{fmtTime(currentItem.submitted_at)}</strong> • Kết thúc thi công: <strong className="text-[var(--rg-text)]">{fmtTime(currentItem.construction_end)}</strong></div>
            {!!warnings?.length && (
              <div className="text-amber-500">Cảnh báo lúc tiếp nhận: {warnings.map(missingReasonText).join('; ')}</div>
            )}
          </div>
        </div>

        {currentItem.execution_time && (currentItem.execution_time.start || currentItem.execution_time.finish || currentItem.execution_time.fastTrack?.timeReconciliation) && (
          <details open={selected ? true : undefined} className="rounded-xl border border-[var(--rg-border)] px-3.5 py-2 text-xs">
            <summary className="cursor-pointer font-semibold">Nguồn thời gian thi công</summary>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2">
              {(['start', 'finish'] as const).map((key) => {
                const time = currentItem.execution_time
                const event = time?.[key]
                const reconciliation = time?.fastTrack?.timeReconciliation
                const source = key === 'start' ? reconciliation?.startSource : reconciliation?.finishSource
                return <div key={key} className="space-y-1">
                  <dt className="font-semibold">{key === 'start' ? 'Bắt đầu' : 'Kết thúc'}</dt>
                  <dd>Giờ đã xác minh: {fmtTime(event?.verifiedOriginalAt)}</dd>
                  {event && <dd>{source === 'SERVER_ONLINE' || event.timeProvenance === 'VERIFIED_ONLINE' ? 'Giờ server ghi nhận' : source === 'SIGNED_CLAIM' || event.timeProvenance === 'VERIFIED_OFFLINE' ? 'Giờ đội khai báo' : 'Giờ ghi trên hồ sơ'}: {fmtTime(event.claimedAt)}</dd>}
                  {event?.serverReceivedAt && <dd>Server tiếp nhận: {fmtTime(event.serverReceivedAt)}</dd>}
                  {event?.sync?.durableAcknowledgment && <dd>Đã ghi nhận đồng bộ</dd>}
                  {event?.timeProvenance === 'UNCERTAIN' && <dd className="text-[var(--rg-text-secondary)]">Giờ thi công gốc chưa được xác minh</dd>}
                </div>
              })}
            </dl>
            {currentItem.execution_time.fastTrack?.executionExpiresAt && <p className="mt-2">
              Cửa sổ cấp quyền gốc: {fmtTime(currentItem.execution_time.fastTrack.originalVerifiedStart)} → {fmtTime(currentItem.execution_time.fastTrack.executionExpiresAt)}
            </p>}
            {currentItem.execution_time.fastTrack?.timeReconciliation?.timingExceptionRequired === true && (
              <p className="mt-1 text-[var(--rg-text-secondary)]">Cần đối chiếu ngoại lệ về thời gian.</p>
            )}
          </details>
        )}

        {alreadyAccepted && (
          <p role="status" className="text-xs text-sky-400 bg-sky-500/12 border border-sky-500/35 rounded-xl px-3.5 py-2">
            PM đã chấp nhận bản nộp này. Hồ sơ đang chờ xác nhận hoàn thành.
          </p>
        )}

        {/* Bằng chứng thật của bản nộp hiện hành (chỉ đọc) */}
        <div className="space-y-1.5 text-xs">
          <label className="rg-label block">Bằng chứng của bản nộp hiện hành ({refs.length})</label>
          {refs.length === 0 ? (
            <p className="text-[var(--rg-text-muted)] bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-xl px-3 py-2">{NO_DATA}: bản nộp chưa có ảnh/bằng chứng.</p>
          ) : (
            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {refs.map((r) => (
                <li key={`${r.source}:${r.fileId}`} className="p-2.5 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[11px] flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-[var(--rg-text)]">{r.source === 'DEFECT_SOURCE' ? 'Ảnh nguồn khiếm khuyết' : r.purpose || 'Ảnh'}</span>
                  <span className="font-mono text-[#f97316] text-[10px]">{r.fileId.slice(0, 8).toUpperCase()}{r.checksum ? ` · ${r.checksum.slice(0, 10)}…` : ''}</span>
                  <span className="text-[var(--rg-text-muted)] basis-full">Chụp: {fmtTime(r.capturedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ghi chú của người thao tác */}
        <div className="space-y-1.5 text-xs">
          <label className="rg-label" htmlFor={reasonId}>
            {variant === 'supervisor-final' ? 'Lý do xác nhận cuối' : 'Lý do quyết định của PM'} (bắt buộc)
          </label>
          <textarea
            id={reasonId}
            ref={reasonRef}
            aria-invalid={!!validation}
            aria-describedby={validation ? reasonId + "-error" : undefined}
            value={notes}
            onChange={(e) => { setNotes(e.target.value); setValidation("") }}
            rows={3}
            disabled={busy}
            className="rg-field w-full"
            placeholder="Nhập nội dung do bạn tự đánh giá…"
          />
        </div>

        {validation && <p id={reasonId + "-error"} role="alert" className="text-xs text-[var(--danger)]">{validation}</p>}
        {options.some(([, value]) => value) && (
          <fieldset className="space-y-2 text-xs" disabled={busy}>
            <legend className="rg-label">Căn cứ thẩm định</legend>
            <select className="rg-field w-full" aria-label="Căn cứ thẩm định" value={basis} onChange={event => {
              const next = event.target.value as OfflineReviewBasis | ''
              setBasis(next)
              setChecked(false)
              setAcknowledgements(next === 'NORMAL_OFFLINE_EVIDENCE_V1' ? [false, false, false] : next === 'FT_RECONCILED_EVIDENCE_REVIEW_V2' ? [false, false, false, false, false] : [false, false, false, false])
              setValidation('')
            }}>
              <option value="">Thẩm định chuẩn</option>
              {options.filter(([, value]) => value).map(([key, value]) => <option key={key} value={key} disabled={value?.eligible !== true}>
                {key === 'NORMAL_OFFLINE_EVIDENCE_V1' ? 'Normal theo chứng cứ Offline' : key === 'FT_SIGNED_EVIDENCE_REVIEW_V1' ? 'Fast Track theo chứng cứ ký Offline' : 'Fast Track theo kết quả đối soát thời gian'}
              </option>)}
            </select>
            {variant === 'fast-track-review' ? options.some(([, value]) => !!value?.missingReasons?.length) && <p className="text-[var(--text-secondary)]">
              Căn cứ Offline chưa đủ điều kiện: {[...new Set(options.flatMap(([, value]) => value?.missingReasons ?? []).map(reason =>
                reason === 'fast_track_offline_execution_source_required'
                  ? 'Chưa đủ căn cứ thi công Offline để thẩm định theo cách này.'
                  : missingReasonText(reason)
              ))].join('; ')}
            </p> : options.map(([key, value]) => !!value?.missingReasons?.length && <p key={key} className="text-[var(--text-secondary)]">
              Căn cứ Offline chưa đủ điều kiện: {value.missingReasons.map(missingReasonText).join('; ')}
            </p>)}
            {selected && labels.map((label, index) => <label key={label} className="flex items-start gap-2">
              <input type="checkbox" checked={acknowledgements[index] === true} onChange={event => setAcknowledgements(values =>
                values.map((value, position) => position === index ? event.target.checked : value)
              )} />
              <span>{label}</span>
            </label>)}
          </fieldset>
        )}
        {!basis && <label className="flex items-start gap-2.5 text-xs text-[var(--rg-text-secondary)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={checked}
            disabled={busy}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 accent-[#f97316]"
          />
          <span className="leading-relaxed">{CHECK_TEXT[variant]}</span>
        </label>}

        {error && (
          <div role="alert" className="text-xs text-rose-500 bg-rose-500/12 border border-rose-500/35 rounded-xl px-3.5 py-2 break-words">{error}</div>
        )}

      </div>
    </AppDialog>
  )
}
