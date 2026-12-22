import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Icon } from '../../../components/ui/Icon'
import { caseReportQuery } from '../../../api/services/caseReportQueries'
import { triageService, type ReportLinkSelection } from '../../../api/services/triageService'
import { useAuthStore } from '../../../store/authStore'
import { PossibleReportMatches } from './PossibleReportMatches'
import { evidenceGps, reportError } from './useCaseReportMedia'
import type { TriageCase } from './types'
import { useCaseNavigationState } from './CaseNavigationGuard'

export interface LinkReportsModalProps {
  onClose: () => void
  cases: TriageCase[]
  selectedReportIds: string[]
  linkMasterCaseId: string
  setLinkMasterCaseId: (id: string) => void
  linkAuditNotes: string
  setLinkAuditNotes: (notes: string) => void
  onConfirmLinkReports: (reports: readonly ReportLinkSelection[]) => Promise<void>
}

export function LinkReportsModal({
  onClose, cases, selectedReportIds, linkMasterCaseId, setLinkMasterCaseId,
  linkAuditNotes, setLinkAuditNotes, onConfirmLinkReports,
}: LinkReportsModalProps) {
  const epoch = useAuthStore(state => state.authEpoch)
  const master = cases.find(row => row.id === linkMasterCaseId)
  const [photoChoice, setPhotoChoice] = useState('')
  const [selected, setSelected] = useState<ReportLinkSelection[]>([])
  const [busy, setBusy] = useState(false)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const pending = triageService.pendingD2(linkMasterCaseId, 'report-links')
  useCaseNavigationState(!pending && Boolean(photoChoice || selected.length || linkAuditNotes), busy)
  const source = useQuery({
    ...caseReportQuery(epoch, linkMasterCaseId, master?.version),
    enabled: !!master?.project_id && !pending,
    retry: false,
  })
  const photos = source.data?.flatMap((report, index) =>
    [...report.originalEvidence, ...report.supplements.flatMap(item => item.evidence)].map((evidence, photoIndex) => ({
      reportId: report.reportId,
      evidenceId: evidence.evidenceId,
      hasGps: evidenceGps(evidence).located,
      label: `Phản ánh ${index + 1} · Ảnh ${photoIndex + 1}`,
    }))
  ) ?? []
  const photo = photos.find(row => row.evidenceId === photoChoice) ?? photos.find(row => row.hasGps) ?? photos[0]
  const toggleReport = ({ caseId, reportId }: ReportLinkSelection) => {
    if (caseId === linkMasterCaseId) return
    setSelected(previous => previous.some(row => row.reportId === reportId)
      ? previous.filter(row => row.reportId !== reportId) : [...previous, { caseId, reportId }])
  }
  const trimmedNotes = linkAuditNotes.trim()
  const reportsError = submitAttempted && !pending && !selected.length ? 'Vui lòng chọn ít nhất một phản ánh để liên kết.' : ''
  const notesError = submitAttempted && !pending && !trimmedNotes
    ? 'Vui lòng nhập lý do liên kết phản ánh.'
    : trimmedNotes.length > 1000
      ? 'Lý do liên kết tối đa 1.000 ký tự.'
      : ''

  const modalBodyRef = useRef<HTMLDivElement>(null)
  const submit = async () => {
    if (busy) return
    if (!pending) {
      setSubmitAttempted(true)
      if (!selected.length || !trimmedNotes || trimmedNotes.length > 1000) {
        requestAnimationFrame(() => {
          const invalidEl = modalBodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-testid^="link-err-"]')
          invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          if (invalidEl && typeof invalidEl.focus === 'function') invalidEl.focus()
        })
        return
      }
    }
    setBusy(true)
    try { await onConfirmLinkReports(pending ? [] : selected) }
    finally { setBusy(false) }
  }

  return (
    <PageModalSlot
      isOpen
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: busy ? undefined : onClose },
        { label: 'Liên kết báo trùng' },
      ]}
      title="Liên kết phản ánh trùng lặp"
      subtitle="Đối chiếu tọa độ GPS từ ảnh hiện trường và liên kết phản ánh vào hồ sơ chính."
      backLabel="Quay lại"
    >
      <div ref={modalBodyRef} className="max-w-3xl rg-holo-card p-6 flex flex-col gap-4">
        <div className="min-h-0 space-y-4 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold">Hồ sơ chính</span>
            <select value={linkMasterCaseId} disabled={busy || selectedReportIds.length === 1} className="rg-field w-full" onChange={event => {
              setLinkMasterCaseId(event.target.value)
              setSelected([])
              setPhotoChoice('')
              setLinkAuditNotes('')
            }}>
              {cases.filter(row => selectedReportIds.includes(row.id) && !!row.project_id).map(row =>
                <option key={row.id} value={row.id}>{row.code} · {row.defect_title}</option>
              )}
            </select>
          </label>
          {pending ? <p role="status" className="text-[var(--warning)]">Có yêu cầu liên kết đang chờ đối soát.</p> : <>
            <section aria-label="Tìm theo GPS ảnh" className="space-y-2">
              {source.isFetching && <p role="status">Đang tải ảnh hồ sơ chính…</p>}
              {source.error && <p role="alert" className="text-[var(--danger)]">{reportError(source.error)} <button type="button" className="underline" onClick={() => void source.refetch()}>Thử lại</button></p>}
              {source.isSuccess && !photos.length && <p>Hồ sơ chính chưa có ảnh để đối chiếu GPS.</p>}
              {photo && master?.project_id && <>
                <label className="block space-y-1">
                  <span className="font-semibold">Ảnh dùng để tìm phản ánh gần</span>
                  <select className="rg-field w-full" disabled={busy} value={photo.evidenceId} onChange={event => { setPhotoChoice(event.target.value); setSelected([]) }}>
                    {photos.map(row => <option key={row.evidenceId} value={row.evidenceId}>{row.label}</option>)}
                  </select>
                </label>
                <PossibleReportMatches key={`${master.id}:${photo.evidenceId}`} epoch={epoch} projectId={master.project_id}
                  caseId={master.id} report={source.data!.find(row => row.reportId === photo.reportId)!} evidenceId={photo.evidenceId}
                  selected={selected} onToggle={toggleReport} disabled={busy} />
              </>}
              {reportsError && <p role="alert" data-testid="link-err-reports" className="text-[var(--danger)] font-medium">{reportsError}</p>}
            </section>
            <label className="block space-y-1 border-t border-[var(--border)] pt-3">
              <span className="font-semibold">Lý do liên kết <span className="text-[var(--danger)]">*</span></span>
              <textarea aria-label="Lý do liên kết" aria-invalid={Boolean(notesError)} aria-describedby={notesError ? 'link-err-notes' : undefined} rows={2} maxLength={1000} disabled={busy} value={linkAuditNotes} onChange={event => setLinkAuditNotes(event.target.value)} className="rg-field w-full" placeholder="Nhập lý do liên kết các phản ánh trùng lặp (tối đa 1.000 ký tự)..." />
              {notesError && <p id="link-err-notes" role="alert" data-testid="link-err-notes" className="text-[var(--danger)] font-medium">{notesError}</p>}
            </label>
          </>}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-3 text-xs">
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy
          </ArcButton>
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? 'Đang xác nhận…' : pending ? 'Đối soát yêu cầu liên kết' : `Xác nhận liên kết ${selected.length} phản ánh`}
          </ArcButton>
        </footer>
      </div>
    </PageModalSlot>
  )
}
