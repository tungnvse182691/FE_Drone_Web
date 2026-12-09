import React from 'react'
import { CheckCircle2, ArrowRight, Check } from 'lucide-react'
import type { SupDashboardActivity } from '../../../api/services/supDashboardService'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'

const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  'REPAIR.PROPOSED': 'Đề xuất hạng mục sửa chữa',
  'REPAIR.APPROVED': 'Phê duyệt hạng mục sửa chữa',
  'REPAIR.REJECTED': 'Từ chối hạng mục sửa chữa',
  'REPAIR.ASSIGNED': 'Giao đội thi công',
  'REPAIR.CONFIRMED': 'Nghiệm thu đóng hạng mục',
  'REPAIR.CANCELLED': 'Hủy hạng mục sửa chữa',
  'REPAIR.PACKAGE_CREATED': 'Tạo gói sửa chữa',
  'FIELD.ASSIGNED': 'Giao nhiệm vụ hiện trường',
  'FIELD.ACCEPTED': 'Đội hiện trường nhận việc',
  'FIELD.STARTED': 'Bắt đầu thực hiện hiện trường',
  'FIELD.SUBMITTED': 'Nộp kết quả hiện trường',
  'FIELD.REVIEWED': 'PM thẩm định kết quả',
  'FIELD.COMPLETED': 'Hoàn thành nhiệm vụ hiện trường',
  'SURVEY.CREATED': 'Tạo kế hoạch bay khảo sát',
  'SURVEY.COMPLETED': 'Hoàn thành đợt bay khảo sát',
  'PROJECT.CREATED': 'Khởi tạo dự án',
  'PROJECT.UPDATED': 'Cập nhật dự án',
  'CASE.CONCLUDED': 'Kết luận phản ánh',
  'DEFECT.CREATED': 'Ghi nhận khiếm khuyết mới',
  'DEFECT.CLOSED': 'Đóng khiếm khuyết',
}

export function formatSupActivityAction(action?: string | null): string {
  const key = String(action || '').trim().toUpperCase()
  if (!key) return 'Cập nhật nghiệp vụ'
  return ACTIVITY_ACTION_LABELS[key] || (key.startsWith('REPAIR.') ? 'Cập nhật sửa chữa' : key.startsWith('FIELD.') ? 'Cập nhật hiện trường' : key.startsWith('SURVEY.') ? 'Cập nhật khảo sát' : 'Cập nhật nghiệp vụ')
}

export function formatSupActivitySummary(summary?: string | null, action?: string | null): string {
  const text = String(summary || '').trim()
  if (!text || /^(repair|field|survey|project|case|defect)\s+workflow\s+event\s+recorded\.?$/i.test(text)) {
    return formatSupActivityAction(action)
  }
  return text
}

export interface DashboardRightCardsProps {
  /** Tổng hạng mục sửa chữa theo repairItemsByStatus (CONFIRMED / còn lại) từ BE; null khi chưa tải được. */
  repairItems: { confirmed: number; other: number } | null
  /** Sự kiện gần đây từ GET /projects/{id}/reports/timeline. */
  activities: SupDashboardActivity[]
  isLoading: boolean
  onNavigateAuditTrail: () => void
  onNavigateAcceptance?: () => void
}

export const DashboardRightCards: React.FC<DashboardRightCardsProps> = ({
  repairItems,
  activities,
  isLoading,
  onNavigateAuditTrail,
  onNavigateAcceptance,
}) => {
  const repairTotal = repairItems ? repairItems.confirmed + repairItems.other : 0
  const confirmedRatio = repairTotal > 0 && repairItems ? repairItems.confirmed / repairTotal : 0
  const pct = (n: number) => (repairTotal > 0 ? `${((n / repairTotal) * 100).toFixed(1)}%` : '0%')

  const radius = 32
  const circumference = 2 * Math.PI * radius
  const confirmedStroke = circumference * confirmedRatio

  return (
    <>
      {/* Card: Tiến độ xử lý hạng mục sửa chữa */}
      <StaggerReveal index={3}>
        <div className="rg-holo-card p-5 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#f97316]/12 border border-[#f97316]/30 text-[#f97316]">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-[var(--rg-text)] text-sm">
                    Tiến độ xử lý hạng mục sửa chữa
                  </h3>
                  <p className="text-[11px] text-[var(--rg-text-muted)]">
                    Tỷ lệ hạng mục đã nghiệm thu trên tổng số hạng mục sửa chữa
                  </p>
                </div>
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

            <div className="space-y-3.5 pt-2">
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

          {onNavigateAcceptance && (
            <div className="pt-4 mt-4 border-t border-[var(--rg-border)]">
              <ArcButton variant="secondary" size="sm" onClick={onNavigateAcceptance} className="w-full">
                <span>Mở danh sách nghiệm thu</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </ArcButton>
            </div>
          )}
        </div>
      </StaggerReveal>

      {/* Card: Hoạt động gần đây */}
      <StaggerReveal index={4}>
        <div className="rg-holo-card p-5 flex-1 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-[var(--rg-text)] text-sm">
                Hoạt động gần đây
              </h3>
            </div>

            <div className="space-y-3">
              {activities.length === 0 && (
                <p className="text-xs text-[var(--rg-text-muted)] text-center py-6">
                  {isLoading ? 'Đang tải hoạt động từ máy chủ...' : 'Chưa có hoạt động gần đây trên dự án được chọn.'}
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
                        {formatSupActivityAction(act.action)}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--rg-text-muted)]">
                        {new Date(act.occurredAt).toLocaleString('vi-VN', { hour12: false })}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--rg-text-secondary)] font-medium leading-relaxed">
                      {formatSupActivitySummary(act.summary, act.action)} · <span className="font-mono text-[#f97316]">{act.projectCode}</span>
                      {act.actorDisplay ? ` · ${act.actorDisplay}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-[var(--rg-border)]">
            <ArcButton variant="secondary" size="sm" onClick={onNavigateAuditTrail} className="w-full">
              <span>Xem toàn bộ nhật ký hệ thống</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </ArcButton>
          </div>
        </div>
      </StaggerReveal>
    </>
  )
}
