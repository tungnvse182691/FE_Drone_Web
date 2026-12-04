import React, { useState } from 'react'
import { AlertTriangle, Ban, Lock } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { HubProject } from './types'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

interface CloseProjectModalProps {
  isOpen: boolean
  project: HubProject | null
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
}

export const CloseProjectModal: React.FC<CloseProjectModalProps> = ({
  isOpen,
  project,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('')
  const [earlyAcknowledge, setEarlyAcknowledge] = useState(false)
  const [irrevocableAcknowledge, setIrrevocableAcknowledge] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const submitGuard = useSubmitGuard()

  if (!isOpen || !project) return null

  const hasOpenDefects = (project.open_defects || 0) > 0
  const isEarlyClose =
    (project.days_remaining || 0) > 0 || (project.warranty_passed_percent || 0) < 100

  const canSubmit =
    !hasOpenDefects &&
    reason.trim().length >= 10 &&
    irrevocableAcknowledge &&
    (!isEarlyClose || earlyAcknowledge)

  const executeClose = async () => {
    if (hasOpenDefects) {
      setErrorMsg(
        `Không thể đóng dự án. Vẫn còn ${project.open_defects} điểm hư hỏng chưa được xử lý và nghiệm thu đạt (PASSED).`,
      )
      return
    }
    if (reason.trim().length < 10) {
      setErrorMsg('Vui lòng nhập lý do / kết luận nghiệm thu chi tiết (tối thiểu 10 ký tự).')
      return
    }
    if (!irrevocableAcknowledge) {
      setErrorMsg('Vui lòng xác nhận cam kết đóng băng hồ sơ vĩnh viễn.')
      return
    }
    if (isEarlyClose && !earlyAcknowledge) {
      setErrorMsg('Vui lòng xác nhận đã có văn bản chấp thuận đóng bảo hành trước hạn.')
      return
    }
    if (!submitGuard.acquire()) return
    try {
      setIsSubmitting(true)
      setErrorMsg(null)
      await onConfirm(reason.trim())
      setReason('')
      setEarlyAcknowledge(false)
      setIrrevocableAcknowledge(false)
      onClose()
    } catch (err: unknown) {
      const e = err as { message?: string }
      setErrorMsg(e?.message || 'Lỗi khi đóng dự án')
    } finally {
      submitGuard.release()
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    if (isSubmitting) return
    setErrorMsg(null)
    setReason('')
    setEarlyAcknowledge(false)
    setIrrevocableAcknowledge(false)
    onClose()
  }

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={handleClose}
      breadcrumbs={[
        { label: 'Danh mục dự án', onClick: handleClose },
        { label: `Đóng dự án ${project.code}` },
      ]}
      title="Đóng dự án bảo hành"
      subtitle="Đóng băng hồ sơ vĩnh viễn và chuyển lưu trữ số 5 năm."
      backLabel="Quay lại danh mục"
    >
      <div className="max-w-2xl rg-holo-card p-6 space-y-4 text-xs">
        <div className="p-4 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-bold text-[var(--rg-text)] text-sm">
              {project.name}
            </span>
            <span className="font-mono px-2.5 py-0.5 rounded-lg bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316] text-[11px] font-bold">
              {project.code}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[var(--rg-text-secondary)]">
            <div>
              <span className="text-[var(--rg-text-muted)]">Lý trình: </span>
              <span className="font-mono font-medium text-[var(--rg-text)]">
                {project.stationing_text}
              </span>
            </div>
            <div>
              <span className="text-[var(--rg-text-muted)]">PM phụ trách: </span>
              <span className="font-medium text-[var(--rg-text)]">{project.pm_name}</span>
            </div>
            <div>
              <span className="text-[var(--rg-text-muted)]">Tiến độ bảo hành: </span>
              <span
                className={`font-mono font-semibold ${
                  isEarlyClose ? 'text-amber-500' : 'text-[var(--rg-text)]'
                }`}
              >
                {project.warranty_passed_percent}%
              </span>{' '}
              <span className="text-[var(--rg-text-muted)]">
                {project.days_remaining > 0 ? `(còn ${project.days_remaining} ngày)` : '(Đã hết hạn)'}
              </span>
            </div>
            <div>
              <span className="text-[var(--rg-text-muted)]">Hư hỏng đang mở: </span>
              <span
                className={`font-mono font-bold ${
                  hasOpenDefects ? 'text-rose-500' : 'text-emerald-500'
                }`}
              >
                {project.open_defects} điểm {hasOpenDefects ? '(Chưa đạt)' : '(Đạt chuẩn)'}
              </span>
            </div>
          </div>
        </div>

        {hasOpenDefects && (
          <div className="p-3.5 bg-rose-500/12 rounded-xl border border-rose-500/35 text-rose-500 flex items-start gap-2.5">
            <Ban className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-relaxed space-y-1">
              <strong className="font-bold block">VI PHẠM ĐIỀU KIỆN ĐÓNG BẢO HÀNH:</strong>
              <span>
                Công trình còn <strong>{project.open_defects} điểm khiếm khuyết</strong> chưa hoàn
                thành nghiệm thu đạt chuẩn. Không thể ký đóng dự án khi còn tồn đọng lỗi.
              </span>
            </div>
          </div>
        )}

        {!hasOpenDefects && isEarlyClose && (
          <div className="p-3.5 bg-amber-500/12 rounded-xl border border-amber-500/35 text-[var(--rg-text)] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="leading-relaxed space-y-1.5">
              <strong className="font-bold block text-amber-500">
                CẢNH BÁO ĐÓNG DỰ ÁN TRƯỚC THỜI HẠN:
              </strong>
              <span className="text-[var(--rg-text-secondary)]">
                Dự án mới trôi qua <strong>{project.warranty_passed_percent}%</strong> thời gian bảo
                hành (còn lại {project.days_remaining} ngày). Cần có văn bản chấp thuận trước hạn.
              </span>
              <label
                htmlFor="chk-early-ack"
                className="flex items-center gap-2 pt-1 font-semibold text-[var(--rg-text)] cursor-pointer select-none"
              >
                <input
                  id="chk-early-ack"
                  type="checkbox"
                  checked={earlyAcknowledge}
                  onChange={(e) => setEarlyAcknowledge(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#f97316] cursor-pointer"
                />
                <span>Tôi xác nhận có văn bản đồng thuận kết thúc bảo hành trước hạn</span>
              </label>
            </div>
          </div>
        )}

        {!hasOpenDefects && (
          <div className="p-3.5 bg-[var(--rg-surface-subtle)] rounded-xl border border-[var(--rg-border)] text-[var(--rg-text)] flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" />
            <div className="leading-relaxed space-y-1.5">
              <strong className="font-bold block">
                QUY CHẾ ĐÓNG BĂNG VĨNH VIỄN (KHÔNG THỂ MỞ LẠI):
              </strong>
              <span className="text-[var(--rg-text-secondary)]">
                Hồ sơ kỹ thuật sẽ khóa chỉ đọc và lưu trữ tối thiểu <strong>5 năm</strong>.
              </span>
              <label
                htmlFor="chk-irrevocable-ack"
                className="flex items-center gap-2 pt-1 font-semibold text-[var(--rg-text)] cursor-pointer select-none"
              >
                <input
                  id="chk-irrevocable-ack"
                  type="checkbox"
                  checked={irrevocableAcknowledge}
                  onChange={(e) => setIrrevocableAcknowledge(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#f97316] cursor-pointer"
                />
                <span>Tôi hiểu rằng dự án đã đóng sẽ KHÔNG THỂ mở lại</span>
              </label>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="close-reason" className="rg-label">
            Lý do / Kết luận nghiệm thu đóng bảo hành <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="close-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isSubmitting || hasOpenDefects}
            placeholder={
              hasOpenDefects
                ? 'Bị khóa do công trình còn khiếm khuyết chưa khắc phục...'
                : 'Nhập số biên bản nghiệm thu hết hạn bảo hành, quyết định giải tỏa bảo lãnh...'
            }
            className="rg-field w-full resize-none"
          />
          <p className="text-[11px] text-[var(--rg-text-muted)]">
            Nội dung kết luận được lưu vĩnh viễn vào hồ sơ và nhật ký kiểm toán.
          </p>
        </div>

        {errorMsg && <ErrorState title="Không thể đóng dự án" message={errorMsg} />}

        <div className="pt-3 flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </ArcButton>
          {canSubmit && !isSubmitting ? (
            <HoldToConfirm
              label="Giữ để đóng dự án vĩnh viễn"
              confirmedLabel="Đang đóng hồ sơ..."
              tone="danger"
              duration={1200}
              onConfirm={executeClose}
            />
          ) : (
            <ArcButton
              type="button"
              variant="danger"
              size="sm"
              loading={isSubmitting}
              disabled={!canSubmit || isSubmitting}
              onClick={executeClose}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Xác nhận đóng dự án</span>
            </ArcButton>
          )}
        </div>
      </div>
    </PageModalSlot>
  )
}
