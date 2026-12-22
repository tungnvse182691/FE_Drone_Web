import React from 'react'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { Icon } from '../../../components/ui/Icon'
import { formatCaseDate } from './drawerPresentation'
import type { TriageCase } from './types'

export interface DrawerHeaderProps {
  selectedCase: TriageCase
}

export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  selectedCase,
}) => {
  const isLinkedCase = selectedCase.case_status === 'LINKED'

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)] shadow-2xs shrink-0">
          <Icon name="description" size={20} className="text-[var(--accent-ink)]" />
        </div>
        <div className="min-w-0 break-words">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 id="case-workspace-title" className="text-xl font-bold text-[var(--foreground)]">{isLinkedCase ? 'Lịch sử hồ sơ' : 'Hồ sơ thẩm định'}</h1>
            {selectedCase.code && <div className="inline-flex items-center gap-1">
              <span className="text-xs font-mono font-semibold text-[var(--text-secondary)]" title={selectedCase.id}>{selectedCase.code}</span>
              <CopyButton value={selectedCase.code} label="Sao chép mã hồ sơ" variant="plain" iconOnly />
            </div>}
            {(isLinkedCase || selectedCase.master_case_id) && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/12 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                Đã gộp trùng
              </span>
            )}
            {selectedCase.linked_report_ids && selectedCase.linked_report_ids.length > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/12 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                Hồ sơ gốc ({selectedCase.linked_report_ids.length})
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
            <p>Tạo hồ sơ lúc {formatCaseDate(selectedCase.created_at) ?? 'chưa có thời gian'}</p>
            <CopyButton value={selectedCase.id} label="Sao chép mã hồ sơ đầy đủ" variant="plain" />
          </div>
        </div>
      </div>
    </header>
  )
}
