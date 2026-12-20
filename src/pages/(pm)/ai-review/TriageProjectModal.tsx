import type { TriageGeometryPins } from '../../../api/services/triageGeometryService'
import { useAuthStore } from '../../../store/authStore'
import { TriageGeometryScope } from './TriageGeometryScope'
import { useCaseNavigationState } from './CaseNavigationGuard'
import React, { useState, useEffect } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { useCaseReportMedia, evidenceGps } from './useCaseReportMedia'
import { routingMapService, routingError } from '../../../api/services/routingMapService'
import { formatKmTrunc2 } from './drawerPresentation'

export interface TriageGrounds { reportId: string; evidenceId?: string; roadSectionId?: string; routingEvaluationVersion?: string }

export interface TriageProjectModalProps {
  assignedCase?: boolean
  isOpen: boolean
  onClose: () => void
  targetTriageCase: TriageCase | null
  projects: { id: string; code: string; name: string; start_km?: number; end_km?: number }[]
  projectsLoading?: boolean
  projectsError?: string
  onRetryProjects?: () => void
  busy?: boolean
  error?: string
  held?: boolean
  initialInput?: {verificationMethod?: string | null; reason?: string | null}
  retryLabel?: string
  onRetry?: ()=>void
  onReview?: ()=>void
  onAcceptReviewed?: ()=>void
  comparison?: string
  selectedProjectId: string
  setSelectedProjectId: (id: string) => void
  onConfirmTriageProject: (
    verificationMethod: 'FIELD' | 'DRONE' | 'EXISTING_EVIDENCE',
    reason: string,
    geometryPins?: TriageGeometryPins,
    grounds?: TriageGrounds
  ) => void
}

export const TriageProjectModal: React.FC<TriageProjectModalProps> = ({
  assignedCase = false,
  projectsLoading = false, projectsError = '', onRetryProjects,
  busy = false, error = '', held = false, initialInput, retryLabel, onRetry, onReview, onAcceptReviewed, comparison = '',
  isOpen,
  onClose,
  targetTriageCase,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  onConfirmTriageProject,
}) => {
  const [verificationMethod, setVerificationMethod] = useState<'FIELD' | 'DRONE' | 'EXISTING_EVIDENCE' | ''>('')
  const [reason, setReason] = useState<string>('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const geometryScope = `${useAuthStore(s => s.authEpoch)}:${targetTriageCase?.id}:${selectedProjectId}:${isOpen}`
  const [geometrySelection, setGeometrySelection] = useState<{scope:string; required:boolean; pins?:TriageGeometryPins}>({scope:'',required:false})
  const requiresDefectScope = assignedCase || geometrySelection.scope === geometryScope && geometrySelection.required
  const geometryPins = geometrySelection.scope === geometryScope ? geometrySelection.pins : undefined
  useEffect(() => { setGeometrySelection({scope:geometryScope,required:false}) }, [geometryScope])

  const media = useCaseReportMedia()
  const caseMedia = media?.caseId === targetTriageCase?.id ? media : null
  const selectedReport = caseMedia?.selected
    ? caseMedia.reports.find(report => report.reportId === caseMedia.selected?.reportId)
    : caseMedia?.reports.length === 1 ? caseMedia.reports[0] : undefined
  const selectedReportNumber = selectedReport && caseMedia ? caseMedia.reports.indexOf(selectedReport) + 1 : undefined
  const groundsMedia = !assignedCase && isOpen && !!media && media.caseId === targetTriageCase?.id && !media.reportsLoading && !media.reportsError ? media.selected : null
  const gps = evidenceGps(groundsMedia?.evidence)
  const [useGrounds, setUseGrounds] = useState(true), [useEval, setUseEval] = useState(false), [roadId, setRoadId] = useState('')
  useCaseNavigationState(isOpen && !held && Boolean(reason || verificationMethod || geometryPins || useEval || !useGrounds || !assignedCase && selectedProjectId), Boolean(isOpen && busy))
  const evalKey = groundsMedia ? `${geometryScope}:${groundsMedia.reportId}:${groundsMedia.evidence.evidenceId}:${geometryPins?.geometryVersion || ''}` : ''
  const [evalState, setEvalState] = useState<{key: string; version?: string; complete?: boolean; candidateCount?: number; missingReasons?: string[]; error?: string; loading?: boolean}>({key: ''})
  useEffect(() => {
    if (!useGrounds || !useEval || !groundsMedia || !gps.located || !geometryPins || !targetTriageCase) { setEvalState({key: ''}); return }
    const controller = new AbortController(), key = evalKey
    setEvalState({key, loading: true})
    routingMapService.readCandidates(targetTriageCase.id, groundsMedia.reportId, groundsMedia.evidence.evidenceId, controller.signal)
      .then(r => {
        if (!controller.signal.aborted) {
          setEvalState({
            key,
            version: r.evaluationVersion,
            complete: r.completeness === 'COMPLETE',
            candidateCount: r.candidates.length,
            missingReasons: r.missingReasons || [],
          })
        }
      })
      .catch(e => { if (!controller.signal.aborted) setEvalState({key, error: routingError(e)}) })
    return () => controller.abort()
  }, [useGrounds, useEval, evalKey, gps.located, geometryPins?.geometryVersion])
  const evalReady = evalState.key === evalKey && !!evalState.version && !evalState.loading
  const evalBlocking = useGrounds && useEval && !!groundsMedia && !evalReady
  useEffect(()=>{if(isOpen){setUseGrounds(true);setUseEval(false)}},[isOpen,targetTriageCase?.id])
  useEffect(()=>{if(isOpen){setVerificationMethod(initialInput?.verificationMethod as any || '');setReason(initialInput?.reason || '');setSubmitAttempted(false)}},[isOpen,targetTriageCase?.id])
  const modalBodyRef = React.useRef<HTMLDivElement>(null)
  if (!isOpen || !targetTriageCase) return null

  const selectedProj = projects.find((p) => p.id === selectedProjectId)
  const trimmedReason = reason.trim()
  const projectErr = submitAttempted && !selectedProj ? 'Vui lòng chọn dự án bảo hành phụ trách.' : ''
  const geometryErr = submitAttempted && requiresDefectScope && !geometryPins ? 'Vui lòng chọn đầy đủ tuyến và bộ phân đoạn đã công bố.' : ''
  const methodErr = submitAttempted && !verificationMethod ? 'Vui lòng chọn phương thức xác minh.' : ''
  const reasonErr = submitAttempted && !trimmedReason
    ? 'Vui lòng nhập lý do điều phối.'
    : trimmedReason.length > 1000
      ? `Lý do tối đa 1.000 ký tự (đang nhập ${trimmedReason.length}).`
      : ''

  const handleConfirm = () => {
    setSubmitAttempted(true)
    if (requiresDefectScope && !geometryPins || evalBlocking || projectsLoading || projectsError || busy || held || !selectedProj || !verificationMethod || !trimmedReason || trimmedReason.length > 1000) {
      requestAnimationFrame(() => {
        const invalidEl = modalBodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-testid^="triage-err-"]')
        invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (invalidEl && typeof invalidEl.focus === 'function') invalidEl.focus()
      })
      return
    }
    const pins = requiresDefectScope ? geometryPins : undefined
    const grounds: TriageGrounds | undefined = useGrounds && groundsMedia ? {reportId: groundsMedia.reportId, evidenceId: groundsMedia.evidence.evidenceId, ...(pins && roadId ? {roadSectionId: roadId} : {}), ...(useEval && evalReady ? {routingEvaluationVersion: evalState.version} : {})} : undefined
    onConfirmTriageProject(verificationMethod, reason, pins, grounds)
  }

  return (
    <PageModalSlot
      isOpen={isOpen && Boolean(targetTriageCase)}
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: busy ? undefined : onClose },
        { label: assignedCase ? 'Cập nhật phạm vi hồ sơ' : 'Điều phối vào dự án' },
      ]}
      title={assignedCase ? 'Cập nhật phương thức và phạm vi hồ sơ' : 'Điều phối phản ánh vào dự án'}
      subtitle={targetTriageCase ? `${targetTriageCase.code} · ${targetTriageCase.defect_title}` : undefined}
      backLabel="Quay lại"
    >
      {targetTriageCase && (
      <div ref={modalBodyRef} className="w-full max-w-5xl rg-holo-card p-5 sm:p-6 space-y-4">

        {/* Form Body */}
        <fieldset disabled={busy || held} className="space-y-4 text-xs border-0 p-0 m-0 min-w-0">
          {/* Hồ sơ phản ánh tiếp nhận gốc */}
          <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[var(--foreground)]">Hồ sơ phản ánh tiếp nhận:</span>
            </div>

            <div className="flex gap-3">
              {/* Thumbnail ảnh hiện trường người dân gửi (nếu có) */}
              {targetTriageCase.image_url && (
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-[var(--border)] shrink-0 bg-[var(--surface-muted)] shadow-2xs">
                  <img
                    src={targetTriageCase.image_url}
                    alt={targetTriageCase.defect_title}
                    className="w-full h-full object-cover"

                  />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span className="font-bold text-[var(--foreground)] truncate">{targetTriageCase.defect_title}</span>
                </div>
                {targetTriageCase.description && (
                  <p className="text-[var(--text-secondary)] text-[11px] italic bg-[var(--surface-raised)] p-1.5 rounded border border-[var(--border)] line-clamp-2">
                    "{targetTriageCase.description}"
                  </p>
                )}
                <div className="text-[10px] text-[var(--text-muted)] pt-0.5">
                  {caseMedia?.reportsLoading ? <span role="status">Đang đọc phản ánh…</span>
                    : caseMedia?.reportsError ? <span role="alert">{caseMedia.reportsError.startsWith('Bạn không có quyền') ? 'Bạn không có quyền đọc phản ánh.' : 'Không tải được phản ánh.'} <button type="button" onClick={caseMedia.retry} className="underline">Thử lại</button></span>
                    : selectedReport ? <>Người gửi: {selectedReport.reporterDisplayName?.trim() || 'Chưa có thông tin tên'} · {selectedReport.reporterPhoneNumber?.trim() || 'Chưa có thông tin liên hệ'}</>
                    : caseMedia?.reports.length ? 'Chưa chọn phản ánh để xem thông tin người gửi.'
                    : caseMedia ? 'Hồ sơ chưa có phản ánh để hiển thị.' : 'Chưa có nguồn đọc phản ánh cho hồ sơ này.'}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start min-w-0">
            {/* Cột trái: Dự án, tuyến, bộ phân đoạn và phương thức xác minh */}
            <div className="space-y-3.5 min-w-0">
              {/* 1. Chọn Dự án bảo hành phụ trách (projectId - Spec 17_10) */}
              <div className="flex flex-col gap-1">
                <RgSelect
                  label="1. Dự án / Tuyến đường bảo hành phụ trách:"
                  required
                  error={projectErr || undefined}
                  placeholder="Chọn dự án"
                  value={selectedProjectId}
                  disabled={assignedCase || projectsLoading || !!projectsError}
                  onValueChange={(value) => { if (!assignedCase) setSelectedProjectId(value) }}
                  options={projects.map(p => ({ value: p.id, label: p.name?.trim() || 'Chưa có thông tin tên' }))}
                />
                {projectsLoading && <span role="status" className="text-xs text-[var(--text-muted)]">Đang kiểm tra dự án đủ điều kiện...</span>}
                {projectsError && <span role="alert" className="text-xs text-[var(--danger)]">Không tải được dữ liệu để kiểm tra dự án: {projectsError} <button type="button" onClick={onRetryProjects} className="underline">Thử lại</button></span>}
                {!projectsLoading && !projectsError && projects.length === 0 && <span role="status" className="text-xs text-[var(--text-muted)]">Không có dự án đủ điều kiện điều phối.</span>}
                {selectedProj && Number.isFinite(selectedProj.start_km) && Number.isFinite(selectedProj.end_km) && (
                  <span className="text-[10px] text-[var(--text-muted)] mt-0.5 pl-1 tabular-nums">
                    Phạm vi bảo hành: Km {formatKmTrunc2(selectedProj.start_km)} đến Km {formatKmTrunc2(selectedProj.end_km)}
                  </span>
                )}
              </div>

              <TriageGeometryScope
                projectId={selectedProjectId}
                caseId={targetTriageCase.id}
                initialSource={targetTriageCase.routingSource?.source}
                disabled={busy || held}
                onRoad={setRoadId}
                onChange={(required,pins)=>setGeometrySelection(old=>old.scope===geometryScope && old.required===required && old.pins?.routeVersionId===pins?.routeVersionId && old.pins?.segmentSetId===pins?.segmentSetId && old.pins?.geometryVersion===pins?.geometryVersion ? old : {scope:geometryScope,required,pins})}
              />
              {geometryErr && <p role="alert" data-testid="triage-err-geometry" className="text-xs text-[var(--danger)]">{geometryErr}</p>}

              {/* 2. Định hướng phương thức xác minh (Spec 17_10 CaseTriageDto.verificationMethod) */}
              <div className="flex flex-col">
                <label className="font-bold text-[var(--foreground)] mb-1.5">
                  2. Định hướng phương thức xác minh: <span className="text-[var(--danger)]">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setVerificationMethod('FIELD')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      verificationMethod === 'FIELD'
                        ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] text-[var(--foreground)] shadow-2xs'
                        : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <div className="font-bold text-[11px] flex items-center gap-1">
                      <Icon name="straighten" size={13} className={verificationMethod === 'FIELD' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'} />
                      <span>Đo đạc hiện trường</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerificationMethod('DRONE')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      verificationMethod === 'DRONE'
                        ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] text-[var(--foreground)] shadow-2xs'
                        : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <div className="font-bold text-[11px] flex items-center gap-1">
                      <Icon name="flight_takeoff" size={13} className={verificationMethod === 'DRONE' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'} />
                      <span>Khảo sát bằng thiết bị bay</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerificationMethod('EXISTING_EVIDENCE')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      verificationMethod === 'EXISTING_EVIDENCE'
                        ? 'bg-[var(--selected-bg)] border-[var(--accent-border)] text-[var(--foreground)] shadow-2xs'
                        : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <div className="font-bold text-[11px] flex items-center gap-1">
                      <Icon name="image" size={13} className={verificationMethod === 'EXISTING_EVIDENCE' ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'} />
                      <span>Ảnh hiện có</span>
                    </div>
                  </button>
                </div>
                {methodErr && <p role="alert" data-testid="triage-err-method" className="text-xs text-[var(--danger)] mt-1">{methodErr}</p>}
              </div>
            </div>

            {/* Cột phải: Căn cứ ảnh, đối chiếu tuyến và chỉ đạo */}
            <div className="space-y-3.5 min-w-0">
              {groundsMedia && <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2 min-w-0" data-testid="triage-grounds">
                <p className="text-[11px] font-semibold text-[var(--foreground)]">Căn cứ đối chiếu ảnh & tuyến (tùy chọn)</p>
                <RgCheckbox
                  checked={useGrounds}
                  onCheckedChange={(checked) => {
                    setUseGrounds(!!checked)
                    if (!checked) setUseEval(false)
                  }}
                  label="Ghi ảnh đang xem làm căn cứ điều phối hồ sơ"
                />
                {selectedReportNumber && <p className="text-[var(--text-secondary)]">Ảnh đang xem của phản ánh {selectedReportNumber}</p>}
                <p className="text-[var(--text-secondary)]">GPS ảnh: {gps.located ? `${gps.text} (${gps.source})` : 'Thiếu GPS — vẫn điều phối FIELD được nếu có dự án/lý do có căn cứ; thiếu GPS không có nghĩa là ngoài phạm vi.'}</p>
                {useGrounds && (
                  <RgCheckbox
                    checked={useEval}
                    disabled={!gps.located || !geometryPins}
                    onCheckedChange={(checked) => setUseEval(!!checked)}
                    label="Đính kèm kết quả đối chiếu tuyến tự động (cần ảnh có GPS + tuyến và bộ phân đoạn đã công bố)"
                  />
                )}
                {useGrounds && useEval && evalState.loading && <p role="status" className="text-[var(--text-muted)]">Đang đọc kết quả đối chiếu tuyến…</p>}
                {useGrounds && useEval && evalState.key === evalKey && evalState.error && <p role="alert" className="text-[var(--danger)]">{evalState.error}</p>}
                {useGrounds && useEval && evalReady && (
                  <div role="status" data-testid="triage-eval-status" className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Đã đọc đối chiếu tuyến: <strong>{evalState.candidateCount ?? 0} tuyến ứng viên</strong>
                    </span>
                    <span className={evalState.complete ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-amber-700 dark:text-amber-300'}>
                      {evalState.complete ? 'Dữ liệu đầy đủ' : 'Dữ liệu chưa đầy đủ'}
                    </span>
                  </div>
                )}
              </div>}

              {/* 3. Chỉ đạo của Giám sát (Spec 17_10 CaseTriageDto.reason) */}
              <div className="flex flex-col">
                <RgTextarea
                  label={assignedCase ? '3. Lý do cập nhật phương thức/phạm vi:' : '3. Chỉ đạo / Căn cứ điều phối:'}
                  required
                  error={reasonErr || undefined}
                  maxLength={1000}
                  rows={4}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  description="Tối đa 1000 ký tự"
                  placeholder={assignedCase ? 'Nhập lý do cập nhật phương thức/phạm vi...' : 'Nhập ghi chú chỉ đạo gửi Chỉ huy trưởng (PM) phụ trách dự án...'}
                />
              </div>
            </div>
          </div>

        </fieldset>

        {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
        {comparison && <p role="status" className="text-xs text-[var(--text-secondary)]">{comparison}</p>}
        <div className="flex flex-wrap gap-2 text-xs">{onRetry && <button type="button" disabled={busy} onClick={onRetry} className="rg-btn">{retryLabel || 'Đối chiếu yêu cầu đang chờ'}</button>}{onReview && <button type="button" disabled={busy} onClick={onReview} className="rg-btn">Đọc lại hồ sơ để đối chiếu</button>}{onAcceptReviewed && <button type="button" disabled={busy} onClick={onAcceptReviewed} className="rg-btn">Tiếp tục với hồ sơ vừa đọc</button>}</div>
        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={
              evalBlocking ||
              projectsLoading ||
              !!projectsError ||
              busy ||
              held
            }
            onClick={handleConfirm}
          >
            <Icon name="domain" size={15} />
            <span>
              {busy
                ? 'Đang gửi/đọc lại…'
                : assignedCase
                ? 'Xác nhận cập nhật phạm vi'
                : 'Xác nhận điều phối'}
            </span>
          </ArcButton>
        </StickyFormFooter>
      </div>
      )}
    </PageModalSlot>
  )
}

