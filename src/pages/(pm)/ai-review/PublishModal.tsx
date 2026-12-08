import React, { useState, useEffect, useRef } from 'react'
import { caseReportService, type CaseReportDetail } from '../../../api/services/caseReportService'
import { apiClient } from '../../../api/client'
import { useAuthStore } from '../../../store/authStore'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { triageService } from '../../../api/services/triageService'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { caseStationingLabel, drawerDefectType, drawerStatus, formatCaseDate } from './drawerPresentation'
import type { TriageCase } from './types'

export interface PublishModalProps {
  isOpen: boolean
  onClose: () => void
  targetTriageCase: TriageCase | null
  publishPublicNote: string
  setPublishPublicNote: (note: string) => void
  onConfirmPublishResult: (selection: { reportIds: string[]; defectIds: string[]; evidenceIds: string[] }) => void | Promise<void>
}

interface DefectLabel { id: string; code?: string; text: string; error?: string }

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
  const [defects, setDefects] = useState<DefectLabel[]>([]), [showErrors, setShowErrors] = useState(false)
  useCaseNavigationState(isOpen && Boolean(publishPublicNote || recipients.length || defectIds.length || evidenceIds.length), isOpen && busy)
  // Nhánh công bố (contract BE): NO_DEFECT không kèm Defect; còn lại phải chọn Defect thuộc Case.
  const noDefectBranch = targetTriageCase?.conclusion === 'NO_DEFECT' && targetTriageCase.case_status !== 'OPEN'
  const caseDefectIds = targetTriageCase?.defect_ids || []

  useEffect(() => {
    const controller = new AbortController()
    setReports([]); setRecipients([]); setError(''); setBusy(false); setDefectIds([]); setEvidenceIds([]); setShowErrors(false)
    if (!isOpen || !targetTriageCase) return () => controller.abort()
    setLoading(true)
    caseReportService.read(targetTriageCase.id, controller.signal).then(rows => {
      if (!controller.signal.aborted) {
        setReports(rows)
        const held = triageService.pendingD2(targetTriageCase.id, 'publications')
        setRecipients(held?.body.reportIds || [])
        setDefectIds(held?.body.defectIds || [])
        setEvidenceIds(held?.body.evidenceIds || [])
      }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Không đọc được người nhận.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, epoch, reload])

  // Nhãn Defect đọc từ máy chủ (không suy từ Case).
  useEffect(() => {
    const controller = new AbortController()
    setDefects([])
    if (!isOpen || !targetTriageCase?.project_id || !caseDefectIds.length) return () => controller.abort()
    Promise.all(caseDefectIds.map(async (id): Promise<DefectLabel> => {
      try {
        const { data } = await apiClient.get(`/projects/${targetTriageCase.project_id}/defects/${id}`, { signal: controller.signal })
        return { id, code: data?.defectCode, text: [data?.defectTypeCode ? drawerDefectType(undefined, data.defectTypeCode) : '', data?.severity ? drawerStatus(data.severity) : '', data?.status ? drawerStatus(data.status) : ''].filter(Boolean).join(' · ') || 'Chưa có dữ liệu' }
      } catch (e: any) {
        if (controller.signal.aborted) throw e
        return { id, text: '', error: 'Không đọc được Defect: HTTP ' + (e?.response?.status || '') + ' ' + (e?.response?.data?.code || e?.message || '') }
      }
    })).then(rows => { if (!controller.signal.aborted) setDefects(rows) }).catch(() => undefined)
    return () => controller.abort()
  }, [isOpen, targetTriageCase?.id, caseDefectIds.join(',')])

  const modalBodyRef = useRef<HTMLDivElement>(null)
  if (!isOpen || !targetTriageCase) return null

  const evidenceChoices = reports.filter(r => recipients.includes(r.reportId)).flatMap(r => [...r.originalEvidence, ...r.supplements.flatMap(x => x.evidence)].map(e => ({ reportId: r.reportId, e })))
  const validEvidence = evidenceIds.filter(id => evidenceChoices.some(c => c.e.evidenceId === id))
  const problems: Record<string, string> = {}
  if (!recipients.length) problems.recipients = 'Chọn ít nhất một Report nhận công bố.'
  if (!publishPublicNote.trim()) problems.note = 'Nhập nội dung công bố (bắt buộc).'
  else if (publishPublicNote.trim().length > 1000) problems.note = 'Nội dung tối đa 1.000 ký tự (đang nhập ' + publishPublicNote.trim().length + ').'
  if (!noDefectBranch && !defectIds.length) problems.defects = caseDefectIds.length ? 'Chọn ít nhất một khiếm khuyết của hồ sơ để công bố.' : 'Hồ sơ chưa có khiếm khuyết được xác nhận và chưa có kết luận không có lỗi nên chưa đủ điều kiện công bố.'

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
    try { await onConfirmPublishResult({ reportIds: recipients, defectIds: noDefectBranch ? [] : defectIds, evidenceIds: validEvidence }) } finally { setBusy(false) }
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
