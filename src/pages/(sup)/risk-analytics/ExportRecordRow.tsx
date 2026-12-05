import React from 'react'
import { ExportRecord } from './types'

export interface ExportRecordRowProps {
  index?: number
  record: ExportRecord
  onDownloadFile: (fileName: string) => void
  onSelectDetail: (record: ExportRecord) => void
  onRetry: (id: string) => void
  onDelete: (id: string, code: string) => void
}

export const ExportRecordRow: React.FC<ExportRecordRowProps> = ({
  index,
  record,
  onDownloadFile,
  onSelectDetail,
  onRetry,
  onDelete
}) => {
  return (
    <tr className="transition-colors">
      {typeof index === 'number' && (
        <td className="text-center font-mono text-xs opacity-70">{index + 1}</td>
      )}
      <td className="font-mono font-semibold text-orange-400">
        {record.code}
      </td>

      <td>
        <div className="flex flex-col">
          <span className="font-semibold text-xs">
            {record.type}
          </span>
          <span className="font-mono text-[11px] opacity-75 mt-0.5">
            Mã DA: {record.project_code} • {record.dossier_no}
          </span>
        </div>
      </td>

      <td className="font-mono text-xs">
        {record.scope_display}
      </td>

      <td className="opacity-75 font-mono text-[11px]">
        {record.as_of_time}
      </td>

      <td>
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold">{record.file_size}</span>
          <span className="opacity-70 text-[11px]">({record.format_display})</span>
        </div>
      </td>

      <td>
        {record.status === 'COMPLETED' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <span className="material-symbols-outlined text-[13px]">check_circle</span>
            <span>Đã hoàn thành</span>
          </span>
        ) : record.status === 'PROCESSING' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <span className="material-symbols-outlined text-[13px] animate-spin">sync</span>
            <span>Đang xử lý</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30">
            <span className="material-symbols-outlined text-[13px]">error</span>
            <span>Thất bại</span>
          </span>
        )}
      </td>

      <td className="py-3 px-4 text-right">
        <div className="flex items-center justify-end gap-1">
          {record.status === 'COMPLETED' && (
            <button
              onClick={() => onDownloadFile(record.id)}
              type="button"
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--hover-bg)] transition cursor-pointer"
              title="Tải xuống tệp lưu trữ"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
            </button>
          )}

          <button
            onClick={() => onSelectDetail(record)}
            type="button"
            className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
            title="Xem chi tiết hồ sơ & mã băm SHA-256"
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
          </button>

          {record.status === 'FAILED' && (
            <button
              onClick={() => onRetry(record.id)}
              type="button"
              className="p-1 rounded text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition cursor-pointer"
              title="Đọc lại trạng thái lỗi"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
            </button>
          )}

          <button
            disabled
            onClick={() => onDelete(record.id, record.code)}
            type="button"
            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            title="Chưa có lệnh xóa hồ sơ trong contract"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </td>
    </tr>
  )
}
