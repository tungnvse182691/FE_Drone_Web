import type { TriageGeometryPins } from '../../../api/services/triageGeometryService'
import { useAuthStore } from '../../../store/authStore'
import { TriageGeometryScope } from './TriageGeometryScope'
import { useCaseNavigationState } from './CaseNavigationGuard'
import React, { useState, useEffect } from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { useCaseReportMedia, evidenceGps } from './useCaseReportMedia'
import { routingMapService, routingError } from '../../../api/services/routingMapService'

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
  const [evalState, setEvalState] = useState<{key: string; version?: string; complete?: boolean; error?: string; loading?: boolean}>({key: ''})
  useEffect(() => {
    if (!useGrounds || !useEval || !groundsMedia || !gps.located || !geometryPins || !targetTriageCase) { setEvalState({key: ''}); return }
    const controller = new AbortController(), key = evalKey
    setEvalState({key, loading: true})
    routingMapService.readCandidates(targetTriageCase.id, groundsMedia.reportId, groundsMedia.evidence.evidenceId, controller.signal)
      .then(r => { if (!controller.signal.aborted) setEvalState({key, version: r.evaluationVersion, complete: r.completeness === 'COMPLETE'}) })
      .catch(e => { if (!controller.signal.aborted) setEvalState({key, error: routingError(e)}) })
    return () => controller.abort()
  }, [useGrounds, useEval, evalKey, gps.located, geometryPins?.geometryVersion])
  const evalReady = evalState.key === evalKey && !!evalState.version && !evalState.loading
  const evalBlocking = useGrounds && useEval && !!groundsMedia && !evalReady
  useEffect(()=>{if(isOpen){setUseGrounds(true);setUseEval(false)}},[isOpen,targetTriageCase?.id])
  useEffect(()=>{if(isOpen){setVerificationMethod(initialInput?.verificationMethod as any || '');setReason(initialInput?.reason || '')}},[isOpen,targetTriageCase?.id])
  if (!isOpen || !targetTriageCase) return null

  const selectedProj = projects.find((p) => p.id === selectedProjectId)

  const handleConfirm = () => {
    if (requiresDefectScope && !geometryPins || evalBlocking || projectsLoading || projectsError || busy || held || !selectedProj || !verificationMethod || !reason.trim() || reason.trim().length > 1000)return
    const pins = requiresDefectScope ? geometryPins : undefined
    const grounds: TriageGrounds | undefined = useGrounds && groundsMedia ? {reportId: groundsMedia.reportId, evidenceId: groundsMedia.evidence.evidenceId, ...(pins && roadId ? {roadSectionId: roadId} : {}), ...(useEval && evalReady ? {routingEvaluationVersion: evalState.version} : {})} : undefined
    onConfirmTriageProject(verificationMethod, reason, pins, grounds)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              <Icon name="domain" size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{assignedCase ? 'Cập nhật phương thức và phạm vi hồ sơ' : 'Điều Phối Phản Ánh Vào Dự Án'}</h3>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
              onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Form Body */}
        <fieldset disabled={busy || held} className="space-y-3.5 text-xs border-0 p-0 m-0 min-w-0">
          {/* Hồ sơ phản ánh tiếp nhận gốc */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-slate-800">Hồ sơ phản ánh tiếp nhận:</span>
            </div>

            <div className="flex gap-3">
              {/* Thumbnail ảnh hiện trường người dân gửi (nếu có) */}
              {targetTriageCase.image_url && (
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-300 shrink-0 bg-slate-200 shadow-2xs">
                  <img
                    src={targetTriageCase.image_url}
                    alt={targetTriageCase.defect_title}
                    className="w-full h-full object-cover"

                  />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-bold text-slate-900 truncate">{targetTriageCase.defect_title}</span>
                </div>
                {targetTriageCase.description && (
                  <p className="text-slate-600 text-[11px] italic bg-white p-1.5 rounded border border-slate-200 line-clamp-2">
                    "{targetTriageCase.description}"
                  </p>
                )}
                <div className="text-[10px] text-slate-500 pt-0.5">
                  {caseMedia?.reportsLoading ? <span role="status">Đang đọc phản ánh…</span>
                    : caseMedia?.reportsError ? <span role="alert">{caseMedia.reportsError.startsWith('Bạn không có quyền') ? 'Bạn không có quyền đọc phản ánh.' : 'Không tải được phản ánh.'} <button type="button" onClick={caseMedia.retry} className="underline">Thử lại</button></span>
                    : selectedReport ? <>Người gửi: {selectedReport.reporterDisplayName?.trim() || 'Chưa có thông tin tên'} · {selectedReport.reporterPhoneNumber?.trim() || 'Chưa có thông tin liên hệ'}</>
                    : caseMedia?.reports.length ? 'Chưa chọn phản ánh để xem thông tin người gửi.'
                    : caseMedia ? 'Hồ sơ chưa có phản ánh để hiển thị.' : 'Chưa có nguồn đọc phản ánh cho hồ sơ này.'}
                </div>
              </div>
            </div>
          </div>

          {/* 1. Chọn Dự án bảo hành phụ trách (projectId - Spec 17_10) */}
          <div className="flex flex-col">
            <label className="font-bold text-slate-700 mb-1">
              1. Dự án / Tuyến đường bảo hành phụ trách: <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedProjectId}
              disabled={assignedCase || projectsLoading || !!projectsError}
              required
              onChange={(e) => { if (!assignedCase) setSelectedProjectId(e.target.value) }}
              className="w-full bg-slate-50 text-slate-800 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#C9A227] font-semibold cursor-pointer truncate"
            >
              <option value="">Chọn dự án</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name?.trim() || 'Chưa có thông tin tên'}</option>)}
            </select>
            {projectsLoading && <span role="status" className="text-xs text-slate-500">Đang kiểm tra dự án đủ điều kiện...</span>}
            {projectsError && <span role="alert" className="text-xs text-rose-700">Không tải được dữ liệu để kiểm tra dự án: {projectsError} <button type="button" onClick={onRetryProjects} className="underline">Thử lại</button></span>}
            {!projectsLoading && !projectsError && projects.length === 0 && <span role="status" className="text-xs text-slate-500">Không có dự án đủ điều kiện điều phối.</span>}
            {selectedProj && Number.isFinite(selectedProj.start_km) && Number.isFinite(selectedProj.end_km) && (
              <span className="text-[10px] text-slate-500 mt-1 pl-1">
                Phạm vi bảo hành: Km {selectedProj.start_km} đến Km {selectedProj.end_km}
              </span>
            )}
          </div>

          <TriageGeometryScope projectId={selectedProjectId} caseId={targetTriageCase.id} disabled={busy || held} onRoad={setRoadId} onChange={(required,pins)=>setGeometrySelection(old=>old.scope===geometryScope && old.required===required && old.pins?.routeVersionId===pins?.routeVersionId && old.pins?.segmentSetId===pins?.segmentSetId && old.pins?.geometryVersion===pins?.geometryVersion ? old : {scope:geometryScope,required,pins})} />

          {groundsMedia && <div className="rounded-lg border border-slate-200 p-2 space-y-1.5 min-w-0" data-testid="triage-grounds">
            <label className="flex gap-2 font-semibold text-slate-700"><input type="checkbox" checked={useGrounds} onChange={e => setUseGrounds(e.target.checked)} />Ghi ảnh đang xem làm căn cứ điều phối hồ sơ</label>
            {selectedReportNumber && <p className="text-slate-600">Ảnh đang xem của phản ánh {selectedReportNumber}</p>}
            <p className="text-slate-600">GPS ảnh: {gps.located ? `${gps.text} (${gps.source})` : 'Thiếu GPS — vẫn điều phối FIELD được nếu có dự án/lý do có căn cứ; thiếu GPS không có nghĩa là ngoài phạm vi.'}</p>
            {useGrounds && <label className="flex gap-2 text-slate-700"><input type="checkbox" checked={useEval} disabled={!gps.located || !geometryPins} onChange={e => setUseEval(e.target.checked)} />Dùng kết quả đối chiếu tuyến (cần ảnh có GPS, tuyến và bộ phân đoạn đã công bố)</label>}
            {useGrounds && useEval && evalState.loading && <p role="status" className="text-slate-500">Đang đọc đủ các trang ứng viên…</p>}
            {useGrounds && useEval && evalState.key === evalKey && evalState.error && <p role="alert" className="text-rose-700">{evalState.error}</p>}
            {useGrounds && useEval && evalReady && <p role="status" className="text-slate-600">Đã đọc kết quả đối chiếu ({evalState.complete ? 'đầy đủ' : 'chưa đầy đủ'}). Kết quả chưa xác định không đồng nghĩa với ngoài phạm vi.</p>}
          </div>}

          {/* 2. Định hướng phương thức xác minh (Spec 17_10 CaseTriageDto.verificationMethod) */}
          <div className="flex flex-col">
            <label className="font-bold text-slate-700 mb-1.5">
              2. Định hướng phương thức xác minh:
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setVerificationMethod('FIELD')}
                className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                  verificationMethod === 'FIELD'
                    ? 'bg-amber-50 border-[#C9A227] text-slate-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center gap-1">
                  <Icon name="straighten" size={13} className={verificationMethod === 'FIELD' ? 'text-amber-800' : 'text-slate-400'} />
                  <span>Đo đạc hiện trường</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVerificationMethod('DRONE')}
                className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                  verificationMethod === 'DRONE'
                    ? 'bg-amber-50 border-[#C9A227] text-slate-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center gap-1">
                  <Icon name="flight_takeoff" size={13} className={verificationMethod === 'DRONE' ? 'text-amber-800' : 'text-slate-400'} />
                  <span>Khảo sát bằng thiết bị bay</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVerificationMethod('EXISTING_EVIDENCE')}
                className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                  verificationMethod === 'EXISTING_EVIDENCE'
                    ? 'bg-amber-50 border-[#C9A227] text-slate-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center gap-1">
                  <Icon name="image" size={13} className={verificationMethod === 'EXISTING_EVIDENCE' ? 'text-amber-800' : 'text-slate-400'} />
                  <span>Ảnh hiện có</span>
                </div>
              </button>
            </div>
          </div>

          {/* 3. Chỉ đạo của Giám sát (Spec 17_10 CaseTriageDto.reason) */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">
                {assignedCase ? '3. Lý do cập nhật phương thức/phạm vi:' : '3. Chỉ đạo / Căn cứ điều phối của Giám sát:'}
              </label>
              <span className="text-[10px] text-slate-400">Tối đa 1000 ký tự</span>
            </div>
            <textarea
              required maxLength={1000}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={assignedCase ? 'Nhập lý do cập nhật phương thức/phạm vi...' : 'Nhập ghi chú chỉ đạo gửi Chỉ huy trưởng (PM) phụ trách dự án...'}
              className="w-full bg-slate-50 text-slate-800 text-xs p-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#C9A227] focus:bg-white transition-colors"
            />
          </div>

        </fieldset>

        {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
        {comparison && <p role="status" className="text-xs text-slate-600">{comparison}</p>}
        <div className="flex flex-wrap gap-2 text-xs">{onRetry && <button type="button" disabled={busy} onClick={onRetry} className="rg-btn">{retryLabel || 'Đối chiếu yêu cầu đang chờ'}</button>}{onReview && <button type="button" disabled={busy} onClick={onReview} className="rg-btn">Đọc lại hồ sơ để đối chiếu</button>}{onAcceptReviewed && <button type="button" disabled={busy} onClick={onAcceptReviewed} className="rg-btn">Tiếp tục với hồ sơ vừa đọc</button>}</div>
        {/* Modal Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-slate-100 gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={requiresDefectScope && !geometryPins || evalBlocking || projectsLoading || !!projectsError || busy || held || !selectedProj || !verificationMethod || !reason.trim() || reason.trim().length > 1000}
              onClick={handleConfirm}
              className="px-3.5 py-1.5 text-xs font-bold bg-[#C9A227] hover:bg-[#b08d20] text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Icon name="domain" size={15} />
              <span>{busy ? 'Đang gửi/đọc lại…' : assignedCase ? 'Xác nhận cập nhật phạm vi' : 'Xác nhận điều phối'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

