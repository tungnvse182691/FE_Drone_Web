import React, { useState, useEffect } from 'react'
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
  const toast = useToastStore()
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
    return <div className="fixed inset-0 z-50 grid place-items-center bg-[#151C27]/60 p-4">
      <div role="alert" className="space-y-3 rounded-xl bg-white p-5 text-sm">
        <p>Không đọc được yêu cầu phong tỏa đang chờ.</p>
        <button type="button" onClick={onClose} className="font-semibold text-brand-navy">Đóng</button>
      </div>
    </div>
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
    <div className="fixed inset-0 z-50 bg-[#151C27]/60 backdrop-blur-xs flex items-center justify-center p-4 font-body animate-in fade-in duration-150">
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isEnabling
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
              }`}
            >
              <Icon name={isEnabling ? 'gavel' : 'lock_open'} size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                {pending ? 'Đối chiếu yêu cầu phong tỏa' : isEnabling
                  ? 'Thiết lập Phong tỏa Pháp lý'
                  : 'Gỡ bỏ Phong tỏa Pháp lý'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-md hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* THÔNG TIN DỰ ÁN */}
        <div className="px-5 pt-4">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-bold text-slate-900 block truncate">
                {project.project_name}
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Hạn bảo hành: {project.warranty_end_date}
              </span>
            </div>
            <span
              className={`shrink-0 px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                project.is_legal_hold
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {project.is_legal_hold ? 'ĐANG PHONG TỎA' : 'CHƯA XÁC ĐỊNH'}
            </span>
          </div>
        </div>

        {/* FORM / BODY */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {pending ? (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
              {pending.hasReceipt
                ? 'Máy chủ đã nhận yêu cầu. Đọc lại để xác nhận kết quả.'
                : 'Kết quả yêu cầu trước chưa rõ. Xác nhận để gửi lại đúng yêu cầu đã lưu.'}
            </p>
          ) : isEnabling ? (
            <>
              {/* CẢNH BÁO PHÁP LÝ */}
              <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-[11px] text-rose-900 flex items-start gap-2.5 leading-relaxed">
                <Icon name="warning" size={17} className="text-rose-600 shrink-0 mt-0.5" />
                <div>
                  Hồ sơ thuộc phạm vi phong tỏa được bảo vệ khỏi việc giải phóng dữ liệu khi lệnh còn hiệu lực.
                </div>
              </div>

              {/* LÝ DO PHONG TỎA */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                  <span>Lý do phong tỏa hồ sơ công trình: <span className="text-rose-500">*</span></span>
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={2000}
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
                    Cơ quan có thẩm quyền
                  </label>
                  <input
                    type="text"
                    value={authority}
                    onChange={(e) => setAuthority(e.target.value)}
                    placeholder="VD: Ban QLDA Thăng Long, Cục Đường Bộ..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800">
                    Số hiệu công văn / Quyết định
                  </label>
                  <input
                    type="text"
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
                  Thao tác này chỉ giải tỏa lệnh được chọn. Các lệnh khác vẫn giữ hiệu lực.
                </div>
              </div>

              {holds.length > 1 && <label className="block space-y-1 text-xs font-semibold text-slate-800">
                <span>Lệnh cần giải tỏa</span>
                <select className="rg-field w-full truncate" value={holdId} onChange={e => setHoldId(e.target.value)} disabled={isSubmitting}>
                  <option value="">Chọn lệnh phong tỏa</option>
                  {holds.map(row => <option key={row.id} value={row.id}>
                    {new Date(row.createdAt).toLocaleString('vi-VN')} · {row.reason}
                  </option>)}
                </select>
              </label>}
              {hold && <p className="break-words rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{hold.reason}</p>}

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

          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}

          {/* FOOTER ACTION */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
            >
              Hủy bỏ
            </button>

            <button
              type="submit"
              disabled={isSubmitting || (!pending && !isEnabling && !hold)}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50 ${
                isEnabling
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Icon name="sync" size={15} className="animate-spin text-white" />
                  <span>Đang xử lý...</span>
                </>
              ) : pending ? 'Đối chiếu yêu cầu' : isEnabling ? (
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
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
