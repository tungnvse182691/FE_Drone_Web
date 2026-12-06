import React from 'react'
import { CaseItem } from './types'
import { fieldTaskKindLabel } from '../../(pm)/field-tasks/FieldSubmissionBlock'
import { repairStateLabel } from './acceptanceLabels'

export interface StatusBarProps {
  currentItem: CaseItem
}

export const StatusBar: React.FC<StatusBarProps> = ({ currentItem }) => {
  const supplement = currentItem.pending_step === 'SUPPLEMENT'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Phân loại luồng thi công (Track badge) */}
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
          currentItem.track_type === 'APPROVAL_TRACK'
            ? 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]'
            : currentItem.track_type === 'FAST_TRACK'
            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
        }`}
      >
        <span className="material-symbols-outlined text-[14px] text-[var(--text-secondary)]">
          {currentItem.track_type === 'FAST_TRACK' ? 'bolt' : 'route'}
        </span>
        <span>
          {fieldTaskKindLabel(currentItem.task_mode)}
        </span>
      </span>

      {/* Trạng thái nghiệm thu / bước đang chờ */}
      {currentItem.status === 'ACCEPTED' && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
          <span className="material-symbols-outlined text-[15px] leading-none">check_circle</span>
          <span>{currentItem.status_label}</span>
        </span>
      )}
      {currentItem.status === 'PENDING_INSPECTION' && !supplement && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
          <span>{currentItem.status_label}</span>
        </span>
      )}
      {supplement && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25">
          <span className="material-symbols-outlined text-[15px] leading-none">upload_file</span>
          <span>{currentItem.status_label}</span>
        </span>
      )}
      {currentItem.status === 'REWORK_REQUIRED' && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25">
          <span className="material-symbols-outlined text-[15px] leading-none">error</span>
          <span>YÊU CẦU SỬA LẠI</span>
        </span>
      )}
      {currentItem.status === 'CANCELLED' && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]">
          <span className="material-symbols-outlined text-[15px] leading-none">cancel</span>
          <span>{currentItem.status_label}</span>
        </span>
      )}

      {/* Trạng thái gốc của BE (RepairItemState) */}
      {currentItem.be_state && currentItem.be_state !== 'Confirmed' && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)]" title={`RepairItemState: ${currentItem.be_state}`}>
          <span>{repairStateLabel(currentItem.be_state)}</span>
        </span>
      )}

      {/* Số lần thi công và số bản nộp (hai bộ đếm khác nhau, lấy từ BE) */}
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]" title="Số lần thi công (attempt) của hạng mục theo lịch sử BE">
        <span className="material-symbols-outlined text-[14px]">history</span>
        <span>Lần thi công #{currentItem.attempts_count ?? currentItem.attempt_number}</span>
      </span>
      {currentItem.submission_revision != null && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]" title="Bản nộp hiện hành của đội hiện trường">
          <span className="material-symbols-outlined text-[14px]">description</span>
          <span>Bản nộp #{currentItem.submission_revision}</span>
        </span>
      )}
    </div>
  )
}
export default StatusBar
