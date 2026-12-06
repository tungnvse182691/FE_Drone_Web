import React from 'react'
import { CheckCircle2, ClipboardCheck, Download, FilePlus2, RotateCcw, ShieldCheck, XCircle, Zap } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CaseItem } from './types'
import { repairStateLabel } from './acceptanceLabels'

export interface ActionButtonsProps {
  currentItem: CaseItem
  isSupervisorView: boolean
  isPMView: boolean
  allItemsAccepted?: boolean
  isCaseClosed?: boolean
  busy?: boolean
  onOpenExportModal: () => void
  onOpenReworkModal: () => void
  onAcceptItem: () => void
  onPMCloseFastTrack: () => void
  onPMSubmitToSupervisor: () => void
  onOpenCloseCaseModal?: () => void
}

const doneChip =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35'

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  currentItem,
  isSupervisorView,
  isPMView,
  isCaseClosed = false,
  busy = false,
  onOpenExportModal,
  onOpenReworkModal,
  onAcceptItem,
  onPMCloseFastTrack,
  onPMSubmitToSupervisor,
}) => {
  const be = currentItem.be_state
  const step = currentItem.pending_step
  const isFT = currentItem.track_type === 'FAST_TRACK'
  const hasHead = !!currentItem.submission_id && !!currentItem.task_id
  const accepted = currentItem.status === 'ACCEPTED'
  const cancelled = currentItem.status === 'CANCELLED'

  const pmReviewWhy: string | null =
    cancelled
      ? 'Hạng mục đã hủy.'
      : be !== 'Submitted'
      ? `Hạng mục đang ở "${repairStateLabel(be)}", không còn ở bước PM đánh giá.`
      : !hasHead
      ? 'Chưa có bản nộp hiện hành của Crew để đánh giá.'
      : step === 'SUPPLEMENT'
      ? 'Đã yêu cầu bổ sung; chờ Crew nộp bản bổ sung mới rồi mới đánh giá tiếp.'
      : null
  const ftCloseWhy: string | null = be === 'Reviewed' ? null : pmReviewWhy
  const supConfirmWhy: string | null =
    cancelled
      ? 'Hạng mục đã hủy.'
      : isFT
      ? 'Fast Track do PM xác nhận cuối, Giám sát không xác nhận ở nhánh này.'
      : be === 'Reviewed'
      ? null
      : be === 'Submitted'
      ? step === 'SUPPLEMENT'
        ? 'PM đã yêu cầu bổ sung; chưa có bản nộp mới được PM chấp nhận.'
        : 'PM chưa chấp nhận hồ sơ (chưa có review ACCEPT) nên Giám sát chưa xác nhận được.'
      : `Hạng mục đang ở "${repairStateLabel(be)}", chưa ở bước Giám sát xác nhận.`

  const lock = isSupervisorView
    ? accepted
      ? null
      : supConfirmWhy
    : isPMView
    ? accepted
      ? null
      : isFT
      ? ftCloseWhy
      : pmReviewWhy
    : null

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center flex-wrap gap-2 justify-end">
        <ArcButton
          type="button"
          variant="secondary"
          size="sm"
          onClick={onOpenExportModal}
          title="Kết xuất hồ sơ bằng chứng số (PDF hoặc ZIP)"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Xuất hồ sơ</span>
        </ArcButton>

        {cancelled && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]">
            <XCircle className="w-3.5 h-3.5" />
            <span>Đã hủy</span>
          </span>
        )}

        {isSupervisorView && !cancelled && (
          <>
            {!isCaseClosed && (
              <ArcButton
                type="button"
                variant="danger"
                size="sm"
                disabled
                title="Giám sát không gửi được review SUPPLEMENT (chỉ PM)."
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Yêu cầu sửa lại</span>
              </ArcButton>
            )}

            {!accepted ? (
              <ArcButton
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                disabled={busy || !!supConfirmWhy}
                title={supConfirmWhy || 'Giám sát xác nhận cuối (final-confirmation)'}
                onClick={onAcceptItem}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Chấp thuận nghiệm thu</span>
              </ArcButton>
            ) : (
              <span className={doneChip}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Đã nghiệm thu đạt</span>
              </span>
            )}
          </>
        )}

        {isPMView && !cancelled && (
          <>
            {!isCaseClosed && !accepted && (
              <ArcButton
                type="button"
                variant="danger"
                size="sm"
                disabled={busy || !!pmReviewWhy}
                title={pmReviewWhy || 'PM review SUPPLEMENT: yêu cầu Crew bổ sung hồ sơ'}
                onClick={onOpenReworkModal}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Yêu cầu bổ sung hồ sơ</span>
              </ArcButton>
            )}

            {isFT ? (
              !accepted ? (
                <ArcButton
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={busy}
                  disabled={busy || !!ftCloseWhy}
                  title={ftCloseWhy || 'Chấp nhận hồ sơ rồi xác nhận cuối Fast Track'}
                  onClick={onPMCloseFastTrack}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Chấp thuận &amp; Đóng Fast Track</span>
                </ArcButton>
              ) : (
                <span className={doneChip}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Fast Track đã đóng (BR-25)</span>
                </span>
              )
            ) : !accepted ? (
              be === 'Reviewed' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/35">
                  <span>PM đã chấp nhận — chờ Giám sát xác nhận</span>
                </span>
              ) : (
                <ArcButton
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={busy}
                  disabled={busy || !!pmReviewWhy}
                  title={pmReviewWhy || 'PM review ACCEPT bản nộp hiện hành rồi chuyển Giám sát'}
                  onClick={onPMSubmitToSupervisor}
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Chấp nhận hồ sơ và trình Giám sát</span>
                </ArcButton>
              )
            ) : (
              <span className={doneChip}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Giám sát đã xác nhận</span>
              </span>
            )}
          </>
        )}
      </div>

      {lock && !cancelled && (
        <p
          role="status"
          data-testid="action-lock-reason"
          className="text-[11px] text-amber-400 bg-amber-500/12 border border-amber-500/35 rounded-lg px-2.5 py-1 max-w-md text-right"
        >
          Chưa thao tác được: {lock}
        </p>
      )}
    </div>
  )
}
export default ActionButtons
