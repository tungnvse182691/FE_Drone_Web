import React, { useEffect, useRef, useState } from 'react'
import { currentMatchingConfirmation, matchingError, reportMatchingService, type MatchingGroupSource, type MatchingLocationView } from '../../../api/services/reportMatchingService'
import { useAuthStore } from '../../../store/authStore'
import { drawerReportLabel } from './drawerPresentation'
import { useCaseReportMedia } from './useCaseReportMedia'

const STATUS_LABEL: Record<string, string> = { GPS_MISSING: 'Ảnh thiếu GPS', GPS_UNCONFIRMED: 'Có GPS nhưng PM chưa xác nhận', GPS_CONFIRMED: 'PM đã xác nhận GPS ảnh', SCOPE_CONFIRMED: 'PM đã xác nhận phạm vi phân đoạn', MATCHING_LOCATION_STALE: 'Cần xác nhận lại vị trí' }

type MatchingRead = { data: MatchingLocationView } | { error: string }

export function ReportMatchingPanel({ projectId, disabled, onConfirming, onChanged }: {
  projectId: string
  disabled: boolean
  onConfirming: (busy: boolean) => void
  onChanged: () => void
}) {
  const media = useCaseReportMedia()!
  const { caseId, reports, activeReportId } = media
  const epoch = useAuthStore(s => s.authEpoch)
  const mounted = useRef(false), sending = useRef(false)
  const [reads, setReads] = useState<Record<string, MatchingRead>>({})
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [single, setSingle] = useState(false)
  const [reload, setReload] = useState(0)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Awaited<ReturnType<typeof reportMatchingService.confirmGroup>>>()
  const memberIds = JSON.stringify(reports.map(report => report.reportId))
  let pendingGroup: ReturnType<typeof reportMatchingService.pendingGroup> = null, journalError = ''
  try { pendingGroup = reportMatchingService.pendingGroup(projectId, caseId) } catch (e) { journalError = matchingError(e) }

  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    setReads({})
    const ids: string[] = JSON.parse(memberIds)
    const readSources = async () => {
      for (const id of ids) {
        if (controller.signal.aborted) break
        const value = await reportMatchingService.read(projectId, id, controller.signal)
          .then(data => ({ data })).catch(e => ({ error: matchingError(e) }))
        if (!controller.signal.aborted) setReads(old => ({ ...old, [id]: value }))
      }
    }
    void readSources()
    return () => controller.abort()
  }, [epoch, projectId, memberIds, reload])

  const shownReports = single ? reports.filter(report => report.reportId === activeReportId) : reports
  const rows = shownReports.map(report => {
    const id = report.reportId
    const read = reads[id]
    const data = read && 'data' in read ? read.data : undefined
    const confirmation = currentMatchingConfirmation(data)
    const photos = [...report.originalEvidence, ...report.supplements.flatMap(item => item.evidence)]
    const gpsPhotos = photos.flatMap((photo, index) => {
      const matches = data?.evidence.filter(evidence => evidence.evidenceId === photo.evidenceId)
      const gps = matches?.length === 1 ? matches[0] : undefined
      if (photos.filter(item => item.evidenceId === photo.evidenceId).length !== 1 ||
          gps?.latitude == null || gps.longitude == null || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude) ||
          Math.abs(gps.latitude) > 90 || Math.abs(gps.longitude) > 180 ||
          photo.location && (photo.location.latitude !== gps.latitude || photo.location.longitude !== gps.longitude)) return []
      return [{ photo, index, gps }]
    })
    let pending: ReturnType<typeof reportMatchingService.pending> = null
    try { pending = reportMatchingService.pending(projectId, id) } catch (e) { journalError = matchingError(e) }
    const confirmedPhoto = gpsPhotos.find(row => row.photo.evidenceId === confirmation?.evidenceId &&
      row.gps.latitude === confirmation.latitude && row.gps.longitude === confirmation.longitude)
    const target = gpsPhotos.find(row => row.photo.evidenceId === (pending?.body.evidenceId ?? choices[id]))
      ?? (!pending ? confirmedPhoto ?? (gpsPhotos.length === 1 ? gpsPhotos[0] : undefined) : undefined)
    const source: MatchingGroupSource = { reportId: id }
    if (pending?.rejected) source.error = 'Yêu cầu trước đã bị từ chối.'
    else if (pending) source.error = 'Có yêu cầu GPS đang chờ đối chiếu.'
    else if (!data) source.error = read && 'error' in read ? read.error : 'Đang đọc vị trí phản ánh…'
    else if (!target) source.error = gpsPhotos.length ? 'Chọn ảnh dùng để xác nhận.' : 'Chưa có ảnh GPS hợp lệ để xác nhận.'
    else if (target === confirmedPhoto) source.confirmationId = confirmation!.id
    else {
      source.previousId = data.confirmation?.id ?? null
      source.input = {
        sourceVersion: data.sourceVersion, geometryVersion: data.geometryVersion, evidenceId: target.photo.evidenceId,
        segmentIds: confirmation?.segmentIds ?? [], reason: reason.trim(),
      }
    }
    return { report, data, gpsPhotos, target, pending, source }
  })

  const submit = async (sources?: MatchingGroupSource[]) => {
    if (disabled || sending.current || journalError) return
    if (sources && !sources.some(source => source.input)) return
    const active = () => mounted.current && useAuthStore.getState().authEpoch === epoch
    sending.current = true
    setBusy(true); onConfirming(true); setError(''); setResult(undefined)
    try {
      const completed = await reportMatchingService.confirmGroup(projectId, caseId, sources)
      if (!active()) return
      setReads(old => ({ ...old, ...Object.fromEntries(Object.entries(completed.views).map(([id, data]) => [id, { data }])) }))
      setResult(completed); setReason('')
      if (completed.sources.some(source => source.confirmationId && !completed.errors[source.reportId])) onChanged()
    } catch (e) {
      if (active()) setError(matchingError(e))
    } finally {
      sending.current = false
      onConfirming(false)
      if (active()) setBusy(false)
    }
  }

  const progress = result?.sources ?? pendingGroup
  const ready = rows.every(row => !!reads[row.report.reportId]) && rows.some(row => !!row.source.input)
  return <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-2" data-testid="matching-panel">
    <p className="font-semibold text-slate-800">Vị trí phản ánh dùng để đối chiếu</p>
    {reports.length > 1 && !pendingGroup && <label className="grid gap-1">Phạm vi xác nhận GPS
      <select className="rg-field w-full" value={single ? 'single' : 'group'} disabled={disabled || busy} onChange={event => setSingle(event.target.value === 'single')}>
        <option value="group">Nhóm phản ánh ({reports.length})</option>
        <option value="single">Phản ánh đang xem</option>
      </select>
    </label>}
    <ul className="space-y-2">
      {rows.map(({ report, data, gpsPhotos, target, pending, source }) => <li key={report.reportId} className="min-w-0 space-y-1 border-b border-slate-100 pb-2">
        <p className="font-medium">{drawerReportLabel(reports, report.reportId)}</p>
        {data && <p data-testid="matching-status" className="text-slate-600">{STATUS_LABEL[data.status] || 'Chưa xác nhận vị trí'}</p>}
        {!!gpsPhotos.length && <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 grow gap-1">Ảnh dùng để xác nhận
            <select className="rg-field w-full min-w-0" value={target?.photo.evidenceId ?? ''} disabled={disabled || busy || !!pending || !!pendingGroup}
              onChange={event => {
                const selected = gpsPhotos.find(row => row.photo.evidenceId === event.target.value)
                if (!selected) return
                setChoices(old => ({ ...old, [report.reportId]: selected.photo.evidenceId }))
                media.select(report.reportId, selected.photo)
              }}>
              {!target && <option value="">Chọn ảnh có GPS</option>}
              {gpsPhotos.map(({ photo, index, gps }) => <option key={photo.evidenceId} value={photo.evidenceId}>
                {photo.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} {index + 1} · {gps.latitude}, {gps.longitude}
              </option>)}
            </select>
          </label>
          {target && <button type="button" disabled={busy || disabled} className="underline" onClick={() => media.select(report.reportId, target.photo)}>Xem ảnh</button>}
        </div>}
        {source.error && <p className="text-slate-600">{source.error}</p>}
        {pending && !pendingGroup && <button type="button" className="underline" disabled={disabled || busy} onClick={() => {
          if (pending.rejected) { reportMatchingService.discardRejected(projectId, report.reportId); setReload(n => n + 1) }
          else void submit([{ reportId: report.reportId, input: pending.body }])
        }}>{pending.rejected ? 'Bỏ lệnh bị từ chối' : 'Đối chiếu xác nhận đang chờ'}</button>}
      </li>)}
    </ul>
    {rows.some(row => reads[row.report.reportId] && 'error' in reads[row.report.reportId]) && <button type="button" disabled={busy} className="underline" onClick={() => setReload(n => n + 1)}>Đọc lại vị trí</button>}
    {progress && <div role="status">
      <p className="font-medium">Đã xác nhận vị trí {progress.filter(source => {
        const read = reads[source.reportId]
        return source.confirmationId && !result?.errors[source.reportId] && read && 'data' in read &&
          currentMatchingConfirmation(read.data)?.id === source.confirmationId
      }).length}/{progress.length} phản ánh.</p>
      {progress.filter(source => result?.errors[source.reportId] || source.error).map(source => <p key={source.reportId} className="text-amber-800">
        {drawerReportLabel(reports, source.reportId)} · {result?.errors[source.reportId] || source.error}
      </p>)}
    </div>}
    {pendingGroup ? <button type="button" disabled={disabled || busy || !!journalError} onClick={() => void submit()} className="rg-btn text-xs">Đối chiếu và tiếp tục xác nhận GPS</button>
      : rows.some(row => row.source.input) && <div className="space-y-1">
        <input aria-label="Lý do xác nhận vị trí" value={reason} maxLength={2000} disabled={busy} onChange={event => setReason(event.target.value)} placeholder="Lý do xác nhận vị trí" className="rg-field w-full" />
        <button type="button" disabled={disabled || busy || !ready || !reason.trim() || !!journalError}
          onClick={() => void submit(rows.map(row => row.source))} className="rg-btn text-xs">{busy ? 'Đang gửi…' : 'Xác nhận GPS'}</button>
      </div>}
    {(journalError || error) && <p role="alert" className="text-rose-700">{journalError || error}</p>}
  </div>
}
