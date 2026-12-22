import { drawerName } from "./drawerPresentation"
import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'

export interface DrawerClusterDeduplicationProps {
  selectedCase: TriageCase
  onToggleClusterItem: (code: string) => void
  onOpenMergeModal: (c: TriageCase) => void
  isSupervisor?: boolean
}

export const DrawerClusterDeduplication: React.FC<DrawerClusterDeduplicationProps> = ({
  selectedCase,
  onToggleClusterItem,
  onOpenMergeModal,
  isSupervisor = false,
}) => {
  if (!selectedCase.cluster_duplicates || selectedCase.cluster_duplicates.length === 0) {
    return null
  }

  if (selectedCase.cluster_duplicates.every((d) => d.is_merged)) {
    return null
  }

  return (
    <div className="bg-amber-500/10 rounded-xl border border-amber-500/30 p-3.5 shadow-2xs space-y-2">
      <div className="flex items-center justify-between text-[var(--foreground)]">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Icon name="warning" size={16} className="text-[var(--warning)] shrink-0" />
          <span>
            Phát hiện {selectedCase.cluster_duplicates.length} phản ánh lân cận
          </span>
        </div>
        {!isSupervisor ? (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[var(--accent)] text-white">
            Gợi ý đối chiếu
          </span>
        ) : (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)]">
            Chế độ xem
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {selectedCase.cluster_duplicates.map((dup, index) => (
          <div
            key={dup.code}
            className={`flex items-start gap-2.5 p-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] ${
              !isSupervisor ? 'cursor-pointer hover:bg-[var(--hover-bg)]' : ''
            } transition-colors`}
            onClick={!isSupervisor ? () => onToggleClusterItem(dup.code) : undefined}
          >
            {!isSupervisor ? (
              <input
                type="checkbox"
                checked={dup.selected}
                onChange={() => onToggleClusterItem(dup.code)}
                className="mt-1 w-3.5 h-3.5 rounded accent-[var(--accent)] cursor-pointer"
              />
            ) : (
              <Icon name="location_on" size={16} className="mt-0.5 text-[var(--text-muted)] shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--foreground)]">Phản ánh {index + 1}</span>
                <span className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full font-semibold">
                  Cách: {dup.distance_m}m
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                {dup.source} • {drawerName(dup.reporter)}
              </p>
            </div>
          </div>
        ))}
      </div>

      {!isSupervisor ? (
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => onOpenMergeModal(selectedCase)}
            className="text-xs font-bold text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Icon name="call_merge" size={14} />
            <span>Xem gợi ý liên kết phản ánh lân cận</span>
          </button>
          <span className="text-[10px] text-[var(--text-secondary)] bg-[var(--surface-raised)] px-2 py-0.5 rounded-full border border-[var(--border)]">
            Đã chọn: {selectedCase.cluster_duplicates.filter((d) => d.selected).length}/{selectedCase.cluster_duplicates.length}
          </span>
        </div>
      ) : (
        <div className="pt-1 text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
          <Icon name="info" size={14} className="text-[var(--text-muted)] shrink-0" />
          <span>Thẩm quyền liên kết/tách phản ánh trùng do Chỉ huy trưởng (PM) phụ trách thẩm định.</span>
        </div>
      )}
    </div>
  )
}
