import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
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
  const submit = async () => {
    if (busy) return
    setBusy(true)
    try { await onConfirmLinkReports(pending ? [] : selected) }
    finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" aria-labelledby="link-reports-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-brand-border bg-white p-5 shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 id="link-reports-title" className="flex items-center gap-2 text-base font-bold text-brand-dark">
            <Icon name="link" size={20} className="text-brand-gold" /> Liên kết báo trùng
          </h3>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><Icon name="close" size={18} /></button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto py-3 text-xs">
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
          {pending ? <p role="status" className="text-amber-800">Có yêu cầu liên kết đang chờ đối soát.</p> : <>
            <section aria-label="Tìm theo GPS ảnh" className="space-y-2">
              {source.isFetching && <p role="status">Đang tải ảnh hồ sơ chính…</p>}
              {source.error && <p role="alert" className="text-rose-700">{reportError(source.error)} <button type="button" className="underline" onClick={() => void source.refetch()}>Thử lại</button></p>}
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
            </section>
            <label className="block space-y-1 border-t border-slate-100 pt-3">
              <span className="font-semibold">Lý do liên kết</span>
              <textarea rows={2} maxLength={1000} disabled={busy} value={linkAuditNotes} onChange={event => setLinkAuditNotes(event.target.value)} className="rg-field w-full" />
            </label>
          </>}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 text-xs">
          <button type="button" disabled={busy} onClick={onClose} className="rg-btn">Hủy</button>
          <button type="button" disabled={busy || (!pending && (!selected.length || !linkAuditNotes.trim()))}
            onClick={() => void submit()} className="rounded-lg bg-brand-gold px-4 py-2 font-bold text-white disabled:opacity-40">
            {busy ? 'Đang xác nhận…' : pending ? 'Đối soát yêu cầu liên kết' : `Xác nhận liên kết ${selected.length} phản ánh`}
          </button>
        </footer>
      </div>
    </div>
  )
}
