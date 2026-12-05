import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgInput, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'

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
          <RgSelect
            label="Loại hồ sơ kỹ thuật cần xuất"
            value={exportForm.reportType}
            onValueChange={(value) => setExportForm({ ...exportForm, reportType: value })}
            options={[{ value: 'DOSSIER', label: 'Hồ sơ kỹ thuật tổng hợp' }]}
          />

          {/* Phạm vi dự án */}
          <RgInput
            label="Dự án & Phân đoạn bảo hành"
            aria-label="Dự án xuất hồ sơ"
            readOnly
            value={exportForm.scope}
            description="Xuất toàn bộ phạm vi được phép đọc của dự án đã chọn."
          />

          <div className="space-y-1"><label className="font-medium block">Lọc dữ liệu từ thời điểm (tùy chọn)</label><input aria-label="Thời điểm bắt đầu lọc export" type="datetime-local" value={exportForm.fromDate} onChange={e=>setExportForm({...exportForm,fromDate:e.target.value})} className="rg-input w-full px-3 py-2 rounded-lg font-mono" /></div>
          <p className="text-[var(--text-muted)]">Nhập cả hai mốc Từ và Đến, hoặc bỏ trống cả hai để lấy toàn bộ thời gian. Giờ theo múi giờ trình duyệt ({Intl.DateTimeFormat().resolvedOptions().timeZone}); gửi UTC đến máy chủ. Khoảng lọc gồm Từ và không gồm Đến.</p>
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
          <div className="bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)] space-y-2">
            <div className="font-semibold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              Tùy chọn đóng gói kỹ thuật
            </div>

            <RgCheckbox
              checked
              disabled
              label="Manifest luôn có mã băm snapshot; nội dung tải được đối chiếu riêng"
            />

            <RgCheckbox
              checked={exportForm.includeOriginalFiles}
              disabled={exportForm.format==='PDF'}
              onCheckedChange={(checked) => setExportForm({ ...exportForm, includeOriginalFiles: !!checked })}
              label="Kèm tệp gốc có quyền đọc (includeOriginalFiles) — chỉ áp dụng cho ZIP, PDF không kèm tệp gốc"
            />
          </div>

          <RgSelect
            label="Định dạng"
            aria-label="Định dạng xuất hồ sơ"
            placeholder="Chọn PDF hoặc ZIP"
            value={exportForm.format}
            onValueChange={val=>setExportForm({...exportForm,format:val,includeOriginalFiles:val==='PDF'?false:exportForm.includeOriginalFiles})}
            options={[
              { value: '', label: 'Chọn PDF hoặc ZIP' },
              { value: 'PDF', label: 'PDF' },
              { value: 'ZIP', label: 'ZIP' },
            ]}
          />
          </fieldset>
          <StickyFormFooter>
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
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
