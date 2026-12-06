import React from 'react'
import { CheckCircle2, ArrowRight, Check } from 'lucide-react'
import type { SupDashboardActivity } from '../../../api/services/supDashboardService'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'

export interface DashboardRightCardsProps {
  /** Tổng hạng mục sửa chữa theo repairItemsByStatus (CONFIRMED / còn lại) từ BE; null khi chưa tải được. */
  repairItems: { confirmed: number; other: number } | null
  /** Sự kiện gần đây từ GET /projects/{id}/reports/timeline. */
  activities: SupDashboardActivity[]
  isLoading: boolean
  onNavigateAuditTrail: () => void
  onNavigateRiskAnalytics: () => void
}

export const DashboardRightCards: React.FC<DashboardRightCardsProps> = ({
  repairItems,
  activities,
  isLoading,
  onNavigateAuditTrail,
  onNavigateRiskAnalytics,
}) => {
  const repairTotal = repairItems ? repairItems.confirmed + repairItems.other : 0
  const confirmedRatio = repairTotal > 0 && repairItems ? repairItems.confirmed / repairTotal : 0
  const pct = (n: number) => (repairTotal > 0 ? `${((n / repairTotal) * 100).toFixed(1)}%` : '0%')

  const radius = 32
  const circumference = 2 * Math.PI * radius
  const confirmedStroke = circumference * confirmedRatio

  return (
    <>
      {/* Card: Hiệu suất xử lý khiếm khuyết (MET-05 & tiến độ hạng mục BE) */}
      <StaggerReveal index={3}>
        <div className="rg-holo-card p-5 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#f97316]/12 border border-[#f97316]/30 text-[#f97316]">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <h3 className="font-display font-bold text-[var(--rg-text)] text-sm">
                  Hiệu suất xử lý khiếm khuyết
                </h3>
              </div>

              {/* Donut sweep SVG trực quan tỷ lệ đã nghiệm thu */}
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="none"
                    stroke="var(--rg-border)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${confirmedStroke} ${circumference}`}
                    className="rg-chart-draw transition-all duration-700"
                  />
                </svg>
                <span className="absolute text-[11px] font-mono font-bold text-[var(--rg-text)]">
                  {repairTotal > 0 ? `${Math.round(confirmedRatio * 100)}%` : '—'}
                </span>
              </div>
            </div>

            <div className="mb-4">
              <span className="text-xs text-[var(--rg-text-secondary)] font-medium">
                Chỉ số hoàn thành đúng hạn (SLA)
              </span>
              <div className="font-display text-2xl font-bold tracking-tight mt-0.5 text-[#f97316]">
                —
              </div>
              <p className="text-[11px] text-[var(--rg-text-muted)] mt-0.5">
                Máy chủ chưa cung cấp dữ liệu này
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs font-semibold">
                  <span className="text-[var(--rg-text-secondary)]">Đã nghiệm thu đóng hồ sơ</span>
                  <span className="font-bold text-[#f97316] font-mono">
                    {repairItems ? <CountUpNumber value={repairItems.confirmed} suffix=" hạng mục" /> : '—'}
                  </span>
                </div>
                <div className="w-full rounded-full h-2 overflow-hidden bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#fb923c] rg-bar-fill"
                    style={{ width: repairItems ? pct(repairItems.confirmed) : '0%' }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs font-semibold">
                  <span className="text-[var(--rg-text-secondary)]">Đang xử lý / Chờ nghiệm thu</span>
                  <span className="text-rose-500 font-bold font-mono">
                    {repairItems ? <CountUpNumber value={repairItems.other} suffix=" hạng mục" /> : '—'}
                  </span>
                </div>
                <div className="w-full rounded-full h-2 overflow-hidden bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                  <div
                    className="bg-rose-500 h-full rounded-full rg-bar-fill"
                    style={{ width: repairItems ? pct(repairItems.other) : '0%' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </StaggerReveal>

      {/* Card: Hoạt động gần đây (Audit Trail - RPT-10) */}
      <StaggerReveal index={4}>
        <div className="rg-holo-card p-5 flex-1 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-[var(--rg-text)] text-sm">
                Hoạt động gần đây
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-muted)]">
                RPT-10
              </span>
            </div>

            <div className="space-y-3">
              {activities.length === 0 && (
                <p className="text-xs text-[var(--rg-text-muted)] text-center py-6">
                  {isLoading ? 'Đang tải hoạt động từ máy chủ...' : 'Không có hoạt động nào trong CSDL.'}
                </p>
              )}
              {activities.map((act) => (
                <div key={act.eventId} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-[#f97316]/15 border border-[#f97316]/30 text-[#f97316]">
                    <Check className="w-3.5 h-3.5" />
                  </div>

                  <div className="flex-1 rounded-xl p-3 bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/30">
                        {act.action}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--rg-text-muted)]">
                        {new Date(act.occurredAt).toLocaleString('vi-VN', { hour12: false })}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--rg-text-secondary)] font-medium leading-relaxed">
                      {act.summary} · <span className="font-mono text-[#f97316]">{act.projectCode}</span>
                      {act.actorDisplay ? ` · ${act.actorDisplay}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-[var(--rg-border)]">
            <ArcButton variant="secondary" size="sm" onClick={onNavigateAuditTrail} className="w-full">
              <span>Xem toàn bộ nhật ký kiểm toán (RPT-10)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </ArcButton>
          </div>
        </div>
      </StaggerReveal>

      {/* Card: Chỉ số chất lượng mặt đường PCI */}
      <StaggerReveal index={5} className="lg:col-span-2">
        <div className="rg-holo-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-bold text-[var(--rg-text)] text-sm">
              Chỉ số chất lượng mặt đường (PCI)
            </h3>
            <p className="text-xs text-[var(--rg-text-muted)] mt-1">
              Máy chủ chưa cung cấp dữ liệu này cho bộ lọc hiện tại.
            </p>
          </div>
          <ArcButton variant="secondary" size="sm" onClick={onNavigateRiskAnalytics} className="shrink-0">
            <span>Xem bản đồ nhiệt &amp; rủi ro chuyên sâu</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#f97316]" />
          </ArcButton>
        </div>
      </StaggerReveal>
    </>
  )
}
