import React, { useState, useEffect, useRef } from 'react'
import { caseReportService, type CaseReportDetail } from '../../../api/services/caseReportService'
import { apiClient } from '../../../api/client'
import { useAuthStore } from '../../../store/authStore'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { triageService, type RepairProgressStatus } from '../../../api/services/triageService'
import { repairWorkflowService, type DefectRepairProfile } from '../../../api/services/repairWorkflowService'
import { PageModalSlot } from '../../../components/ui/PageSubView'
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

interface DefectLabel { id: string; code?: string; status?: string; text: string; error?: string }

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
  const [serverDefectIds, setServerDefectIds] = useState<string[]>([])
  const [repairProgressStatus, setRepairProgressStatus] = useState<RepairProgressStatus | ''>('')
  const [repairProfiles, setRepairProfiles] = useState<Map<string, DefectRepairProfile[]>>(new Map())
  const [defects, setDefects] = useState<DefectLabel[]>([]), [showErrors, setShowErrors] = useState(false)
  useCaseNavigationState(isOpen && Boolean(publishPublicNote || recipients.length || defectIds.length || evidenceIds.length || repairProgressStatus), isOpen && busy)
  // Nhánh công bố (contract BE): NO_DEFECT không kèm Defect; còn lại phải chọn Defect thuộc Case.
  const noDefectBranch = targetTriageCase?.conclusion === 'NO_DEFECT' && targetTriageCase.case_status !== 'OPEN'
  const caseDefectIds = serverDefectIds.length ? serverDefectIds : (targetTriageCase?.defect_ids || [])

  useEffect(() => {
    const controller = new AbortController()
    setReports([]); setRecipients([]); setError(''); setBusy(false); setDefectIds([]); setServerDefectIds([]); setEvidenceIds([]); setRepairProgressStatus(''); setRepairProfiles(new Map()); setShowErrors(false)
    if (!isOpen || !targetTriageCase) return () => controller.abort()
    setLoading(true)
    Promise.all([
      caseReportService.read(targetTriageCase.id, controller.signal),
      apiClient.get<{ defectIds?: string[] | null }>(`/cases/${targetTriageCase.id}`, { signal: controller.signal }).then(r => r.data?.defectIds ?? []).catch(() => targetTriageCase.defect_ids || []),
    ]).then(([rows, freshDefectIds]) => {
      if (!controller.signal.aborted) {
        const mergedDefects = [...new Set([...(freshDefectIds || []), ...(targetTriageCase.defect_ids || [])])]
        setServerDefectIds(mergedDefects)
        setReports(rows)
        const held = triageService.pendingD2(targetTriageCase.id, 'publications')
        setRecipients(held?.body.reportIds || (rows.length === 1 ? [rows[0].reportId] : []))
        setDefectIds(held?.body.defectIds || (mergedDefects.length === 1 && !noDefectBranch ? [mergedDefects[0]] : []))
        setEvidenceIds(held?.body.evidenceIds || [])
        setRepairProgressStatus((held?.body.repairProgressStatus as RepairProgressStatus | undefined) || '')
      }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Không đọc được người nhận.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, epoch, reload])

  // Nhãn Defect & hồ sơ sửa chữa đọc từ máy chủ (không suy từ Case).
  useEffect(() => {
    const controller = new AbortController()
    setDefects([])
    setRepairProfiles(new Map())
    if (!isOpen || !targetTriageCase?.project_id || !caseDefectIds.length) return () => controller.abort()
    Promise.all([
      Promise.all(caseDefectIds.map(async (id): Promise<DefectLabel> => {
        try {
          const { data } = await apiClient.get(`/projects/${targetTriageCase.project_id}/defects/${id}`, { signal: controller.signal })
          const rawStatus = String(data?.status || '').trim().toUpperCase()
          return {
            id,
            code: data?.defectCode,
            status: rawStatus,
            text: [
              data?.defectTypeCode ? drawerDefectType(undefined, data.defectTypeCode) : '',
              data?.severity ? drawerStatus(data.severity) : '',
              rawStatus === 'CLOSED' ? 'Đã đóng' : rawStatus ? drawerStatus(rawStatus) : '',
            ].filter(Boolean).join(' · ') || 'Chưa có dữ liệu',
          }
        } catch (e: any) {
          if (controller.signal.aborted) throw e
          return { id, text: '', error: 'Không đọc được Defect: HTTP ' + (e?.response?.status || '') + ' ' + (e?.response?.data?.code || e?.message || '') }
        }
      })),
      repairWorkflowService.defectProfiles(targetTriageCase.project_id, controller.signal).catch(() => new Map<string, DefectRepairProfile[]>()),
    ]).then(([rows, profiles]) => {
      if (!controller.signal.aborted) {
        setDefects(rows)
        setRepairProfiles(profiles)
      }
    }).catch(() => undefined)
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, caseDefectIds.join(',')])

  const modalBodyRef = useRef<HTMLDivElement>(null)
  if (!isOpen || !targetTriageCase) return null

  const selectedDefectIds = noDefectBranch ? [] : defectIds
  const canPublishAccepted =
    !noDefectBranch &&
    selectedDefectIds.length > 0 &&
    selectedDefectIds.every((id) => {
      const def = defects.find((d) => d.id === id)
      if (def?.status === 'CLOSED' || def?.status === 'RESOLVED') return true
      const profiles = repairProfiles.get(id) ?? []
      const activeItems = profiles.flatMap((p) => p.items.filter((it) => it.state !== 'Cancelled'))
      return activeItems.length > 0 && activeItems.every((it) => it.state === 'Confirmed')
    })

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
  if (!noDefectBranch && !defectIds.length) problems.defects = caseDefectIds.length ? 'Chọn ít nhất một khiếm khuyết của hồ sơ để công bố.' : 'Hồ sơ chưa có khiếm khuyết được xác nhận và chưa có kết luận không có lỗi nên chưa đủ điều kiện công bố.'
  if (repairProgressStatus === 'ACCEPTED' && !canPublishAccepted) {
    problems.progress = 'Chỉ được công bố mốc Đã nghiệm thu khi toàn bộ nghĩa vụ sửa chữa đã có xác nhận cuối (Giám sát với Sửa chữa thông thường, PM với Xử lý nhanh).'
  }

  const confirm = async () => {
    if (busy || loading || error) return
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
    <PageModalSlot
      isOpen={isOpen && Boolean(targetTriageCase)}
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: busy ? undefined : onClose },
        { label: 'Công bố tiến độ' },
      ]}
      title="Công bố tiến độ xử lý cho người dân"
      subtitle="Đồng bộ thông báo công khai xuống ứng dụng người dân."
      backLabel="Quay lại"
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
                onCheckedChange={(checked) => setRecipients(ids => checked ? [...ids, report.reportId] : ids.filter(id => id !== report.reportId))}
                label={`${report.reporterDisplayName || 'Chưa có tên người gửi'} · ${report.reporterPhoneNumber || 'Chưa có liên hệ'} · Phản ánh #${report.reportId.slice(0, 8).toUpperCase()}`}
              />
            ))}
            {fieldError('recipients')}
          </fieldset>

          <fieldset className="space-y-2 border-0 p-0 m-0" disabled={busy || loading}>
            <legend className="font-bold text-[var(--foreground)]">{noDefectBranch ? 'Nhánh công bố: Hồ sơ đã kết luận không có khiếm khuyết' : 'Khiếm khuyết của hồ sơ được công bố (bắt buộc chọn)'}</legend>
            {!noDefectBranch && !caseDefectIds.length && <p className="text-[var(--text-muted)]">Hồ sơ chưa có khiếm khuyết đã ghi nhận.</p>}
            {!noDefectBranch && defects.map(d => (
              <div key={d.id} className="space-y-0.5">
                <RgCheckbox
                  checked={defectIds.includes(d.id)}
                  onCheckedChange={(checked) => setDefectIds(ids => checked ? [...ids, d.id] : ids.filter(id => id !== d.id))}
                  label={`${d.code || 'Khiếm khuyết #' + d.id.slice(0, 8).toUpperCase()}${d.text ? ` · ${d.text}` : ''}`}
                />
                {d.error && <p role="alert" className="text-[var(--danger)] pl-7">{d.error}</p>}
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
                  {
                    value: 'ACCEPTED',
                    label: canPublishAccepted
                      ? 'Đã nghiệm thu (ACCEPTED)'
                      : 'Đã nghiệm thu (ACCEPTED — cần xác nhận cuối toàn bộ nghĩa vụ)',
                  },
                ]}
              />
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
            disabled={busy || loading || !!error}
            className="gap-1.5"
          >
            <Icon name="send" size={16} />
            <span>Công bố cho người dân</span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
