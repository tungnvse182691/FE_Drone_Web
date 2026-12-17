import { RoadMapSurface } from '../../../components/v2/RoadMap'
import { Layers, LocateFixed } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import * as maplibre from 'maplibre-gl'
import type { FeatureCollection, LineString } from 'geojson'
import { getMapLibreStyle, addStandardControls, DEFAULT_MAP_CENTER, SATELLITE_LAYER_ID, OSM_LAYER_ID } from '../../../utils/maplibre'
import { MapToolButton } from '../../../components/ui/MapWorkspaceBar'
import { isMapPosition, type MapPosition } from '../alignment/operationsMapGeometry'
import { viewportBounds, type ViewportBounds } from '../../../utils/operationsViewport'
import '../alignment/geoWorkspace.css'

interface Pin {
  id: string
  label: string
  number: number
  position?: MapPosition | null
}

interface Props {
  data: FeatureCollection<LineString>
  focusLine: MapPosition[]
  initialFocus?: MapPosition[]
  revealPoint?: MapPosition
  pins: Pin[]
  selectedId: string
  onSelect: (id: string) => void
  density?: { points: { position: MapPosition; weight: number }[]; enabled: boolean; onToggle: () => void }
  onViewportChange?: (bounds: ViewportBounds | null | undefined) => void
  onMapUnavailable?: () => void
  legend?: boolean
  crossSection?: { center: MapPosition; across: MapPosition[] }
}

function fit(map: maplibre.Map, points: MapPosition[], maxZoom = 16) {
  if (!points.length) return
  const bounds = new maplibre.LngLatBounds()
  points.forEach(point => bounds.extend(point))
  map.fitBounds(bounds, { padding: 36, maxZoom, duration: 0 })
}

export function OperationsMapCanvas({ data, focusLine, initialFocus, revealPoint, pins, selectedId, onSelect, density, crossSection, onViewportChange, onMapUnavailable, legend = true }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibre.Map | null>(null)
  const markers = useRef<globalThis.Map<string, maplibre.Marker>>(new globalThis.Map())
  const [ready, setReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const [tileError, setTileError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [satellite, setSatellite] = useState(false)
  const { points: densityPoints, enabled: densityEnabled } = density ?? {}
  const selectPin = useRef(onSelect)
  useEffect(() => { selectPin.current = onSelect }, [onSelect])
  const viewportDriven = !!onViewportChange
  useEffect(() => {
    if (mapError) onMapUnavailable?.()
  }, [mapError, onMapUnavailable])

  useEffect(() => {
    const node = container.current
    if (!node) return
    let instance: maplibre.Map
    try {
      instance = new maplibre.Map({
        container: node, style: getMapLibreStyle('STREETS'),
        center: DEFAULT_MAP_CENTER, zoom: viewportDriven ? 8 : 5, maxZoom: 22, renderWorldCopies: false,
        trackResize: false, scrollZoom: true,
        locale: {
          'Map.Title': 'Bản đồ tuyến và khiếm khuyết',
          'NavigationControl.ZoomIn': 'Phóng to',
          'NavigationControl.ZoomOut': 'Thu nhỏ',
          'NavigationControl.ResetBearing': 'Xoay về hướng Bắc',
          'AttributionControl.ToggleAttribution': 'Nguồn bản đồ',
        },
      })
    } catch {
      setMapError(true)
      return
    }
    map.current = instance
    addStandardControls(instance, { showCompass: true })
    instance.on('error', event => {
      const sourceId = 'sourceId' in event ? event.sourceId : undefined
      if (sourceId === 'google-satellite' || sourceId === 'streets-tiles') setTileError(true)
      else if (!instance.getSource('operations-route')) setMapError(true)
    })
    instance.once('style.load', () => {
      instance.addSource('operations-route', {
        type: 'geojson', tolerance: 0, maxzoom: 22, data: { type: 'FeatureCollection', features: [] },
      })
      instance.addLayer({
        id: 'operations-map-edges', source: 'operations-route', type: 'line',
        filter: ['!=', ['get', 'kind'], 'centerline'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['boolean', ['get', 'active'], false], '#0284c7', '#075985'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 16, 0.65, 19, 1.25],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 17, 0.8, 18, 1],
        },
      })
      instance.addLayer({
        id: 'operations-map-centerline', source: 'operations-route', type: 'line',
        filter: ['==', ['get', 'kind'], 'centerline'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-width': 1.35, 'line-dasharray': [4, 3],
          'line-color': ['case', ['boolean', ['get', 'active'], false], '#0284c7', '#d8520e'],
        },
      })
      instance.addSource('operations-cross-section', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] },
      })
      instance.addLayer({
        id: 'operations-cross-section', type: 'line', source: 'operations-cross-section', minzoom: 18,
        paint: { 'line-color': '#004c74', 'line-width': 1, 'line-dasharray': [2, 2] },
      })
      instance.addSource('operations-density', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] },
      })
      instance.addLayer({
        id: 'operations-density', type: 'heatmap', source: 'operations-density',
        layout: { visibility: 'none' },
        paint: {
          'heatmap-weight': ['get', 'weight'], 'heatmap-radius': 43, 'heatmap-opacity': 0.82,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(0,0,0,0)', 0.18, '#fff070', 0.48, '#ff9b29', 0.9, '#b41538'],
        },
      })
      setReady(true)
    })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
      if (entries.some(({ contentRect }) => contentRect.width && contentRect.height)) instance.resize()
    })
    resize?.observe(node)
    return () => {
      resize?.disconnect()
      instance.remove()
      map.current = null
    }
  }, [viewportDriven])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance || !onViewportChange) return
    const moving = () => onViewportChange(undefined)
    const moved = () => {
      const bounds = instance.getBounds()
      onViewportChange(viewportBounds(bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()))
    }
    instance.on('movestart', moving)
    instance.on('moveend', moved)
    moved()
    return () => {
      instance.off('movestart', moving)
      instance.off('moveend', moved)
    }
  }, [ready, onViewportChange])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    instance.setLayoutProperty(SATELLITE_LAYER_ID, 'visibility', satellite ? 'visible' : 'none')
    instance.setLayoutProperty(OSM_LAYER_ID, 'visibility', satellite ? 'none' : 'visible')
    setTileError(false)
  }, [ready, satellite])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    instance.getSource<maplibre.GeoJSONSource>('operations-route')?.setData(data)
  }, [ready, data])

  useEffect(() => {
    if (ready && map.current && initialFocus) fit(map.current, initialFocus, 12)
  }, [ready, initialFocus])

  useEffect(() => {
    if (ready && map.current) fit(map.current, focusLine)
  }, [ready, focusLine])

  useEffect(() => {
    const instance = map.current
    if (ready && instance && revealPoint && !instance.getBounds().contains(revealPoint)) {
      instance.panTo(revealPoint, { duration: 0 })
    }
  }, [ready, revealPoint])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    const activeMarkers = markers.current
    for (const pin of pins) {
      if (!isMapPosition(pin.position)) continue
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'rg-geo-pin rounded-full border-2 border-white bg-[#b63f0a] text-white font-bold text-xs min-w-7 h-7 px-1 shadow-md focus-visible:ring-2 focus-visible:ring-sky-500 aria-pressed:bg-[#075985]'
      button.textContent = String(pin.number)
      button.title = pin.label
      button.setAttribute('aria-label', `Ghim ${pin.number} · ${pin.label}`)
      button.onclick = () => selectPin.current(pin.id)
      const marker = new maplibre.Marker({ element: button }).setLngLat(pin.position).addTo(instance)
      activeMarkers.set(pin.id, marker)
    }
    return () => {
      activeMarkers.forEach(marker => marker.remove())
      activeMarkers.clear()
    }
  }, [pins, ready])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance || viewportDriven || focusLine.length) return
    fit(instance, pins.flatMap(pin => isMapPosition(pin.position) ? [pin.position] : []))
  }, [ready, focusLine, pins, viewportDriven])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    instance.getSource<maplibre.GeoJSONSource>('operations-cross-section')?.setData({
      type: 'FeatureCollection',
      features: crossSection ? [{
        type: 'Feature', properties: {},
        geometry: { type: 'LineString', coordinates: crossSection.across },
      }] : [],
    })
    if (crossSection) instance.jumpTo({ center: crossSection.center, zoom: 19.5 })
  }, [ready, crossSection])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance) return
    instance.getSource<maplibre.GeoJSONSource>('operations-density')?.setData({
      type: 'FeatureCollection',
      features: (densityPoints ?? []).map(({ position, weight }) => ({
        type: 'Feature', properties: { weight }, geometry: { type: 'Point', coordinates: position },
      })),
    })
    instance.setLayoutProperty('operations-density', 'visibility', densityEnabled ? 'visible' : 'none')
  }, [ready, densityPoints, densityEnabled])

  useEffect(() => {
    markers.current.forEach((marker, id) => {
      const button = marker.getElement()
      button.setAttribute('aria-pressed', String(id === selectedId))
      button.hidden = !!densityEnabled
    })
  }, [ready, pins, selectedId, densityEnabled])

  useEffect(() => {
    const selected = markers.current.get(selectedId)
    if (ready && selected && !viewportDriven) map.current?.panTo(selected.getLngLat(), { duration: 0 })
  }, [ready, pins, selectedId, viewportDriven])

  const fitVisible = () => {
    if (!map.current) return
    const points = pins.flatMap(pin => isMapPosition(pin.position) ? [pin.position] : [])
    const lines = data.features.filter(feature => feature.properties?.kind === 'centerline')
      .flatMap(feature => feature.geometry.coordinates.filter(isMapPosition))
    fit(map.current, focusLine.length ? focusLine : [...lines, ...points])
  }

  return (
    <div className="min-w-0" data-map-expanded={expanded || undefined}>
      <RoadMapSurface label="Tuyến và vị trí hư hỏng" expanded={expanded} onCollapse={() => setExpanded(false)} className="rg-road-specialized rg-geo-map-shell">
        <div className={expanded ? 'rg-geo-expanded-map' : 'h-80'}>
          {/* Keep MapLibre's container classes intact when the map is resized. */}
          <div ref={container} className="h-full" />
        </div>
        <div className="rg-geo-map-tools">
          <MapToolButton data-map-expand="" aria-pressed={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
          </MapToolButton>
          <MapToolButton disabled={!ready} aria-label="Xem toàn tuyến" title="Xem toàn tuyến" onClick={fitVisible}>
            <LocateFixed aria-hidden="true" size={15} />
          </MapToolButton>
          <MapToolButton disabled={!ready} aria-pressed={satellite} onClick={() => setSatellite(value => !value)}>
            <Layers aria-hidden="true" size={15} /> Vệ tinh
          </MapToolButton>
          {density && <MapToolButton disabled={!ready} aria-pressed={!!densityEnabled} onClick={density.onToggle}>
            Mật độ lỗi
          </MapToolButton>}
        </div>
        {(mapError || tileError) && <p role={mapError ? 'alert' : 'status'} className="rg-geo-map-error">
          {mapError ? 'Không mở được bản đồ. Có thể xem thông tin tuyến và lỗi trong danh sách.'
            : 'Chưa tải được nền bản đồ. Có thể xem điểm theo danh sách.'}
        </p>}
        {!ready && !mapError && <p role="status" className="rg-geo-map-error">Đang tải bản đồ</p>}
      </RoadMapSurface>
      {legend && <div className="flex flex-wrap gap-3 px-3 py-2 text-xs text-[var(--text-secondary)]" aria-label="Chú giải bản đồ">
        <span><span aria-hidden="true" className="text-[#d8520e]">╌ </span>Tim tuyến</span>
        <span><span aria-hidden="true" className="text-sky-600">━ </span>Mép đường (khi xem gần)</span>
        <span><span aria-hidden="true" className="text-[#b63f0a]">● </span>Lỗi có tọa độ</span>
      </div>}
    </div>
  )
}
