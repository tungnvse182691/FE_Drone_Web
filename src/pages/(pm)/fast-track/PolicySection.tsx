import { useFastTrackPeople } from './useFastTrackPeople'
import { fastTrackTime, fastTrackTrialLabel } from './defectPresentation'
import { fastTrackTypeName } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React, { useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { BadgeCheck, CircleCheck, Clock, History, Info, ListChecks, SlidersHorizontal, TriangleAlert, XCircle } from 'lucide-react'
import { policyRuleRange, policyRuleText, policyRuleSupported, policyRuleHasBounds } from '../../../api/services/fastTrackPolicyRules'
import type { PolicyThresholdConfig, PolicyHistoryItem, RoadCoverageFact, AuditLogItem } from './types'

export interface PolicySectionProps {
  projectId: string
  onSelectCoverageScope?:(id:string)=>void
  onReadPolicy?: (id:string)=>void
  policyReadStatus: 'loading' | 'ready' | 'error'
  currentPolicy: PolicyThresholdConfig | null
  policyHistory: (PolicyHistoryItem | any)[]
  auditLogs?: AuditLogItem[]
  isSupervisor?: boolean
  roadCoverage: RoadCoverageFact | null
  onOpenRoadCoverageModal?: () => void
  onActivateDraft?: (item: any) => void
  onOpenPolicyModal?: () => void
}

function formatStopConditionVi(cond: string): string {
  return cond
}

export const PolicySection: React.FC<PolicySectionProps> = ({
  projectId,
  onSelectCoverageScope,
  onReadPolicy,
  currentPolicy,
  policyReadStatus,
  policyHistory,
  auditLogs = [],
  isSupervisor = false,
  roadCoverage,
  onOpenRoadCoverageModal,
  onOpenPolicyModal
}) => {
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false)
  const needsActorNames = isActivityModalOpen && policyHistory.some(item => item.activatedBy)
  const people = useFastTrackPeople(needsActorNames ? [projectId] : [], { projectOnly: true })
  const { names: typeNames } = useDefectTypeNames()
  const [activeTab, setActiveTab] = useState<'audit' | 'history'>('audit')

  const areaRule=currentPolicy?.rules?.find(r=>r.code==='Area'),depthRule=currentPolicy?.rules?.find(r=>r.code==='DepressionDepth')
  const emptyPolicyMessage = policyReadStatus === 'loading' ? 'Đang tải chính sách…'
    : policyReadStatus === 'error' ? 'Không tải được danh sách chính sách.'
    : 'Chưa có chính sách.'
  const totalLogs = auditLogs.length + policyHistory.length

  const coverageIndicator = (() => {
    if (!roadCoverage) return null
    const hasScopes = Boolean(roadCoverage.scopes?.length)
    if (hasScopes && !roadCoverage.scopeObligationId) return null
    const rawState = (roadCoverage.coverageStatus || '').toUpperCase()
    if (rawState === 'CONFIRMED' && roadCoverage.status === 'CONFIRMED') {
      return {
        kind: 'confirmed' as const,
        label: 'Đã xác nhận và còn hiệu lực',
        className: 'text-[var(--success)]',
        Icon: CircleCheck,
      }
    }
    if (rawState === 'OUTSIDE_PERIOD' || rawState === 'EXPIRED') {
      return {
        kind: 'expired' as const,
        label: 'Xác nhận đã hết hiệu lực',
        className: 'text-[var(--warning)]',
        Icon: TriangleAlert,
      }
    }
    if (rawState === 'REJECTED') {
      return {
        kind: 'rejected' as const,
        label: 'Phạm vi đã bị SUP từ chối',
        className: 'text-[var(--danger)]',
        Icon: XCircle,
      }
    }
    if (rawState === 'UNCONFIRMED' || roadCoverage.status === 'PENDING') {
      return {
        kind: 'unapproved' as const,
        label: 'Chưa được SUP phê duyệt',
        className: 'text-[var(--warning)]',
        Icon: TriangleAlert,
      }
    }
    return null
  })()

  return (
    <>
      <div className="rg-holo-card rounded-2xl p-5 sm:p-6 space-y-4" data-testid="fasttrack-policy-section">
        {/* 1. HEADER SECTION: TIÊU ĐỀ + DROPDOWN PHẠM VI + ICON TRẠNG THÁI SUP + TOOLBAR CÙNG HÀNG */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <h2 className="shrink-0 text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight">
              Chính sách xử lý nhanh
            </h2>
            {roadCoverage && onSelectCoverageScope && roadCoverage.scopes?.length ? (
              <div className="flex min-w-0 items-center gap-1.5 max-w-full">
                <select
                  aria-label="Phạm vi độ phủ đang xem"
                  data-testid="fasttrack-scope-select"
                  value={roadCoverage.scopeObligationId}
                  onChange={e => onSelectCoverageScope(e.target.value)}
                  className="h-8 min-w-0 max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 text-xs font-medium text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  <option value="">Chọn phạm vi</option>
                  {roadCoverage.scopes.map((scope, index) => (
                    <option key={scope.obligationId} value={scope.obligationId}>
                      Phạm vi {index + 1}: {scope.from}–{scope.to} m · lệch {scope.offsetFrom}–{scope.offsetTo} m{roadCoverage.scopeModeLabels?.[scope.obligationId] ? ` · ${roadCoverage.scopeModeLabels[scope.obligationId]}` : ''}
                    </option>
                  ))}
                </select>
                {coverageIndicator && (
                  <span
                    role="img"
                    tabIndex={0}
                    data-testid="fasttrack-coverage-status-icon"
                    data-status={coverageIndicator.kind}
                    title={coverageIndicator.label}
                    aria-label={coverageIndicator.label}
                    className={`inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${coverageIndicator.className}`}
                  >
                    <coverageIndicator.Icon aria-hidden="true" size={16} />
                  </span>
                )}
              </div>
            ) : coverageIndicator ? (
              <span
                role="img"
                tabIndex={0}
                data-testid="fasttrack-coverage-status-icon"
                data-status={coverageIndicator.kind}
                title={coverageIndicator.label}
                aria-label={coverageIndicator.label}
                className={`inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${coverageIndicator.className}`}
              >
                <coverageIndicator.Icon aria-hidden="true" size={16} />
              </span>
            ) : null}
          </div>

          {/* Nút hành động trên Header — cùng hàng khi đủ diện tích */}
          <div className="flex shrink-0 flex-wrap items-center gap-2" data-testid="fasttrack-policy-toolbar">
            {isSupervisor && roadCoverage && roadCoverage.status !== 'CONFIRMED' && onOpenRoadCoverageModal && (
              <button onClick={onOpenRoadCoverageModal} type="button" className="inline-flex h-8 items-center gap-1.5 px-3 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-lg shadow-2xs whitespace-nowrap shrink-0 cursor-pointer transition-colors">
                <BadgeCheck aria-hidden size={14} />
                <span>Phê duyệt độ phủ tuyến</span>
              </button>
            )}
            {!isSupervisor && onOpenPolicyModal && (
              <button
                onClick={onOpenPolicyModal}
                type="button"
                className="inline-flex h-8 items-center gap-1.5 px-3 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-lg shadow-2xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                title="Chỉnh sửa hoặc lập dự thảo quy chuẩn kỹ thuật xử lý nhanh mới"
              >
                <SlidersHorizontal aria-hidden size={14} />
                <span>{currentPolicy ? 'Điều chỉnh chính sách' : 'Thiết lập chính sách'}</span>
              </button>
            )}

            <button
              onClick={() => setIsActivityModalOpen(true)}
              type="button"
              className="inline-flex h-8 items-center gap-1.5 px-3 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] text-xs font-medium rounded-lg border border-[var(--border)] whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs"
              title="Xem nhật ký xác nhận độ phủ và lịch sử chính sách của dự án"
            >
              <History aria-hidden size={14} className="text-[var(--accent-ink)]" />
              <span>Nhật ký &amp; Lịch sử ({totalLogs})</span>
            </button>
          </div>
        </div>

        {!roadCoverage && policyReadStatus === 'loading' ? (
          <div className="text-xs text-[var(--text-muted)]" role="status">Đang tải thông tin độ phủ tuyến đường bảo hành…</div>
        ) : !roadCoverage && policyReadStatus === 'error' ? (
          <div className="text-xs text-[var(--text-secondary)]" role="status">Không tải được thông tin độ phủ tuyến đường bảo hành.</div>
        ) : null}

        {/* 2. GRID CHỈ SỐ NGƯỠNG KỸ THUẬT */}
        {currentPolicy ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {/* Cột 1: Diện tích tối đa */}
            <div className="bg-[var(--surface-subtle)] p-3 sm:p-4 rounded-xl border border-[var(--border)] space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                Diện tích mặt đường tối đa
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[var(--foreground)]">
                  {policyRuleRange(areaRule)}
                </span>
                <span className="text-xs font-bold text-[var(--text-secondary)]">{policyRuleHasBounds(areaRule) ? areaRule.unit : ''}</span>
              </div>
              {areaRule && !policyRuleSupported(areaRule) ? <p className="text-[10px] text-[var(--text-muted)]">Đơn vị đang lưu không khớp số đo diện tích (m²).</p>
                : !policyRuleHasBounds(areaRule) && <p className="text-[10px] text-[var(--text-muted)]">Chưa cấu hình quy tắc diện tích.</p>}
            </div>

            {/* Cột 2: Độ sâu tối đa */}
            <div className="bg-[var(--surface-subtle)] p-3 sm:p-4 rounded-xl border border-[var(--border)] space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                Độ sâu hư hỏng tối đa
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[var(--foreground)]">
                  {policyRuleRange(depthRule)}
                </span>
                <span className="text-xs font-bold text-[var(--text-secondary)]">{policyRuleHasBounds(depthRule) ? depthRule.unit : ''}</span>
              </div>
              {depthRule && !policyRuleSupported(depthRule) ? <p className="text-[10px] text-[var(--text-muted)]">Đơn vị đang lưu không khớp số đo độ dài. Cần kiểm tra lại đơn vị.</p>
                : !policyRuleHasBounds(depthRule) && <p className="text-[10px] text-[var(--text-muted)]">Chưa cấu hình quy tắc độ sâu.</p>}
            </div>

            {/* Cột 3: Loại hư hỏng áp dụng & Điều kiện dừng */}
            <div className="bg-[var(--surface-subtle)] p-3 sm:p-4 rounded-xl border border-[var(--border)] space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                Hư hỏng áp dụng
              </span>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="px-2 py-0.5 bg-[var(--info-subtle)] text-[var(--info)] border border-[var(--info-border)] text-xs font-bold rounded">
                  {fastTrackTypeName(currentPolicy.defectTypeCode, typeNames)}
                </span>
              </div>
              {!!currentPolicy.stopConditions?.length && <p className="text-[10px] text-[var(--text-muted)]">
                Điều kiện dừng: {currentPolicy.stopConditions.map(formatStopConditionVi).join(', ')}
              </p>}
            </div>
          </div>
        ) : !isSupervisor && (
          <div className="p-4 bg-[var(--accent-subtle)] rounded-xl border border-[var(--accent-border)] text-center space-y-2">
            <Info aria-hidden size={24} className="text-[var(--accent-ink)] mx-auto" />
            <p className="text-xs font-medium text-[var(--foreground)]">
              {emptyPolicyMessage}
            </p>
          </div>
        )}
      </div>

      {/* MÀN HÌNH CHI TIẾT: NHẬT KÝ KIỂM TOÁN & LỊCH SỬ CHÍNH SÁCH */}
      <PageModalSlot
        isOpen={isActivityModalOpen}
        onClose={() => setIsActivityModalOpen(false)}
        breadcrumbs={[
          { label: 'Xử lý nhanh' },
          { label: 'Nhật ký hoạt động & lịch sử chính sách' }
        ]}
        title="Nhật ký hoạt động & Lịch sử chính sách"
        subtitle="Theo dõi xác nhận độ phủ tuyến và các phiên bản quy chuẩn đã ban hành"
        backLabel="Quay lại xử lý nhanh"
      >
        <div className="rg-holo-card p-6 space-y-4">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'audit' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('audit')}
              className="gap-1.5"
            >
              <ListChecks aria-hidden size={14} />
              <span>Nhật ký xác nhận độ phủ ({auditLogs.length})</span>
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              variant={activeTab === 'history' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('history')}
              className="gap-1.5"
            >
              <Clock aria-hidden size={14} />
              <span>Lịch sử các phiên bản quy chuẩn ({policyHistory.length})</span>
            </ArcButton>
          </div>

          {/* NỘI DUNG TAB 1: NHẬT KÝ THAO TÁC (AUDIT TRAIL) */}
          {activeTab === 'audit' && (
            <div className="space-y-3">
              {roadCoverage && (
                <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[var(--text-secondary)]">Trạng thái xác nhận phạm vi</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">{roadCoverage.coverageMessage || 'Chưa có kết quả xác nhận theo phạm vi'}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-secondary)]">Căn cứ pháp lý</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {roadCoverage.sourceId ? (roadCoverage.sourceKind === 'WARRANTY' ? 'Hợp đồng bảo hành' : 'Bảo dưỡng thường xuyên') : 'Chưa có căn cứ đã xác nhận'}
                      {roadCoverage.documentNo?.trim() ? ` · ${roadCoverage.documentNo}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-secondary)]">Hiệu lực áp dụng</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {!roadCoverage.applicableFromUtc || roadCoverage.applicableFromUtc === '—'
                        ? 'Chưa xác lập ngày'
                        : `${fastTrackTime(roadCoverage.applicableFromUtc)} → ${fastTrackTime(roadCoverage.applicableToUtc)}`}
                    </dd>
                  </div>
                  {(roadCoverage.confirmedBy || roadCoverage.confirmedAt) && (
                    <div>
                      <dt className="text-[var(--text-secondary)]">Người phê duyệt</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                        {roadCoverage.confirmedByDisplay?.trim() || 'Chưa có thông tin người thực hiện'}
                        {roadCoverage.confirmedAt ? ` (${fastTrackTime(roadCoverage.confirmedAt)})` : ''}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              {auditLogs.length > 0 ? (
                auditLogs.map((log, idx) => (
                  <div key={idx} className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{log.title}</span>
                      <span className="font-mono text-orange-400/90 text-[11px]">{fastTrackTime(log.time)}</span>
                    </div>
                    <p className="opacity-85">
                      Người thực hiện:{' '}
                      <strong>
                        {log.actorDisplay?.trim() ||
                          (log.actorUnavailableReason === 'ACCOUNT_UNAVAILABLE'
                            ? 'Không xác định được tài khoản'
                            : log.actorUnavailableReason === 'DISPLAY_NAME_UNAVAILABLE'
                            ? 'Tài khoản chưa có tên hiển thị'
                            : 'Chưa có thông tin người thực hiện')}
                        {log.actorDisplay?.trim() && log.actorDisplaySemantics === 'CURRENT_ACCOUNT' && (
                          <small className="ml-1 opacity-70">(tên hiện tại)</small>
                        )}
                      </strong>
                    </p>
                    <div className="text-[11px] opacity-75 pt-0.5">
                      {fastTrackTrialLabel(log.provenance) && (
                        <span className="mr-2 font-semibold">{fastTrackTrialLabel(log.provenance)}</span>
                      )}{' '}
                      {log.note}
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-xs opacity-70">
                  Chưa có sự kiện xác nhận độ phủ để hiển thị.
                </div>
              )}
            </div>
          )}

          {/* NỘI DUNG TAB 2: LỊCH SỬ PHIÊN BẢN (POLICY HISTORY) */}
          {activeTab === 'history' && (
            <div className="space-y-3">
              {policyHistory.length > 0 ? (
                policyHistory.map((h, idx) => {
                  const issue = h.revision == null ? '' : `Lần ban hành ${h.revision}`
                  const name = h.version?.trim()
                  const title = (name || '')
                    .split(' · ')
                    .filter((part: string) => part.trim() && part.trim().toLocaleLowerCase('vi') !== issue.toLocaleLowerCase('vi'))
                  if (issue) title.push(issue)
                  if (h.status === 'DRAFT') title.push('Dự thảo')
                  if (h.status === 'REVOKED') title.push('Đã thu hồi')
                  return (
                    <div key={idx} className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">{[...new Set(title)].join(' · ') || 'Phiên bản chính sách'}</span>
                        <span className="text-[11px] opacity-75">{fastTrackTime(h.activatedAt)}</span>
                      </div>
                      {h.id && onReadPolicy && (
                        <ArcButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            onReadPolicy(h.id!)
                            setIsActivityModalOpen(false)
                          }}
                        >
                          {h.status === 'DRAFT' ? 'Đọc / Tiếp tục dự thảo' : 'Chi tiết / Thu hồi'}
                        </ArcButton>
                      )}
                      <p className="opacity-85">
                        Người thực hiện: <strong>{people.name(projectId, h.activatedBy) || 'Chưa có thông tin người thực hiện'}</strong>
                      </p>
                      <p className="opacity-80">{h.route}</p>
                      <div className="opacity-80 flex flex-wrap items-center gap-3">
                        <span>Diện tích: {policyRuleText(h.rules?.find((r: any) => r.code === 'Area'))}</span>
                        <span>•</span>
                        <span>Độ sâu: {policyRuleText(h.rules?.find((r: any) => r.code === 'DepressionDepth'))}</span>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div className="py-8 text-center text-xs opacity-70">
                  {isSupervisor ? 'Lịch sử chính sách dành cho Quản lý dự án.' : emptyPolicyMessage}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-3 border-t border-white/10">
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => setIsActivityModalOpen(false)}>
              Đóng
            </ArcButton>
          </div>
        </div>
      </PageModalSlot>
    </>
  )
}
