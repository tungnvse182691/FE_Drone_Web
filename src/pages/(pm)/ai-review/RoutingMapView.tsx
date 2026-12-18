import { drawerName } from "./drawerPresentation"
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../../utils/maplibre'
import { routingMapService, routingError, type RoutingMapSnapshot, type RoutingMapFeature, type RoutingRouteInfo, type RoutingVersionKey, sameRoutingVersion } from '../../../api/services/routingMapService'
import { utm48NToWgs84 } from '../../../api/services/alignmentService'
import { ErrorState, MediaLoadingOverlay } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'

import { routingVersionWidths } from './routingVersionWidths'

type DisplayRoute = Omit<RoutingMapFeature, 'properties'> & { properties: RoutingRouteInfo }

const PALETTE = ['#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#65a30d', '#b45309', '#4f46e5', '#0d9488']
const BASE_SOURCE = 'streets-tiles'
const versionKey = (route: RoutingVersionKey) => `${route.projectId}:${route.roadSectionId}:${route.routeVersionId}`

// Bản đồ tuyến của mọi dự án công ty (GET /company/road-map, chỉ Giám sát). Chỉ điều hướng tới GPS của ảnh/evidence đang chọn.
export function RoutingMapView({ gps, company, selectionKey, focus, candidate, w07 = false }: {
  gps: { lat: number; lng: number } | null
  company: boolean
  selectionKey: string
  focus: { serial: number; route?: RoutingRouteInfo } | null
  candidate?: RoutingVersionKey
  w07?: boolean
}) {
  const epoch = useAuthStore(s => s.authEpoch)
  const actorId = useAuthStore(s => s.user?.id)
  const role = useAuthStore(s => s.user?.role)
  const queryClient = useQueryClient()
  const box = useRef<HTMLDivElement>(null), mapRef = useRef<maplibregl.Map | null>(null)
  const mapShell = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [fullscreenError, setFullscreenError] = useState(false)
  useEffect(() => {
    const sync = () => setExpanded(document.fullscreenElement === mapShell.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  async function toggleFullscreen() {
    setFullscreenError(false)
    try {
      if (expanded) await document.exitFullscreen()
      else await mapShell.current?.requestFullscreen()
    } catch {
      setFullscreenError(true)
    }
  }
  const labels = useRef<maplibregl.Marker[]>([]), pin = useRef<maplibregl.Marker | null>(null), fitted = useRef(false)
  const [historical, setHistorical] = useState(false), [reload, setReload] = useState(0)
  const [snap, setSnap] = useState<{ scope: string; data?: RoutingMapSnapshot; error?: string } | null>(null)
  const [progress, setProgress] = useState(''), [ready, setReady] = useState(false), [mapError, setMapError] = useState('')
  const [baseStatus, setBaseStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [mapAttempt, setMapAttempt] = useState(0)
  const [routeState, setRouteState] = useState<{ key: string; feature?: DisplayRoute; error?: string } | null>(null)
  const [highlight, setHighlight] = useState<{ key: string; id: string } | null>(null)
  const handled = useRef(''), focusGeneration = useRef(0)
  const scope = `${epoch}:${actorId}:${role}:${w07}:${historical}:${reload}`
  const data = snap?.scope === scope ? snap.data : undefined
  const extra = routeState?.key === selectionKey ? routeState.feature : undefined
  const routeError = routeState?.key === selectionKey ? routeState.error : undefined
  const matched = candidate && data?.features.find(feature => sameRoutingVersion(feature.properties, candidate))
  const geometry = useQuery({
    queryKey: ['w07-route-geometry', epoch, actorId, role, scope, selectionKey, candidate],
    enabled: w07 && !!matched, retry: false,
    queryFn: ({ signal }) => routingMapService.readVersionGeometry(candidate!, signal),
  })
  const width = useMemo(() => matched && !geometry.isError && !geometry.isFetching && geometry.data ? routingVersionWidths(geometry.data) : undefined,
    [matched, geometry.isError, geometry.isFetching, geometry.data])
  const routes = useMemo(() => {
    const visible = (data?.features ?? []).filter(feature =>
      !w07 || historical || feature.properties.isCurrent || feature === matched)
    return extra && !visible.some(feature => sameRoutingVersion(feature.properties, extra.properties))
      ? [...visible, extra] : visible
  }, [data, extra, historical, matched, w07])
  const colorOf = useMemo(() => {
    const ids = [...new Set((data?.features || []).map(f => f.properties.projectId))].sort()
    return (projectId: string) => PALETTE[Math.max(0, ids.indexOf(projectId)) % PALETTE.length]
  }, [data])

  useEffect(() => {
    const controller = new AbortController()
    if (!company) return () => controller.abort()
    setProgress('Đang đọc trang 1…')
    routingMapService.readMap({ includeHistorical: w07 || historical, signal: controller.signal, onProgress: (p, f) => setProgress(`Đã đọc ${p} trang, ${f} tuyến…`) })
      .then(d => { if (!controller.signal.aborted) { setSnap({ scope, data: d }) } })
      .catch(e => { if (!controller.signal.aborted) { setSnap({ scope, error: routingError(e) }) } })
    return () => controller.abort()
  }, [scope, company, historical, w07])

  useEffect(() => {
    const container = box.current
    if (!container) return
    let map: maplibregl.Map | undefined
    let resize: ResizeObserver | undefined
    setReady(false)
    setMapError('')
    setBaseStatus('loading')
    try {
      const instance = new maplibregl.Map({ container, style: getMapLibreStyle('STREETS'), center: [106, 16], zoom: 5, attributionControl: { compact: true }, trackResize: false })
      map = instance
      mapRef.current = instance
      instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      instance.on('style.load', () => {
        // The route overlay can render while the raster tiles are still loading.
        if (instance.getSource('routes')) {
          setReady(true)
          return
        }
        instance.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        instance.addLayer({ id: 'routes-casing', type: 'line', source: 'routes', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } })
        instance.addLayer({ id: 'routes-line', type: 'line', source: 'routes', filter: ['==', ['get', 'isCurrent'], true], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4 } })
        instance.addLayer({ id: 'routes-hist', type: 'line', source: 'routes', filter: ['==', ['get', 'isCurrent'], false], layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-dasharray': [2, 2] } })
        instance.addLayer({ id: 'routes-hi', type: 'line', source: 'routes', filter: ['==', ['get', 'versionKey'], ''], paint: { 'line-color': '#f97316', 'line-width': 9, 'line-opacity': 0.8 } }, 'routes-line')
        instance.addSource('w07-road-edges', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        instance.addLayer({ id: 'w07-road-edges', type: 'line', source: 'w07-road-edges',
          paint: { 'line-color': '#9a4106', 'line-width': 1.5 } })
        setReady(true)
      })
      instance.on('sourcedata', event => {
        if (event.sourceId === BASE_SOURCE && event.tile?.state === 'loaded') {
          setBaseStatus(status => status === 'loading' || event.isSourceLoaded ? 'ready' : status)
        }
      })
      // Missing tiles (404) can settle without an error event from MapLibre.
      instance.on('idle', () => setBaseStatus(status => status === 'loading' ? 'error' : status))
      instance.on('error', (event: { error: unknown; sourceId?: string }) => {
        console.error('Lỗi bản đồ đối chiếu vị trí ảnh', event.error)
        if (event.sourceId === BASE_SOURCE) setBaseStatus('error')
        else if (!event.sourceId || event.sourceId === 'routes' || event.sourceId === 'w07-road-edges') setMapError('Không thể hiển thị bản đồ. Vui lòng tải lại.')
      })
      instance.on('webglcontextlost', () => {
        console.warn('Bản đồ đối chiếu vị trí ảnh mất kết nối WebGL')
        setReady(false)
        setMapError('Không thể hiển thị bản đồ. Vui lòng tải lại.')
      })
      instance.on('webglcontextrestored', () => {
        setBaseStatus('loading')
        setMapError('')
      })
      resize = new ResizeObserver(() => {
        if (container.clientWidth && container.clientHeight) instance.resize()
      })
      resize.observe(container)
    } catch (error) {
      console.error('Không khởi tạo được bản đồ đối chiếu vị trí ảnh', error)
      setMapError('Không thể hiển thị bản đồ. Vui lòng tải lại.')
    }
    return () => {
      resize?.disconnect()
      labels.current.forEach(marker => marker.remove())
      labels.current = []
      pin.current?.remove()
      pin.current = null
      fitted.current = false
      handled.current = ''
      map?.remove()
      mapRef.current = null
    }
  }, [mapAttempt])

  function reloadMap() {
    if (company) setReload(n => n + 1)
    const map = mapRef.current
    if (map && !mapError && map.getSource(BASE_SOURCE)) {
      setBaseStatus('loading')
      map.resize()
      map.refreshTiles(BASE_SOURCE)
    } else {
      setMapAttempt(n => n + 1)
    }
  }

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource<maplibregl.GeoJSONSource>('routes')
    if (!map || !ready || !source) return
    labels.current.forEach(m => m.remove()); labels.current = []
    const features = routes.map(f => ({ type: 'Feature' as const, geometry: f.geometry, properties: { versionKey: versionKey(f.properties), isCurrent: f.properties.isCurrent, color: colorOf(f.properties.projectId) } }))
    source.setData({ type: 'FeatureCollection', features })
    for (const f of routes) {
      const c = f.geometry.coordinates, mid = c[Math.floor(c.length / 2)]
      if (!mid || !f.properties.roadSectionName?.trim()) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.addEventListener('click', event => { event.stopPropagation(); fitRoute(f) })
      el.textContent = f.properties.roadSectionName
      el.setAttribute('data-testid', 'route-label')
      el.setAttribute('data-route-version-id', f.properties.routeVersionId)
      el.style.cssText = `pointer-events:auto;cursor:pointer;font:600 11px "Be Vietnam Pro",sans-serif;padding:1px 6px;border-radius:9999px;background:var(--surface);border:1.5px solid ${colorOf(f.properties.projectId)};color:var(--ink);white-space:nowrap`
      labels.current.push(new maplibregl.Marker({ element: el }).setLngLat([mid[0], mid[1]]).addTo(map))
    }
    if (!gps && !fitted.current && features.length) {
      const b = new maplibregl.LngLatBounds()
      for (const f of features) for (const p of f.geometry.coordinates) b.extend([p[0], p[1]])
      map.fitBounds(b, { padding: 40, maxZoom: 14, duration: 0 }); fitted.current = true
    }
  }, [routes, ready, selectionKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    pin.current?.remove(); pin.current = null
    if (!gps) return
    const el = document.createElement('div'); el.setAttribute('data-testid', 'gps-pin'); el.title = 'GPS ảnh/bằng chứng đang chọn'
    el.style.cssText = 'width:16px;height:16px;border-radius:9999px;background:var(--bad);border:3px solid #fff;box-shadow:0 0 0 2px var(--bad)'
    pin.current = new maplibregl.Marker({ element: el }).setLngLat([gps.lng, gps.lat]).addTo(map)
    map.flyTo({ center: [gps.lng, gps.lat], zoom: 15, duration: 600 }); fitted.current = true
  }, [gps?.lat, gps?.lng, ready, selectionKey])

  function fitRoute(feature: DisplayRoute) {
    const map = mapRef.current
    if (!map) return
    focusGeneration.current++
    const bounds = new maplibregl.LngLatBounds()
    for (const p of feature.geometry.coordinates) bounds.extend([p[0], p[1]])
    if (w07 && gps) bounds.extend([gps.lng, gps.lat])
    fitted.current = true
    setHighlight({ key: selectionKey, id: versionKey(feature.properties) })
    map.fitBounds(bounds, { padding: 40, maxZoom: 17, duration: 400 })
  }
  useEffect(() => {
    const map = mapRef.current
    if (map && ready && map.getLayer('routes-hi')) map.setFilter('routes-hi', ['==', ['get', 'versionKey'], highlight?.key === selectionKey ? highlight.id : ''])
  }, [highlight, selectionKey, ready])
  useEffect(() => {
    if (matched && ready) fitRoute(matched)
  }, [matched, ready, selectionKey])

  useEffect(() => {
    if (!ready) return
    mapRef.current?.getSource<maplibregl.GeoJSONSource>('w07-road-edges')
      ?.setData({ type: 'FeatureCollection', features: width?.features ?? [] })
  }, [ready, width])

  useEffect(() => {
    if (!focus || !ready || !mapRef.current) return
    const token = `${selectionKey}:${focus.serial}`
    if (handled.current === token) return
    handled.current = token; fitted.current = true
    const generation = ++focusGeneration.current
    const route = focus.route
    if (!route) {
      setHighlight(null)
      if (gps) {
        mapRef.current.flyTo({ center: [gps.lng, gps.lat], zoom: 16, duration: 400 })
        const el = pin.current?.getElement()
        if (el) { el.style.width = '22px'; el.style.height = '22px'; el.style.boxShadow = '0 0 0 6px rgba(220,38,38,.25)' }
      }
      return
    }
    const found = routes.find(f => sameRoutingVersion(f.properties, route))
    if (found) { fitRoute(found); return }
    let active = true
    setRouteState({ key: selectionKey })
    queryClient.fetchQuery({
      queryKey: ['route-geometry-version', epoch, actorId, role, route.projectId, route.roadSectionId, route.routeVersionId],
      queryFn: ({ signal }) => routingMapService.readVersionGeometry(route, signal),
    }).then(g => {
      if (!active || generation !== focusGeneration.current || useAuthStore.getState().authEpoch !== epoch) return
      const coordinates = g.wgs84Centerline?.type === 'LineString' ? g.wgs84Centerline.coordinates
        : g.engineeringSrid === 32648 && g.metricCenterline?.type === 'LineString' ? g.metricCenterline.coordinates?.map(([x,y]) => utm48NToWgs84(x,y)) : undefined
      if (!coordinates || coordinates.length < 2 || !coordinates.every(p => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) throw new Error('Tuyến này chưa có hình học hiển thị được.')
      const feature: DisplayRoute = { id: route.routeVersionId, type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: route }
      setRouteState({ key: selectionKey, feature }); fitRoute(feature)
    }).catch(e => { if (active && generation === focusGeneration.current) setRouteState({ key: selectionKey, error: routingError(e) }) })
    return () => { active = false }
  }, [focus, ready, selectionKey, epoch, actorId, role, queryClient])

  const projects = useMemo(() => {
    const m = new Map<string, { name: string; status: string; routes: string[] }>()
    for (const f of routes) {
      const e = m.get(f.properties.projectId) || { name: drawerName(f.properties.projectName), status: f.properties.projectStatus, routes: [] }
      e.routes.push(drawerName(f.properties.roadSectionName)); m.set(f.properties.projectId, e)
    }
    return [...m.entries()]
  }, [data])
  const loading = company && (!snap || snap.scope !== scope)
  const renderError = mapError || (baseStatus === 'error' ? 'Không thể tải bản đồ nền. Vui lòng tải lại.' : '')
  return <div className="space-y-2" data-testid="routing-map">
    <div ref={mapShell} className="relative bg-[var(--soft)]">
      <div ref={box} className={expanded ? 'h-full w-full' : 'h-72 w-full rounded-2xl border border-[var(--line)]'} />
      {document.fullscreenEnabled && <button type="button" className="btn absolute bottom-6 left-3 z-10 bg-[var(--surface)]"
        onClick={toggleFullscreen}>{expanded ? 'Thu gọn (Esc)' : 'Toàn màn hình'}</button>}
      {fullscreenError && <p role="alert" className="absolute bottom-16 left-3 bg-[var(--surface)] text-[var(--bad)]">Không thể đổi chế độ toàn màn hình.</p>}
      {renderError ? (
        <div className="pointer-events-none absolute left-2 top-2 z-10 max-w-[85%] rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--bad)] shadow-sm" role="alert">
          {renderError}
        </div>
      ) : (
        baseStatus === 'loading' && (
          <div className="pointer-events-none absolute left-2 top-2 z-10 max-w-[85%]">
            <MediaLoadingOverlay label="Đang tải bản đồ nền..." />
          </div>
        )
      )}
    </div>
    {company && (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <details data-testid="routing-map-advanced" className="text-[11px] text-[var(--text-secondary)]">
          <summary className="cursor-pointer select-none font-medium text-[var(--text-muted)] hover:text-[var(--foreground)]">
            Tùy chọn bản đồ nâng cao{historical ? ' (đang gồm tuyến lịch sử)' : ''}
          </summary>
          <div className="mt-1.5 space-y-1 pl-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={historical} onChange={e => setHistorical(e.target.checked)} />
              <span>Gồm mọi phiên bản tuyến đã lưu (lịch sử)</span>
            </label>
            <p className="text-[10.5px] text-[var(--text-muted)]">
              Đường nét đứt là phiên bản lịch sử, chỉ để đối chiếu và không thay thế tuyến hiện hành.
            </p>
          </div>
        </details>
        <button type="button" disabled={loading && !renderError} onClick={reloadMap} className="btn text-xs">
          Tải lại bản đồ
        </button>
      </div>
    )}
    {!company && renderError && <button type="button" onClick={reloadMap} className="btn text-xs">Tải lại bản đồ</button>}
    {w07 && candidate && !loading && !matched &&
      <p className="case-workspace-meta">Chưa nối được đúng phiên bản đoạn đường trên bản đồ.</p>}
    {matched && geometry.isFetching && <p role="status">Đang đọc bề rộng phiên bản đoạn đường…</p>}
    {matched && geometry.isError && <ErrorState title="Không đọc được bề rộng đoạn đường"
      message={routingError(geometry.error)} onRetry={() => void geometry.refetch()} />}
    {matched && geometry.data && !geometry.isError && !geometry.isFetching && !width &&
      <p className="case-workspace-meta">Phiên bản này chưa có đủ dữ liệu để vẽ mép đường.</p>}
    {width && <details className="case-workspace-meta">
      <summary>Bề rộng đoạn đường · Phiên bản {matched?.properties.versionNo}</summary>
      <ul className="ml-4 list-disc">
        {width.intervals.map(({ fromOffsetMeters, toOffsetMeters, widthMeters, fromStation, toStation }) =>
          <li key={fromOffsetMeters}>
            {fromStation !== undefined && toStation !== undefined
              ? `Lý trình ${fromStation.toLocaleString('vi-VN')}–${toStation.toLocaleString('vi-VN')} m`
              : `${fromOffsetMeters.toLocaleString('vi-VN')}–${toOffsetMeters.toLocaleString('vi-VN')} m từ đầu đoạn`}
            {' · '}{widthMeters.toLocaleString('vi-VN')} m
          </li>)}
      </ul>
    </details>}
    {routeError && <ErrorState title="Không dựng được hình học tuyến" message={routeError} />}
    {loading && <MediaLoadingOverlay label={progress || 'Đang tải danh sách tuyến hành lang...'} />}
    {snap?.scope === scope && snap.error && (
      <ErrorState
        title="Không tải được bản đồ tuyến hành lang"
        message={snap.error}
        onRetry={() => setReload((n) => n + 1)}
      />
    )}
    {data && (data.features.length === 0 || data.unavailable.length > 0) && (
      <div className="text-[11px] text-[var(--text-secondary)] space-y-1" data-testid="routing-map-warning">
        {data.features.length === 0 && (
          <p className="text-[var(--text-muted)]">Chưa có tuyến hành lang nào trong phạm vi hiển thị.</p>
        )}
        {data.unavailable.length > 0 && (
          <details>
            <summary className="cursor-pointer text-[var(--warn)]">
              {data.unavailable.length} tuyến chưa dựng được hình học (không đồng nghĩa ngoài phạm vi)
            </summary>
            <ul className="list-disc pl-4 mt-1 text-[var(--text-muted)]">
              {data.unavailable.map(u => (
                <li key={u.routeVersionId} className="break-all">Chưa dựng được hình học</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    )}
  </div>
}
