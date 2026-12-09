import React from 'react'
import { BarChart3, AlarmClock, CheckSquare, ClipboardCheck } from 'lucide-react'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'

export interface DashboardTopMetricsProps {
  /** Số hạng mục Normal đang chờ Giám sát phê duyệt (AwaitingApproval); null khi lỗi/đang tải. */
  pendingNormalApprovals: number | null
  /** Số hồ sơ Normal đang chờ Giám sát xác nhận nghiệm thu (Reviewed); null khi lỗi/đang tải. */
  pendingNormalAcceptances: number | null
  /** Số dự án ACTIVE (GET /projects); null khi chưa tải được. */
  totalActiveProjects: number | null
  /** Số công việc quá hạn thuộc trách nhiệm SUP (SupervisorInitialApproval / SupervisorFinalConfirmation); null khi lỗi/đang tải. */
  overdueSupClocks: number | null
  isLoading: boolean
  workQueueLoading?: boolean
  onNavigateProposals?: () => void
  onNavigateAcceptance?: () => void
  onNavigateProjects?: () => void
  onScrollToActionQueue?: () => void
}

const Card: React.FC<{
  index: number
  title: string
  icon: React.ReactNode
  tone: string
  value: number | null
  isLoading: boolean
  note: string
  onClick?: () => void
}> = ({ index, title, icon, tone, value, isLoading, note, onClick }) => (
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
        <p className="mt-2 text-xs text-[var(--rg-text-muted)] font-medium leading-relaxed">
          {note}
        </p>
      </div>
    </div>
  </StaggerReveal>
)

export const DashboardTopMetrics: React.FC<DashboardTopMetricsProps> = ({
  pendingNormalApprovals,
  pendingNormalAcceptances,
  totalActiveProjects,
  overdueSupClocks,
  isLoading,
  workQueueLoading = false,
  onNavigateProposals,
  onNavigateAcceptance,
  onNavigateProjects,
  onScrollToActionQueue,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card
        index={0}
        title="Hạng mục sửa chữa chờ phê duyệt"
        icon={<CheckSquare className="w-4 h-4" />}
        tone="text-[var(--accent-ink)] bg-[var(--accent-subtle)] border-[var(--accent-border)]"
        value={pendingNormalApprovals}
        isLoading={isLoading || workQueueLoading}
        note="Đề xuất sửa chữa thông thường chờ Giám sát phê duyệt"
        onClick={onNavigateProposals}
      />
      <Card
        index={1}
        title="Hồ sơ chờ nghiệm thu"
        icon={<ClipboardCheck className="w-4 h-4" />}
        tone="text-[var(--accent-ink)] bg-[var(--accent-subtle)] border-[var(--accent-border)]"
        value={pendingNormalAcceptances}
        isLoading={isLoading || workQueueLoading}
        note="Hồ sơ đã được PM chấp nhận, chờ Giám sát xác nhận cuối"
        onClick={onNavigateAcceptance}
      />
      <Card
        index={2}
        title="Dự án đang bảo hành"
        icon={<BarChart3 className="w-4 h-4" />}
        tone="text-[var(--text-secondary)] bg-[var(--surface-subtle)] border-[var(--border)]"
        value={totalActiveProjects}
        isLoading={isLoading}
        note="Dự án đang trong hiệu lực theo dõi bảo hành"
        onClick={onNavigateProjects}
      />
      <Card
        index={3}
        title="Công việc quá hạn của Giám sát"
        icon={<AlarmClock className="w-4 h-4" />}
        tone="text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25"
        value={overdueSupClocks}
        isLoading={isLoading || workQueueLoading}
        note="Nghĩa vụ phê duyệt hoặc nghiệm thu cuối đã quá hạn"
        onClick={onScrollToActionQueue}
      />
    </div>
  )
}
