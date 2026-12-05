import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { LegalHoldProject } from '../../../types/domain'
import { useToastStore } from '../../../store/toastStore'

export interface LegalHoldModalProps {
  isOpen: boolean
  project: LegalHoldProject | null
  onClose: () => void
  onConfirm: (payload: {
    enabled: boolean
    reason?: string
    authority?: string
    reference?: string
  }) => Promise<void>
}

export const LegalHoldModal: React.FC<LegalHoldModalProps> = ({
  isOpen,
  project,
  onClose,
  onConfirm
}) => {
  const toast = useToastStore()
  const [reason, setReason] = useState('')
  const [authority, setAuthority] = useState('')
  const [reference, setReference] = useState('')
  const [releaseReason, setReleaseReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isEnabling = project ? !project.is_legal_hold : true

  useEffect(() => {
    if (project && project.is_legal_hold) {
      // Nếu đang bật, điền sẵn thông tin hiện tại để xem trước khi gỡ
      setReason(project.hold_reason || '')
      setAuthority(project.hold_authority || '')
      setReference(project.hold_reference || '')
    } else {
      setReason('')
      setAuthority('')
      setReference('')
    }
    setReleaseReason('')
  }, [project, isOpen])

  if (!isOpen || !project) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isEnabling) {
      if (!reason.trim() || !authority.trim() || !reference.trim()) {
        toast.warning('Vui lòng nhập đầy đủ lý do, cơ quan yêu cầu và số hiệu công văn căn cứ.')
        return
      }

      try {
        setIsSubmitting(true)
        await onConfirm({
          enabled: true,
          reason: reason.trim(),
          authority: authority.trim(),
          reference: reference.trim()
        })
        onClose()
      } finally {
        setIsSubmitting(false)
      }
    } else {
      if (!releaseReason.trim()) {
        toast.warning('Vui lòng nhập lý do gỡ phong tỏa (BE bắt buộc).')
        return
      }
      try {
        setIsSubmitting(true)
        await onConfirm({ enabled: false, reason: releaseReason.trim() })
        onClose()
      } finally {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <PageModalSlot
      isOpen={isOpen && !!project}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Lưu trữ & Pháp lý' },
        { label: isEnabling ? 'Thiết lập phong tỏa pháp lý' : 'Gỡ bỏ phong tỏa pháp lý' }
      ]}
      title={isEnabling ? 'Thiết lập phong tỏa pháp lý' : 'Gỡ bỏ phong tỏa pháp lý'}
      subtitle="Quy trình QT14, BR-45"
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
              {project.is_legal_hold ? 'ĐANG PHONG TỎA' : project.hold_status_known ? 'ĐÃ GỠ PHONG TỎA' : 'CHƯA XÁC ĐỊNH'}
            </span>
          </div>
        </div>

        {/* FORM / BODY */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {isEnabling ? (
            <>
              {/* CẢNH BÁO PHÁP LÝ */}
              <div className="p-3 bg-rose-500/10 rounded-lg border border-rose-500/30 text-[11px] text-[var(--foreground)] flex items-start gap-2.5 leading-relaxed">
                <Icon name="warning" size={17} className="text-[var(--danger)] shrink-0 mt-0.5" />
                <div>
                  <strong>Cơ chế bảo vệ dữ liệu (QT14 &amp; BR-45):</strong> Khi kích hoạt, hệ thống sẽ khóa cứng toàn bộ dữ liệu công trình. Mọi yêu cầu giải phóng/xóa dữ liệu sẽ bị <strong>từ chối tự động</strong> kể cả khi đã hết hạn bảo hành trên 5 năm.
                </div>
              </div>

              <RgTextarea
                label="Lý do phong tỏa hồ sơ công trình"
                required
                rows={2}
                value={reason}
                onValueChange={setReason}
                placeholder="Nhập chi tiết lý do (ví dụ: Thanh tra đột xuất hồ sơ hoàn công và kiểm tra chất lượng khe co giãn BTXM...)"
                description="Quy chuẩn thanh tra"
                disabled={isSubmitting}
              />

              {/* CƠ QUAN YÊU CẦU & SỐ HIỆU VĂN BẢN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <RgInput
                  label="Cơ quan có thẩm quyền"
                  required
                  value={authority}
                  onValueChange={setAuthority}
                  placeholder="VD: Ban QLDA Thăng Long, Cục Đường Bộ..."
                  disabled={isSubmitting}
                />

                <RgInput
                  label="Số hiệu công văn / Quyết định"
                  required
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
              {/* XÁC NHẬN GỠ BỎ PHONG TỎA */}
              <div className="p-3 bg-amber-500/12 rounded-lg border border-amber-500/30 text-[11px] text-[var(--foreground)] flex items-start gap-2.5 leading-relaxed">
                <Icon name="info" size={17} className="text-[var(--warning)] shrink-0 mt-0.5" />
                <div>
                  <strong>Xác nhận gỡ bỏ phong tỏa:</strong> Bạn có chắc chắn muốn hủy cờ phong tỏa pháp lý cho dự án này không? Sau khi gỡ bỏ, hồ sơ hết hạn bảo hành trên 5 năm sẽ có thể được đề xuất giải phóng dữ liệu theo quy định lưu trữ.
                </div>
              </div>

              {/* XEM LẠI LÝ DO ĐANG PHONG TỎA */}
              <div className="p-3 bg-[var(--surface-muted)] rounded-lg border border-[var(--border)] text-xs space-y-1.5 text-[var(--foreground)]">
                <div className="font-semibold flex items-center gap-1.5">
                  <Icon name="lock" size={14} className="text-[var(--danger)]" />
                  <span>Lý do phong tỏa hiện tại:</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] italic">
                  "{project.hold_reason || 'Không có lý do chi tiết'}"
                </p>
                <div className="text-[10px] text-[var(--text-muted)] font-mono pt-1 border-t border-[var(--border-subtle)]">
                  Cơ quan: {project.hold_authority || 'N/A'} • VB: {project.hold_reference || 'N/A'}
                </div>
              </div>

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
              disabled={isSubmitting}
              className="gap-1.5"
            >
              {isEnabling ? (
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
