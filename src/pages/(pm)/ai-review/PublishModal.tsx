import { commonPublicationDefect, readPublicationLinks } from '../../../api/services/publicationLinks'
import React, { useState, useEffect, useRef } from 'react'
import { caseReportService, type CaseReportDetail } from '../../../api/services/caseReportService'
import { apiClient } from '../../../api/client'
import { useAuthStore } from '../../../store/authStore'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { triageService, type RepairProgressStatus } from '../../../api/services/triageService'
import { readPublicationAcceptance } from '../../../api/services/publicationAcceptance'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { caseStationingLabel, drawerDefectType, drawerStatus, formatCaseDate } from './drawerPresentation'
import type { TriageCase } from './types'

const PROGRESS_DEFAULT_SUMMARIES: Record<RepairProgressStatus, string> = {
  NOT_STARTED: 'Đơn vị bảo hành đã tiếp nhận khiếm khuyết và đang lập kế hoạch sửa chữa.',
  IN_PROGRESS: 'Đội sửa chữa đã bắt đầu thi công khắc phục khiếm khuyết trên tuyến.',
  ACCEPTED: 'Công tác sửa chữa khiếm khuyết đã hoàn thành và được nghiệm thu đạt yêu cầu.',
}

export interface PublishModalProps {
  isOpen: boolean
  onClose: () => void
  targetTriageCase: TriageCase | null
  publishPublicNote: string
  setPublishPublicNote: (note: string) => void
  onConfirmPublishResult: (selection: {
    reportIds: string[]
    defectIds: string[]
    evidenceIds: string[]
    repairProgressStatus?: RepairProgressStatus
  }) => void | Promise<void>
}

interface DefectLabel { id: string; code?: string; status?: string; text: string }

export const PublishModal: React.FC<PublishModalProps> = ({
  isOpen,
  onClose,
  targetTriageCase,
  publishPublicNote,
  setPublishPublicNote,
  onConfirmPublishResult,
}) => {
  const epoch = useAuthStore(state => state.authEpoch)
  const [reports, setReports] = useState<CaseReportDetail[]>([])
  const [recipients, setRecipients] = useState<string[]>([])
  const [error, setError] = useState(''), [loading, setLoading] = useState(false), [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [defectIds, setDefectIds] = useState<string[]>([]), [evidenceIds, setEvidenceIds] = useState<string[]>([])
  const [links, setLinks] = useState(new Map<string, string | null>())
  const [repairProgressStatus, setRepairProgressStatus] = useState<RepairProgressStatus | ''>('')
  const [acceptanceRetry, setAcceptanceRetry] = useState(0)
  const [acceptance, setAcceptance] = useState<{ id: string; accepted: boolean; error?: string }>()
  const [defects, setDefects] = useState<DefectLabel[]>([]), [showErrors, setShowErrors] = useState(false)
  useCaseNavigationState(isOpen && Boolean(publishPublicNote || recipients.length || defectIds.length || evidenceIds.length || repairProgressStatus), isOpen && busy)
  // Nhánh công bố (contract BE): NO_DEFECT không kèm Defect; còn lại phải chọn Defect thuộc Case.
  const noDefectBranch = targetTriageCase?.conclusion === 'NO_DEFECT' && targetTriageCase.case_status !== 'OPEN'
  const linked = commonPublicationDefect(links, recipients)
  const changeRecipient = (id: string, checked: boolean) => {
    const next = checked ? [...recipients, id] : recipients.filter(r => r !== id)
    const defect = commonPublicationDefect(links, next)
    setError('')
    setRecipients(next)
    setDefectIds(defect ? [defect] : [])
    setEvidenceIds([])
    if (defect !== linked) {
      setRepairProgressStatus('')
      if (Object.values(PROGRESS_DEFAULT_SUMMARIES).includes(publishPublicNote)) setPublishPublicNote('')
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    setReports([]); setRecipients([]); setError(''); setBusy(false); setDefectIds([]); setLinks(new Map()); setEvidenceIds([]); setRepairProgressStatus(''); setAcceptance(undefined); setShowErrors(false)
    if (!isOpen || !targetTriageCase) return () => controller.abort()
    setLoading(true)
    caseReportService.read(targetTriageCase.id, controller.signal).then(async rows => {
      if (controller.signal.aborted) return
      const project = targetTriageCase.project_id
      if (!noDefectBranch && !project) throw new Error('Hồ sơ chưa có dự án để đối chiếu khiếm khuyết.')
      const current = noDefectBranch ? new Map<string, string | null>()
        : await readPublicationLinks(project!, rows.map(r => r.reportId), controller.signal)
      if (!controller.signal.aborted) {
        setLinks(current)
        setReports(rows)
        const held = triageService.pendingD2(targetTriageCase.id, 'publications')
        const selected = held?.body.reportIds || (rows.length === 1 ? [rows[0].reportId] : [])
        const defect = commonPublicationDefect(current, selected)
        setRecipients(selected)
        setDefectIds(held?.body.defectIds || (defect ? [defect] : []))
        setEvidenceIds(held?.body.evidenceIds || [])
        setRepairProgressStatus((held?.body.repairProgressStatus as RepairProgressStatus | undefined) || '')
      }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Không đọc được người nhận.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, targetTriageCase?.project_id, noDefectBranch, epoch, reload])

  // Nhãn Defect & hồ sơ sửa chữa đọc từ máy chủ (không suy từ Case).
  useEffect(() => {
    const controller = new AbortController()
    setDefects([])
    setAcceptance(undefined)
    const project = targetTriageCase?.project_id
    if (!isOpen || !project || !linked) return () => controller.abort()
    const { signal } = controller
    apiClient.get(`/projects/${project}/defects/${linked}`, { signal }).then(async ({ data }) => {
      if (signal.aborted) return
      if (data?.id !== linked || data.projectId !== project) throw new Error('Khiếm khuyết không khớp với phản ánh.')
      const status = String(data.status || '').trim().toUpperCase()
      setDefects([{
        id: linked, code: data.defectCode, status,
        text: [
          data.defectTypeCode ? drawerDefectType(undefined, data.defectTypeCode) : '',
          data.severity ? drawerStatus(data.severity) : '',
          status === 'CLOSED' ? 'Đã đóng' : status ? drawerStatus(status) : '',
        ].filter(Boolean).join(' · '),
      }])
    }).catch(e => {
      if (!signal.aborted) setError(e.message || 'Không đọc được trạng thái sửa chữa.')
    })
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, targetTriageCase?.project_id, linked, epoch, reload])

  const projectId = targetTriageCase?.project_id
  const defectStatus = defects.find(d => d.id === linked)?.status
  const checkAcceptance = repairProgressStatus === 'ACCEPTED' && !noDefectBranch && Boolean(linked)
    && Boolean(defectStatus) && defectStatus !== 'CLOSED' && defectStatus !== 'RESOLVED'
  useEffect(() => {
    setAcceptance(undefined)
    if (!isOpen || !checkAcceptance || !projectId || !linked) return
    const controller = new AbortController()
    readPublicationAcceptance(projectId, linked, controller.signal).then(accepted => {
      if (!controller.signal.aborted) setAcceptance({ id: linked, accepted })
    }).catch(e => {
      if (!controller.signal.aborted) setAcceptance({ id: linked, accepted: false, error: e.message || 'Không đọc được kết quả nghiệm thu.' })
    })
    return () => controller.abort()
  }, [isOpen, checkAcceptance, projectId, linked, epoch, reload, acceptanceRetry])

  const modalBodyRef = useRef<HTMLDivElement>(null)
  if (!isOpen || !targetTriageCase) return null

  const checking = checkAcceptance && acceptance?.id !== linked
  const canPublishAccepted = defectStatus === 'CLOSED' || defectStatus === 'RESOLVED'
    || (checkAcceptance && acceptance?.id === linked && acceptance?.accepted)

  const handleProgressChange = (next: string) => {
    const status = next as RepairProgressStatus | ''
    setRepairProgressStatus(status)
    if (status && (!publishPublicNote.trim() || Object.values(PROGRESS_DEFAULT_SUMMARIES).includes(publishPublicNote.trim()))) {
      setPublishPublicNote(PROGRESS_DEFAULT_SUMMARIES[status])
    }
  }

  const evidenceChoices = reports.filter(r => recipients.includes(r.reportId)).flatMap(r => [...r.originalEvidence, ...r.supplements.flatMap(x => x.evidence)].map(e => ({ reportId: r.reportId, e })))
  const validEvidence = evidenceIds.filter(id => evidenceChoices.some(c => c.e.evidenceId === id))
  const problems: Record<string, string> = {}
  if (!recipients.length) problems.recipients = 'Chọn ít nhất một Report nhận công bố.'
  if (!publishPublicNote.trim()) problems.note = 'Nhập nội dung công bố (bắt buộc).'
  else if (publishPublicNote.trim().length > 1000) problems.note = 'Nội dung tối đa 1.000 ký tự (đang nhập ' + publishPublicNote.trim().length + ').'
  if (!noDefectBranch && (!linked || defectIds.length !== 1 || defectIds[0] !== linked)) problems.defects = 'Chọn khiếm khuyết đã liên kết với tất cả phản ánh được chọn.'
  if (repairProgressStatus === 'ACCEPTED' && !checking && !acceptance?.error && !canPublishAccepted) {
    problems.progress = 'Chỉ được công bố mốc Đã nghiệm thu khi toàn bộ nghĩa vụ sửa chữa đã có xác nhận cuối (Giám sát với Sửa chữa thông thường, PM với Xử lý nhanh).'
  }

  const confirm = async () => {
    if (busy || loading || error || checking || acceptance?.error) return
    if (Object.keys(problems).length) {
      setShowErrors(true)
      requestAnimationFrame(() => {
        const invalidEl = modalBodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-testid^="publish-err-"], textarea')
        invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (invalidEl && typeof invalidEl.focus === 'function') invalidEl.focus()
      })
      return
    }
    setBusy(true)
    try {
      await onConfirmPublishResult({
        reportIds: recipients,
        defectIds: noDefectBranch ? [] : defectIds,
        evidenceIds: validEvidence,
        ...(repairProgressStatus && !noDefectBranch ? { repairProgressStatus } : {}),
      })
    } finally { setBusy(false) }
  }
  const fieldError = (k: string) => showErrors && problems[k] ? <p role="alert" data-testid={`publish-err-${k}`} className="text-[var(--danger)] font-semibold">{problems[k]}</p> : null

  return (
    <AppDialog
      open={isOpen && Boolean(targetTriageCase)}
      onOpenChange={open => { if (!open) onClose() }}
      title="Công bố tiến độ xử lý cho người dân"
      size="md"
      description="Đồng bộ thông báo công khai xuống ứng dụng người dân."
      preventClose={busy}
    >
      <div ref={modalBodyRef} className="max-w-2xl rg-holo-card p-6 space-y-4">
        <div className="space-y-3.5 text-xs">
          <div className="p-3 bg-[var(--surface-muted)] rounded-xl border border-[var(--border)] space-y-1">
            <span className="font-bold text-[var(--foreground)] block">Hồ sơ phản ánh:</span>
            <span className="font-mono font-bold text-[var(--foreground)]">{targetTriageCase.code}</span>
            <p className="text-[var(--text-secondary)]">
              {[caseStationingLabel(targetTriageCase.stationing), targetTriageCase.defect_title].filter(Boolean).join(' - ')}
            </p>
            <span className="text-[10px] text-[var(--text-muted)] block">
              Người gửi: {targetTriageCase.reporter_name || 'Người dân'} ({targetTriageCase.reporter_phone || 'Chưa có liên hệ'})
            </span>
          </div>

          <fieldset className="space-y-2 border-0 p-0 m-0" disabled={busy || loading}>
            <legend className="font-bold text-[var(--foreground)]">Người nhận thông báo</legend>
            {loading && <p role="status">Đang đọc người nhận...</p>}
            {error && <p role="alert" className="text-[var(--danger)]">{error} <button type="button" className="underline cursor-pointer" onClick={() => setReload(n => n + 1)}>Thử đọc lại</button></p>}
            {!loading && !error && !reports.length && <p className="text-[var(--text-muted)]">Chưa có phản ánh nào trong hồ sơ.</p>}
            {reports.map(report => (
              <RgCheckbox
                key={report.reportId}
                checked={recipients.includes(report.reportId)}
                onCheckedChange={(checked) => changeRecipient(report.reportId, !!checked)}
                label={`${report.reporterDisplayName || 'Chưa có tên người gửi'} · ${report.reporterPhoneNumber || 'Chưa có liên hệ'} · Phản ánh #${report.reportId.slice(0, 8).toUpperCase()}`}
              />
            ))}
            {fieldError('recipients')}
          </fieldset>

          <fieldset className="space-y-2 border-0 p-0 m-0" disabled={busy || loading}>
            <legend className="font-bold text-[var(--foreground)]">{noDefectBranch ? 'Nhánh công bố: Hồ sơ đã kết luận không có khiếm khuyết' : 'Khiếm khuyết của hồ sơ được công bố (bắt buộc chọn)'}</legend>
            {!noDefectBranch && !loading && !error && !linked && <p className="text-[var(--text-muted)]">
              {!recipients.length ? 'Chọn người nhận để xem khiếm khuyết liên kết.' : recipients.length === 1
                ? 'Phản ánh này chưa liên kết với khiếm khuyết nào.' : 'Chỉ có thể công bố chung cho các phản ánh cùng liên kết với một khiếm khuyết.'}
            </p>}
            {!noDefectBranch && defects.filter(d => d.id === linked).map(d => (
              <div key={d.id} className="space-y-0.5">
                <RgCheckbox
                  checked={defectIds.includes(d.id)}
                  onCheckedChange={(checked) => setDefectIds(ids => checked ? [...ids, d.id] : ids.filter(id => id !== d.id))}
                  label={`${d.code || 'Khiếm khuyết #' + d.id.slice(0, 8).toUpperCase()}${d.text ? ` · ${d.text}` : ''}`}
                />
              </div>
            ))}
            {fieldError('defects')}
          </fieldset>

          <fieldset className="space-y-2 border-0 p-0 m-0" disabled={busy || loading}>
            <legend className="font-bold text-[var(--foreground)]">Ảnh/bằng chứng được phép công bố (tùy chọn, chỉ của Report đã chọn)</legend>
            {!evidenceChoices.length && <p className="text-[var(--text-muted)]">Chưa có ảnh nào của Report đã chọn.</p>}
            {evidenceChoices.map((c, i) => (
              <RgCheckbox
                key={c.e.evidenceId}
                aria-label={`Bằng chứng ${c.e.evidenceId}`}
                checked={evidenceIds.includes(c.e.evidenceId)}
                onCheckedChange={(checked) => setEvidenceIds(ids => checked ? [...ids, c.e.evidenceId] : ids.filter(id => id !== c.e.evidenceId))}
                label={`${c.e.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} ${i + 1}${formatCaseDate(c.e.capturedAt) ? ` · ${formatCaseDate(c.e.capturedAt)}` : ''}`}
              />
            ))}
          </fieldset>

          {!noDefectBranch && (
            <div className="space-y-1.5" data-testid="publish-progress-section">
              <RgSelect
                label="Mốc tiến độ sửa chữa công bố cho người dân"
                value={repairProgressStatus}
                onValueChange={handleProgressChange}
                disabled={busy || loading}
                options={[
                  { value: '', label: 'Chỉ gửi thông báo văn bản (không gắn mốc tiến độ)' },
                  { value: 'NOT_STARTED', label: 'Chưa sửa (NOT_STARTED)' },
                  { value: 'IN_PROGRESS', label: 'Đang sửa (IN_PROGRESS)' },
                  { value: 'ACCEPTED', label: 'Đã nghiệm thu' },
                ]}
              />
              {checking && <p role="status">Đang kiểm tra kết quả nghiệm thu…</p>}
              {acceptance?.error && <p role="alert" className="text-[var(--danger)]">{acceptance.error} <button type="button" className="underline" onClick={() => setAcceptanceRetry(n => n + 1)}>Thử lại</button></p>}
              {fieldError('progress')}
            </div>
          )}

          <div className="space-y-1">
            <RgTextarea
              label="Nội dung thông báo công khai gửi người dân"
              aria-invalid={showErrors && Boolean(problems.note)}
              rows={3}
              maxLength={1000}
              disabled={busy}
              value={publishPublicNote}
              onValueChange={setPublishPublicNote}
            />
            {fieldError('note')}
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Đóng
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            loading={busy}
            onClick={confirm}
            disabled={busy || loading || checking || !!acceptance?.error || !!error || (!noDefectBranch && !defects.some(d => d.id === linked))}
            className="gap-1.5"
          >
            <Icon name="send" size={16} />
            <span>Công bố cho người dân</span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </AppDialog>
  )
}
