import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { Map, Marker, NavigationControl, getMapLibreStyle } from '../../../utils/maplibre'
import { utm48NToWgs84, wgs84ToUtm48N } from '../../../api/services/alignmentService'
import { defectSourceGps, defectSourcesService, sourceGpsText } from '../../../api/services/defectSourcesService'
import { exportError } from '../../../api/services/projectExportService'
import { useAuthStore } from '../../../store/authStore'
import { metricMapCoordinates, chainageReference, confirmedProposalRange, projectChainage, type ChainageSelection } from '../../../utils/proposalMapChainage'
import { readProposalMapContext } from './proposalChainageContext'
import type { ProposalChainagePickerProps } from './ProposalChainagePicker'

type GpsMarker = { point: [number, number]; label: string; defect?: boolean }
const meters = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

export default function ProposalChainageMap({ projectId, defectId, segmentSetId, bounds, onConfirm }: ProposalChainagePickerProps) {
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
  const [start, setStart] = useState<ChainageSelection | null>(null)
  const [end, setEnd] = useState<ChainageSelection | null>(null)
  const [target, setTarget] = useState<'start' | 'end'>('start')
  const [error, setError] = useState('')
  // A refreshed geometry must never inherit points picked on an earlier reference.
  useEffect(() => { setStart(null); setEnd(null); setTarget('start'); setError('') }, [reference])
  const markers = useMemo(() => {
    const result: GpsMarker[] = []
    const pages = sources.data?.pages ?? []
    const gps = pages[0] && defectSourceGps(pages[0].location)
    if (gps) { const [lat, lng] = gps.split(',').map(Number); result.push({ point: [lng, lat], label: 'Vị trí khiếm khuyết theo hồ sơ', defect: true }) }
    const evidence = [...pages.flatMap(p => p.items.flatMap(s => (s.evidence ?? []).map(item => ({ ...item, sourceKind: s.sourceKind })))), ...(pages[0]?.measurementEvidence ?? []).map(item => ({ ...item, sourceKind: 'MEASUREMENT' }))]
    for (const item of evidence) {
      if (!sourceGpsText(item.gps)) continue
      const point: [number, number] = [item.gps!.longitude!, item.gps!.latitude!]
      const label = item.gps!.source.startsWith('DRONE_REFERENCE_') ? 'GPS Drone — chỉ tham khảo' : item.sourceKind === 'REPORT' ? 'GPS Reporter — chỉ tham khảo' : 'GPS ảnh minh chứng — chỉ tham khảo'
      if (!result.some(m => m.label === label && m.point[0] === point[0] && m.point[1] === point[1])) result.push({ point, label })
    }
    return result
  }, [sources.data])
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
      <p className="text-[var(--text-secondary)]">Xem số đo Crew trong hồ sơ nguồn. Chưa rõ vị trí: giao đo đạc.</p>
      {reference?.value && <>
        <p className="break-words">{reference.value.sourceReference ? 'Căn cứ hiệu chỉnh: ' + reference.value.sourceReference : 'Mốc đầu tuyến: ' + meters(reference.value.stationOriginMeters!) + ' m · Lý trình = mốc đầu + khoảng dọc tuyến'}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={target === 'start' ? 'primary' : 'secondary'} onClick={() => setTarget('start')}>Chọn điểm đầu</Button>
          <Button type="button" size="sm" variant={target === 'end' ? 'primary' : 'secondary'} onClick={() => setTarget('end')}>Chọn điểm cuối</Button>
        </div>
      </>}
      {display?.coords && <RouteMap coords={display.coords} segments={data.segments} markers={markers} start={start} end={end} onPick={point => {
        if (!reference?.value) return
        try { const selected = projectChainage(reference.value, point); if (target === 'start') { setStart(selected); setTarget('end') } else setEnd(selected); setError('') }
        catch (e) { setError(exportError(e)) }
      }} />}
      {reference?.value && <>
        <dl className="grid sm:grid-cols-2 gap-3">{([['Điểm đầu', start], ['Điểm cuối', end]] as const).map(([label, point]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{point ? 'Lý trình: ' + meters(point.stationMeters) + ' m · Dọc hình học từ đầu tuyến: ' + meters(point.geometricOffsetMeters) + ' m' : 'Chưa chọn'}</dd></div>)}</dl>
      </>}
    </>}
    {sources.isError && <p role="alert">Không đọc được GPS nguồn: {exportError(sources.error)} <button type="button" className="underline" onClick={() => void sources.refetch()}>Thử lại</button></p>}
    {!!markers.length && <ul className="space-y-1 text-xs">{markers.map((m, i) => <li key={i}>{m.label}: {m.point[1]}, {m.point[0]}</li>)}</ul>}
    {sources.hasNextPage && <Button type="button" size="sm" variant="secondary" disabled={sources.isFetchingNextPage} onClick={() => void sources.fetchNextPage()}>Đọc thêm GPS nguồn</Button>}
    {error && <p role="alert">{error}</p>}
    <p className="text-[var(--text-secondary)]">Chọn điểm trên đường tuyến. Bản đồ không tự xác định phạm vi sửa chữa từ GPS. Độ lệch ngang vẫn nhập thủ công.</p>
    {!range && start && end && <p role="alert">Điểm cuối phải sau điểm đầu và cả hai phải thuộc phạm vi lý trình hợp lệ của form.</p>}
    <Button type="button" disabled={!range || context.isFetching || context.isError} onClick={() => { if (range && !context.isFetching && !context.isError) onConfirm(range) }}>Xác nhận phạm vi</Button>
  </div>
}

function RouteMap({ coords, segments, markers, start, end, onPick }: {
  coords: [number, number][]
  segments: Awaited<ReturnType<typeof readProposalMapContext>>['segments']
  markers: GpsMarker[]; start: ChainageSelection | null; end: ChainageSelection | null
  onPick: (point: [number, number]) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map | null>(null)
  const pickRef = useRef(onPick); pickRef.current = onPick
  const [mapError, setMapError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!container.current) return
    let map: Map
    try { map = new Map({ container: container.current, style: getMapLibreStyle('STREETS'), center: coords[0], zoom: 14 }) }
    catch (e) { setMapError(exportError(e)); return }
    mapRef.current = map
    map.addControl(new NavigationControl(), 'top-right')
    const boundaries: Marker[] = []
    map.on('error', () => setMapError('Không tải được một phần bản đồ nền. Hãy kiểm tra tuyến và các điểm theo hồ sơ hiện hành.'))
    map.on('load', () => {
      map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 5 } })
      map.addLayer({ id: 'route-hit', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 20, 'line-opacity': 0 } })
      for (const segment of segments.slice(1)) {
        const p = segment.metricGeometry.coordinates[0]
        const el = document.createElement('span'); el.textContent = '|'; el.title = 'Phân đoạn ' + segment.sequence + ': ' + meters(segment.startStationMeters) + ' – ' + meters(segment.endStationMeters) + ' m'
        el.className = 'font-bold text-[var(--foreground)] bg-[var(--surface-raised)]'
        boundaries.push(new Marker({ element: el }).setLngLat(utm48NToWgs84(p[0], p[1])).addTo(map))
      }
      const xs = coords.map(p => p[0]), ys = coords.map(p => p[1])
      map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 19, duration: 0 })
    })
    map.on('click', 'route-hit', event => {
      if (event.lngLat.lng < 102 || event.lngLat.lng > 108 || event.lngLat.lat < 0 || event.lngLat.lat > 84) return
      const p = wgs84ToUtm48N(event.lngLat.lng, event.lngLat.lat)
      pickRef.current([p.x, p.y])
    })
    const observer = new ResizeObserver(() => map.resize()); observer.observe(container.current)
    return () => { observer.disconnect(); boundaries.forEach(m => m.remove()); mapRef.current = null; map.remove() }
  }, [coords, segments, revision])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const items = markers.map(m => { const el = document.createElement('span'); el.textContent = m.defect ? 'Khiếm khuyết' : 'GPS nguồn'; el.title = m.label; el.className = 'rounded border bg-[var(--surface-raised)] text-[var(--foreground)] px-2 py-1 text-xs shadow'; return new Marker({ element: el }).setLngLat(m.point).addTo(map) })
    for (const [label, point] of [['Đầu', start], ['Cuối', end]] as const) if (point) { const el = document.createElement('span'); el.textContent = label; el.className = 'rounded bg-[var(--foreground)] text-[var(--surface-raised)] px-2 py-1 text-xs'; items.push(new Marker({ element: el }).setLngLat(utm48NToWgs84(...point.metricPoint)).addTo(map)) }
    return () => { items.forEach(m => m.remove()) }
  }, [markers, start, end, coords, segments, revision])
  return <div className="space-y-2"><div ref={container} aria-label="Bản đồ chọn phạm vi lý trình" className="h-[360px] w-full rounded-xl border border-[var(--border)]" />{mapError && <p role="alert">{mapError} <button type="button" className="underline" onClick={() => { setMapError(''); setRevision(n => n + 1) }}>Thử lại bản đồ</button></p>}</div>
}
