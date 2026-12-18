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
    <div className="bg-[var(--surface)] rounded-xl border border-[var(--line)] p-5 shadow-xs space-y-4">
      <div className="flex justify-between gap-3 flex-row items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--tint)] text-[var(--brand)] border border-[var(--accent)] flex items-center justify-center shrink-0">
            <FolderArchive className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[var(--ink)]">
                Hàng đợi xuất dữ liệu bất đồng bộ
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-[var(--soft)] text-[var(--muted)] tabular-nums text-xs font-medium border border-[var(--line)]">
                {activeJob ? `#${activeJob.id}` : 'Không có tác vụ chạy'}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Xử lý kết xuất tệp bằng chứng nén ZIP và báo cáo đối soát kỹ thuật PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-auto">
          {activeJob && activeJob.status === 'PROCESSING' ? (
            <BackgroundRefreshPill label="Đang thực thi nền" />
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--soft)] text-[var(--good)] text-xs font-medium border border-[var(--line)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--good)] shrink-0" />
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

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)]">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <span className="text-[var(--muted)]">Bản sao lưu gần nhất:</span>
          <span className="tabular-nums font-medium text-[var(--ink)]">{latest?`${latest.id} (${latest.format_display})`:'Chưa có export hoàn tất trong danh mục'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!latest}
            onClick={() => {if(latest)handleDownloadFile(latest.id)}}
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--warn)] text-[var(--surface)] font-medium text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--soft)] border border-[var(--line)] text-[var(--ink)] font-medium text-xs hover:bg-[var(--soft)] transition cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
            <span>Xem trước báo cáo PDF</span>
          </button>
        </div>
      </div>
    </div>
  )
}
