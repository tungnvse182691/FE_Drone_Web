import React, { useEffect, useRef, useState } from 'react'
import { Map, Marker, NavigationControl, Popup, getMapLibreStyle } from '../../utils/maplibre'
import { utm48NToWgs84, wgs84ToUtm48N } from '../../api/services/alignmentService'
import type { SegmentGeometry } from '../../api/services/segmentSetService'
import type { GeoJSONSource } from 'maplibre-gl'
import { exportError } from '../../api/services/projectExportService'
import { chainageReference, selectedMetricLine, stationKmLabel, type ChainageSelection } from '../../utils/proposalMapChainage'
export type RouteGpsMarker = { point: [number,number]; label: string; defect?: boolean; crew?: boolean; referenceOnly?: boolean; color?: string; active?: boolean; onClick?: () => void }
export function RouteMap({ singlePoint, coords, segments, markers, sourcesReady, reference, start, end, onPick, readOnly = false, pinOnlyMode = false, navigation }: {
  singlePoint: boolean
  coords: [number, number][]
  segments: SegmentGeometry[]
  sourcesReady: boolean; reference: ReturnType<typeof chainageReference> | null
  markers: RouteGpsMarker[]; start: ChainageSelection | null; end: ChainageSelection | null
  navigation?: { points: [number, number][] }
  readOnly?: boolean
  pinOnlyMode?: boolean
  onPick: (point: [number, number]) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map | null>(null)
  const pickRef = useRef(onPick); pickRef.current = onPick
  const [mapError, setMapError] = useState('')
  const [revision, setRevision] = useState(0)
  const [ready, setReady] = useState(0)
  const focused = useRef(false)
  const loadedMap = useRef<Map | null>(null)
  useEffect(() => {
    if (!container.current) return
    let map: Map
    try { map = new Map({ container: container.current, style: getMapLibreStyle('STREETS'), center: coords[0] ?? markers[0]?.point, zoom: 14 }) }
    catch (e) { setMapError(exportError(e)); return }
    mapRef.current = map
    map.addControl(new NavigationControl(), 'top-right')
    focused.current = false
    map.on('error', () => setMapError('Không tải được một phần bản đồ nền. Hãy kiểm tra tuyến và các điểm theo hồ sơ hiện hành.'))
    map.on(readOnly ? 'style.load' : 'load', () => {
      map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: coords.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 5 } })
      map.addLayer({ id: 'route-hit', type: 'line', source: 'route', paint: { 'line-color': '#f97316', 'line-width': 20, 'line-opacity': 0 } })
      const segmentFeatures = segments.map((segment, i) => ({ type: 'Feature' as const, properties: { color: i % 2 ? '#0369a1' : '#c2410c', label: `PĐ ${segment.sequence}` }, geometry: { type: 'LineString' as const, coordinates: segment.wgs84Geometry?.coordinates ?? segment.metricGeometry.coordinates.map(p => utm48NToWgs84(...p)) } }))
      map.addSource('segments', { type: 'geojson', data: { type: 'FeatureCollection', features: segmentFeatures } })
      map.addLayer({ id: 'segments', type: 'line', source: 'segments', paint: { 'line-color': ['get', 'color'], 'line-width': 6 } })
      map.addLayer({ id: 'segment-names', type: 'symbol', source: 'segments', layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-size': 12, 'text-offset': [0, 1.5] }, paint: { 'text-color': '#0f172a', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } })
      const points: Array<{type:'Feature'; properties:{label:string}; geometry:{type:'Point';coordinates:[number,number]}}> = []
      const boundary = (point: [number,number], label: string) => {
        const existing = points.find(p => p.geometry.coordinates[0] === point[0] && p.geometry.coordinates[1] === point[1])
        if (existing) { if (!existing.properties.label.includes(label)) existing.properties.label += ' · ' + label; return }
        points.push({type:'Feature',properties:{label},geometry:{type:'Point',coordinates:point}})
      }
      if (coords.length) boundary(coords[0], 'Đầu tuyến')
      if (coords.length) boundary(coords.at(-1)!, 'Cuối tuyến')
      for (const segment of segments) {
        boundary(segment.wgs84Geometry?.coordinates[0] ?? utm48NToWgs84(...segment.metricGeometry.coordinates[0]), stationKmLabel(segment.startStationMeters))
        boundary(segment.wgs84Geometry?.coordinates.at(-1) ?? utm48NToWgs84(...segment.metricGeometry.coordinates.at(-1)!), stationKmLabel(segment.endStationMeters))
      }
      map.addSource('boundaries', { type:'geojson', data:{type:'FeatureCollection',features:points} })
      map.addLayer({id:'boundaries',type:'circle',source:'boundaries',paint:{'circle-radius':5,'circle-color':'#ffffff','circle-stroke-color':'#0f172a','circle-stroke-width':2}})
      map.addLayer({id:'station-labels',type:'symbol',source:'boundaries',layout:{'text-field':['get','label'],'text-size':12,'text-anchor':'bottom','text-offset':[0,-0.8],'text-variable-anchor':['bottom','top','left','right'],'text-radial-offset':0.8},paint:{'text-color':'#0f172a','text-halo-color':'#ffffff','text-halo-width':2}})
      map.addSource('selection', {type:'geojson',data:{type:'FeatureCollection',features:[]}})
      map.addLayer({id:'selection',type:'line',source:'selection',paint:{'line-color':'#7c3aed','line-width':9,'line-opacity':0.85}})
      // Hit area stays above visible layers without replacing their geometry.
      map.moveLayer('route-hit')
      loadedMap.current = map
      setReady(n => n + 1)
      const xs = coords.map(p => p[0]), ys = coords.map(p => p[1])
      if (!readOnly && coords.length) map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 19, duration: 0 })
    })
    map.on('click', 'route-hit', event => {
      if (readOnly || pinOnlyMode) return
      if (event.lngLat.lng < 102 || event.lngLat.lng > 108 || event.lngLat.lat < 0 || event.lngLat.lat > 84) return
      const p = wgs84ToUtm48N(event.lngLat.lng, event.lngLat.lat)
      pickRef.current([p.x, p.y])
    })
    const observer = new ResizeObserver(() => map.resize()); observer.observe(container.current)
    return () => { observer.disconnect(); mapRef.current = null; map.remove() }
  }, [coords, segments, revision, readOnly, pinOnlyMode])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || loadedMap.current !== map || !sourcesReady || focused.current) return
    if (readOnly) {
      const defect = markers.find(m => m.defect)
      if (defect) {
        map.flyTo({center:defect.point,zoom:18,duration:0})
        focused.current = true
        return
      }
      const area = [...coords, ...markers.map(m => m.point)]
      if (area.length) map.fitBounds([[Math.min(...area.map(p=>p[0])),Math.min(...area.map(p=>p[1]))],[Math.max(...area.map(p=>p[0])),Math.max(...area.map(p=>p[1]))]],{padding:80,maxZoom:18,duration:0})
      focused.current = true
      return
    }
    focused.current = true
    const source = markers.find(m => m.defect) ?? markers.find(m => m.crew) ?? markers[0]
    if (!source) return
    // Include the source itself and route vicinity; a viewport is not a Defect projection.
    const nearest = coords.reduce((best,p) => Math.hypot(p[0]-source.point[0],p[1]-source.point[1]) < Math.hypot(best[0]-source.point[0],best[1]-source.point[1]) ? p : best)
    const area = [source.point, nearest]
    map.fitBounds([[Math.min(...area.map(p=>p[0])),Math.min(...area.map(p=>p[1]))],[Math.max(...area.map(p=>p[0])),Math.max(...area.map(p=>p[1]))]],{padding:70,maxZoom:17,duration:0})
  }, [markers, sourcesReady, coords, ready, readOnly])
  useEffect(() => {
    const map = mapRef.current
    if (!readOnly || !map || !ready || loadedMap.current !== map || !navigation?.points.length) return
    const points = navigation.points
    focused.current = true
    if (points.length === 1) map.flyTo({center:points[0],zoom:18})
    else map.fitBounds([[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1]))],[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))]],{padding:70,maxZoom:18})
  }, [navigation, ready, readOnly])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('selection') as GeoJSONSource | undefined
    source?.setData({type:'FeatureCollection',features:reference && start && end ? [{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:selectedMetricLine(reference,start,end).map(p=>utm48NToWgs84(...p))}}] : []})
  }, [reference, start, end, ready])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    // Co-located photos keep their exact GPS and remain individually reachable.
    const groups: RouteGpsMarker[][] = []
    for (const marker of markers) {
      const same = readOnly && groups.find(g => g[0].point[0] === marker.point[0] && g[0].point[1] === marker.point[1])
      if (same) same.push(marker); else groups.push([marker])
    }
    const popups: Popup[] = []
    const items = groups.map(group => {
      const element = document.createElement('div')
      element.className = 'flex flex-col items-center gap-1'
      for (const m of group) {
        const sourceDot = !readOnly && !pinOnlyMode && !m.defect && !m.crew
        const el = document.createElement(sourceDot || m.onClick ? 'button' : 'span')
        if (el instanceof HTMLButtonElement) el.type = 'button'
        el.textContent = pinOnlyMode ? m.label : readOnly ? m.label : m.defect ? 'Khiếm khuyết' : m.crew ? 'Crew đo — tham khảo' : 'GPS nguồn — tham khảo'
        el.title = m.label
        el.className = pinOnlyMode
          ? m.active
            ? 'cursor-pointer rounded-full border-2 border-white bg-[#f97316] text-white px-3 py-1 text-xs font-bold shadow-md focus-visible:outline-2 focus-visible:outline-[#f97316] focus-visible:outline-offset-2'
            : 'cursor-pointer rounded-full border-2 border-[#f97316] bg-[var(--surface-raised)] text-[var(--foreground)] px-3 py-1 text-xs font-semibold shadow-md hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-[#f97316] focus-visible:outline-offset-2'
          : 'rounded border bg-[var(--surface-raised)] text-[var(--foreground)] px-2 py-1 text-xs shadow'
        if (!pinOnlyMode && m.color) { el.style.borderColor = m.color; el.style.borderWidth = '3px'; el.style.borderLeftWidth = '8px' }
        if (!pinOnlyMode && m.active) { el.style.outline = `3px solid ${m.color ?? '#2563eb'}`; el.style.outlineOffset = '3px'; el.setAttribute('aria-pressed','true') }
        if (pinOnlyMode && el instanceof HTMLButtonElement) {
          el.setAttribute('aria-pressed', m.active ? 'true' : 'false')
          el.setAttribute('data-testid', 'batch-defect-gps-pin')
        }
        if (sourceDot) {
          el.textContent = ''
          el.removeAttribute('title')
          el.setAttribute('aria-label', m.label)
          el.className = 'cursor-pointer rounded-full shadow'
          el.style.cssText = 'width:14px;height:14px;padding:0;border:2px solid white;background:#ef4444;box-sizing:border-box'
          element.style.position = 'relative'
          const label = document.createElement('span')
          label.textContent = m.referenceOnly ? 'GPS tham khảo' : 'Khiếm khuyết'
          label.className = 'absolute bottom-full left-1/2 -translate-x-1/2 mb-1 whitespace-nowrap rounded bg-[var(--surface-raised)] px-1.5 py-0.5 text-xs text-[var(--foreground)] shadow pointer-events-none'
          element.appendChild(label)
          const popup = new Popup({ offset: 10 }).setLngLat(m.point).setText(m.label)
          popups.push(popup)
          el.addEventListener('click', event => {
            event.stopPropagation()
            popups.forEach(p => p.remove())
            popup.addTo(map)
            m.onClick?.()
          })
        } else if (m.onClick) el.addEventListener('click', event => { event.stopPropagation(); m.onClick?.() })
        element.appendChild(el)
      }
      return new Marker({ element }).setLngLat(group[0].point).addTo(map)
    })
    if (!pinOnlyMode) {
      for (const [label, point] of [[singlePoint ? 'Vị trí cần đo' : 'Đầu', start], ['Cuối', end]] as const) if (point) { const el = document.createElement('span'); el.textContent = label + ' · ' + stationKmLabel(point.stationMeters); el.className = 'rounded bg-[var(--foreground)] text-[var(--surface-raised)] px-2 py-1 text-xs'; items.push(new Marker({ element: el }).setLngLat(utm48NToWgs84(...point.metricPoint)).addTo(map)) }
    }
    return () => { popups.forEach(p => p.remove()); items.forEach(m => m.remove()) }
  }, [singlePoint, pinOnlyMode, markers, start, end, coords, segments, revision])
  return <div className="space-y-2"><div ref={container} aria-label={readOnly ? "Bản đồ vị trí nhiệm vụ" : "Bản đồ chọn phạm vi lý trình"} className="h-[360px] w-full rounded-xl border border-[var(--border)]" />{mapError && <p role="alert">{mapError} <button type="button" className="underline" onClick={() => { setMapError(''); setRevision(n => n + 1) }}>Thử lại bản đồ</button></p>}</div>
}
