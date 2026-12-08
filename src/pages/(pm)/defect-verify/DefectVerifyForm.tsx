import React, { useEffect, useId, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { BadgeCheck, CircleCheck, CircleX, ClipboardPen, Eye, Link2, Save, ShieldCheck, Unlink2, X } from 'lucide-react'
import { Defect } from '../../../types/domain'
import { DefectStatus, Severity, DefectType } from '../../../types/enums'
import { SEVERITY_OPTIONS, isSeverity } from '../../../utils/severity'
import {
  CandidateMatchItemDto,
  formatDefectTypeLabel
} from '../../../api/services/surveyService'
import { detectionBoxStyle } from '../drone-review/droneTelemetry'
import { CandidateComparison } from '../ai-review/CandidateComparison'

type DecisionField = 'classification' | 'severity' | 'reason' | 'target' | 'linkReason'

interface DefectVerifyFormProps {
  defect: Defect
  compact?: boolean
  onComparisonOpen?: (open: boolean) => void
  currentType?: DefectType | string
  onTypeChange?: (val: DefectType | string) => void
  aiTypeCode?: string
  savedAiTypeCode?: string
  decisionReadUnavailable?: boolean
  droneGps?: string
  droneGpsError?: string
  onRetryGps?: () => void
  recurrenceAction?: React.ReactNode
  typeCatalog?: { status: 'loading' | 'error' | 'ready'; items: Array<{ code: string; name: string }>; error: string; retry: () => void }
  liveBbox?: Defect['bounding_box']
  isBboxModified?: boolean
  onSaveBbox?: () => Promise<void> | void
  isSavingBbox?: boolean
  severity: Severity | ''
  setSeverity: (val: Severity | '') => void
  notes: string
  decisionReason?: string | null
  canDecideCandidate?: boolean
  setNotes: (val: string) => void
  decisionErrors?: Partial<Record<DecisionField, string>>
  clearDecisionError?: (field: DecisionField) => void
  onVerify: (status: DefectStatus) => void
  onResetDecision?: () => void
  onLinkRecurrence?: (targetDefectId: string, notes: string) => Promise<boolean>
  sourcePhotoUrl?: string
  sourcePhotoError?: string
  candidateMatches?: CandidateMatchItemDto[]
  matchesLoading?: boolean
  matchesError?: string
  onRetryMatches?: () => void
  isSubmitting?: boolean
  isSupervisor?: boolean
}

export const DefectVerifyForm: React.FC<DefectVerifyFormProps> = ({
  defect,
  compact = false,
  onComparisonOpen,
  currentType,
  onTypeChange,
  typeCatalog,
  aiTypeCode,
  savedAiTypeCode,
  decisionReadUnavailable,
  droneGps,
  droneGpsError,
  onRetryGps,
  recurrenceAction,
  liveBbox,
  isBboxModified = false,
  onSaveBbox,
  isSavingBbox = false,
  severity,
  setSeverity,
  notes,
  decisionReason,
  canDecideCandidate = true,
  setNotes,
  decisionErrors,
  clearDecisionError,
  onVerify,
  onResetDecision,
  onLinkRecurrence,
  sourcePhotoUrl,
  sourcePhotoError,
  candidateMatches = [],
  matchesLoading = false,
  matchesError,
  onRetryMatches,
  isSubmitting = false,
  isSupervisor = false
}) => {
  const formId = useId()
  useEffect(() => {
    if (isSubmitting || !decisionErrors) return
    const fields: DecisionField[] = ['classification', 'severity', 'reason', 'target', 'linkReason']
    const first = fields.find(field => decisionErrors[field])
    if (first) document.getElementById(`${formId}-${first}`)?.focus()
  }, [decisionErrors, formId, isSubmitting])

  const [modalMode, setModalMode] = useState<'NONE' | 'LINK_EXISTING'>('NONE')
  const setComparisonOpen = (open: boolean) => {
    setModalMode(open ? 'LINK_EXISTING' : 'NONE')
    onComparisonOpen?.(open)
  }

  // State cho Gom / Liên kết với khiếm khuyết hiện hữu trong CSDL
  const [selectedTargetDefectId, setSelectedTargetDefectId] = useState<string>('')
  const [linkNotes, setLinkNotes] = useState('')
  const effectiveType = String(currentType || '')
  const typeInCatalog = !!typeCatalog && typeCatalog.status === 'ready' && typeCatalog.items.some(t => t.code === effectiveType)
  const origCode = aiTypeCode || effectiveType
  const origTypeLabel = origCode ? formatDefectTypeLabel(origCode) : 'Chưa có loại khiếm khuyết'
  const effectiveTypeLabel = formatDefectTypeLabel(effectiveType)
  const aiDetection = defect.source_kind === 'AI_DETECTION'
  const showSavedClassification = aiDetection && (isSupervisor || Boolean(defect.decision_kind))
  const actionClass = 'w-full min-h-10 rounded-[10px] font-bold'
  const isTypeAdjusted = Boolean(currentType && origCode && currentType !== origCode)

  const bounds = liveBbox ?? defect.bounding_box
  const displayBbox = detectionBoxStyle(bounds) ? bounds : undefined
  const InfoGroup = compact ? 'details' : 'div'
  const defectGps = Number.isFinite(defect.gps_lat) && Number.isFinite(defect.gps_lng)
    ? `${defect.gps_lat.toFixed(6)}, ${defect.gps_lng.toFixed(6)}` : undefined

  const decisionKindVi =
    defect.decision_kind === 'KEEP_NEW'
      ? 'Đã chấp nhận'
      : defect.decision_kind === 'LINK_EXISTING'
      ? 'Đã gom vào lỗi hiện hữu'
      : defect.decision_kind === 'REJECT'
      ? 'Đã báo sai'
      : defect.decision_kind || ''

  const formatStatusVi = (st?: string | null) => {
    if (st === 'VERIFIED') return 'Đã xác minh'
    if (st === 'REJECTED') return 'Báo sai'
    return 'Chưa xác nhận'
  }

  const selectedRecommendation = candidateMatches.find(match => match.defectId === selectedTargetDefectId)

  const handleConfirmLinkExisting = async () => {
    if (!selectedRecommendation?.version || !onLinkRecurrence) return
    if (await onLinkRecurrence(selectedTargetDefectId, linkNotes)) setComparisonOpen(false)
  }

  const DecisionHeadingIcon = isSupervisor ? ShieldCheck : ClipboardPen
  const DecisionStatusIcon = defect.decision_kind === 'REJECT' ? CircleX : defect.decision_kind === 'LINK_EXISTING' ? Link2 : CircleCheck

  return (
    <>
      <div className={compact ? 'min-w-0' : 'rounded-[20px] rg-holo-card p-5 overflow-hidden relative'}>
        {!compact && <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--accent)] via-[var(--accent-strong)] to-transparent opacity-80" />}
        <div className="flex items-center gap-2.5 pb-3 mb-3 border-b border-[var(--border)]">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
            <DecisionHeadingIcon aria-hidden="true" size={18}/>
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {isSupervisor ? 'Thẩm tra kỹ thuật khiếm khuyết' : compact ? 'Quyết định thẩm định' : 'Xác Minh & Quyết Định Thẩm Định'}
            </h2>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          {/* Supervisor Read-only Banner */}
          {isSupervisor && (
            <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-[12px] p-3 flex items-start gap-2.5 text-[var(--foreground)] text-xs">
              <Eye aria-hidden="true" size={16} className="text-[var(--text-secondary)] shrink-0 mt-0.5"/>
              <div>
                <div className="font-bold text-[12px] text-[var(--foreground)]">Chế độ Giám sát (Chỉ đọc)</div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Thẩm tra mô hình khung nhận diện, tọa độ và ảnh đa kỳ từ CSDL.
                </div>
              </div>
            </div>
          )}

          {/* Banner trạng thái quyết định trong CSDL */}
          {defect.disposition_id && (
            <div
              className={`rounded-[12px] p-3.5 space-y-2 text-xs border ${
                defect.decision_kind === 'REJECT'
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                  : defect.decision_kind === 'LINK_EXISTING'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <DecisionStatusIcon aria-hidden="true" size={18}
                    className={
                      defect.decision_kind === 'REJECT'
                        ? 'text-rose-600 dark:text-rose-400 shrink-0 mt-0.5'
                        : defect.decision_kind === 'LINK_EXISTING'
                        ? 'text-amber-600 dark:text-amber-400 shrink-0 mt-0.5'
                        : 'text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5'
                    }/>
                  <div className="min-w-0">
                    <div className="font-bold text-[12px]">
                      {defect.decision_kind === 'LINK_EXISTING'
                        ? 'Đã gom vào hồ sơ khiếm khuyết cũ'
                        : `Trạng thái thẩm định: ${decisionKindVi}`}
                    </div>
                    {defect.decision_kind === 'LINK_EXISTING' && defect.linked_defect_id && (
                      <div className="text-[11px] mt-0.5 font-mono text-[var(--text-secondary)]">
                        Mã hồ sơ đích:{' '}
                        <strong className="text-[var(--foreground)] font-bold">
                          #DEF-{defect.linked_defect_id.slice(0, 8).toUpperCase()}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                {!isSupervisor && defect.decision_kind === 'LINK_EXISTING' && onResetDecision && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onResetDecision}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] border border-[var(--border)] font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Unlink2 aria-hidden="true" size={14} className="text-amber-600 dark:text-amber-400"/>
                    <span>{isSubmitting ? 'Đang xử lý…' : 'Tách ra (Hủy gom)'}</span>
                  </button>
                )}
              </div>
              {defect.decision_kind === 'LINK_EXISTING' && defect.linked_defect_id && (
                <div className="pt-2 border-t border-amber-500/25 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--text-secondary)]">
                    Ứng viên AI này được lưu trữ làm bằng chứng bổ sung cho hồ sơ #DEF-
                    {defect.linked_defect_id.slice(0, 8).toUpperCase()}.
                  </span>
                  <a
                    href={`/pm/defects/${defect.linked_defect_id}/verify-a`}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--surface-raised)] border border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold hover:bg-amber-500/15 transition-colors shadow-2xs"
                  >
                    <Eye aria-hidden="true" size={13}/>
                    <span>Xem hồ sơ #DEF</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* 1. Phân Loại Khiếm Khuyết (Hỗ trợ danh mục chuẩn TCVN & Tự nhập loại lỗi) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="block font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[11px]">
                {aiDetection ? (showSavedClassification ? 'Kết quả phân loại của PM' : 'Phân loại dự kiến') : 'Loại khiếm khuyết mặt đường'}
              </span>
              {isTypeAdjusted && !showSavedClassification && (
                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-500/12 px-2 py-0.5 rounded-full border border-amber-500/25">
                  Đã đổi: {origTypeLabel} → {effectiveTypeLabel}
                </span>
              )}
            </div>
            {showSavedClassification || isSupervisor ? (
              <p className="px-3 py-2 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-[10px] font-semibold text-[var(--foreground)] opacity-80">
                {showSavedClassification
                  ? savedAiTypeCode ? formatDefectTypeLabel(savedAiTypeCode)
                    : defect.decision_kind === 'KEEP_NEW' ? 'Chưa đọc được phân loại đã lưu'
                    : defect.decision_kind ? 'Quyết định này không ghi phân loại mới'
                    : decisionReadUnavailable || defect.disposition_id ? 'Chưa đọc được quyết định của PM' : 'Chưa có quyết định của PM'
                  : effectiveType ? effectiveTypeLabel : 'Chưa có dữ liệu'}
              </p>
            ) : (
              <>
                <RgSelect
                  hideLabel
                  label="Loại khiếm khuyết mặt đường"
                  id={`${formId}-classification`}
                  error={decisionErrors?.classification}
                  placeholder={
                    !typeCatalog || typeCatalog.status === 'loading'
                      ? 'Đang tải danh mục loại khiếm khuyết…'
                      : typeCatalog.status === 'error'
                        ? 'Lỗi tải danh mục'
                        : !typeCatalog.items.length
                          ? 'Danh mục chưa có loại hiệu lực'
                          : 'Chọn loại khiếm khuyết'
                  }
                  value={typeInCatalog ? effectiveType : ''}
                  disabled={!typeCatalog || typeCatalog.status !== 'ready' || !typeCatalog.items.length}
                  onValueChange={val => { clearDecisionError?.('classification'); onTypeChange?.(val) }}
                  options={(typeCatalog?.items ?? []).map(t => ({ value: t.code, label: formatDefectTypeLabel(t.code) }))}
                />
                {aiDetection && typeInCatalog && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {effectiveType === aiTypeCode ? 'Gợi ý AI · Chưa lưu' : 'Lựa chọn của PM · Chưa lưu'}
                  </p>
                )}
                {typeCatalog?.status === 'error' && (
                  <p role="alert" className="text-[11px] text-[var(--danger)]">{typeCatalog.error} <button type="button" onClick={typeCatalog.retry} className="underline">Thử lại</button></p>
                )}
                {typeCatalog?.status === 'ready' && !!effectiveType && !typeInCatalog && (
                  <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-300">Mã loại hiện tại "{effectiveType}" không có trong danh mục hiệu lực. Hãy chọn loại hợp lệ; hệ thống không tự đổi mã.</p>
                )}
                {typeCatalog?.status === 'ready' && !effectiveType && (
                  <p className="text-[11px] text-[var(--text-muted)]">Bản ghi chưa có mã loại; hãy chọn từ danh mục.</p>
                )}
              </>
            )}
          </div>

          {/* 2. Mức Độ Nghiêm Trọng */}
          <div className="space-y-1.5">
            <span className="block font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[11px]">
              Mức Độ Nghiêm Trọng (Cảm quan qua ảnh Drone)
            </span>
            <RgSelect
              hideLabel
              label="Mức độ nghiêm trọng"
              id={`${formId}-severity`}
              error={decisionErrors?.severity}
              placeholder="Chưa xác định mức độ"
              value={severity}
              disabled={isSupervisor}
              onValueChange={val => { clearDecisionError?.('severity'); setSeverity(isSeverity(val) ? val : '') }}
              options={[{ value: '', label: 'Chưa xác định mức độ' }, ...SEVERITY_OPTIONS]}
            />
          </div>

          {/* 3. Thông Số Nhận Diện AI (Đã lược bỏ các mã UUID kỹ thuật nội bộ) */}
          <InfoGroup className="p-3 bg-[var(--surface-subtle)] rounded-[14px] border border-[var(--border)] space-y-2.5">
            {compact && (
              <summary className="cursor-pointer font-semibold text-[var(--accent-ink)]">
                Thông số AI {droneGpsError && '· Cần đọc lại GPS'}
              </summary>
            )}
            <div className="flex items-center justify-between">
              {!compact && (
                <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Thông Số Nhận Diện AI
                </span>
              )}
              {isBboxModified && !isSupervisor && onSaveBbox ? (
                <button
                  type="button"
                  disabled={isSavingBbox}
                  onClick={onSaveBbox}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] flex items-center gap-1 cursor-pointer shadow-2xs transition-colors"
                >
                  <Save aria-hidden="true" size={12}/>
                  <span>{isSavingBbox ? 'Đang lưu...' : 'Lưu tọa độ khung bao'}</span>
                </button>
              ) : defect.fixture_version && (
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/25 flex items-center gap-1">
                  <BadgeCheck aria-hidden="true" size={12} className="text-emerald-600 dark:text-emerald-400"/>
                  <span>Mô hình {defect.fixture_version}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {defect.source_kind === 'AI_DETECTION' && <div className="bg-[var(--surface-raised)] p-2 rounded-[10px] border border-[var(--border)]">
                <span className="text-[var(--text-muted)] block">Loại AI nhận diện</span>
                <strong>{aiTypeCode ? formatDefectTypeLabel(aiTypeCode) : 'Chưa có loại khiếm khuyết'}</strong>
              </div>}
              <div className="bg-[var(--surface-raised)] p-2 rounded-[10px] border border-[var(--border)]">
                <span className="text-[var(--text-muted)] text-[10px] block">Độ tin cậy AI:</span>
                <div className="font-mono font-bold text-[var(--foreground)] mt-0.5">
                  {defect.source_kind === 'AI_DETECTION' && Number.isFinite(defect.confidence_score)
                    ? `${Number((defect.confidence_score * 100).toFixed(2))}%` : 'Chưa có dữ liệu'}
                </div>
                <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">
                  Xác suất mô hình nhận diện
                </span>
              </div>

              {defect.timestamp_ms != null && (
                <div className="bg-[var(--surface-raised)] p-2 rounded-[10px] border border-[var(--border)]">
                  <span className="text-[var(--text-muted)] text-[10px] block">Mốc trong video:</span>
                  <div className="font-semibold text-[var(--text-secondary)] mt-0.5">
                    {(defect.timestamp_ms / 1000).toFixed(2)} giây
                  </div>
                </div>
              )}

              <div className="bg-[var(--surface-raised)] p-2 rounded-[10px] border border-[var(--border)]">
                <span className="text-[var(--text-muted)] block">{!defectGps && droneGps ? 'GPS Drone' : 'GPS khiếm khuyết'}</span>
                <div className="font-mono font-bold text-[var(--text-secondary)] mt-0.5">
                  {defectGps || droneGps || 'Chưa xác định'}
                </div>
                {droneGpsError && <p role="alert" className="text-rose-700">
                  {droneGpsError} <button type="button" onClick={onRetryGps} className="underline">Thử lại</button>
                </p>}
              </div>
            </div>
              {displayBbox && <details
                className={`p-2 rounded-[10px] border transition-colors ${
                  isBboxModified ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)]' : 'bg-[var(--surface-raised)] border-[var(--border)]'
                }`}
              >
                <summary className="cursor-pointer text-[var(--text-secondary)]">
                  Tọa độ khung bao
                </summary>
                <div className="font-mono font-bold text-[var(--foreground)] mt-0.5">
                  X, Y, rộng, cao: ({displayBbox.x.toFixed(2)}, {displayBbox.y.toFixed(2)},{' '}
                  {displayBbox.width.toFixed(2)}, {displayBbox.height.toFixed(2)})
                </div>
                {isBboxModified && (
                  <span className="text-[10px] font-semibold text-[var(--accent-ink)] block mt-0.5">
                    Đã chỉnh trên khung ảnh
                  </span>
                )}
              </details>}
          </InfoGroup>

          {/* 4. Ghi Chú / Ý Kiến Thẩm Định */}
          {defect.decision_kind && !isSupervisor ? (decisionReason && <div>
            <h4 className="mb-1.5 font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[11px]">Ý kiến thẩm định của PM</h4>
            <p className="whitespace-pre-wrap break-words text-xs text-[var(--foreground)]">{decisionReason}</p>
          </div>) : <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="block font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[11px]">
                {isSupervisor ? 'Ghi Chú Thẩm Định Kỹ Thuật' : 'Ý Kiến Thẩm Định Của PM'}{' '}
                {!isSupervisor && canDecideCandidate && <span className="text-rose-500">*</span>}
              </span>
              {!isSupervisor && canDecideCandidate && !notes.trim() && (
                <span className="text-[10px] text-[var(--danger)] font-semibold">(Bắt buộc nhập lý do)</span>
              )}
            </div>
            <RgTextarea
              hideLabel
              label={isSupervisor ? 'Ghi chú thẩm định kỹ thuật' : 'Ý kiến thẩm định của PM'}
              value={notes}
              disabled={isSupervisor || !canDecideCandidate}
              id={`${formId}-reason`}
              error={decisionErrors?.reason}
              onValueChange={val => { clearDecisionError?.('reason'); setNotes(val) }}
              rows={3}
              placeholder={
                isSupervisor
                  ? 'Chưa có ghi chú thẩm định...'
                  : 'Nhập lý do kết luận thẩm định (bắt buộc trước khi bấm Chấp nhận hoặc Báo sai)...'
              }
            />
          </div>}

          {/* Action Buttons ngắn gọn, rõ ràng */}
          {isSupervisor ? (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="p-3 bg-[var(--surface-subtle)] rounded-[12px] border border-[var(--border)] space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-[var(--foreground)] text-[11px] uppercase tracking-wider">
                  <ShieldCheck aria-hidden="true" size={16} className="text-emerald-600"/>
                  <span>Trạng Thái Hồ Sơ</span>
                </div>
                <p className="text-[var(--text-secondary)] text-xs leading-relaxed">
                  Trạng thái hiện tại: <strong className="text-[var(--foreground)]">{formatStatusVi(defect.status)}</strong>.
                  Giám sát kiểm tra trực quan khung nhận diện AI và so sánh ảnh đa kỳ đối chiếu thực tế.
                </p>
              </div>
            </div>
          ) : (defect.source_kind !== 'AI_DETECTION' || !defect.decision_kind && canDecideCandidate) && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              {defect.source_kind === 'AI_DETECTION' && <p className="text-xs text-[var(--text-secondary)]">Chưa xác nhận</p>}
              <div className="grid grid-cols-2 gap-2.5">
                {/* 1. Chấp nhận */}
                <Button
                  disabled={!notes.trim() || isSubmitting || !typeInCatalog || !isSeverity(severity)}
                  onClick={() => onVerify(DefectStatus.VERIFIED)}
                  className={`${actionClass} [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs`}
                  icon={<CircleCheck aria-hidden="true" size={18}/>}
                >
                  {isSubmitting ? 'Đang lưu...' : 'Chấp nhận'}
                </Button>

                {/* 2. Báo sai */}
                <Button
                  variant="secondary"
                  disabled={!notes.trim() || isSubmitting}
                  onClick={() => onVerify(DefectStatus.REJECTED)}
                  className={`${actionClass} text-rose-600 dark:text-rose-400 border-rose-500/25 hover:bg-rose-500/10 disabled:opacity-40 disabled:cursor-not-allowed`}
                  icon={<CircleX aria-hidden="true" size={18}/>}
                >
                  Báo sai
                </Button>
              </div>

              {recurrenceAction}

              {/* 3. Gom vào khiếm khuyết hiện hữu (Chỉ bật khi Backend đề xuất ứng viên khớp điều kiện) */}
              {defect.source_kind === 'AI_DETECTION' && onLinkRecurrence && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  aria-expanded={compact ? modalMode === 'LINK_EXISTING' : undefined}
                  onClick={() => {
                    if (!compact) setSelectedTargetDefectId('')
                    setComparisonOpen(modalMode !== 'LINK_EXISTING')
                  }}
                  className="w-full py-2 px-3 bg-[var(--surface-raised)] hover:bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)] font-bold rounded-[10px] text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Link2 aria-hidden="true" size={15} className="text-[var(--accent-ink)]"/>
                  <span>{compact ? 'Đối chiếu khiếm khuyết' : 'Gom vào lỗi hiện hữu'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MÀN HÌNH CHI TIẾT: GOM / LIÊN KẾT VỚI KHIẾM KHUYẾT HIỆN HỮU TRONG CSDL    */}
      {/* ========================================================================= */}
      {(() => {
        const linkFormBody = (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-[var(--foreground)] mb-1.5">
                Khiếm khuyết được đề xuất
              </label>
              {matchesLoading && <p role="status">Đang tìm khiếm khuyết…</p>}
              {matchesError && (
                <p role="alert" className="text-[var(--danger)]">
                  {matchesError}{' '}
                  <button
                    type="button"
                    className="underline text-[var(--accent-ink)]"
                    onClick={() => {
                      setSelectedTargetDefectId('')
                      onRetryMatches?.()
                    }}
                  >
                    Thử lại
                  </button>
                </p>
              )}
              {!matchesLoading && !matchesError && !candidateMatches.length && (
                <p className="text-[var(--text-muted)]">Chưa tìm thấy khiếm khuyết trong phạm vi đã tìm.</p>
              )}
              {!!candidateMatches.length && (
                <RgSelect
                  hideLabel
                  label="Khiếm khuyết được đề xuất"
                  id={`${formId}-target`}
                  error={decisionErrors?.target}
                  placeholder="Chọn khiếm khuyết"
                  disabled={isSubmitting}
                  value={selectedTargetDefectId}
                  onValueChange={val => { clearDecisionError?.('target'); setSelectedTargetDefectId(val) }}
                  options={[
                    { value: '', label: 'Chọn khiếm khuyết' },
                    ...candidateMatches.map(match => ({
                      value: match.defectId,
                      label: `DEF-${match.defectId.slice(0, 8).toUpperCase()} · Nhóm ưu tiên ${match.priorityGroup}`,
                    })),
                  ]}
                />
              )}
            </div>

            {selectedRecommendation && (
              <CandidateComparison
                key={selectedRecommendation.defectId}
                projectId={defect.project_id}
                match={selectedRecommendation}
                sourcePhoto={{ url: sourcePhotoUrl, error: sourcePhotoError }}
              />
            )}

            <div>
              <RgTextarea
                label="Ghi chú thẩm định khi gom lỗi:"
                value={linkNotes}
                maxLength={1000}
                id={`${formId}-linkReason`}
                error={decisionErrors?.linkReason}
                onValueChange={val => { clearDecisionError?.('linkReason'); setLinkNotes(val) }}
                rows={2}
                placeholder="Ghi chú căn cứ liên kết với khiếm khuyết hiện hữu..."
              />
            </div>

            <StickyFormFooter>
              <ArcButton type="button" variant="secondary" size="sm" onClick={() => setComparisonOpen(false)}>
                Hủy
              </ArcButton>
              <ArcButton
                type="button"
                size="sm"
                loading={isSubmitting}
                disabled={!selectedRecommendation?.version || !linkNotes.trim() || isSubmitting}
                onClick={handleConfirmLinkExisting}
                className="gap-1.5"
              >
                <Link2 aria-hidden="true" size={16}/>
                <span>Xác nhận gom</span>
              </ArcButton>
            </StickyFormFooter>
          </div>
        )

        if (compact) {
          return modalMode === 'LINK_EXISTING' && canDecideCandidate ? (
            <div className="min-w-0 rg-holo-card rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-bold text-[var(--foreground)]">Gom vào khiếm khuyết hiện hữu</span>
                <button
                  type="button"
                  aria-label="Đóng đối chiếu"
                  onClick={() => setComparisonOpen(false)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--foreground)] rounded cursor-pointer"
                >
                  <X aria-hidden="true" size={16}/>
                </button>
              </div>
              {linkFormBody}
            </div>
          ) : null
        }

        return (
          <PageModalSlot
            isOpen={modalMode === 'LINK_EXISTING'}
            onClose={() => setComparisonOpen(false)}
            breadcrumbs={[
              { label: 'Thẩm định khiếm khuyết' },
              { label: defect.code },
              { label: 'Gom vào khiếm khuyết hiện hữu' }
            ]}
            title="Gom vào khiếm khuyết hiện hữu"
            subtitle={`Liên kết ứng viên AI ${defect.code} vào hồ sơ khiếm khuyết đã có trong dự án`}
            backLabel="Quay lại hồ sơ thẩm định"
          >
            <div className="rg-holo-card p-5 space-y-4">
              {linkFormBody}
            </div>
          </PageModalSlot>
        )
      })()}
    </>
  )
}

export default DefectVerifyForm
