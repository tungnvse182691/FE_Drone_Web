import React from 'react'
import { AlertTriangle, Archive, CheckCircle2, Clock3, Route as RouteIcon } from 'lucide-react'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'
import { ProjectKpiStats } from './types'

interface ProjectListKpisProps {
  kpiStats: ProjectKpiStats
  showClosureCounts: boolean
  showPendingAlignmentCount?: boolean
}

interface KpiCardProps {
  index: number
  label: string
  icon: React.ReactNode
  iconBox: string
  valueClass: string
  value: React.ReactNode
  numericValue?: number
  unit?: string
  note?: string
}

const KpiCard: React.FC<KpiCardProps> = ({
  index,
  label,
  icon,
  iconBox,
  valueClass,
  value,
  numericValue,
  unit,
  note,
}) => (
  <StaggerReveal index={index}>
    <div className="rg-holo-card p-4 h-full flex items-start gap-3.5 min-h-[92px] overflow-hidden">
      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBox}`}>
        {icon}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rg-text-muted)] leading-tight">
          {label}
        </span>
        <span
          className={`mt-1 flex items-baseline gap-1.5 font-extrabold font-display ${
            typeof numericValue === 'number'
              ? 'whitespace-nowrap text-xl'
              : 'text-sm sm:text-[15px] leading-snug break-words'
          } ${valueClass}`}
        >
          {typeof numericValue === 'number' ? <CountUpNumber value={numericValue} /> : value}
          {unit && <span className="text-xs font-medium text-[var(--rg-text-muted)] shrink-0">{unit}</span>}
        </span>
        {note && (
          <span className="mt-1 text-[11px] leading-snug text-[var(--rg-text-muted)]">{note}</span>
        )}
      </div>
    </div>
  </StaggerReveal>
)

export const ProjectListKpis: React.FC<ProjectListKpisProps> = ({
  kpiStats,
  showClosureCounts,
  showPendingAlignmentCount = false,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
      <KpiCard
        index={0}
        label="Tổng chiều dài"
        icon={<RouteIcon className="w-4 h-4" />}
        iconBox="bg-[#f97316]/12 border-[#f97316]/30 text-[#f97316]"
        valueClass="text-[var(--rg-text)] font-mono"
        value={kpiStats.totalLength}
        note={kpiStats.missingLength ? `${kpiStats.missingLength} dự án chưa có số liệu` : undefined}
      />
      <KpiCard
        index={1}
        label="Đang hoạt động"
        icon={<CheckCircle2 className="w-4 h-4" />}
        iconBox="bg-emerald-500/12 border-emerald-500/30 text-emerald-500"
        valueClass="text-[var(--rg-text)]"
        value={showClosureCounts ? kpiStats.activeCount : '—'}
        numericValue={showClosureCounts ? kpiStats.activeCount : undefined}
        unit={showClosureCounts ? 'dự án' : undefined}
      />
      <KpiCard
        index={2}
        label="Sắp hết hạn bảo hành"
        icon={<AlertTriangle className="w-4 h-4" />}
        iconBox="bg-rose-500/12 border-rose-500/30 text-rose-500"
        valueClass="text-rose-500"
        value={kpiStats.nearExpiryCount}
        numericValue={kpiStats.nearExpiryCount}
        unit="dự án"
        note={kpiStats.missingWarranty ? `${kpiStats.missingWarranty} dự án thiếu dữ liệu` : undefined}
      />
      <KpiCard
        index={3}
        label="Chờ duyệt tuyến"
        icon={<Clock3 className="w-4 h-4" />}
        iconBox="bg-amber-500/12 border-amber-500/30 text-amber-500"
        valueClass="text-amber-500"
        value={showPendingAlignmentCount ? kpiStats.pendingAlignmentCount : '—'}
        numericValue={showPendingAlignmentCount ? kpiStats.pendingAlignmentCount : undefined}
        unit={showPendingAlignmentCount ? 'dự án' : undefined}
        note={
          showPendingAlignmentCount
            ? kpiStats.missingSubmission
              ? `${kpiStats.missingSubmission} dự án chưa đọc hồ sơ`
              : undefined
            : 'Mở tab Chờ duyệt tuyến để đối chiếu'
        }
      />
      <KpiCard
        index={4}
        label="Đã đóng vận hành"
        icon={<Archive className="w-4 h-4" />}
        iconBox="bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)]"
        valueClass="text-[var(--rg-text)]"
        value={showClosureCounts ? kpiStats.closedCount : '—'}
        numericValue={showClosureCounts ? kpiStats.closedCount : undefined}
        unit={showClosureCounts ? 'dự án' : undefined}
      />
    </div>
  )
}
