import React from 'react'
import { Download, FileText } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import type { ProposalWorkPackage } from './types'

export interface ProposalPDFPreviewModalProps {
  isPDFPreviewModalOpen: boolean
  setIsPDFPreviewModalOpen: (open: boolean) => void
  packages: ProposalWorkPackage[]
  showToast: (msg: string) => void
}

export const ProposalPDFPreviewModal: React.FC<ProposalPDFPreviewModalProps> = ({
  isPDFPreviewModalOpen,
  setIsPDFPreviewModalOpen,
  packages,
  showToast,
}) => {
  return (
    <PageModalSlot
      isOpen={isPDFPreviewModalOpen}
      onClose={() => setIsPDFPreviewModalOpen(false)}
      breadcrumbs={[
        { label: 'Gói đề xuất', onClick: () => setIsPDFPreviewModalOpen(false) },
        { label: 'Xem trước kế hoạch PDF' },
      ]}
      title="Kế hoạch sửa chữa kỹ thuật (PDF)"
      subtitle="Tổng hợp hồ sơ kỹ thuật và tiêu chuẩn nghiệm thu TCVN 8819:2011."
      backLabel="Quay lại"
    >
      <div className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--rg-text)]">
          <FileText className="w-4 h-4 text-[#f97316]" />
          <span>CÔNG TY CỔ PHẦN ĐẦU TƯ XÂY DỰNG HOÀNG HẢI</span>
        </div>

        <div className="p-4 bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] rounded-xl space-y-2">
          <div className="text-[var(--rg-text-secondary)]">
            Ban Điều Hành Dự Án Bảo Trì Quốc Lộ 1A (PK-04)
          </div>
          <div className="font-mono text-[11px] text-[#f97316]">
            Mã văn bản: KH-2026/QL1A-PK04-O&amp;M
          </div>
          <div className="pt-2 border-t border-[var(--rg-border)] text-[var(--rg-text)]">
            Tập hợp <strong>{packages.length} gói đề xuất kỹ thuật</strong> với tổng số{' '}
            <strong className="font-mono text-[#f97316]">
              {packages.reduce((sum, p) => sum + p.defect_count, 0)} hạng mục khiếm khuyết
            </strong>{' '}
            được lập phương án thi công trên toàn tuyến.
          </div>
          <div className="text-[11px] text-[var(--rg-text-muted)] space-y-0.5">
            <div>· Trạng thái hồ sơ: Đã đồng bộ với máy chủ O&amp;M Hoàng Hải</div>
            <div>· Tiêu chuẩn nghiệm thu: TCVN 8819:2011 &amp; QCVN 41:2019/BGTVT</div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--rg-border)]">
          <ArcButton
            variant="secondary"
            size="sm"
            onClick={() => setIsPDFPreviewModalOpen(false)}
          >
            Đóng
          </ArcButton>
          <ArcButton
            variant="primary"
            size="sm"
            onClick={() => {
              setIsPDFPreviewModalOpen(false)
              showToast('Đang tạo và tải xuống file PDF: Ke_hoach_ky_thuat_QL1A_PK04.pdf')
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải xuống file PDF</span>
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
