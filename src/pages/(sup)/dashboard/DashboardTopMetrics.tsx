import React from 'react'
import { BarChart3, AlarmClock, TriangleAlert, Route as RouteIcon, TrendingUp, Bug } from 'lucide-react'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'
import { truncateKmDisplay } from '../../../utils/projectDistanceDisplay'

export interface DashboardTopMetricsProps {
  /** Số dự án ACTIVE (GET /projects); null khi chưa tải được. */
  totalActiveProjects: number | null
  /** Tổng chiều dài các tuyến hiện hành (mét) từ GET /projects/overviews; null nếu BE chưa đủ dữ liệu. */
  totalLengthMeters: number | null
  lengthIncomplete: boolean
  /** Số dự án có hồ sơ bảo hành hết hạn trong 30 ngày tới (từ warranties[].endDate); null khi chưa tải được. */
  expiringSoon: number | null
  /** Tổng số khiếm khuyết mở; null nếu có dự án chưa đủ dữ liệu. */
  openDefects: number | null
  isLoading: boolean
  onNavigateProjects?: () => void
  onNavigateProposals?: () => void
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
  onClick?: () => void
}> = ({ index, title, icon, tone, value, isLoading, note, noteIcon, onClick }) => (
  <StaggerReveal index={index}>
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      className={`rg-holo-card p-5 h-full flex flex-col justify-between transition-all hover:border-[#f97316]/50 ${onClick ? 'cursor-pointer' : ''}`}
    >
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
  onNavigateProjects,
  onNavigateProposals,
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
            ? `Tổng chiều dài tuyến hiện hành: ${truncateKmDisplay(totalLengthMeters / 1000)} km${lengthIncomplete ? ' (chưa đủ dự án)' : ''}`
            : 'Chưa có dữ liệu chiều dài tuyến'
        }
        noteIcon={<RouteIcon className="w-3.5 h-3.5 text-[var(--accent-ink)]" />}
        onClick={onNavigateProjects}
      />
      <Card
        index={1}
        title="Dự án sắp hết hạn (≤30 ngày)"
        icon={<AlarmClock className="w-4 h-4" />}
        tone="text-[var(--text-secondary)] bg-[var(--surface-subtle)] border-[var(--border)]"
        value={expiringSoon}
        isLoading={isLoading}
        note="Theo ngày kết thúc hiệu lực bảo hành"
        noteIcon={<TriangleAlert className="w-3.5 h-3.5 text-rose-500" />}
        onClick={onNavigateProjects}
      />
      <Card
        index={2}
        title="Khiếm khuyết đang mở"
        icon={<Bug className="w-4 h-4" />}
        tone="text-[var(--text-secondary)] bg-[var(--surface-subtle)] border-[var(--border)]"
        value={openDefects}
        isLoading={isLoading}
        note="Khiếm khuyết đang chờ xử lý trên các dự án"
        noteIcon={<TrendingUp className="w-3.5 h-3.5 text-[var(--accent-ink)]" />}
        onClick={onNavigateProposals}
      />
    </div>
  )
}
