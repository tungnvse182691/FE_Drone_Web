import React from 'react'
import { CheckCircle2, Clock3, FileEdit, Truck } from 'lucide-react'
import { CountUpNumber } from '../../../components/ui/StateBlocks'

export interface ProposalStatsProps {
  stats: {
    draft: number
    submitted: number
    decided: number
    dispatched: number
  }
  activeFilterTab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT'
  onTabChange: (tab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT') => void
}

interface StatCardProps {
  title: string
  count: number
  icon: React.ReactNode
  isActive: boolean
  onClick: () => void
}

const StatCard: React.FC<StatCardProps> = ({
  title,
  count,
  icon,
  isActive,
  onClick,
}) => (
  <button
    type="button"
    aria-pressed={isActive}
    onClick={onClick}
    className="flex items-center gap-2 px-3 py-4 text-left text-sm font-medium hover:bg-[var(--soft)] aria-pressed:bg-[var(--tint)] aria-pressed:text-[var(--brand)]"
  >
    <span className="shrink-0 text-[var(--brand)]">{icon}</span>
    <span>{title}</span>
    <strong className="ml-auto text-[26px] font-semibold leading-tight tabular-nums">
      <CountUpNumber value={count} />
    </strong>
  </button>
)

export const ProposalStats: React.FC<ProposalStatsProps> = ({
  stats,
  activeFilterTab,
  onTabChange,
}) => {
  return (
    <div className="office-metrics panel grid grid-cols-4 divide-x divide-[var(--line)] overflow-hidden">
      <StatCard
        title="Gói chờ chuẩn bị / giao"
        count={stats.draft}
        icon={<FileEdit className="w-4 h-4" />}
        isActive={activeFilterTab === 'DRAFT'}
        onClick={() => onTabChange(activeFilterTab === 'DRAFT' ? 'ALL' : 'DRAFT')}
      />
      <StatCard
        title="Gói chờ duyệt"
        count={stats.submitted}
        icon={<Clock3 className="w-4 h-4" />}
        isActive={activeFilterTab === 'SUBMITTED'}
        onClick={() => onTabChange(activeFilterTab === 'SUBMITTED' ? 'ALL' : 'SUBMITTED')}
      />
      <StatCard
        title="Gói có kết quả xử lý"
        count={stats.decided}
        icon={<CheckCircle2 className="w-4 h-4" />}
        isActive={activeFilterTab === 'DECIDED'}
        onClick={() => onTabChange(activeFilterTab === 'DECIDED' ? 'ALL' : 'DECIDED')}
      />
      <StatCard
        title="Gói đã giao việc"
        count={stats.dispatched}
        icon={<Truck className="w-4 h-4" />}
        isActive={activeFilterTab === 'DISPATCHED'}
        onClick={() => onTabChange(activeFilterTab === 'DISPATCHED' ? 'ALL' : 'DISPATCHED')}
      />
    </div>
  )
}

export default ProposalStats
