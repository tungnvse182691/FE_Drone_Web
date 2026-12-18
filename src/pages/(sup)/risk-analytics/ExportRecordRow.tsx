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
        <td className="pm-stt text-center text-xs text-[var(--muted)]">{index + 1}</td>
      )}
      <td className="tabular-nums font-semibold text-[var(--brand)]">
        {record.code}
      </td>

      <td>
        <div className="flex flex-col">
          <span className="font-semibold text-xs">
            {record.type}
          </span>
          <span className="tabular-nums text-[11px] opacity-75 mt-0.5">
            Mã DA: {record.project_code} • {record.dossier_no}
          </span>
        </div>
      </td>

      <td className="tabular-nums text-xs">
        {record.scope_display}
      </td>

      <td className="opacity-75 tabular-nums text-[11px]">
        {record.as_of_time}
      </td>

      <td>
        <div className="flex items-center gap-1.5">
          <span className="tabular-nums font-semibold">{record.file_size}</span>
          <span className="opacity-70 text-[11px]">({record.format_display})</span>
        </div>
      </td>

      <td>
        {record.status === 'COMPLETED' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--soft)] text-[var(--good)] border border-[var(--line)]">
            <span className="material-symbols-outlined text-[13px]">check_circle</span>
            <span>Đã hoàn thành</span>
          </span>
        ) : record.status === 'PROCESSING' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--soft)] text-[var(--warn)] border border-[var(--line)]">
            <span className="material-symbols-outlined text-[13px] animate-spin">sync</span>
            <span>Đang xử lý</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--soft)] text-[var(--bad)] border border-[var(--line)]">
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
              className="p-1 rounded text-[var(--muted)] hover:text-[var(--brand)] hover:bg-[var(--soft)] transition cursor-pointer"
              title="Tải xuống tệp lưu trữ"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
            </button>
          )}

          <button
            onClick={() => onSelectDetail(record)}
            type="button"
            className="p-1 rounded text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] transition cursor-pointer"
            title="Xem chi tiết hồ sơ & mã băm SHA-256"
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
          </button>

          {record.status === 'FAILED' && (
            <button
              onClick={() => onRetry(record.id)}
              type="button"
              className="p-1 rounded text-[var(--warn)] hover:text-[var(--warn)] hover:bg-[var(--soft)] transition cursor-pointer"
              title="Đọc lại trạng thái lỗi"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
            </button>
          )}

          <button
            disabled
            onClick={() => onDelete(record.id, record.code)}
            type="button"
            className="p-1 rounded text-[var(--muted)] hover:text-[var(--bad)] hover:bg-[var(--soft)] transition cursor-pointer"
            title="Chưa có lệnh xóa hồ sơ trong contract"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </td>
    </tr>
  )
}
