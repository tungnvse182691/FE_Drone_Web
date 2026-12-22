import React, { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RouteMap } from '../../../components/maps/TaskRouteMap'
import { utm48NToWgs84 } from '../../../api/services/alignmentService'
import { defectSourceGps, defectSourcesService, sourceGpsText } from '../../../api/services/defectSourcesService'
import { workflowCollection } from '../../../api/services/workflowCollection'
import { fieldTaskReadService } from '../../../api/services/fieldTaskReadService'
import { exportError } from '../../../api/services/projectExportService'
import { useAuthStore } from '../../../store/authStore'
import { metricMapCoordinates, chainageReference, confirmedProposalRange, snapChainage, validateChainagePick, stationKmLabel, type ChainageSelection } from '../../../utils/proposalMapChainage'
import { chainageAtOffset } from '../../../utils/proposalMapChainage'
import { readProposalMapContext } from './proposalChainageContext'
import { defectGpsPoint } from '../drone-review/detectionLocation'
import type { ProposalChainagePickerProps } from './ProposalChainagePicker'

type GpsMarker = { point: [number, number]; label: string; defect?: boolean; crew?: boolean; referenceOnly?: boolean }
const meters = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

export default function ProposalChainageMap({ projectId, defectId, segmentSetId, bounds, onConfirm, onPointConfirm, selectedDefectOnly }: ProposalChainagePickerProps) {
  const epoch = useAuthStore(s => s.authEpoch)
  const context = useQuery({
    queryKey: ['proposal-chainage-map', epoch, projectId, defectId, segmentSetId],
    queryFn: ({ signal }) => readProposalMapContext(projectId, defectId, segmentSetId, signal),
    staleTime: 0, retry: false,
  })
  const sources = useInfiniteQuery({
    queryKey: ['defect-sources', epoch, projectId, defectId],
    queryFn: ({ signal, pageParam }) => defectSourcesService.page(projectId, defectId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last, _pages, _param, prior) => last.nextCursor && !prior.includes(last.nextCursor) ? last.nextCursor : undefined,
    staleTime: 30_000, retry: false,
  })
  const display = useMemo(() => {
    if (!context.data) return null
    const geometry = context.data.geometry
    const wgs84 = geometry.wgs84Centerline
    if (wgs84?.type === 'LineString' && wgs84.coordinates && wgs84.coordinates.length >= 2 &&
        wgs84.coordinates.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) {
      return { coords: wgs84.coordinates, error: '' }
    }
    try { return { coords: metricMapCoordinates(geometry).map(p => utm48NToWgs84(...p)), error: '' } }
    catch (e) { return { coords: null, error: exportError(e) } }
  }, [context.data])
  const reference = useMemo(() => {
    try { return context.data ? { value: chainageReference(context.data.geometry), error: '' } : null }
    catch (e) { return { value: null, error: exportError(e) } }
  }, [context.data])
  const crew = useQuery({
    queryKey: ['proposal-chainage-crew', epoch, projectId, defectId, context.data?.road.currentVersionId],
    enabled: !selectedDefectOnly && !!reference?.value,
    queryFn: async ({ signal }) => {
      const tasks = await workflowCollection<{ id: string; projectId: string; defectId?: string; defectIds?: string[] }>(`/projects/${projectId}/field-inspection-tasks`, projectId, signal)
      const result: GpsMarker[] = []
      for (const item of tasks.filter(t => t.defectId === defectId || t.defectIds?.includes(defectId))) {
        const task = await fieldTaskReadService.detail(projectId, item.id, signal)
        if (task.defectId !== defectId || task.routeVersionId !== context.data!.road.currentVersionId || !task.latestSubmissionId) continue
        const submission = await fieldTaskReadService.submission(projectId, task.id, task.latestSubmissionId, signal)
        if ((task.segmentSetId ?? null) !== context.data!.segmentSetId || (task.crsProfileRevisionId ?? null) !== ((context.data!.geometry as {crsProfileRevisionId?:string|null}).crsProfileRevisionId ?? null)) continue
        const offset = submission.locationProof?.observedChainageMeters
        if (typeof offset !== 'number' || !Number.isFinite(offset)) continue
        const history = await fieldTaskReadService.history(projectId, task.id, signal)
        const review = history.details?.reviews.filter(r => r.submissionId === submission.id).sort((a,b) => Date.parse(a.occurredAt)-Date.parse(b.occurredAt)).at(-1)
        // Same-version Crew observation is a reference, never an exact Defect location.
        try { const selected = chainageAtOffset(reference!.value!, offset); result.push({ point: utm48NToWgs84(...selected.metricPoint), label: `Crew ${review?.decision === 'CONFIRM' ? 'đã được duyệt' : 'khai báo'} ${stationKmLabel(selected.stationMeters)} · Dọc tuyến ${offset} m`, crew: review?.decision === 'CONFIRM' }) }
        catch { /* Out-of-route observations cannot be placed reliably. */ }
      }
      return result
    },
    staleTime: 30_000, retry: false,
  })
  const [start, setStart] = useState<ChainageSelection | null>(null)
  const [end, setEnd] = useState<ChainageSelection | null>(null)
  const [target, setTarget] = useState<'start' | 'end'>('start')
  const [error, setError] = useState('')
  // A refreshed geometry must never inherit points picked on an earlier reference.
  useEffect(() => { setStart(null); setEnd(null); setTarget('start'); setError('') }, [reference])
  const markers = useMemo(() => {
    const result: GpsMarker[] = selectedDefectOnly ? [] : [...(crew.data ?? [])]
    const record = selectedDefectOnly && defectGpsPoint(context.data?.defectGeometry)
    if (record) return [{ point: [record.lng, record.lat], label: 'Vị trí khiếm khuyết theo hồ sơ', defect: true } as GpsMarker]
    const pages = sources.data?.pages ?? []
    const gps = pages[0] && defectSourceGps(pages[0].location)
    if (gps) { const [lat, lng] = gps.split(',').map(Number); result.push({ point: [lng, lat], label: 'Vị trí khiếm khuyết theo hồ sơ', defect: true }) }
    if (selectedDefectOnly) {
      if (gps) return result
      // Use one unambiguous source position, never a GPS from a measurement photo.
      const positions = new Set(pages.flatMap(page => page.items.flatMap(source =>
        (source.evidence ?? []).map(item => sourceGpsText(item.gps)))).filter(Boolean))
      if (positions.size === 1 && !sources.hasNextPage) {
        const [lat, lng] = [...positions][0]!.split(',').map(Number)
        result.push({ point: [lng, lat], label: 'GPS nguồn — chỉ tham khảo', referenceOnly: true })
      }
      return result
    }
    const evidence = [...pages.flatMap(p => p.items.flatMap(s => (s.evidence ?? []).map(item => ({ ...item, sourceKind: s.sourceKind })))), ...(pages[0]?.measurementEvidence ?? []).map(item => ({ ...item, sourceKind: 'MEASUREMENT' }))]
    for (const item of evidence) {
      if (!sourceGpsText(item.gps)) continue
      const point: [number, number] = [item.gps!.longitude!, item.gps!.latitude!]
      const label = item.gps!.source.startsWith('DRONE_REFERENCE_') ? 'GPS Drone — chỉ tham khảo' : item.sourceKind === 'REPORT' ? 'GPS Reporter — chỉ tham khảo' : 'GPS ảnh minh chứng — chỉ tham khảo'
      if (!result.some(m => m.label === label && m.point[0] === point[0] && m.point[1] === point[1])) result.push({ point, label })
    }
    return result
  }, [sources.data, sources.hasNextPage, crew.data, selectedDefectOnly, context.data?.defectGeometry])
  let range: ReturnType<typeof confirmedProposalRange> | undefined
  try { range = confirmedProposalRange(start, end, bounds) } catch { /* Draft remains local until explicit confirmation. */ }
  const data = context.data
  return <div className="space-y-3 text-sm">
    {context.isPending && <p role="status">Đang đọc tuyến và phân đoạn…</p>}
    {context.isError && <p role="alert">{exportError(context.error)} <button type="button" className="underline" onClick={() => void context.refetch()}>Thử lại</button></p>}
    {data && <>
      <p className="font-semibold">Tuyến: {data.road.name || data.road.code}</p>
      <p>{data.containing ? 'Phân đoạn ' + data.containing.sequence + ' chứa khiếm khuyết: ' + meters(data.containing.startStationMeters) + ' – ' + meters(data.containing.endStationMeters) + ' m' : 'Chưa xác định phân đoạn chứa khiếm khuyết.'}</p>
      {!!data.segments.length && <details><summary>Phân đoạn đã công bố ({data.segments.length})</summary><ul>{data.segments.map(segment => <li key={segment.id}>Phân đoạn {segment.sequence}: {meters(segment.startStationMeters)} – {meters(segment.endStationMeters)} m</li>)}</ul></details>}
      {display?.error && <p role="alert">{display.error}</p>}
      {reference?.error && <p role="alert">{reference.error}</p>}
      {reference?.value && <>
        <p className="break-words">{reference.value.sourceReference ? 'Căn cứ hiệu chỉnh: ' + reference.value.sourceReference : 'Mốc đầu tuyến: ' + meters(reference.value.stationOriginMeters!) + ' m · Lý trình = mốc đầu + khoảng dọc tuyến'}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={target === 'start' ? 'primary' : 'secondary'} aria-pressed={target === 'start'} onClick={() => { setTarget('start'); setError('') }}>{onPointConfirm ? 'Chọn vị trí cần đo' : 'Chọn điểm đầu'}</Button>
          {!onPointConfirm && <Button type="button" size="sm" variant={target === 'end' ? 'primary' : 'secondary'} aria-pressed={target === 'end'} onClick={() => { setTarget('end'); setError('') }}>Chọn điểm cuối</Button>}
          <Button type="button" size="sm" variant="secondary" disabled={!start && !end} onClick={() => { setStart(null); setEnd(null); setTarget('start'); setError('') }}>Xóa lựa chọn</Button>
        </div>
        <p role="status">Đang chọn: {onPointConfirm ? 'vị trí cần đo' : target === 'start' ? 'điểm đầu' : 'điểm cuối'}</p>
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
      </>}
      {display?.coords && <RouteMap singlePoint={!!onPointConfirm} coords={display.coords} segments={data.segments} markers={markers} sourcesReady={!sources.isPending && (selectedDefectOnly || !reference?.value || !crew.isPending)} reference={reference?.value ?? null} start={start} end={end} onPick={point => {
        if (!reference?.value) return
        try { const selected = snapChainage(reference.value, point, bounds); if (onPointConfirm) { setStart(selected); setError(''); return }; validateChainagePick(target, selected, start, end); if (target === 'start') { setStart(selected); setTarget('end') } else setEnd(selected); setError('') }
        catch (e) { setError(exportError(e)) }
      }} />}
      {reference?.value && <>
        {start && end && <p className="font-semibold">Chiều dài phạm vi: {meters(end.stationMeters - start.stationMeters)} m</p>}
        <dl className="grid sm:grid-cols-2 gap-3">{(onPointConfirm ? [['Vị trí cần đo', start]] as const : [['Điểm đầu', start], ['Điểm cuối', end]] as const).map(([label, point]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{point ? stationKmLabel(point.stationMeters) + ' · Lý trình: ' + meters(point.stationMeters) + ' m · Dọc hình học từ đầu tuyến: ' + meters(point.geometricOffsetMeters) + ' m' : 'Chưa chọn'}</dd></div>)}</dl>
      </>}
    </>}
    {sources.isError && <p role="alert">Không đọc được GPS nguồn: {exportError(sources.error)} <button type="button" className="underline" onClick={() => void sources.refetch()}>Thử lại</button></p>}
    {!!markers.length && <ul className="space-y-1 text-xs">{markers.map((m, i) => <li key={i}>{m.label}: {m.point[1]}, {m.point[0]}</li>)}</ul>}
    {sources.hasNextPage && <Button type="button" size="sm" variant="secondary" disabled={sources.isFetchingNextPage} onClick={() => void sources.fetchNextPage()}>Đọc thêm GPS nguồn</Button>}
    {selectedDefectOnly && sources.isSuccess && !markers.length && !sources.hasNextPage &&
      <p role="status">Chưa xác định được một vị trí GPS duy nhất cho lỗi đang chọn.</p>}
    {!selectedDefectOnly && crew.isError && <p role="alert">Không đọc được số đo Crew: {exportError(crew.error)}</p>}
    <p className="text-[var(--text-secondary)]">{onPointConfirm ? 'Chọn điểm trên tuyến; Crew đối chiếu thực tế trước khi đo.' : 'Chọn hai điểm trên tuyến; nhập độ lệch ngang thủ công.'}</p>
    {!range && start && end && <p role="alert">Điểm cuối phải sau điểm đầu và cả hai phải thuộc phạm vi lý trình hợp lệ của form.</p>}
    <div className="sticky bottom-0 z-10 border-t border-[var(--border)] bg-[var(--surface-raised)] py-3">
    <Button type="button" disabled={!(onPointConfirm ? start : range) || context.isFetching || context.isError} onClick={() => {
      if (context.isFetching || context.isError) return
      if (onPointConfirm && start) {
        const segments = data?.segments.filter(s => start.stationMeters >= s.startStationMeters && start.stationMeters <= s.endStationMeters) ?? []
        onPointConfirm({kind:'measure',stationMeters:start.stationMeters,geometricOffsetMeters:start.geometricOffsetMeters,segmentSequence:segments.length === 1 ? segments[0].sequence : null})
      } else if (range) onConfirm(range)
    }}>{onPointConfirm ? 'Xác nhận vị trí' : 'Xác nhận phạm vi'}</Button>
    </div>
  </div>
}
