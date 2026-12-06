import React from 'react'
import { Download } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { CaseItem } from './types'

export interface ExportZipModalProps {
  isOpen: boolean
  onClose: () => void
  currentItem: CaseItem
  setExportFormat: (f: 'PDF_A' | 'ZIP_PACKAGE') => void
  includeDroneRawTiff?: boolean
  setIncludeDroneRawTiff?: (b: boolean) => void
  isExporting: boolean
  onExport: () => void
  caseCode?: string
}

export const ExportZipModal: React.FC<ExportZipModalProps> = ({
  isOpen,
  onClose,
  currentItem,
  setExportFormat,
  includeDroneRawTiff,
  setIncludeDroneRawTiff,
  isExporting,
  onExport,
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={isExporting ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hồ sơ nghiệm thu', onClick: isExporting ? undefined : onClose },
        { label: 'Xuất hồ sơ (ZIP)' },
      ]}
      title="Xuất hồ sơ bằng chứng số (RPT-07)"
      subtitle="Gói ZIP chứa repair-dossier.json và ảnh hiện trường kèm mã băm manifest."
      backLabel="Quay lại hồ sơ"
    >
      <div className="max-w-lg rg-holo-card p-6 space-y-4 text-xs">
        <p className="text-[var(--rg-text-secondary)] leading-relaxed">
          Hệ thống tạo gói hồ sơ sửa chữa của hạng mục từ dữ liệu máy chủ kèm mã băm từng tệp trong manifest.
        </p>

        <div className="space-y-2">
          <label className="rg-label">Chọn định dạng hồ sơ kết xuất</label>

          <button
            type="button"
            onClick={() => setExportFormat('PDF_A')}
            className="w-full text-left p-3.5 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] hover:border-[#f97316]/45 flex items-start gap-2.5 cursor-pointer transition-colors"
          >
            <input
              type="radio"
              name="exportFormat"
              checked={false}
              onChange={() => setExportFormat('PDF_A')}
              className="mt-0.5 accent-[#f97316]"
            />
            <div className="space-y-0.5">
              <span className="font-semibold text-[var(--rg-text)] block">
                Hồ sơ sửa chữa dạng PDF
              </span>
              <span className="text-[var(--rg-text-muted)] text-[11px] block">
                Tệp PDF do máy chủ tạo; không kèm tệp ảnh gốc.
              </span>
            </div>
          </button>

          <div className="p-3.5 rounded-xl border border-[#f97316] bg-[#f97316]/12 flex items-start gap-2.5">
            <input type="radio" name="exportFormat" checked readOnly className="mt-0.5 accent-[#f97316]" />
            <div className="space-y-0.5">
              <span className="font-semibold text-[var(--rg-text)] block">
                Gói hồ sơ sửa chữa (ZIP)
              </span>
              <span className="text-[var(--rg-text-muted)] text-[11px] block">
                Gồm repair-dossier.json và ảnh hiện trường (repair-evidence/).
              </span>
            </div>
          </div>
        </div>

        {setIncludeDroneRawTiff && (
          <label className="flex items-start gap-2.5 cursor-pointer bg-[var(--rg-surface-subtle)] p-3 rounded-xl border border-[var(--rg-border)]">
            <input
              type="checkbox"
              checked={!!includeDroneRawTiff}
              onChange={(e) => setIncludeDroneRawTiff(e.target.checked)}
              className="mt-0.5 accent-[#f97316]"
            />
            <span className="text-[var(--rg-text)] font-medium text-xs leading-relaxed">
              Kèm ảnh hiện trường gốc (includeOriginalFiles); bỏ chọn nếu chỉ cần repair-dossier.json
            </span>
          </label>
        )}

        <div className="bg-[var(--rg-surface-subtle)] p-3 rounded-xl border border-[var(--rg-border)] flex justify-between text-[11px]">
          <span className="text-[var(--rg-text-muted)]">Hạng mục:</span>
          <span className="font-mono font-semibold text-[#f97316]">{currentItem.title}</span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} disabled={isExporting}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            loading={isExporting}
            onClick={onExport}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải xuống (ZIP)</span>
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
export default ExportZipModal
