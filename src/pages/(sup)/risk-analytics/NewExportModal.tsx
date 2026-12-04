import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface NewExportModalProps {
  busy?:boolean;pending?:boolean;received?:boolean;journalKey?:string;error?:string;detailError?:string
  isOpen: boolean
  onClose: () => void
  exportForm: {
    reportType: string
    scope: string
    asOfDate: string
    fromDate: string
    includeOriginalFiles: boolean
    includeSha256Checksum: boolean
    compressRawTiff: boolean
    format: string
  }
  setExportForm: React.Dispatch<React.SetStateAction<{
    reportType: string
    scope: string
    asOfDate: string
    fromDate: string
    includeOriginalFiles: boolean
    includeSha256Checksum: boolean
    compressRawTiff: boolean
    format: string
  }>>
  onSubmit: (e: React.FormEvent) => void
}

export const NewExportModal: React.FC<NewExportModalProps> = ({
  busy,pending,received,journalKey,error,
  isOpen,
  onClose,
  exportForm,
  setExportForm,
  onSubmit
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Báo cáo KPI' },
        { label: 'Xuất hồ sơ tổng hợp' }
      ]}
      title="Khởi tạo yêu cầu xuất hồ sơ"
      subtitle="Đóng gói hồ sơ kỹ thuật & manifest kiểm toán SHA-256"
      backLabel="Quay lại báo cáo KPI"
    >
      <div className="rg-holo-card p-6 space-y-4">
        <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
          {error&&<p role="alert" className="text-rose-400">{error}</p>}
          {pending&&<p role="status" className="break-all">Giữ yêu cầu {journalKey}; không thay body/key.</p>}
          <fieldset disabled={busy||pending} className="space-y-3.5 border-0 p-0 m-0">
          {/* Loại báo cáo / hồ sơ */}
          <div className="space-y-1">
            <label className="font-medium block">Loại hồ sơ kỹ thuật cần xuất</label>
            <select
              value={exportForm.reportType}
              onChange={(e) => setExportForm({ ...exportForm, reportType: e.target.value })}
              className="rg-input w-full px-3 py-2 rounded-lg font-medium cursor-pointer"
            >
              <option value="DOSSIER">Hồ sơ kỹ thuật tổng hợp</option>
            </select>
          </div>

          {/* Phạm vi dự án */}
          <div className="space-y-1">
            <label className="font-medium block">Dự án & Phân đoạn bảo hành</label>
            <input aria-label="Dự án xuất hồ sơ" readOnly value={exportForm.scope} className="rg-input w-full" />
            <p className="opacity-70">Xuất toàn bộ phạm vi được phép đọc của dự án đã chọn.</p>
          </div>

          <div className="space-y-1"><label className="font-medium block">Lọc dữ liệu từ thời điểm (tùy chọn)</label><input aria-label="Thời điểm bắt đầu lọc export" type="datetime-local" value={exportForm.fromDate} onChange={e=>setExportForm({...exportForm,fromDate:e.target.value})} className="rg-input w-full px-3 py-2 rounded-lg font-mono" /></div>
          <p className="opacity-70">Nhập cả hai mốc Từ và Đến, hoặc bỏ trống cả hai để lấy toàn bộ thời gian. Giờ theo múi giờ trình duyệt ({Intl.DateTimeFormat().resolvedOptions().timeZone}); gửi UTC đến máy chủ. Khoảng lọc gồm Từ và không gồm Đến.</p>
          {/* Lọc dữ liệu đến thời điểm (tùy chọn) */}
          <div className="space-y-1">
            <label className="font-medium block">Lọc dữ liệu đến thời điểm (tùy chọn)</label>
            <input
              aria-label="Thời điểm kết thúc lọc export"
              type="datetime-local"
              value={exportForm.asOfDate}
              onChange={(e) => setExportForm({ ...exportForm, asOfDate: e.target.value })}
              className="rg-input w-full px-3 py-2 rounded-lg font-mono"
            />
          </div>

          {/* Cấu hình toàn vẹn số */}
          <div className="bg-white/[0.04] p-3 rounded-xl border border-white/10 space-y-2">
            <div className="font-semibold text-[11px] uppercase tracking-wider opacity-85">
              Tùy chọn đóng gói kỹ thuật
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked disabled
                className="rounded accent-orange-500 w-4 h-4 cursor-pointer"
              />
              <span className="opacity-85">Manifest luôn có mã băm snapshot; nội dung tải được đối chiếu riêng</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={exportForm.includeOriginalFiles}
                disabled={exportForm.format==='PDF'}
                onChange={(e) => setExportForm({ ...exportForm, includeOriginalFiles: e.target.checked })}
                className="rounded accent-orange-500 w-4 h-4 cursor-pointer"
              />
              <span className="opacity-85">Kèm tệp gốc có quyền đọc (includeOriginalFiles) — chỉ áp dụng cho ZIP, PDF không kèm tệp gốc</span>
            </label>
          </div>

          <label className="grid gap-1">Định dạng<select aria-label="Định dạng xuất hồ sơ" value={exportForm.format} onChange={e=>setExportForm({...exportForm,format:e.target.value,includeOriginalFiles:e.target.value==='PDF'?false:exportForm.includeOriginalFiles})} className="rg-input"><option value="">Chọn PDF hoặc ZIP</option><option value="PDF">PDF</option><option value="ZIP">ZIP</option></select></label>
          </fieldset>
          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
            <ArcButton onClick={onClose} type="button" variant="secondary" size="sm">
              Hủy bỏ
            </ArcButton>
            <ArcButton
              type="submit"
              size="sm"
              loading={busy}
              disabled={busy||!pending&&!exportForm.format}
            >
              {received?'Đọc lại yêu cầu đã nhận':pending?'Đối chiếu đúng yêu cầu đang chờ':'Bắt đầu xuất hồ sơ'}
            </ArcButton>
          </div>
        </form>
      </div>
    </PageModalSlot>
  )
}
