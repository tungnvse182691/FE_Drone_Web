import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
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
          <div className="p-3.5 bg-white/[0.04] rounded-xl border border-white/10 text-xs flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-bold text-sm block truncate">
                {project.project_name}
              </span>
              <span className="text-[11px] opacity-70 font-mono">
                Hạn bảo hành: {project.warranty_end_date}
              </span>
            </div>
            <span
              className={`shrink-0 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                project.is_legal_hold
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  : 'bg-white/10 border-white/15'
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
              <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-[11px] text-rose-900 flex items-start gap-2.5 leading-relaxed">
                <Icon name="warning" size={17} className="text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Cơ chế bảo vệ dữ liệu (QT14 &amp; BR-45):</strong> Khi kích hoạt, hệ thống sẽ khóa cứng toàn bộ dữ liệu công trình. Mọi yêu cầu giải phóng/xóa dữ liệu sẽ bị <strong>từ chối tự động</strong> kể cả khi đã hết hạn bảo hành trên 5 năm.
                </div>
              </div>

              {/* LÝ DO PHONG TỎA */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                  <span>Lý do phong tỏa hồ sơ công trình: <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-slate-400 font-normal">Quy chuẩn thanh tra</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Nhập chi tiết lý do (ví dụ: Thanh tra đột xuất hồ sơ hoàn công và kiểm tra chất lượng khe co giãn BTXM...)"
                  className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 resize-none"
                  disabled={isSubmitting}
                />
              </div>

              {/* CƠ QUAN YÊU CẦU & SỐ HIỆU VĂN BẢN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800">
                    Cơ quan có thẩm quyền: <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={authority}
                    onChange={(e) => setAuthority(e.target.value)}
                    placeholder="VD: Ban QLDA Thăng Long, Cục Đường Bộ..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800">
                    Số hiệu công văn / Quyết định: <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="VD: Công văn số 8492/BGTVT-TTr..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 font-mono"
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* XÁC NHẬN GỠ BỎ PHONG TỎA */}
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2.5 leading-relaxed">
                <Icon name="info" size={17} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Xác nhận gỡ bỏ phong tỏa:</strong> Bạn có chắc chắn muốn hủy cờ phong tỏa pháp lý cho dự án này không? Sau khi gỡ bỏ, hồ sơ hết hạn bảo hành trên 5 năm sẽ có thể được đề xuất giải phóng dữ liệu theo quy định lưu trữ.
                </div>
              </div>

              {/* XEM LẠI LÝ DO ĐANG PHONG TỎA */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5 text-slate-700">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Icon name="lock" size={14} className="text-rose-600" />
                  <span>Lý do phong tỏa hiện tại:</span>
                </div>
                <p className="text-[11px] text-slate-600 italic">
                  "{project.hold_reason || 'Không có lý do chi tiết'}"
                </p>
                <div className="text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-200">
                  Cơ quan: {project.hold_authority || 'N/A'} • VB: {project.hold_reference || 'N/A'}
                </div>
              </div>

              {/* LÝ DO GỠ PHONG TỎA — BE: POST /retention/holds/{id}/release {reason} */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800" htmlFor="legal-hold-release-reason">
                  Lý do gỡ phong tỏa: <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="legal-hold-release-reason"
                  aria-label="Lý do gỡ phong tỏa"
                  required
                  rows={2}
                  maxLength={2000}
                  value={releaseReason}
                  onChange={(e) => setReleaseReason(e.target.value)}
                  placeholder="Nhập lý do gỡ (ví dụ: Cơ quan thanh tra đã có văn bản kết thúc thanh tra số …)"
                  className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 resize-none"
                  disabled={isSubmitting}
                />
              </div>
            </>
          )}

          {/* FOOTER ACTION */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-white/10">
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
          </div>
        </form>
      </div>
    </PageModalSlot>
  )
}
