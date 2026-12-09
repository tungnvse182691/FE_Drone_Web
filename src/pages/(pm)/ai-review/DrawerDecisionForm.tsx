import { CaseClassification } from './CaseClassification'
import { ReportDefectIntake, type IntakeRepairSummary } from './ReportDefectIntake'
import type { ReportDecisionResult } from '../../../api/services/reportKeepNewCommands'
import type { CaseEvidenceRequestState } from './useCaseEvidenceRequest'
import React, { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { useAuthStore } from '../../../store/authStore'
import { useCaseReportMedia } from './useCaseReportMedia'

export interface DrawerDecisionFormProps {
  onDefectRecorded?: (message: string) => void
  sourceLabel?: string
  evidenceRequest?: CaseEvidenceRequestState
  selectedCase: TriageCase
  currentSeverity: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  setCurrentSeverity: (s: 'UNKNOWN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') => void
  currentUrgency?: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY'
  setCurrentUrgency?: (u: 'UNKNOWN' | 'NORMAL' | 'URGENT' | 'EMERGENCY') => void
  currentArea: number
  setCurrentArea: (a: number) => void
  currentDepth: number
  setCurrentDepth: (d: number) => void
  currentNotes: string
  setCurrentNotes: (n: string) => void
  isSupervisor?: boolean
  onOpenNoDefectModal: (c?: TriageCase) => void
  onConclusionOutOfScope: (c?: TriageCase) => void
  onOpenRequestSurveyModal: (c?: TriageCase) => void
  onOpenPublishModal: (c?: TriageCase) => void
  onNavigateFastTrack: (c: TriageCase) => void
}

export const DrawerDecisionForm: React.FC<DrawerDecisionFormProps> = ({
  onDefectRecorded,
  selectedCase,
  sourceLabel = selectedCase.source_label,
  evidenceRequest,
  currentSeverity,
  setCurrentSeverity,
  currentUrgency,
  setCurrentUrgency,
  currentArea,
  setCurrentArea,
  currentDepth,
  setCurrentDepth,
  isSupervisor = false,
  onOpenNoDefectModal,
  onConclusionOutOfScope,
  onOpenRequestSurveyModal,
  onOpenPublishModal,
  onNavigateFastTrack,
}) => {
  const epoch = useAuthStore(state => state.authEpoch)
  const media = useCaseReportMedia()
  const activeReportId = media?.caseId === selectedCase.id ? media.activeReportId : undefined
  const sourceScope = JSON.stringify([epoch, selectedCase.id, selectedCase.version, selectedCase.project_id])
  const [sourceDecisions, setSourceDecisions] = useState<{
    scope: string
    results: Record<string, ReportDecisionResult | null | undefined>
    reportId: string
    error?: string
  }>()
  const onSourceDecision = useCallback((reportId: string, result: ReportDecisionResult | null | undefined, error?: string) => {
    setSourceDecisions(previous => ({
      scope: sourceScope,
      results: { ...(previous?.scope === sourceScope ? previous.results : {}), [reportId]: result },
      reportId,
      error,
    }))
  }, [sourceScope])
  const currentSource = sourceDecisions?.scope === sourceScope ? sourceDecisions : undefined
  const activeSource = currentSource?.reportId === activeReportId ? currentSource : undefined
  const [repairSummary, setRepairSummary] = useState<IntakeRepairSummary>({
    hasRecordedDefect: false,
    defectClosed: false,
    hasActiveRepair: false,
    allAccepted: false,
  })
  const hasReportSources = !isSupervisor && !!selectedCase.project_id && !!selectedCase.report_ids?.length
  const reportIntake = (
    <ReportDefectIntake
      selectedCase={selectedCase}
      onRecorded={onDefectRecorded}
      onSourceDecision={onSourceDecision}
      onRepairSummary={setRepairSummary}
    />
  )
  const hasRecordedDefect = repairSummary.hasRecordedDefect || Boolean(selectedCase.defect_ids?.length)
  const canPublishProgress =
    !isSupervisor &&
    Boolean(selectedCase.project_id) &&
    (selectedCase.source === 'CITIZEN' || Boolean(selectedCase.report_ids?.length)) &&
    (Boolean(selectedCase.conclusion) || hasRecordedDefect)
  const navigate = useNavigate()
  const basePath = isSupervisor ? '/sup' : '/pm'

  return (
    <div className="space-y-3.5">
      {/* Supervisor Read-only Banner */}
      {isSupervisor && (
        <div className="bg-[var(--surface-muted)] border border-[var(--border)] rounded-lg p-2.5 flex items-start gap-2 text-[var(--foreground)] text-xs">
          <Icon name="visibility" size={16} className="text-[var(--text-secondary)] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[12px] text-[var(--foreground)]">Chế độ Giám sát (Chỉ đọc)</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Hồ sơ khiếm khuyết do Chỉ huy trưởng (PM) phụ trách thẩm định, phân loại kỹ thuật và lập đề xuất sửa chữa.
            </div>
          </div>
        </div>
      )}

      {/* Thông số kỹ thuật từ CSDL Candidate3 */}
      <div className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-3.5 grid grid-cols-2 gap-3 text-xs shadow-xs">
        <div>
          <span className="text-[var(--text-muted)] text-[11px] block font-medium">Nguồn tiếp nhận:</span>
          <span className="font-semibold text-[var(--foreground)] text-xs mt-0.5 block">{sourceLabel}</span>
        </div>
        <CaseClassification key={selectedCase.id} selectedCase={selectedCase}
          sourceDecisions={currentSource?.results}
          sourceDecisionError={activeSource?.error}
          classificationResolved={!hasReportSources || !!activeReportId && activeSource?.results[activeReportId] !== undefined} />
        {selectedCase.fixture_version && (
          <div>
            <span className="text-[var(--text-muted)] text-[11px] block font-medium">Mô hình nhận diện AI:</span>
            <span className="font-mono text-[var(--foreground)] text-xs mt-0.5 block">{selectedCase.fixture_version}</span>
          </div>
        )}
      </div>

      {evidenceRequest && <>
        {evidenceRequest.blockedReason && <p role="status" className="text-xs text-[var(--text-secondary)]">{evidenceRequest.blockedReason}</p>}
        {evidenceRequest.error && <p role="alert" className="text-xs text-[var(--danger)]">{evidenceRequest.error}</p>}
        {(evidenceRequest.message || evidenceRequest.comparison) && <p role="status" className="text-xs text-[var(--text-secondary)]">{evidenceRequest.message || evidenceRequest.comparison}</p>}
        {evidenceRequest.retry && <button type="button" disabled={evidenceRequest.busy} onClick={evidenceRequest.retry} className="text-xs underline">{evidenceRequest.retryLabel}</button>}
        {evidenceRequest.read && <button type="button" disabled={evidenceRequest.busy} onClick={evidenceRequest.read} className="text-xs underline">Đọc lại hồ sơ để đối chiếu</button>}
        {evidenceRequest.accept && <button type="button" disabled={evidenceRequest.busy} onClick={evidenceRequest.accept} className="text-xs underline">Giữ lý do, tiếp tục với hồ sơ vừa đọc</button>}
      </>}
      {/* Decision Action Buttons or Status Card for Supervisor */}
      {isSupervisor ? (
        <div className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg p-3 space-y-2">
          <div className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
            Kết luận thẩm định kỹ thuật:
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {selectedCase.conclusion === 'NEEDS_EVIDENCE' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25">
                <Icon name="straighten" size={14} className="text-blue-600 dark:text-blue-400" />
                Chờ bổ sung bằng chứng
              </span>
            )}
            {selectedCase.conclusion === 'DEFECT_FOUND' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                <Icon name="check_circle" size={14} className="text-emerald-600 dark:text-emerald-400" />
                Xác minh có khiếm khuyết (Hợp lệ)
              </span>
            )}
            {selectedCase.conclusion === 'NO_DEFECT' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                <Icon name="cancel" size={14} className="text-rose-600 dark:text-rose-400" />
                Không có khiếm khuyết (Báo sai)
              </span>
            )}
            {selectedCase.conclusion === 'OUT_OF_SCOPE' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                <Icon name="warning" size={14} className="text-amber-600 dark:text-amber-400" />
                Ngoài phạm vi bảo hành
              </span>
            )}
            {!selectedCase.conclusion && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border)]">
                <Icon name="hourglass_empty" size={14} className="text-[var(--text-muted)]" />
                {selectedCase.case_status === 'UNASSIGNED' ? 'Chờ Giám sát điều phối' : 'Chưa có kết luận hồ sơ'}
              </span>
            )}
          </div>
          {selectedCase.is_published && (
            <div className="text-[11px] text-sky-700 dark:text-sky-300 flex items-center gap-1 pt-1.5 border-t border-[var(--border-subtle)]">
              <Icon name="campaign" size={14} className="text-sky-600 dark:text-sky-400" />
              <span>Đã công bố tiến độ cho người dân{selectedCase.published_at ? ` (${selectedCase.published_at})` : ''}</span>
            </div>
          )}
        </div>
      ) : !selectedCase.project_id ? (
        /* Khi ca chưa được Supervisor gán vào dự án mà PM phụ trách */
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
            <Icon name="hourglass_empty" size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Chờ Giám sát (Supervisor) điều phối dự án</span>
          </div>
          <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
            Phản ánh hiện trường cần được Giám sát điều phối vào dự án cụ thể trước khi Chỉ huy trưởng (PM) có thẩm quyền kết luận thẩm định.
          </p>
        </div>
      ) : selectedCase.conclusion ? (
        /* Khi hồ sơ đã có kết luận thẩm định: Hiển thị trạng thái rõ ràng */
        <div className="space-y-3 pt-1">
          {!!selectedCase.report_ids?.length && reportIntake}
          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-3.5 space-y-2.5">
            <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center justify-between">
              <span>Kết luận thẩm định kỹ thuật</span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/25">
                Đã ghi nhận
              </span>
            </div>

            <div className="flex items-center gap-2">
              {selectedCase.conclusion === 'NEEDS_EVIDENCE' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-500/10 px-3 py-1.5 rounded-lg border border-blue-500/25 w-full">
                  <Icon name="straighten" size={16} className="text-blue-600 dark:text-blue-400" />
                  <span>Chờ bổ sung bằng chứng</span>
                </div>
              )}
              {selectedCase.conclusion === 'DEFECT_FOUND' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/25 w-full">
                  <Icon name="check_circle" size={16} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Xác minh có khiếm khuyết (Hợp lệ)</span>
                </div>
              )}
              {selectedCase.conclusion === 'NO_DEFECT' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/25 w-full">
                  <Icon name="cancel" size={16} className="text-rose-600 dark:text-rose-400" />
                  <span>Không có khiếm khuyết (Báo sai)</span>
                </div>
              )}
              {selectedCase.conclusion === 'OUT_OF_SCOPE' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/25 w-full">
                  <Icon name="warning" size={16} className="text-amber-600 dark:text-amber-400" />
                  <span>Ngoài phạm vi bảo hành</span>
                </div>
              )}
            </div>

            {(selectedCase.conclusion_reason || selectedCase.pm_notes) && (
              <div className="text-xs text-[var(--foreground)] bg-[var(--surface-raised)] p-2.5 rounded-lg border border-[var(--border)] leading-relaxed">
                <span className="font-semibold text-[var(--foreground)] block text-[11px] mb-0.5">Lý do thẩm định ghi nhận:</span>
                {selectedCase.conclusion_reason || selectedCase.pm_notes}
              </div>
            )}

            {/* Nút công bố cho người dân nếu là ca phản ánh người dân */}
            {(selectedCase.source === 'CITIZEN' || !!selectedCase.report_ids?.length) && !isSupervisor && (
              <div className="pt-2 border-t border-[var(--border)] flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenPublishModal(selectedCase)}
                  className="px-3 py-2 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-xs font-bold transition-all border border-sky-500/25 flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="campaign" size={15} />
                  <span>{selectedCase.is_published ? 'Cập nhật thông báo cho người dân' : 'Công bố tiến độ cho người dân'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Khi hồ sơ chưa có kết luận Case: hiển thị ghi nhận phản ánh, công bố tiến độ nếu đã có Defect, và chỉ hiện Báo sai / Bổ sung bằng chứng khi chưa ghi nhận Defect */
        <div className="space-y-2.5 pt-1">
          {reportIntake}
          {canPublishProgress && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                data-testid="open-publish-progress-btn"
                onClick={() => onOpenPublishModal(selectedCase)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${
                  repairSummary.allAccepted
                    ? 'bg-[#f97316] hover:bg-[#ea580c] text-white border-[#ea580c] shadow-xs'
                    : 'bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/25'
                }`}
              >
                <Icon name="campaign" size={15} />
                <span>
                  {repairSummary.allAccepted
                    ? 'Công bố kết quả cho người dân'
                    : selectedCase.is_published
                      ? 'Cập nhật tiến độ cho người dân'
                      : 'Công bố tiến độ cho người dân'}
                </span>
              </button>
            </div>
          )}
          {!hasRecordedDefect && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {selectedCase.case_status === 'OPEN' && <button
                type="button"
                onClick={() => onOpenRequestSurveyModal(selectedCase)}
                disabled={!!evidenceRequest?.busy || !!evidenceRequest?.pending || !!evidenceRequest?.blockedReason}
                className="rg-btn text-xs"
              >
                Yêu cầu bổ sung bằng chứng
              </button>}
              <button
                type="button"
                onClick={() => onOpenNoDefectModal(selectedCase)}
                disabled={selectedCase.case_status !== 'OPEN' || !selectedCase.project_id || !!evidenceRequest?.busy || !!evidenceRequest?.pending}
                className="border px-3 py-2.5 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer bg-[var(--surface-raised)] border-[var(--border)] hover:bg-rose-500/10 text-rose-600 dark:text-rose-400"
                title="Không có khiếm khuyết (Báo sai)"
              >
                <Icon name="close" size={15} />
                <span>Báo sai (Không có lỗi)</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
