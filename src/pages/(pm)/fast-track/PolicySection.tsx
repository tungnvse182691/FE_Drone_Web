import { useFastTrackPeople } from './useFastTrackPeople'
import { fastTrackTime, fastTrackTrialLabel, fastTrackPolicyVersion } from './defectPresentation'
import { fastTrackTypeName } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React, { useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { BadgeCheck, Clock, History, Info, ListChecks, Map, Plus, ShieldCheck, SlidersHorizontal } from 'lucide-react'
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

  return (
    <>
      <div className="rg-holo-card rounded-2xl p-5 sm:p-6 space-y-5" data-testid="fasttrack-policy-section">
        {/* 1. HEADER SECTION: THÔNG TIN QUY CHUẨN KỸ THUẬT */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
              <ShieldCheck aria-hidden size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight">
                  Chính sách xử lý nhanh
                </h2>
                {currentPolicy ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                    {fastTrackPolicyVersion(currentPolicy.version)} ({currentPolicy.status==='DRAFT'?'DỰ THẢO':currentPolicy.status==='REVOKED'?'ĐÃ THU HỒI':'ĐÃ XUẤT BẢN'})
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Nút hành động trên Header */}
          <div className="flex items-center gap-2 flex-wrap self-start md:self-center">
            {!isSupervisor && onOpenPolicyModal && (
              <button
                onClick={onOpenPolicyModal}
                type="button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-xl shadow-2xs cursor-pointer transition-colors"
                title="Chỉnh sửa hoặc lập dự thảo quy chuẩn kỹ thuật xử lý nhanh mới"
              >
                <SlidersHorizontal aria-hidden size={14} />
                <span>Điều chỉnh chính sách</span>
              </button>
            )}

            {/* GỘP DUY NHẤT 1 NÚT: NHẬT KÝ & LỊCH SỬ THAY ĐỔI */}
            <button
              onClick={() => setIsActivityModalOpen(true)}
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] text-xs font-medium rounded-xl border border-[var(--border)] cursor-pointer transition-colors shadow-2xs"
              title="Xem nhật ký xác nhận độ phủ và lịch sử chính sách của dự án"
            >
              <History aria-hidden size={15} className="text-[var(--accent-ink)]" />
              <span>Nhật ký &amp; Lịch sử ({totalLogs})</span>
            </button>
          </div>
        </div>

        {/* 2. SUB-CARD PHẠM VI TUYẾN ĐƯỜNG BẢO HÀNH */}
        {roadCoverage ? (
          <div className="bg-[var(--surface-subtle)] rounded-xl p-3.5 sm:p-4 border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--accent-ink)] shrink-0 mt-0.5">
                <Map aria-hidden size={18} />
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[var(--foreground)] text-xs sm:text-sm">
                    Phạm vi nghĩa vụ
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)] font-semibold bg-[var(--surface-raised)] px-2 py-0.5 rounded border border-[var(--border)]">
                    {roadCoverage.scopes?.length===1 ? `Lý trình: Km ${roadCoverage.fromKm} - Km ${roadCoverage.toKm}` : `${roadCoverage.scopes?.length || 0} phạm vi nghĩa vụ — chọn trong hồ sơ độ phủ`}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                      roadCoverage.status === 'CONFIRMED'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {roadCoverage.status === 'CONFIRMED' ? <BadgeCheck size={12} aria-hidden /> : <Clock size={12} aria-hidden />}
                    {roadCoverage.coverageMessage || 'Chưa có kết quả xác nhận theo phạm vi'}
                  </span>
                </div>
                {onSelectCoverageScope && <select aria-label="Phạm vi độ phủ đang xem" value={roadCoverage.scopeObligationId} onChange={e=>onSelectCoverageScope(e.target.value)} className="px-3 py-2 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)]"><option value="">Chọn phạm vi</option>{roadCoverage.scopes?.map((s,i)=><option key={s.obligationId} value={s.obligationId}>Phạm vi {i+1}: {s.from}–{s.to} m · lệch {s.offsetFrom}–{s.offsetTo} m{roadCoverage.scopeModeLabels?.[s.obligationId] ? ` · ${roadCoverage.scopeModeLabels[s.obligationId]}` : ''}</option>)}</select>}
                <div className="text-[11px] text-slate-600 flex items-center gap-3 flex-wrap">
                  <span>Căn cứ pháp lý: <strong className="text-slate-800">{roadCoverage.sourceId ? (roadCoverage.sourceKind === 'WARRANTY' ? 'Hợp đồng bảo hành' : 'Bảo dưỡng thường xuyên') : 'Chưa có căn cứ đã xác nhận'}</strong></span>
                  {roadCoverage.documentNo?.trim() && <>
                    <span>•</span>
                    <span>Số hiệu văn bản: <strong className="font-mono text-slate-800">{roadCoverage.documentNo}</strong></span>
                  </>}
                  <span>•</span>
                  <span>Hiệu lực áp dụng: <strong className="text-[var(--foreground)]">{!roadCoverage.applicableFromUtc || roadCoverage.applicableFromUtc === '—' ? (roadCoverage.scopes && roadCoverage.scopes.length > 1 && !roadCoverage.scopeObligationId ? 'Chọn phạm vi nghĩa vụ để xem hiệu lực' : 'Chưa xác lập ngày') : `${fastTrackTime(roadCoverage.applicableFromUtc)} → ${fastTrackTime(roadCoverage.applicableToUtc)}`}</strong></span>
                  {(roadCoverage.confirmedBy || roadCoverage.confirmedAt) && (
                    <>
                      <span>•</span>
                      <span>Người phê duyệt: <strong className="text-emerald-700">{roadCoverage.confirmedByDisplay?.trim() || 'Chưa có thông tin người thực hiện'}</strong>{roadCoverage.confirmedAt && ` (${fastTrackTime(roadCoverage.confirmedAt)})`}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Nút phê duyệt độ phủ tuyến duy nhất dành cho Giám sát */}
            {isSupervisor && roadCoverage.status !== 'CONFIRMED' && onOpenRoadCoverageModal && (
              <button
                onClick={onOpenRoadCoverageModal}
                type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-lg shadow-2xs shrink-0 cursor-pointer transition-colors"
              >
                <BadgeCheck aria-hidden size={14} />
                <span>Phê duyệt độ phủ tuyến</span>
              </button>
            )}
          </div>
        ) : policyReadStatus === 'loading' ? (
          <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] text-xs text-[var(--text-muted)] text-center" role="status">
            Đang tải thông tin độ phủ tuyến đường bảo hành…
          </div>
        ) : (
          <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-dashed border-[var(--border)] text-xs text-[var(--text-secondary)] text-center">
            Chưa có thông tin độ phủ tuyến đường bảo hành cho dự án này.
          </div>
        )}

        {/* 3. GRID CHỈ SỐ NGƯỠNG KỸ THUẬT (CHUẨN 100% TIẾNG VIỆT & SPEC 17_10) */}
        {currentPolicy ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {/* Cột 1: Diện tích tối đa */}
            <div className="bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Diện tích mặt đường tối đa
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black text-brand-dark">
                  {policyRuleRange(areaRule)}
                </span>
                <span className="text-xs font-bold text-slate-500">{policyRuleHasBounds(areaRule) ? areaRule.unit : ''}</span>
              </div>
              {areaRule && !policyRuleSupported(areaRule) ? <p className="text-[10px] text-slate-500">Đơn vị đang lưu không khớp số đo diện tích (m²).</p>
                : !policyRuleHasBounds(areaRule) && <p className="text-[10px] text-slate-500">Chưa cấu hình quy tắc diện tích.</p>}
            </div>

            {/* Cột 2: Độ sâu tối đa */}
            <div className="bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Độ sâu hư hỏng tối đa
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black text-brand-dark">
                  {policyRuleRange(depthRule)}
                </span>
                <span className="text-xs font-bold text-slate-500">{policyRuleHasBounds(depthRule) ? depthRule.unit : ''}</span>
              </div>
              {depthRule && !policyRuleSupported(depthRule) ? <p className="text-[10px] text-slate-500">Đơn vị đang lưu không khớp số đo độ dài. Cần kiểm tra lại đơn vị.</p>
                : !policyRuleHasBounds(depthRule) && <p className="text-[10px] text-slate-500">Chưa cấu hình quy tắc độ sâu.</p>}
            </div>

            {/* Cột 3: Loại hư hỏng áp dụng & Điều kiện dừng */}
            <div className="bg-slate-50/70 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Hư hỏng áp dụng
              </span>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold rounded">
                  {fastTrackTypeName(currentPolicy.defectTypeCode, typeNames)}
                </span>
              </div>
              {!!currentPolicy.stopConditions?.length && <p className="text-[10px] text-slate-500">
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
            {!isSupervisor && onOpenPolicyModal && (
              <button
                onClick={onOpenPolicyModal}
                type="button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold rounded-lg cursor-pointer transition-colors shadow-2xs"
              >
                <Plus aria-hidden size={14} />
                <span>Lập dự thảo chính sách mới</span>
              </button>
            )}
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
