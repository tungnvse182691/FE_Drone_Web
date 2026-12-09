import React from 'react'
import { CountUpNumber } from '../../../components/ui/StateBlocks'

export interface ApprovalStatsBarProps {
  stats: {
    total: number
    applicable: number
    approved: number
    evidence: number
    reconsider: number
    rejected: number
    pending: number
    percent: number
    approvedArea: number
    totalProposedArea: number
  }
}

export const ApprovalStatsBar: React.FC<ApprovalStatsBarProps> = ({ stats }) => {
  const approvedPct = stats.total > 0 ? (stats.approved / stats.total) * 100 : 0
  const evidencePct = stats.total > 0 ? (stats.evidence / stats.total) * 100 : 0
  const rejectedPct = stats.total > 0 ? (stats.rejected / stats.total) * 100 : 0

  return (
    <section className="rg-holo-card p-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="font-display font-bold text-sm text-[var(--rg-text)]">
                Tiến độ thẩm định kỹ thuật
              </span>
              <span className="font-mono text-xs bg-[var(--rg-surface-subtle)] px-2.5 py-0.5 rounded-full text-[#f97316] font-bold border border-[var(--rg-border)]">
                {stats.approved}/{stats.applicable} hạng mục
              </span>
            </div>
            <span className="text-xs text-[var(--rg-text-muted)]">
              Tỷ lệ thông qua:{' '}
              <strong className="text-[var(--rg-text)] font-mono">
                {stats.applicable ? <CountUpNumber value={Math.round(stats.percent)} suffix="%" /> : '—'}
              </strong>
            </span>
          </div>

          <div className="w-full bg-[var(--rg-surface-subtle)] rounded-full h-2.5 flex overflow-hidden border border-[var(--rg-border)]">
            <div
              className="bg-emerald-500 h-full rg-bar-fill"
              style={{ width: `${approvedPct}%` }}
              title={`${stats.approved} Đã duyệt`}
            />
            <div
              className="bg-sky-500 h-full rg-bar-fill"
              style={{ width: `${evidencePct}%` }}
              title={`${stats.evidence} Cần bổ sung bằng chứng`}
            />
            <div
              className="bg-rose-500 h-full rg-bar-fill"
              style={{ width: `${rejectedPct}%` }}
              title={`${stats.rejected} Đã hủy`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]">
              Tổng: <strong className="font-mono">{stats.total}</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
              Đã duyệt: <strong className="font-mono">{stats.approved}</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/35">
              Cần bằng chứng: <strong className="font-mono">{stats.evidence}</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/35">
              Đã hủy: <strong className="font-mono">{stats.rejected}</strong>
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] p-4 rounded-xl space-y-1">
            <span className="text-[11px] text-[#f97316] font-bold uppercase tracking-wider block">
              Diện tích đã duyệt
            </span>
            <span className="text-lg font-bold text-[var(--rg-text)] block font-display">
              — <span className="text-xs font-normal text-[var(--rg-text-muted)]">m²</span>
            </span>
            <span className="text-[11px] text-[var(--rg-text-muted)] block">
              Hạng mục chưa có diện tích từ máy chủ
            </span>
          </div>

          <div className="bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] p-4 rounded-xl space-y-1">
            <span className="text-[11px] text-[var(--rg-text-muted)] font-bold uppercase tracking-wider block">
              Thời gian dự kiến
            </span>
            <span className="text-lg font-bold text-[var(--rg-text)] block font-display">
              Chưa có dữ liệu
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
export default ApprovalStatsBar
