import React from 'react'

export interface MissionQualitySectionProps {
  reviewedCount?: number
  totalCount?: number
  approvedCount?: number
  rejectedCount?: number
  pendingCount?: number
  reviewProgressPercent?: number
  statisticsComplete?: boolean
  baseline?: string
}

export const MissionQualitySection: React.FC<MissionQualitySectionProps> = ({
  reviewedCount = 0,
  totalCount,
  approvedCount = 0,
  rejectedCount = 0,
  pendingCount = 0,
  reviewProgressPercent,
  statisticsComplete = true,
  baseline,
}) => (
  <div className="w-full min-w-0 space-y-1.5 text-xs sm:max-w-80">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span className="font-semibold text-[var(--foreground)]">Đã rà soát</span>
      <span className="tabular-nums font-mono font-bold text-[var(--foreground)]">
        {reviewedCount}{Number.isFinite(totalCount) ? ` / ${totalCount}` : ''}
      </span>
    </div>
    {statisticsComplete && Number.isFinite(reviewProgressPercent) ? (
      <progress
        aria-label="Tiến độ thẩm định"
        value={reviewProgressPercent}
        max={100}
        className="block h-1.5 w-full accent-[var(--accent)]"
      />
    ) : !statisticsComplete && (
      <p role="status" className="text-[var(--warning)] font-medium">Thống kê chưa đầy đủ</p>
    )}
    <details className="text-[var(--text-secondary)]">
      <summary className="cursor-pointer hover:text-[var(--foreground)] transition-colors">Chi tiết tiến độ</summary>
      <p className="mt-1">Hợp lệ {approvedCount} · Báo sai {rejectedCount} · Chờ duyệt {pendingCount}</p>
      {baseline && <p className="mt-0.5 font-mono text-[var(--accent-ink)]">Mốc tham chiếu · {baseline}</p>}
    </details>
  </div>
)
