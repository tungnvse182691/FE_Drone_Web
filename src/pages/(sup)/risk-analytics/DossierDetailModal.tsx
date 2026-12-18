import { businessLabel } from '../../../lib/businessLabel'
import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { ExportRecord } from './types'

export interface DossierDetailModalProps {
  error?:string
  isOpen: boolean
  onClose: () => void
  record: ExportRecord | null
  onDownloadFile: (fileName: string) => void
}

export const DossierDetailModal: React.FC<DossierDetailModalProps> = ({
  error,
  isOpen,
  onClose,
  record,
  onDownloadFile
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen && !!record}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Báo cáo KPI' },
        { label: record?.code || 'Chi tiết hồ sơ kết xuất' }
      ]}
      title={record ? `Chi tiết hồ sơ kết xuất: ${record.code}` : 'Chi tiết hồ sơ kết xuất'}
      subtitle={record ? `${record.type} · Mã DA: ${record.project_code}` : undefined}
      backLabel="Quay lại báo cáo KPI"
    >
      {record && (
      <div className="panel p-6 space-y-4">
        <div className="space-y-3 text-xs">
          {error&&<p role="alert" className="text-[var(--bad)]">{error}</p>}
          {!record.manifest&&!error&&<p role="status">Đang đọc chi tiết và manifest…</p>}
          <p className="opacity-85">Trạng thái máy chủ: {record.server?.status||'Chưa đọc'} · Phiên bản {record.server?.version||'—'}</p>
          <p className="opacity-85">Tính đầy đủ: {record.server?.completeness||'Chưa có'} · {record.server?.missingSections?.join(', ')}</p>
          <div className="grid gap-3 bg-[var(--soft)] p-4 rounded-xl border border-[var(--line)] grid-cols-2">
            <div>
              <span className="opacity-65 block text-[11px]">Loại tài liệu:</span>
              <span className="font-medium">{record.type}</span>
            </div>
            <div>
              <span className="opacity-65 block text-[11px]">Mã dự án:</span>
              <span className="font-semibold tabular-nums">{record.project_code}</span>
            </div>
            <div>
              <span className="opacity-65 block text-[11px]">Phạm vi dự án:</span>
              <span className="tabular-nums font-medium">{record.scope_display}</span>
            </div>
            <div>
              <span className="opacity-65 block text-[11px]">Thời gian tạo yêu cầu:</span>
              <span className="tabular-nums font-medium">{record.as_of_time}</span>
            </div>
          </div>

          {/* Hash Verification */}
          <div className="bg-[var(--soft)] p-3.5 rounded-xl border border-[var(--line)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--good)] text-[11px] uppercase tracking-wide">
                <span className="material-symbols-outlined text-[15px]">verified_user</span>
                <span>Hash snapshot từ manifest</span>
              </div>
              {record.manifest?.snapshotHash && <CopyButton value={record.manifest.snapshotHash} label="Sao chép SHA-256" />}
            </div>
            <div className="tabular-nums text-[11px] break-all bg-[var(--soft)] p-2.5 rounded-lg border border-[var(--line)]">
              {record.manifest?.snapshotHash||'Chưa có hash từ manifest'}
            </div>
            <p className="text-[11px] text-[var(--good)] font-medium">
              {record.manifest?`${record.manifest.files.length} tệp trong manifest; ${record.manifest.files.filter(f=>f.included).length} tệp được đưa vào gói.`:'Chưa đọc danh sách tệp; chưa xác minh nội dung tải.'}
            </p>
          </div>

          {record.manifest&&<details><summary className="cursor-pointer font-semibold">Manifest: tệp, nguồn và phần dữ liệu</summary><p>Snapshot {businessLabel(record.manifest.snapshotId, record.manifest, 'snapshotId')} · {record.manifest.snapshotAt}</p><p>Định dạng {record.manifest.format} · {record.manifest.filters.includeOriginalFiles?'Có tệp gốc':'Không kèm tệp gốc'}</p><ul>{record.manifest.files.map(f=><li key={f.fileId} className="border-t border-[var(--line)] py-2 break-all">{businessLabel(f.fileId, f, 'fileId')} · {f.mediaType} · {f.sizeBytes} byte · {f.included?'Đưa vào gói':f.reasonCode||'Không đưa vào gói'}<small className="block opacity-75">SHA-256 {f.sha256}</small></li>)}</ul><ul>{record.manifest.sections.map((part,i)=><li key={i} className="border-t border-[var(--line)] py-1">{String(part.name||'Phần dữ liệu')} · {String(part.availability||'Chưa có trạng thái')}{Array.isArray(part.reasonCodes)&&part.reasonCodes.length?` · ${part.reasonCodes.join('; ')}`:''}</li>)}</ul><details><summary>Tham chiếu nguồn ({record.manifest.sourceRevisions.length})</summary>{record.manifest.sourceRevisions.map((r,i)=><p key={i} className="break-all">{String(r.kind)} · {String(r.id)} · Phiên bản {String(r.version)}</p>)}</details></details>}
          {/* Metadata Items */}
          <div className="border border-[var(--line)] bg-[var(--soft)] rounded-xl p-3 space-y-2">
            <div className="flex justify-between opacity-85">
              <span>Dung lượng lưu trữ:</span>
              <span className="tabular-nums font-semibold">{record.file_size}</span>
            </div>
            <div className="flex justify-between opacity-85">
              <span>Định dạng gói:</span>
              <span className="font-medium">{record.format_display}</span>
            </div>
            <div className="flex justify-between opacity-85">
              <span>Kiểm tra mã băm tệp:</span>
              <span className="font-medium text-[var(--good)] tabular-nums">Đối chiếu khi tải nội dung</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <ArcButton onClick={onClose} type="button" variant="secondary" size="sm">
            Đóng
          </ArcButton>
          <ArcButton
            onClick={() => {
              onDownloadFile(record.id)
              onClose()
            }}
            type="button"
            size="sm"
            disabled={!record.manifest||record.server?.status!=='SUCCEEDED'}
            className="gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px]">download</span>
            <span>Tải nội dung hồ sơ</span>
          </ArcButton>
        </div>
      </div>
      )}
    </PageModalSlot>
  )
}
