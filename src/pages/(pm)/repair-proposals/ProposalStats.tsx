import React from 'react'
import { CheckCircle2, Clock3, FileEdit, Truck } from 'lucide-react'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'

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
  index: number
  title: string
  count: number
  badgeLabel: string
  icon: React.ReactNode
  isActive: boolean
  onClick: () => void
  accent: string
  badgeClass: string
}

const StatCard: React.FC<StatCardProps> = ({
  index,
  title,
  count,
  badgeLabel,
  icon,
  isActive,
  onClick,
  accent,
  badgeClass,
}) => (
  <StaggerReveal index={index}>
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      className={`rg-holo-card p-5 cursor-pointer flex flex-col justify-between gap-3 h-full transition-all text-left ${
        isActive ? 'border-[#f97316] ring-2 ring-[#f97316]/30' : 'hover:border-[#f97316]/50'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rg-text-muted)] block truncate">
            {title}
          </span>
          <div className={`font-display text-3xl font-extrabold tracking-tight ${accent}`}>
            <CountUpNumber value={count} />
          </div>
        </div>
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${badgeClass}`}>
          {icon}
        </div>
      </div>

      <div className="pt-2.5 border-t border-[var(--rg-border)] flex justify-end">
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeClass}`}>
          {badgeLabel}
        </span>
      </div>
    </div>
  </StaggerReveal>
)

export const ProposalStats: React.FC<ProposalStatsProps> = ({
  stats,
  activeFilterTab,
  onTabChange,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <StatCard
        index={0}
        title="Gói chờ chuẩn bị / giao"
        count={stats.draft}
        badgeLabel="Chờ chuẩn bị"
        icon={<FileEdit className="w-4 h-4" />}
        isActive={activeFilterTab === 'DRAFT'}
        onClick={() => onTabChange(activeFilterTab === 'DRAFT' ? 'ALL' : 'DRAFT')}
        accent="text-[var(--rg-text)]"
        badgeClass="bg-[#f97316]/12 text-[#f97316] border-[#f97316]/30"
      />
      <StatCard
        index={1}
        title="Gói chờ duyệt"
        count={stats.submitted}
        badgeLabel="Đã gửi"
        icon={<Clock3 className="w-4 h-4" />}
        isActive={activeFilterTab === 'SUBMITTED'}
        onClick={() => onTabChange(activeFilterTab === 'SUBMITTED' ? 'ALL' : 'SUBMITTED')}
        accent="text-amber-500"
        badgeClass="bg-amber-500/12 text-amber-500 border-amber-500/30"
      />
      <StatCard
        index={2}
        title="Gói có kết quả xử lý"
        count={stats.decided}
        badgeLabel="Theo hạng mục"
        icon={<CheckCircle2 className="w-4 h-4" />}
        isActive={activeFilterTab === 'DECIDED'}
        onClick={() => onTabChange(activeFilterTab === 'DECIDED' ? 'ALL' : 'DECIDED')}
        accent="text-emerald-500"
        badgeClass="bg-emerald-500/12 text-emerald-500 border-emerald-500/30"
      />
      <StatCard
        index={3}
        title="Gói đã giao việc"
        count={stats.dispatched}
        badgeLabel="Đã giao việc"
        icon={<Truck className="w-4 h-4" />}
        isActive={activeFilterTab === 'DISPATCHED'}
        onClick={() => onTabChange(activeFilterTab === 'DISPATCHED' ? 'ALL' : 'DISPATCHED')}
        accent="text-sky-500"
        badgeClass="bg-sky-500/12 text-sky-500 border-sky-500/30"
      />
    </div>
  )
}

export default ProposalStats
