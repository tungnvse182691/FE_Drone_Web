import React from 'react'
import { CheckCircle2, Download, Eye, FolderArchive } from 'lucide-react'
import { AiProcessingIndicator, BackgroundRefreshPill } from '../../../components/ui/StateBlocks'
import { ProjectConfig, AsyncExportJob, ExportRecord } from './types'

export interface AsyncExportWorkerCardProps {
  currentProject: ProjectConfig
  activeJob: AsyncExportJob | null
  handleCancelActiveJob: () => void
  handleDownloadFile: (fileName: string) => void
  processedRecords: ExportRecord[]
  exportRecords: ExportRecord[]
  setSelectedRecordForDetail: (r: ExportRecord) => void
  setIsPreviewModalOpen: (open: boolean) => void
}

export const AsyncExportWorkerCard: React.FC<AsyncExportWorkerCardProps> = ({
  currentProject,
  activeJob,
  handleCancelActiveJob,
  handleDownloadFile,
  processedRecords,
  exportRecords,
  setSelectedRecordForDetail,
  setIsPreviewModalOpen
}) => {
  const latest=processedRecords.find(r=>r.status==='COMPLETED')
  return (
    <div className="bg-[var(--surface-raised)] rounded-xl border border-[var(--border)] p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <FolderArchive className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-sansation text-base font-bold text-[var(--foreground)]">
                Hàng đợi xuất dữ liệu bất đồng bộ
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-mono text-xs font-medium border border-[var(--border)]">
                {activeJob ? `#${activeJob.id}` : 'Không có tác vụ chạy'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Xử lý kết xuất tệp bằng chứng nén ZIP và báo cáo đối soát kỹ thuật PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {activeJob && activeJob.status === 'PROCESSING' ? (
            <BackgroundRefreshPill label="Đang thực thi nền" />
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-xs font-medium border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Hệ thống sẵn sàng</span>
            </span>
          )}
        </div>
      </div>

      {activeJob && activeJob.status === 'PROCESSING' && (
        <AiProcessingIndicator
          variant="ring"
          title={`Máy chủ đang tạo hồ sơ xuất ${activeJob.name}…`}
          description="BE chỉ trả trạng thái job (QUEUED/RUNNING/SUCCEEDED/FAILED), không có phần trăm, thời gian ước tính hay lệnh hủy. Tải lại danh mục để đọc trạng thái mới."
        />
      )}

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="text-slate-500">Bản sao lưu gần nhất:</span>
          <span className="font-mono font-medium text-slate-800">{latest?`${latest.id} (${latest.format_display})`:'Chưa có export hoàn tất trong danh mục'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!latest}
            onClick={() => {if(latest)handleDownloadFile(latest.id)}}
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] font-medium text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Tải hồ sơ hoàn tất</span>
          </button>

          <button
            onClick={() => {
              const completedRec = processedRecords.find((r) => r.status === 'COMPLETED') || exportRecords[0]
              if (completedRec) {
                setSelectedRecordForDetail(completedRec)
                setIsPreviewModalOpen(true)
              }
            }}
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs hover:bg-slate-100 transition cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Xem trước báo cáo PDF</span>
          </button>
        </div>
      </div>
    </div>
  )
}
