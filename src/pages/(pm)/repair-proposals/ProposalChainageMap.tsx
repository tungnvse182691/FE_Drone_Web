import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { Map, Marker, NavigationControl, getMapLibreStyle } from '../../../utils/maplibre'
import { utm48NToWgs84, wgs84ToUtm48N } from '../../../api/services/alignmentService'
import { defectSourceGps, defectSourcesService, sourceGpsText } from '../../../api/services/defectSourcesService'
import { workflowCollection } from '../../../api/services/workflowCollection'
import { fieldTaskReadService } from '../../../api/services/fieldTaskReadService'
import type { GeoJSONSource } from 'maplibre-gl'
import { exportError } from '../../../api/services/projectExportService'
import { useAuthStore } from '../../../store/authStore'
import { metricMapCoordinates, chainageReference, confirmedProposalRange, projectChainage, validateChainagePick, chainageAtStation, selectedMetricLine, stationKmLabel, type ChainageSelection } from '../../../utils/proposalMapChainage'
import { readProposalMapContext } from './proposalChainageContext'
import type { ProposalChainagePickerProps } from './ProposalChainagePicker'

type GpsMarker = { point: [number, number]; label: string; defect?: boolean; crew?: boolean }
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
  const crew = useQuery({
    queryKey: ['proposal-chainage-crew', epoch, projectId, defectId, context.data?.road.currentVersionId],
    enabled: !!reference?.value,
    queryFn: async ({ signal }) => {
      const tasks = await workflowCollection<{ id: string; projectId: string; defectId?: string; defectIds?: string[] }>(`/projects/${projectId}/field-inspection-tasks`, projectId, signal)
      const result: GpsMarker[] = []
      for (const item of tasks.filter(t => t.defectId === defectId || t.defectIds?.includes(defectId))) {
        const task = await fieldTaskReadService.detail(projectId, item.id, signal)
        if (task.defectId !== defectId || task.routeVersionId !== context.data!.road.currentVersionId || !task.latestSubmissionId) continue
        const submission = await fieldTaskReadService.submission(projectId, task.id, task.latestSubmissionId, signal)
        const station = submission.locationProof?.observedChainageMeters
        if (typeof station !== 'number' || !Number.isFinite(station)) continue
        // Same-version Crew observation is a reference, never an exact Defect location.
        try { result.push({ point: utm48NToWgs84(...chainageAtStation(reference!.value!, station).metricPoint), label: `Crew đo ${stationKmLabel(station)} — chỉ tham khảo`, crew: true }) }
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
    const result: GpsMarker[] = [...(crew.data ?? [])]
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
  }, [sources.data, crew.data])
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
      <p className="text-[var(--text-secondary)]">GPS nguồn chỉ tham khảo. Chưa rõ vị trí: giao đo đạc.</p>
      {reference?.value && <>
        <p className="break-words">{reference.value.sourceReference ? 'Căn cứ hiệu chỉnh: ' + reference.value.sourceReference : 'Mốc đầu tuyến: ' + meters(reference.value.stationOriginMeters!) + ' m · Lý trình = mốc đầu + khoảng dọc tuyến'}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={target === 'start' ? 'primary' : 'secondary'} aria-pressed={target === 'start'} onClick={() => { setTarget('start'); setError('') }}>Chọn điểm đầu</Button>
          <Button type="button" size="sm" variant={target === 'end' ? 'primary' : 'secondary'} aria-pressed={target === 'end'} onClick={() => { setTarget('end'); setError('') }}>Chọn điểm cuối</Button>
          <Button type="button" size="sm" variant="secondary" disabled={!start && !end} onClick={() => { setStart(null); setEnd(null); setTarget('start'); setError('') }}>Xóa lựa chọn</Button>
        </div>
        <p role="status">Đang chọn: {target === 'start' ? 'điểm đầu' : 'điểm cuối'}</p>
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
      </>}
      {display?.coords && <RouteMap coords={display.coords} segments={data.segments} markers={markers} sourcesReady={!sources.isPending && (!reference?.value || !crew.isPending)} reference={reference?.value ?? null} start={start} end={end} onPick={point => {
        if (!reference?.value) return
        try { const selected = projectChainage(reference.value, point); validateChainagePick(target, selected, start, end); if (target === 'start') { setStart(selected); setTarget('end') } else setEnd(selected); setError('') }
        catch (e) { setError(exportError(e)) }
      }} />}
      {reference?.value && <>
        {start && end && <p className="font-semibold">Chiều dài phạm vi: {meters(end.stationMeters - start.stationMeters)} m</p>}
        <dl className="grid sm:grid-cols-2 gap-3">{([['Điểm đầu', start], ['Điểm cuối', end]] as const).map(([label, point]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{point ? stationKmLabel(point.stationMeters) + ' · Lý trình: ' + meters(point.stationMeters) + ' m · Dọc hình học từ đầu tuyến: ' + meters(point.geometricOffsetMeters) + ' m' : 'Chưa chọn'}</dd></div>)}</dl>
      </>}
    </>}
    {sources.isError && <p role="alert">Không đọc được GPS nguồn: {exportError(sources.error)} <button type="button" className="underline" onClick={() => void sources.refetch()}>Thử lại</button></p>}
    {!!markers.length && <ul className="space-y-1 text-xs">{markers.map((m, i) => <li key={i}>{m.label}: {m.point[1]}, {m.point[0]}</li>)}</ul>}
    {sources.hasNextPage && <Button type="button" size="sm" variant="secondary" disabled={sources.isFetchingNextPage} onClick={() => void sources.fetchNextPage()}>Đọc thêm GPS nguồn</Button>}
    {crew.isError && <p role="alert">Không đọc được số đo Crew: {exportError(crew.error)}</p>}
    <p className="text-[var(--text-secondary)]">Chọn điểm trên đường tuyến. Bản đồ không tự xác định phạm vi sửa chữa từ GPS. Độ lệch ngang vẫn nhập thủ công.</p>
    {!range && start && end && <p role="alert">Điểm cuối phải sau điểm đầu và cả hai phải thuộc phạm vi lý trình hợp lệ của form.</p>}
    <Button type="button" disabled={!range || context.isFetching || context.isError} onClick={() => { if (range && !context.isFetching && !context.isError) onConfirm(range) }}>Xác nhận phạm vi</Button>
  </div>
}

function RouteMap({ coords, segments, markers, sourcesReady, reference, start, end, onPick }: {
  coords: [number, number][]
  segments: Awaited<ReturnType<typeof readProposalMapContext>>['segments']
  sourcesReady: boolean; reference: ReturnType<typeof chainageReference> | null
  markers: GpsMarker[]; start: ChainageSelection | null; end: ChainageSelection | null
  onPick: (point: [number, number]) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map | null>(null)
  const pickRef = useRef(onPick); pickRef.current = onPick
  const [mapError, setMapError] = useState('')
  const [revision, setRevision] = useState(0)
  const [ready, setReady] = useState(0)
  const focused = useRef(false)
  useEffect(() => {
    if (!container.current) return
    let map: Map
    try { map = new Map({ container: container.current, style: getMapLibreStyle('STREETS'), center: coords[0], zoom: 14 }) }
    catch (e) { setMapError(exportError(e)); return }
    mapRef.current = map
    map.addControl(new NavigationControl(), 'top-right')
    focused.current = false
    map.on('error', () => setMapError('Không tải được một phần bản đồ nền. Hãy kiểm tra tuyến và các điểm theo hồ sơ hiện hành.'))
    map.on('load', () => {
      map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 5 } })
      map.addLayer({ id: 'route-hit', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 20, 'line-opacity': 0 } })
      const segmentFeatures = segments.map((segment, i) => ({ type: 'Feature' as const, properties: { color: i % 2 ? '#0369a1' : '#c2410c', label: `PĐ ${segment.sequence}` }, geometry: { type: 'LineString' as const, coordinates: segment.metricGeometry.coordinates.map(p => utm48NToWgs84(...p)) } }))
      map.addSource('segments', { type: 'geojson', data: { type: 'FeatureCollection', features: segmentFeatures } })
      map.addLayer({ id: 'segments', type: 'line', source: 'segments', paint: { 'line-color': ['get', 'color'], 'line-width': 6 } })
      map.addLayer({ id: 'segment-names', type: 'symbol', source: 'segments', layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-size': 12, 'text-offset': [0, 1.5] }, paint: { 'text-color': '#0f172a', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } })
      const points: Array<{type:'Feature'; properties:{label:string}; geometry:{type:'Point';coordinates:[number,number]}}> = []
      const boundary = (point: [number,number], label: string) => {
        const existing = points.find(p => p.geometry.coordinates[0] === point[0] && p.geometry.coordinates[1] === point[1])
        if (existing) { if (!existing.properties.label.includes(label)) existing.properties.label += ' · ' + label; return }
        points.push({type:'Feature',properties:{label},geometry:{type:'Point',coordinates:point}})
      }
      boundary(coords[0], 'Đầu tuyến')
      boundary(coords.at(-1)!, 'Cuối tuyến')
      for (const segment of segments) {
        boundary(utm48NToWgs84(...segment.metricGeometry.coordinates[0]), stationKmLabel(segment.startStationMeters))
        boundary(utm48NToWgs84(...segment.metricGeometry.coordinates.at(-1)!), stationKmLabel(segment.endStationMeters))
      }
      map.addSource('boundaries', { type:'geojson', data:{type:'FeatureCollection',features:points} })
      map.addLayer({id:'boundaries',type:'circle',source:'boundaries',paint:{'circle-radius':5,'circle-color':'#ffffff','circle-stroke-color':'#0f172a','circle-stroke-width':2}})
      map.addLayer({id:'station-labels',type:'symbol',source:'boundaries',layout:{'text-field':['get','label'],'text-size':12,'text-anchor':'bottom','text-offset':[0,-0.8],'text-variable-anchor':['bottom','top','left','right'],'text-radial-offset':0.8},paint:{'text-color':'#0f172a','text-halo-color':'#ffffff','text-halo-width':2}})
      map.addSource('selection', {type:'geojson',data:{type:'FeatureCollection',features:[]}})
      map.addLayer({id:'selection',type:'line',source:'selection',paint:{'line-color':'#7c3aed','line-width':9,'line-opacity':0.85}})
      // Hit area stays above visible layers without replacing their geometry.
      map.moveLayer('route-hit')
      setReady(n => n + 1)
      const xs = coords.map(p => p[0]), ys = coords.map(p => p[1])
      map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 19, duration: 0 })
    })
    map.on('click', 'route-hit', event => {
      if (event.lngLat.lng < 102 || event.lngLat.lng > 108 || event.lngLat.lat < 0 || event.lngLat.lat > 84) return
      const p = wgs84ToUtm48N(event.lngLat.lng, event.lngLat.lat)
      pickRef.current([p.x, p.y])
    })
    const observer = new ResizeObserver(() => map.resize()); observer.observe(container.current)
    return () => { observer.disconnect(); mapRef.current = null; map.remove() }
  }, [coords, segments, revision])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !sourcesReady || focused.current) return
    focused.current = true
    const source = markers.find(m => m.defect) ?? markers.find(m => m.crew) ?? markers[0]
    if (!source) return
    // Include the source itself and route vicinity; a viewport is not a Defect projection.
    const nearest = coords.reduce((best,p) => Math.hypot(p[0]-source.point[0],p[1]-source.point[1]) < Math.hypot(best[0]-source.point[0],best[1]-source.point[1]) ? p : best)
    const area = [source.point, nearest]
    map.fitBounds([[Math.min(...area.map(p=>p[0])),Math.min(...area.map(p=>p[1]))],[Math.max(...area.map(p=>p[0])),Math.max(...area.map(p=>p[1]))]],{padding:70,maxZoom:17,duration:0})
  }, [markers, sourcesReady, coords, ready])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('selection') as GeoJSONSource | undefined
    source?.setData({type:'FeatureCollection',features:reference && start && end ? [{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:selectedMetricLine(reference,start,end).map(p=>utm48NToWgs84(...p))}}] : []})
  }, [reference, start, end, ready])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const items = markers.map(m => { const el = document.createElement('span'); el.textContent = m.defect ? 'Khiếm khuyết' : m.crew ? 'Crew đo — tham khảo' : 'GPS nguồn — tham khảo'; el.title = m.label; el.className = 'rounded border bg-[var(--surface-raised)] text-[var(--foreground)] px-2 py-1 text-xs shadow'; return new Marker({ element: el }).setLngLat(m.point).addTo(map) })
    for (const [label, point] of [['Đầu', start], ['Cuối', end]] as const) if (point) { const el = document.createElement('span'); el.textContent = label + ' · ' + stationKmLabel(point.stationMeters); el.className = 'rounded bg-[var(--foreground)] text-[var(--surface-raised)] px-2 py-1 text-xs'; items.push(new Marker({ element: el }).setLngLat(utm48NToWgs84(...point.metricPoint)).addTo(map)) }
    return () => { items.forEach(m => m.remove()) }
  }, [markers, start, end, coords, segments, revision])
  return <div className="space-y-2"><div ref={container} aria-label="Bản đồ chọn phạm vi lý trình" className="h-[360px] w-full rounded-xl border border-[var(--border)]" />{mapError && <p role="alert">{mapError} <button type="button" className="underline" onClick={() => { setMapError(''); setRevision(n => n + 1) }}>Thử lại bản đồ</button></p>}</div>
}
