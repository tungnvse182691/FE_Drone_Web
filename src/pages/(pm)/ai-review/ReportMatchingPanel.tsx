import { useToastStore } from '../../../store/toastStore'
import React, { useEffect, useRef, useState } from 'react'
import { reportMatchingService, matchingError, type MatchingLocationView } from '../../../api/services/reportMatchingService'
import { triageGeometryService, type TriageSegment } from '../../../api/services/triageGeometryService'
import type { CaseReportDetail } from '../../../api/services/caseReportService'
import { useAuthStore } from '../../../store/authStore'
import type { TriageCase } from './types'
import { useCaseReportMedia } from './useCaseReportMedia'

const STATUS_LABEL: Record<string, string> = { GPS_MISSING: 'Ảnh thiếu GPS', GPS_UNCONFIRMED: 'Có GPS nhưng PM chưa xác nhận', GPS_CONFIRMED: 'PM đã xác nhận GPS ảnh', SCOPE_CONFIRMED: 'PM đã xác nhận phạm vi segment', MATCHING_LOCATION_STALE: 'Cần xác nhận lại vị trí' }

export function ReportMatchingPanel({ projectId, report, geometryPin, disabled, onConfirming, onChanged }: {
  projectId: string
  report: CaseReportDetail
  geometryPin?: NonNullable<TriageCase['routingSource']>['source']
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
  const [usePhoto, setUsePhoto] = useState(true)
  const [showSegments, setShowSegments] = useState(false)
  const [segmentRead, setSegmentRead] = useState<{ segments?: TriageSegment[]; error?: string }>()
  const [segmentReload, setSegmentReload] = useState(0)
  const [segmentChoice, setSegmentChoice] = useState<{ geometryVersion: string; ids: string[] }>()
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    setView(null); setReason(''); setErr(''); setOk(''); setUsePhoto(true); setSegmentChoice(undefined)
    reportMatchingService.read(projectId, reportId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setView({ data }) })
      .catch(error => { if (!controller.signal.aborted) setView({ error: matchingError(error) }) })
    return () => controller.abort()
  }, [epoch, projectId, reportId, reload])
  const data = view?.data
  const geometryVersion = data?.geometryVersion
  const { roadSectionId, routeVersionId, segmentSetId } = geometryPin ?? {}
  const pinMatches = !!(geometryVersion && roadSectionId && routeVersionId && segmentSetId && geometryPin?.geometryVersion === geometryVersion)
  useEffect(() => {
    setSegmentRead(undefined)
    if (!showSegments || !pinMatches || !roadSectionId || !routeVersionId || !segmentSetId) return
    const controller = new AbortController()
    triageGeometryService.package(projectId, { roadSectionId, currentVersionId: routeVersionId }, segmentSetId, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return
        if (result.geometryVersion !== geometryVersion || !Array.isArray(result.segments) ||
          result.segments.some(segment => !segment?.id || !Number.isInteger(segment.sequence))) {
          throw new Error('Danh sách phân đoạn không khớp phạm vi đã lưu của hồ sơ.')
        }
        setSegmentRead({ segments: [...result.segments].sort((a, b) => a.sequence - b.sequence) })
      })
      .catch(error => { if (!controller.signal.aborted) setSegmentRead({ error: matchingError(error) }) })
    return () => controller.abort()
  }, [showSegments, pinMatches, projectId, roadSectionId, routeVersionId, segmentSetId, geometryVersion, segmentReload])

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
  const evidenceId = usePhoto ? target?.photo.evidenceId ?? null : null
  const savedSegmentIds = confirmation?.segmentIds ?? []
  const segmentIds = pinMatches && segmentChoice && segmentChoice.geometryVersion === geometryVersion
    ? segmentChoice.ids : savedSegmentIds
  const unchanged = confirmation && confirmation.evidenceId === evidenceId &&
    savedSegmentIds.length === segmentIds.length && savedSegmentIds.every(id => segmentIds.includes(id))
  const canConfirm = !!data && !disabled && !busy && !pending && !journalError && !unchanged && (!!evidenceId || segmentIds.length > 0)
  const segments = pinMatches ? segmentRead?.segments : undefined

  const confirm = async (replay = false) => {
    if (disabled || sending.current || !data || (replay ? !pending : !canConfirm || !reason.trim())) return
    const active = () => mounted.current && useAuthStore.getState().authEpoch === epoch
    sending.current = true
    setBusy(true); onConfirming(true); setErr(''); setOk('')
    try {
      const input = replay && pending ? pending.body : { sourceVersion: data.sourceVersion, geometryVersion: data.geometryVersion, evidenceId, segmentIds, reason }
      const fresh = await reportMatchingService.confirm(projectId, reportId, input)
      if (!active()) return
      setView({ data: fresh }); setSegmentChoice(undefined); setReason('')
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
            setUsePhoto(!!selected)
            if (selected) media?.select(reportId, selected.photo)
          }}>
            <option value="">Chỉ dùng phạm vi phân đoạn</option>
            {gpsPhotos.map(({ photo, index, gps }) => <option key={photo.evidenceId} value={photo.evidenceId}>
              {photo.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} {index + 1} · {gps.latitude}, {gps.longitude}
            </option>)}
          </select>
        </label>
        {target && evidenceId && evidenceId !== viewedEvidenceId && <button type="button" className="underline" onClick={() => media?.select(reportId, target.photo)}>Xem ảnh đã chọn</button>}
      </div>}
      <details onToggle={event => { if (event.currentTarget.open) setShowSegments(true) }}>
        <summary className="cursor-pointer py-1 font-medium">Phạm vi phân đoạn{segmentIds.length > 0 && ` (${segmentIds.length})`}</summary>
        {!pinMatches && <p className="text-slate-600">Chưa có bộ phân đoạn đã lưu khớp với phiên bản hình học của phản ánh.</p>}
        {pinMatches && !segmentRead && <p role="status">Đang tải phân đoạn…</p>}
        {pinMatches && segmentRead?.error && <p role="alert" className="text-rose-700">{segmentRead.error} <button type="button" className="underline" onClick={() => setSegmentReload(n => n + 1)}>Thử lại</button></p>}
        {segments?.length === 0 && <p className="text-slate-600">Bộ phân đoạn chưa có dữ liệu.</p>}
        {!!segments?.length && <fieldset aria-label="Chọn phạm vi phân đoạn" className="max-h-32 space-y-1 overflow-y-auto rounded border border-slate-200 p-2" disabled={disabled || busy || !!pending}>
          {segments.map(segment => <label key={segment.id} className="flex items-center gap-2">
            <input type="checkbox" checked={segmentIds.includes(segment.id)} disabled={segmentIds.length >= 200 && !segmentIds.includes(segment.id)}
              onChange={event => setSegmentChoice({ geometryVersion: data.geometryVersion, ids: event.target.checked ? [...segmentIds, segment.id] : segmentIds.filter(id => id !== segment.id) })} />
            Phân đoạn {segment.sequence}{segment.startStationMeters != null && segment.endStationMeters != null && ` · ${segment.startStationMeters}–${segment.endStationMeters} m`}
          </label>)}
        </fieldset>}
      </details>
      {!pending && !unchanged && (!!evidenceId || segmentIds.length > 0) && <div className="space-y-1">
        <input aria-label="Lý do xác nhận vị trí" value={reason} maxLength={1000} disabled={busy} onChange={e => setReason(e.target.value)} placeholder="Lý do xác nhận vị trí" className="rg-field w-full" />
        <button type="button" disabled={!canConfirm || !reason.trim()} onClick={() => void confirm()} className="rg-btn text-xs">{busy ? 'Đang gửi…' : 'Xác nhận vị trí'}</button>
      </div>}
      {pending && <p role="status" className="text-amber-800">Có lệnh xác nhận chưa rõ kết quả{pending.rejected ? ' (đã bị từ chối)' : ''}. <button type="button" className="underline" disabled={disabled || busy} onClick={() => { if (pending.rejected) { reportMatchingService.discardRejected(projectId, reportId); setReload(n => n + 1) } else void confirm(true) }}>{pending.rejected ? 'Bỏ lệnh bị từ chối' : 'Gửi lại nguyên vẹn'}</button></p>}
    </>}
    {journalError && <p role="alert" className="text-rose-700">{journalError}</p>}
    {err && <p role="alert" className="text-rose-700">{err}</p>}{ok && <p role="status" className="text-emerald-700">{ok}</p>}
  </div>
}
