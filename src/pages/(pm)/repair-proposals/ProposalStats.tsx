import React from 'react'
import { Icon } from '../../../components/ui/Icon'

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

interface KpiCardProps {
  title: string
  count: number
  icon: string
  isActive: boolean
  onClick: () => void
  cfg: {
    border: string
    activeBorder: string
    dot: string
    halo: string
    iconBg: string
    iconColor: string
    numColor: string
  }
}

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  count,
  icon,
  isActive,
  onClick,
  cfg
}) => {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      style={{
        border: `1.5px solid ${isActive ? cfg.activeBorder : cfg.border}`,
        background: '#FFFFFF',
        transform: 'none',
        boxShadow: isActive ? `0 0 0 2px ${cfg.halo}` : '0 1px 3px rgba(36,29,25,0.05)',
        transition: 'box-shadow 0.14s ease-out, border-color 0.14s ease-out'
      }}
      className="rounded-[20px] overflow-hidden cursor-pointer text-left flex flex-col justify-between relative"
    >
      {/* 4px top gradient line */}
      <div className="h-1 w-full" style={{ background: cfg.dot }} />

      <div className="p-3 sm:p-4 w-full">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              {/* Dot 10px + Halo 4px */}
              <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: cfg.dot }}
                />
                <span
                  className="absolute inset-0 rounded-full"
                  style={{ backgroundColor: cfg.halo }}
                />
              </div>
              <span className="font-bold text-xs uppercase tracking-wider text-slate-600">
                {title}
              </span>
            </div>

            <div className="pt-1">
              <span
                className="text-3xl font-bold font-sansation tracking-tight"
                style={{ color: cfg.numColor }}
              >
                {count.toString().padStart(2, '0')}
              </span>
            </div>
          </div>

          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
            style={{ backgroundColor: cfg.iconBg, color: cfg.iconColor }}
          >
            <Icon name={icon} size={20} />
          </div>
        </div>

      </div>
    </button>
  )
}

export const ProposalStats: React.FC<ProposalStatsProps> = ({
  stats,
  activeFilterTab,
  onTabChange,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 font-body">
      {/* Stat 1: Draft */}
      <KpiCard
        title="Gói chờ chuẩn bị / giao"
        count={stats.draft}
        icon="edit"
        isActive={activeFilterTab === 'DRAFT'}
        onClick={() => onTabChange(activeFilterTab === 'DRAFT' ? 'ALL' : 'DRAFT')}
        cfg={{
          border: '#E5D8B4',
          activeBorder: '#C9A227',
          dot: '#C9A227',
          halo: 'rgba(201, 162, 39, 0.2)',
          iconBg: '#FFFDF5',
          iconColor: '#C9A227',
          numColor: '#1A1D20'
        }}
      />

      {/* Stat 2: Submitted */}
      <KpiCard
        title="Gói chờ duyệt"
        count={stats.submitted}
        icon="schedule"
        isActive={activeFilterTab === 'SUBMITTED'}
        onClick={() => onTabChange(activeFilterTab === 'SUBMITTED' ? 'ALL' : 'SUBMITTED')}
        cfg={{
          border: '#E3D3AC',
          activeBorder: '#B45309',
          dot: '#B45309',
          halo: 'rgba(180, 83, 9, 0.2)',
          iconBg: '#FFFBEB',
          iconColor: '#B45309',
          numColor: '#B45309'
        }}
      />

      {/* Stat 3: Decided */}
      <KpiCard
        title="Gói có kết quả xử lý"
        count={stats.decided}
        icon="check_circle"
        isActive={activeFilterTab === 'DECIDED'}
        onClick={() => onTabChange(activeFilterTab === 'DECIDED' ? 'ALL' : 'DECIDED')}
        cfg={{
          border: '#A7C4B8',
          activeBorder: '#047857',
          dot: '#047857',
          halo: 'rgba(4, 120, 87, 0.2)',
          iconBg: '#F0FDF7',
          iconColor: '#047857',
          numColor: '#047857'
        }}
      />

      {/* Stat 4: Dispatched */}
      <KpiCard
        title="Gói đã giao việc"
        count={stats.dispatched}
        icon="local_shipping"
        isActive={activeFilterTab === 'DISPATCHED'}
        onClick={() => onTabChange(activeFilterTab === 'DISPATCHED' ? 'ALL' : 'DISPATCHED')}
        cfg={{
          border: '#B8C5D9',
          activeBorder: '#1E40AF',
          dot: '#1E40AF',
          halo: 'rgba(30, 64, 175, 0.2)',
          iconBg: '#F0F9FF',
          iconColor: '#1E40AF',
          numColor: '#1E40AF'
        }}
      />
    </div>
  )
}

export default ProposalStats
