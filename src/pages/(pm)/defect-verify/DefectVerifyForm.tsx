import React, { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { Defect } from '../../../types/domain'
import { DefectStatus, Severity, DefectType } from '../../../types/enums'
import { SEVERITY_OPTIONS, isSeverity } from '../../../utils/severity'
import {
  CandidateMatchItemDto,
  formatDefectTypeLabel
} from '../../../api/services/surveyService'
import { detectionBoxStyle } from '../drone-review/droneTelemetry'
import { CandidateComparison } from '../ai-review/CandidateComparison'

interface DefectVerifyFormProps {
  defect: Defect
  compact?: boolean
  onComparisonOpen?: (open: boolean) => void
  currentType?: DefectType | string
  onTypeChange?: (val: DefectType | string) => void
  aiTypeCode?: string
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

  return (
    <>
      <div className={compact ? 'min-w-0 rounded-xl border border-brand-border bg-brand-surface p-3' : 'rounded-[20px] border-[1.5px] border-[#E2E5E9] bg-white p-5 shadow-2xs overflow-hidden relative'}>
        {!compact && <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#C9A227] via-[#1E40AF] to-slate-200" />}
        <div className="flex items-center gap-2.5 pb-3 mb-3 border-b border-brand-border">
          <div className="w-8 h-8 rounded-[10px] bg-amber-50 border border-amber-200/60 flex items-center justify-center text-[#C9A227] shrink-0">
            <Icon name={isSupervisor ? 'verified_user' : 'rate_review'} size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1A1D20]">
              {isSupervisor ? 'Thẩm tra kỹ thuật khiếm khuyết' : 'Quyết định thẩm định'}
            </h2>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          {/* Supervisor Read-only Banner */}
          {isSupervisor && (
            <div className="bg-slate-50 border border-slate-200 rounded-[12px] p-3 flex items-start gap-2.5 text-slate-800 text-xs">
              <Icon name="visibility" size={16} className="text-[#2D3748] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[12px] text-[#1A1D20]">Chế độ Giám sát (Chỉ đọc)</div>
                <div className="text-[11px] text-slate-600 mt-0.5">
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
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : defect.decision_kind === 'LINK_EXISTING'
                  ? 'bg-amber-50/70 border-amber-300 text-amber-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <Icon
                    name={
                      defect.decision_kind === 'REJECT'
                        ? 'cancel'
                        : defect.decision_kind === 'LINK_EXISTING'
                        ? 'link'
                        : 'check_circle'
                    }
                    size={18}
                    className={
                      defect.decision_kind === 'REJECT'
                        ? 'text-rose-600 shrink-0 mt-0.5'
                        : defect.decision_kind === 'LINK_EXISTING'
                        ? 'text-amber-700 shrink-0 mt-0.5'
                        : 'text-emerald-600 shrink-0 mt-0.5'
                    }
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[12px]">
                      {defect.decision_kind === 'LINK_EXISTING'
                        ? 'Đã gom vào hồ sơ khiếm khuyết cũ'
                        : `Trạng thái thẩm định: ${decisionKindVi}`}
                    </div>
                    {defect.decision_kind === 'LINK_EXISTING' && defect.linked_defect_id && (
                      <div className="text-[11px] mt-0.5 font-mono text-slate-700">
                        Mã hồ sơ đích:{' '}
                        <strong className="text-slate-900 font-bold">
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
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Icon name="link_off" size={14} className="text-amber-700" />
                    <span>{isSubmitting ? 'Đang xử lý…' : 'Tách ra (Hủy gom)'}</span>
                  </button>
                )}
              </div>
              {defect.decision_kind === 'LINK_EXISTING' && defect.linked_defect_id && (
                <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-amber-900">
                    Ứng viên AI này được lưu trữ làm bằng chứng bổ sung cho hồ sơ #DEF-
                    {defect.linked_defect_id.slice(0, 8).toUpperCase()}.
                  </span>
                  <a
                    href={`/pm/defects/${defect.linked_defect_id}/verify-a`}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 transition-colors shadow-2xs"
                  >
                    <Icon name="visibility" size={13} />
                    <span>Xem hồ sơ #DEF</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* 1. Phân Loại Khiếm Khuyết (Hỗ trợ danh mục chuẩn TCVN & Tự nhập loại lỗi) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
                {defect.source_kind === 'AI_DETECTION' ? 'Phân loại của PM' : 'Loại Khiếm Khuyết Mặt Đường'}
              </label>
              {isTypeAdjusted && (
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                  Đã đổi: {origTypeLabel} → {effectiveTypeLabel}
                </span>
              )}
            </div>
            {isSupervisor ? (
              <p className="px-3 py-2 bg-slate-50 border border-[#E2E5E9] rounded-[10px] font-semibold text-slate-800 opacity-80">{effectiveType ? effectiveTypeLabel : 'Chưa có dữ liệu'}</p>
            ) : (
              <>
                <select
                  aria-label="Loại khiếm khuyết mặt đường"
                  value={typeInCatalog ? effectiveType : ''}
                  disabled={!typeCatalog || typeCatalog.status !== 'ready' || !typeCatalog.items.length}
                  onChange={(e) => onTypeChange && onTypeChange(e.target.value)}
                  className={`w-full px-3 py-2 bg-white border rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#C9A227] font-semibold text-slate-800 transition-colors cursor-pointer disabled:cursor-default disabled:bg-slate-50 ${isTypeAdjusted ? 'border-amber-400 bg-amber-50/20' : 'border-[#E2E5E9]'}`}
                >
                  <option value="">
                    {!typeCatalog || typeCatalog.status === 'loading' ? 'Đang tải danh mục loại khiếm khuyết…' : typeCatalog.status === 'error' ? 'Lỗi tải danh mục' : !typeCatalog.items.length ? 'Danh mục chưa có loại hiệu lực' : 'Chọn loại khiếm khuyết'}
                  </option>
                  {typeCatalog?.items.map(t => <option key={t.code} value={t.code}>{formatDefectTypeLabel(t.code)}</option>)}
                </select>
                {typeCatalog?.status === 'error' && (
                  <p role="alert" className="text-[11px] text-rose-700">{typeCatalog.error} <button type="button" onClick={typeCatalog.retry} className="underline">Thử lại</button></p>
                )}
                {typeCatalog?.status === 'ready' && !!effectiveType && !typeInCatalog && (
                  <p role="alert" className="text-[11px] text-amber-800">Mã loại hiện tại "{effectiveType}" không có trong danh mục hiệu lực. Hãy chọn loại hợp lệ; hệ thống không tự đổi mã.</p>
                )}
                {typeCatalog?.status === 'ready' && !effectiveType && (
                  <p className="text-[11px] text-slate-500">Bản ghi chưa có mã loại; hãy chọn từ danh mục.</p>
                )}
              </>
            )}
          </div>

          {/* 2. Mức Độ Nghiêm Trọng */}
          <div>
            <label className="block font-semibold text-slate-700 uppercase tracking-wider text-[11px] mb-1.5">
              Mức Độ Nghiêm Trọng (Cảm quan qua ảnh Drone)
            </label>
            <select
              aria-label="Mức độ nghiêm trọng"
              value={severity}
              disabled={isSupervisor}
              onChange={(e) => setSeverity(isSeverity(e.target.value) ? e.target.value : '')}
              className="w-full px-3 py-2 bg-white border border-[#E2E5E9] rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#C9A227] font-medium disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-default transition-colors"
            >
              <option value="">Chưa xác định mức độ</option>
              {SEVERITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          {/* 3. Thông Số Nhận Diện AI (Đã lược bỏ các mã UUID kỹ thuật nội bộ) */}
          <InfoGroup className="rounded-lg border border-brand-border bg-brand-surfaceAlt p-2.5 space-y-2">
            {compact && <summary className="cursor-pointer font-semibold text-brand-navy">Thông số AI {droneGpsError && '· Cần đọc lại GPS'}</summary>}
            <div className="flex items-center justify-between">
              {!compact && <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Thông Số Nhận Diện AI
              </span>}
              {isBboxModified && !isSupervisor && onSaveBbox ? (
                <button
                  type="button"
                  disabled={isSavingBbox}
                  onClick={onSaveBbox}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#C9A227] hover:bg-[#8C6D1F] text-white flex items-center gap-1 cursor-pointer shadow-2xs transition-colors"
                >
                  <Icon name="save" size={12} />
                  <span>{isSavingBbox ? 'Đang lưu...' : 'Lưu tọa độ khung bao'}</span>
                </button>
              ) : defect.fixture_version && (
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border text-emerald-800 bg-emerald-50 border-emerald-200 flex items-center gap-1">
                  <Icon name="verified" size={12} className="text-emerald-700" />
                  <span>Mô hình {defect.fixture_version}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {defect.source_kind === 'AI_DETECTION' && <div className="bg-white p-2 rounded-[10px] border border-slate-200">
                <span className="text-slate-500 block">Loại AI nhận diện</span>
                <strong>{aiTypeCode ? formatDefectTypeLabel(aiTypeCode) : 'Chưa có loại khiếm khuyết'}</strong>
              </div>}
              {displayBbox && <div
                className={`p-2 rounded-[10px] border transition-colors ${
                  isBboxModified ? 'bg-amber-50/60 border-amber-300' : 'bg-white border-slate-200'
                }`}
              >
                <span className="text-slate-400 text-[10px] block">
                  Tọa độ khung bao (X, Y, Rộng, Cao):
                </span>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  ({displayBbox.x.toFixed(2)}, {displayBbox.y.toFixed(2)},{' '}
                  {displayBbox.width.toFixed(2)}, {displayBbox.height.toFixed(2)})
                </div>
                {isBboxModified && (
                  <span className="text-[10px] font-semibold text-amber-700 block mt-0.5">
                    Đã chỉnh trên khung ảnh
                  </span>
                )}
              </div>}

              <div className="bg-white p-2 rounded-[10px] border border-slate-200">
                <span className="text-slate-400 text-[10px] block">Độ tin cậy AI:</span>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  {defect.source_kind === 'AI_DETECTION' && Number.isFinite(defect.confidence_score)
                    ? `${Number((defect.confidence_score * 100).toFixed(2))}%` : 'Chưa có dữ liệu'}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Xác suất mô hình nhận diện
                </span>
              </div>

              {defect.timestamp_ms != null && <div className="bg-white p-2 rounded-[10px] border border-slate-200">
                <span className="text-slate-400 text-[10px] block">Mốc trong video</span>
                <div className="font-semibold text-slate-700 mt-0.5">
                  {(defect.timestamp_ms / 1000).toFixed(2)} giây
                </div>
              </div>}

              <div className="bg-white p-2 rounded-[10px] border border-slate-200">
                <span className="text-slate-500 block">{!defectGps && droneGps ? 'GPS Drone' : 'GPS khiếm khuyết'}</span>
                <div className="font-mono font-bold text-slate-700 mt-0.5">
                  {defectGps || droneGps || 'Chưa xác định'}
                </div>
                {droneGpsError && <p role="alert" className="text-rose-700">
                  {droneGpsError} <button type="button" onClick={onRetryGps} className="underline">Thử lại</button>
                </p>}
              </div>
            </div>
          </InfoGroup>

          {/* 4. Ghi Chú / Ý Kiến Thẩm Định */}
          {defect.decision_kind && !isSupervisor ? (decisionReason && <div>
            <h4 className="mb-1.5 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">Ý kiến thẩm định của PM</h4>
            <p className="whitespace-pre-wrap break-words text-xs text-slate-700">{decisionReason}</p>
          </div>) : <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
                {isSupervisor ? 'Ghi Chú Thẩm Định Kỹ Thuật' : 'Ý Kiến Thẩm Định Của PM'}{' '}
                {!isSupervisor && canDecideCandidate && <span className="text-red-500">*</span>}
              </label>
              {!isSupervisor && canDecideCandidate && !notes.trim() && (
                <span className="text-[10px] text-red-500 font-semibold">(Bắt buộc nhập lý do)</span>
              )}
            </div>
            <textarea
              aria-label="Ý kiến thẩm định"
              value={notes}
              disabled={isSupervisor || !canDecideCandidate}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className={`w-full px-3 py-2 bg-white border rounded-[10px] focus:outline-none focus:ring-1 font-medium disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors ${
                !isSupervisor && canDecideCandidate && !notes.trim()
                  ? 'border-red-300 focus:ring-red-400 bg-red-50/20'
                  : 'border-[#E2E5E9] focus:ring-[#C9A227]'
              }`}
              placeholder={
                isSupervisor
                  ? 'Chưa có ghi chú thẩm định...'
                  : 'Nhập lý do kết luận thẩm định (bắt buộc trước khi bấm Chấp nhận hoặc Báo sai)...'
              }
            />
          </div>}

          {/* Action Buttons ngắn gọn, rõ ràng */}
          {isSupervisor ? (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="p-3 bg-slate-50 rounded-[12px] border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                  <Icon name="verified_user" size={16} className="text-emerald-600" />
                  <span>Trạng Thái Hồ Sơ</span>
                </div>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Trạng thái hiện tại: <strong className="text-slate-900">{formatStatusVi(defect.status)}</strong>.
                  Giám sát kiểm tra trực quan khung nhận diện AI và so sánh ảnh đa kỳ đối chiếu thực tế.
                </p>
              </div>
            </div>
          ) : (defect.source_kind !== 'AI_DETECTION' || !defect.decision_kind && canDecideCandidate) && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              {defect.source_kind === 'AI_DETECTION' && <p className="text-xs text-slate-600">Chưa xác nhận</p>}
              <div className="grid grid-cols-2 gap-2.5">
                {/* 1. Chấp nhận */}
                <Button
                  disabled={!notes.trim() || isSubmitting || !typeInCatalog || !isSeverity(severity)}
                  onClick={() => onVerify(DefectStatus.VERIFIED)}
                  className={`${actionClass} bg-[#C9A227] hover:bg-[#8C6D1F] text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs`}
                  icon={<Icon name="check_circle" size={18} />}
                >
                  {isSubmitting ? 'Đang lưu...' : 'Chấp nhận'}
                </Button>

                {/* 2. Báo sai */}
                <Button
                  variant="outline"
                  disabled={!notes.trim() || isSubmitting}
                  onClick={() => onVerify(DefectStatus.REJECTED)}
                  className={`${actionClass} text-[#E5484D] border-rose-200 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed`}
                  icon={<Icon name="cancel" size={18} />}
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
                  className="w-full py-2 px-3 bg-white hover:bg-amber-50 text-[#8C6D1F] border border-amber-300 font-bold rounded-[10px] text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Icon name="link" size={15} className="text-[#C9A227]" />
                  <span>{compact ? 'Đối chiếu khiếm khuyết' : 'Gom vào lỗi hiện hữu'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: GOM / LIÊN KẾT VỚI KHIẾM KHUYẾT HIỆN HỮU TRONG CSDL                 */}
      {/* ========================================================================= */}
      {modalMode === 'LINK_EXISTING' && (canDecideCandidate || !compact) && (
        <div className={compact ? 'min-w-0' : 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs'}>
          <div className={compact ? 'min-w-0 rounded-xl border border-brand-border bg-brand-surface p-3 space-y-3' : 'bg-white rounded-[20px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl border-[1.5px] border-[#E2E5E9] space-y-4 relative'}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-[10px] bg-amber-50 text-[#C9A227] border border-amber-200">
                  <Icon name="link" size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1A1D20]">
                    Gom vào khiếm khuyết hiện hữu
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Liên kết ứng viên AI {defect.code} vào hồ sơ khiếm khuyết đã có trong dự án
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng đối chiếu"
                onClick={() => setComparisonOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-[8px] cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Khiếm khuyết được đề xuất
                </label>
                {matchesLoading && <p role="status">Đang tìm khiếm khuyết…</p>}
                {matchesError && <p role="alert" className="text-rose-700">{matchesError} <button type="button" className="underline" onClick={() => { setSelectedTargetDefectId(''); onRetryMatches?.() }}>Thử lại</button></p>}
                {!matchesLoading && !matchesError && !candidateMatches.length && <p>Chưa tìm thấy khiếm khuyết trong phạm vi đã tìm.</p>}
                {!!candidateMatches.length && <select
                  aria-label="Khiếm khuyết được đề xuất"
                  disabled={isSubmitting}
                  value={selectedTargetDefectId}
                  onChange={(e) => setSelectedTargetDefectId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2E5E9] rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#C9A227] font-medium"
                >
                  <option value="">Chọn khiếm khuyết</option>
                  {candidateMatches.map(match => (
                    <option key={match.defectId} value={match.defectId}>
                      DEF-{match.defectId.slice(0, 8).toUpperCase()} · Nhóm ưu tiên {match.priorityGroup}
                    </option>
                  ))}
                </select>}
              </div>

              {selectedRecommendation && (
                <CandidateComparison key={selectedRecommendation.defectId} projectId={defect.project_id}
                  match={selectedRecommendation} sourcePhoto={{ url: sourcePhotoUrl, error: sourcePhotoError }} />
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú thẩm định khi gom lỗi:
                </label>
                <textarea
                  value={linkNotes}
                  maxLength={1000}
                  onChange={(e) => setLinkNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-white border border-[#E2E5E9] rounded-[10px] focus:outline-none focus:ring-1 focus:ring-[#C9A227]"
                  placeholder="Ghi chú căn cứ liên kết với khiếm khuyết hiện hữu..."
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setComparisonOpen(false)}
                className="px-3.5 py-2 rounded-[10px] text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!selectedRecommendation?.version || !linkNotes.trim() || isSubmitting}
                onClick={handleConfirmLinkExisting}
                className="px-4 py-2 bg-[#C9A227] hover:bg-[#8C6D1F] text-white rounded-[10px] text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-2xs disabled:opacity-40"
              >
                <Icon name="link" size={16} />
                <span>Xác nhận gom</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default DefectVerifyForm
