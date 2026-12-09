import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import type { LegalHoldProject, ProjectLegalHold } from '../../../types/domain'
import { retentionService } from '../../../api/services/retentionService'
import { useToastStore } from '../../../store/toastStore'

export interface LegalHoldModalProps {
  isOpen: boolean
  project: LegalHoldProject | null
  createHold: boolean
  onClose: () => void
  onConfirm: (payload?: {
    enabled: boolean
    reason?: string
    authority?: string
    reference?: string
    hold?: ProjectLegalHold
  }) => Promise<boolean>
}

export const LegalHoldModal: React.FC<LegalHoldModalProps> = ({
  isOpen,
  project,
  createHold,
  onClose,
  onConfirm
}) => {
  const toast = useToastStore.getState()
  const [reason, setReason] = useState('')
  const [authority, setAuthority] = useState('')
  const [reference, setReference] = useState('')
  const [releaseReason, setReleaseReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [holdId, setHoldId] = useState('')
  const [error, setError] = useState('')
  const projectId = project?.project_id

  useEffect(() => {
    setReason('')
    setAuthority('')
    setReference('')
    setReleaseReason('')
    setHoldId('')
    setError('')
  }, [projectId, isOpen])

  if (!isOpen || !project) return null

  let pending
  try {
    pending = retentionService.pendingLegalHold(project.project_id)
  } catch {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
        <div role="alert" className="rg-holo-card space-y-3 rounded-xl bg-[var(--surface-raised)] p-5 text-sm text-[var(--foreground)]">
          <p>Không đọc được yêu cầu phong tỏa đang chờ.</p>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>Đóng</ArcButton>
        </div>
      </div>
    )
  }
  const holds = project.active_holds ?? []
  const hold = holds.find(row => row.id === holdId) ?? (holds.length === 1 ? holds[0] : undefined)
  const isEnabling = createHold

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    if (!pending && !isEnabling && !hold) {
      toast.warning('Vui lòng chọn lệnh cần giải tỏa.')
      return
    }
    if (!pending && isEnabling) {
      if (!reason.trim()) {
        toast.warning('Vui lòng nhập lý do phong tỏa.')
        return
      }
      const fullReason = [reason.trim(), authority.trim() && `Cơ quan: ${authority.trim()}`,
        reference.trim() && `Văn bản: ${reference.trim()}`].filter(Boolean).join(' | ')
      if (fullReason.length > 2000) {
        toast.warning('Tổng nội dung phong tỏa tối đa 2000 ký tự.')
        return
      }
    }
    if (!pending && !isEnabling && !releaseReason.trim()) {
      toast.warning('Vui lòng nhập lý do gỡ phong tỏa.')
      return
    }
    try {
      setIsSubmitting(true)
      setError('')
      const confirmed = await onConfirm(pending ? undefined : isEnabling
        ? { enabled: true, reason, authority, reference }
        : { enabled: false, reason: releaseReason, hold })
      if (confirmed) onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <PageModalSlot
      isOpen={isOpen && !!project}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Lưu trữ & Pháp lý' },
        { label: pending ? 'Đối chiếu yêu cầu phong tỏa' : isEnabling ? 'Thiết lập phong tỏa pháp lý' : 'Gỡ bỏ phong tỏa pháp lý' }
      ]}
      title={pending ? 'Đối chiếu yêu cầu phong tỏa' : isEnabling ? 'Thiết lập phong tỏa pháp lý' : 'Gỡ bỏ phong tỏa pháp lý'}
      backLabel="Quay lại lưu trữ & phong tỏa"
    >
      <div className="rg-holo-card max-w-xl w-full overflow-hidden flex flex-col">
        {/* THÔNG TIN DỰ ÁN */}
        <div className="px-6 pt-5">
          <div className="p-3.5 bg-[var(--surface-muted)] rounded-xl border border-[var(--border)] text-xs flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-bold text-sm block truncate text-[var(--foreground)]">
                {project.project_name}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] font-mono">
                Hạn bảo hành: {project.warranty_end_date}
              </span>
            </div>
            <span
              className={`shrink-0 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                project.is_legal_hold
                  ? 'bg-rose-500/15 text-[var(--danger)] border-rose-500/30'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)]'
              }`}
            >
              {project.is_legal_hold ? 'ĐANG PHONG TỎA' : 'CHƯA GHI NHẬN LỆNH'}
            </span>
          </div>
        </div>

        {/* FORM / BODY */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {pending ? (
            <p className="rounded-lg bg-amber-500/12 border border-amber-500/30 p-3 text-xs text-[var(--foreground)]">
              {pending.hasReceipt
                ? 'Máy chủ đã nhận yêu cầu. Đọc lại để xác nhận kết quả.'
                : 'Kết quả yêu cầu trước chưa rõ. Xác nhận để gửi lại đúng yêu cầu đã lưu.'}
            </p>
          ) : isEnabling ? (
            <>
              {/* CẢNH BÁO PHÁP LÝ */}
              <div className="p-3 bg-rose-500/10 rounded-lg border border-rose-500/30 text-[11px] text-[var(--foreground)] flex items-start gap-2.5 leading-relaxed">
                <Icon name="warning" size={17} className="text-[var(--danger)] shrink-0 mt-0.5" />
                <div>
                  Hồ sơ thuộc phạm vi phong tỏa được bảo vệ khỏi việc giải phóng dữ liệu khi lệnh còn hiệu lực.
                </div>
              </div>

              <RgTextarea
                label="Lý do phong tỏa hồ sơ công trình"
                required
                rows={2}
                maxLength={2000}
                value={reason}
                onValueChange={setReason}
                placeholder="Nhập chi tiết lý do..."
                disabled={isSubmitting}
              />

              {/* CƠ QUAN YÊU CẦU & SỐ HIỆU VĂN BẢN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <RgInput
                  label="Cơ quan có thẩm quyền"
                  value={authority}
                  onValueChange={setAuthority}
                  placeholder="VD: Ban QLDA Thăng Long, Cục Đường Bộ..."
                  disabled={isSubmitting}
                />

                <RgInput
                  label="Số hiệu công văn / Quyết định"
                  value={reference}
                  onValueChange={setReference}
                  placeholder="VD: Công văn số 8492/BGTVT-TTr..."
                  className="font-mono"
                  disabled={isSubmitting}
                />
              </div>
            </>
          ) : (
            <>
              <div className="p-3 bg-amber-500/12 rounded-lg border border-amber-500/30 text-[11px] text-[var(--foreground)] flex items-start gap-2.5 leading-relaxed">
                <Icon name="info" size={17} className="text-[var(--warning)] shrink-0 mt-0.5" />
                <div>
                  Thao tác này chỉ giải tỏa lệnh được chọn. Các lệnh khác vẫn giữ hiệu lực.
                </div>
              </div>

              {holds.length > 1 && (
                <RgSelect
                  label="Lệnh cần giải tỏa"
                  value={holdId}
                  onValueChange={setHoldId}
                  disabled={isSubmitting}
                  placeholder="Chọn lệnh phong tỏa"
                  options={[
                    { value: '', label: 'Chọn lệnh phong tỏa' },
                    ...holds.map(row => ({
                      value: row.id,
                      label: `${new Date(row.createdAt).toLocaleString('vi-VN')} · ${row.reason}`,
                    })),
                  ]}
                />
              )}
              {hold && (
                <p className="break-words rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] p-3 text-xs text-[var(--foreground)]">
                  {hold.reason}
                </p>
              )}

              <RgTextarea
                id="legal-hold-release-reason"
                aria-label="Lý do gỡ phong tỏa"
                label="Lý do gỡ phong tỏa"
                required
                rows={2}
                maxLength={2000}
                value={releaseReason}
                onValueChange={setReleaseReason}
                placeholder="Nhập lý do gỡ (ví dụ: Cơ quan thanh tra đã có văn bản kết thúc thanh tra số …)"
                disabled={isSubmitting}
              />
            </>
          )}

          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}

          <StickyFormFooter>
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy bỏ
            </ArcButton>

            <ArcButton
              type="submit"
              size="sm"
              variant={isEnabling ? 'danger' : 'primary'}
              loading={isSubmitting}
              disabled={isSubmitting || (!pending && !isEnabling && !hold)}
              className="gap-1.5"
            >
              {pending ? (
                <span>Đối chiếu yêu cầu</span>
              ) : isEnabling ? (
                <>
                  <Icon name="gavel" size={15} />
                  <span>Kích hoạt Phong tỏa</span>
                </>
              ) : (
                <>
                  <Icon name="lock_open" size={15} />
                  <span>Xác nhận Gỡ phong tỏa</span>
                </>
              )}
            </ArcButton>
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
