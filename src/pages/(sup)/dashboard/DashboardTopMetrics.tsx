import React from 'react'
import { BarChart3, AlarmClock, TriangleAlert, Route as RouteIcon, TrendingUp, Bug } from 'lucide-react'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'

export interface DashboardTopMetricsProps {
  /** Số dự án ACTIVE (GET /projects); null khi chưa tải được. */
  totalActiveProjects: number | null
  /** Tổng chiều dài các tuyến hiện hành (mét) từ GET /projects/overviews; null nếu BE chưa đủ dữ liệu. */
  totalLengthMeters: number | null
  lengthIncomplete: boolean
  /** Số dự án có hồ sơ bảo hành hết hạn trong 30 ngày tới (từ warranties[].endDate); null khi chưa tải được. */
  expiringSoon: number | null
  /** Tổng số khiếm khuyết mở (OpenDefectMetric defect.open.v2); null nếu có dự án INCOMPLETE. */
  openDefects: number | null
  isLoading: boolean
}

const Card: React.FC<{
  index: number
  title: string
  icon: React.ReactNode
  tone: string
  value: number | null
  isLoading: boolean
  note: string
  noteIcon: React.ReactNode
}> = ({ index, title, icon, tone, value, isLoading, note, noteIcon }) => (
  <StaggerReveal index={index}>
    <div className="rg-holo-card p-5 h-full flex flex-col justify-between transition-all hover:border-[#f97316]/50">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--rg-text-secondary)]">
          {title}
        </span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${tone}`}>
          {icon}
        </div>
      </div>
      <div className="mt-4">
        <div className="font-display text-3xl font-extrabold text-[var(--rg-text)] tracking-tight">
          {value != null ? (
            <CountUpNumber value={value} />
          ) : (
            <span className="tabular-nums">{isLoading ? '…' : '—'}</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-2 text-xs text-[var(--rg-text-muted)] font-medium leading-relaxed">
          <span className="shrink-0">{noteIcon}</span>
          <span>{note}</span>
        </div>
      </div>
    </div>
  </StaggerReveal>
)

export const DashboardTopMetrics: React.FC<DashboardTopMetricsProps> = ({
  totalActiveProjects,
  totalLengthMeters,
  lengthIncomplete,
  expiringSoon,
  openDefects,
  isLoading,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card
        index={0}
        title="Dự án đang bảo hành"
        icon={<BarChart3 className="w-4 h-4" />}
        tone="text-[var(--accent-ink)] bg-[var(--accent-subtle)] border-[var(--accent-border)]"
        value={totalActiveProjects}
        isLoading={isLoading}
        note={
          totalLengthMeters != null
            ? `Tổng chiều dài tuyến hiện hành: ${(totalLengthMeters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3 })} km${lengthIncomplete ? ' (chưa đủ dự án)' : ''}`
            : 'Chưa có chiều dài tuyến từ máy chủ'
        }
        noteIcon={<RouteIcon className="w-3.5 h-3.5 text-[var(--accent-ink)]" />}
      />
      <Card
        index={1}
        title="Dự án sắp hết hạn (≤30 ngày)"
        icon={<AlarmClock className="w-4 h-4" />}
        tone="text-[var(--text-secondary)] bg-[var(--surface-subtle)] border-[var(--border)]"
        value={expiringSoon}
        isLoading={isLoading}
        note="Theo ngày kết thúc hồ sơ bảo hành do máy chủ trả"
        noteIcon={<TriangleAlert className="w-3.5 h-3.5 text-rose-500" />}
      />
      <Card
        index={2}
        title="Khiếm khuyết đang mở"
        icon={<Bug className="w-4 h-4" />}
        tone="text-[var(--text-secondary)] bg-[var(--surface-subtle)] border-[var(--border)]"
        value={openDefects}
        isLoading={isLoading}
        note="Trạng thái OPEN/VERIFIED (defect.open.v2)"
        noteIcon={<TrendingUp className="w-3.5 h-3.5 text-[var(--accent-ink)]" />}
      />
    </div>
  )
}
