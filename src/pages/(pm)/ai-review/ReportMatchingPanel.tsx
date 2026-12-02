import { useToastStore } from '../../../store/toastStore'
import React, { useEffect, useRef, useState } from 'react'
import { reportMatchingService, matchingError, type MatchingLocationView } from '../../../api/services/reportMatchingService'
import type { CaseReportDetail } from '../../../api/services/caseReportService'
import { useAuthStore } from '../../../store/authStore'
import { useCaseReportMedia } from './useCaseReportMedia'

const STATUS_LABEL: Record<string, string> = { GPS_MISSING: 'Ảnh thiếu GPS', GPS_UNCONFIRMED: 'Có GPS nhưng PM chưa xác nhận', GPS_CONFIRMED: 'PM đã xác nhận GPS ảnh', SCOPE_CONFIRMED: 'PM đã xác nhận phạm vi segment', MATCHING_LOCATION_STALE: 'Cần xác nhận lại vị trí' }

export function ReportMatchingPanel({ projectId, report, disabled, onConfirming, onChanged }: {
  projectId: string
  report: CaseReportDetail
  disabled: boolean
  onConfirming: (busy: boolean) => void
  onChanged: () => void
}) {
  const { reportId } = report
  const media = useCaseReportMedia()
  const showToast = useToastStore(state => state.show)
  const epoch = useAuthStore(s => s.authEpoch)
  const mounted = useRef(false)
  const sending = useRef(false)
  const [view, setView] = useState<{ data?: MatchingLocationView; error?: string } | null>(null), [reload, setReload] = useState(0)
  const [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState('')
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    setView(null); setReason(''); setErr(''); setOk('')
    reportMatchingService.read(projectId, reportId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setView({ data }) })
      .catch(error => { if (!controller.signal.aborted) setView({ error: matchingError(error) }) })
    return () => controller.abort()
  }, [epoch, projectId, reportId, reload])
  const data = view?.data

  let pending: ReturnType<typeof reportMatchingService.pending> = null, journalError = ''
  try { pending = reportMatchingService.pending(projectId, reportId) } catch (e) { journalError = (e as Error).message }
  const confirmation = data?.status === 'GPS_CONFIRMED' || data?.status === 'SCOPE_CONFIRMED' ? data.confirmation : null
  const gpsPhotos = [...report.originalEvidence, ...report.supplements.flatMap(item => item.evidence)].flatMap((photo, index) => {
    const gps = data?.evidence.find(evidence => evidence.evidenceId === photo.evidenceId)
    if (gps?.latitude == null || gps.longitude == null || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude) ||
      Math.abs(gps.latitude) > 90 || Math.abs(gps.longitude) > 180) return []
    return [{ photo, index, gps }]
  })
  const viewedEvidenceId = media?.selected?.reportId === reportId ? media.selected.evidence.evidenceId : undefined
  const target = gpsPhotos.find(({ photo }) => photo.evidenceId === viewedEvidenceId)
    ?? gpsPhotos.find(({ photo }) => photo.evidenceId === confirmation?.evidenceId)
    ?? gpsPhotos[0]
  const evidenceId = target?.photo.evidenceId ?? null
  const showConfirmationForm = !!evidenceId && evidenceId !== confirmation?.evidenceId && !pending
  const canConfirm = !!data && showConfirmationForm && !disabled && !busy && !journalError

  const confirm = async (replay = false) => {
    if (disabled || sending.current || !data || (replay ? !pending : !canConfirm || !reason.trim())) return
    const active = () => mounted.current && useAuthStore.getState().authEpoch === epoch
    sending.current = true
    setBusy(true); onConfirming(true); setErr(''); setOk('')
    try {
      const input = replay && pending ? pending.body : {
        sourceVersion: data.sourceVersion, geometryVersion: data.geometryVersion,
        evidenceId, segmentIds: confirmation?.segmentIds ?? [], reason,
      }
      const fresh = await reportMatchingService.confirm(projectId, reportId, input)
      if (!active()) return
      setView({ data: fresh }); setReason('')
      setOk('Đã xác nhận vị trí phản ánh.'); showToast('success', 'Đã xác nhận vị trí phản ánh.', 'amber'); onChanged()
    } catch (e) {
      if (active()) {
        setErr(matchingError(e))
        showToast('error', 'Chưa xác nhận được vị trí phản ánh.', 'amber')
      }
    } finally {
      sending.current = false
      onConfirming(false)
      if (active()) setBusy(false)
    }
  }
  return <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-2" data-testid="matching-panel">
    <p className="font-semibold text-slate-800">Vị trí phản ánh dùng để đối chiếu</p>
    {!view && <p role="status" className="text-slate-500">Đang đọc xác nhận vị trí…</p>}
    {view?.error && <p role="alert" className="text-rose-700">{view.error} <button type="button" className="underline" onClick={() => setReload(n => n + 1)}>Thử lại</button></p>}
    {data && <>
      <p data-testid="matching-status" className="text-slate-600">{STATUS_LABEL[data.status] || 'Chưa xác nhận vị trí'}</p>
      {gpsPhotos.length > 0 && <div className="space-y-1">
        <label className="grid min-w-0 gap-1">Ảnh có GPS
          <select className="rg-field w-full min-w-0" value={evidenceId ?? ''} disabled={disabled || busy || !!pending} onChange={event => {
            const selected = gpsPhotos.find(({ photo }) => photo.evidenceId === event.target.value)
            if (selected) media?.select(reportId, selected.photo)
          }}>
            {gpsPhotos.map(({ photo, index, gps }) => <option key={photo.evidenceId} value={photo.evidenceId}>
              {photo.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} {index + 1} · {gps.latitude}, {gps.longitude}
            </option>)}
          </select>
        </label>
        {target && evidenceId && evidenceId !== viewedEvidenceId && <button type="button" className="underline" onClick={() => media?.select(reportId, target.photo)}>Xem ảnh đã chọn</button>}
      </div>}
      {showConfirmationForm && <div className="space-y-1">
        <input aria-label="Lý do xác nhận vị trí" value={reason} maxLength={1000} disabled={busy} onChange={e => setReason(e.target.value)} placeholder="Lý do xác nhận vị trí" className="rg-field w-full" />
        <button type="button" disabled={!canConfirm || !reason.trim()} onClick={() => void confirm()} className="rg-btn text-xs">{busy ? 'Đang gửi…' : 'Xác nhận vị trí'}</button>
      </div>}
      {pending && <p role="status" className="text-amber-800">Có lệnh xác nhận chưa rõ kết quả{pending.rejected ? ' (đã bị từ chối)' : ''}. <button type="button" className="underline" disabled={disabled || busy} onClick={() => { if (pending.rejected) { reportMatchingService.discardRejected(projectId, reportId); setReload(n => n + 1) } else void confirm(true) }}>{pending.rejected ? 'Bỏ lệnh bị từ chối' : 'Gửi lại nguyên vẹn'}</button></p>}
    </>}
    {journalError && <p role="alert" className="text-rose-700">{journalError}</p>}
    {err && <p role="alert" className="text-rose-700">{err}</p>}{ok && <p role="status" className="text-emerald-700">{ok}</p>}
  </div>
}
