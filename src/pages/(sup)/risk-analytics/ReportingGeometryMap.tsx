import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LngLatBounds, Map as MapLibre, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle, setMapLayerVisibility } from '../../../utils/maplibre'
import type { ReportingFilters, ReportingGeometry } from '../../../api/services/projectReportingService'
import { RiskDeteriorationSection } from './RiskDeteriorationSection'
import { numberLabel } from './reportMenuLabels'
import { buildSegmentsSurfaceGeoJSON } from '../../(pm)/alignment/data'
import type { SegmentItem } from '../../(pm)/alignment/types'

function roadSurface(route: ReportingGeometry['routes'][number]): GeoJSON.Feature[] {
  const { coordinates, kmPoints, stationOriginMeters: origin, widthProfile } = route
  if (origin === undefined || !widthProfile?.length || !kmPoints?.length || kmPoints.length !== coordinates.length) return []
  if (widthProfile.some(w => ![w.fromOffsetMeters, w.toOffsetMeters, w.widthMeters].every(Number.isFinite)
    || w.fromOffsetMeters < 0 || w.toOffsetMeters <= w.fromOffsetMeters || w.widthMeters <= 0)) return []
  const intervals = widthProfile.map((w, index): SegmentItem => ({
    id: String(index),
    code: '',
    startKm: (origin + w.fromOffsetMeters) / 1000,
    endKm: (origin + w.toOffsetMeters) / 1000,
    lengthKm: (w.toOffsetMeters - w.fromOffsetMeters) / 1000,
    roadWidthM: w.widthMeters,
    laneCount: Number.NaN,
    surfaceMaterial: '',
    status: 'VALID',
    statusText: '',
    color: '#64748B',
  }))
  return buildSegmentsSurfaceGeoJSON(intervals, coordinates, kmPoints, null).features
}

export function ReportingGeometryMap({ projectName, geometry, filters, loading, error, renderLayout }: {
  projectName: string; geometry?: ReportingGeometry; filters: ReportingFilters; loading: boolean; error?: string
  renderLayout: (map: ReactNode, segmentTable: ReactNode) => ReactNode
}) {
  const node = useRef<HTMLDivElement>(null)
  const instance = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const [mapError, setMapError] = useState('')
  const [selected, setSelected] = useState('')
  const [layer, setLayer] = useState<'satellite' | 'vector'>('satellite')
  const { routes, segments } = useMemo(() => ({
    routes: (geometry?.routes || []).filter(r => (!filters.routeVersionId || r.id === filters.routeVersionId) && r.coordinates.length > 1),
    segments: (geometry?.segments || []).filter(s =>
      (!filters.routeVersionId || s.routeVersionId === filters.routeVersionId) &&
      (!filters.segmentSetId || s.segmentSetId === filters.segmentSetId) &&
      (!filters.segmentIds?.length || filters.segmentIds.includes(s.id))).map(s => ({
        id: s.id, coordinates: s.coordinates, section_name: s.name, length: s.length,
        chainage_display: `${numberLabel(s.from)}–${numberLabel(s.to)} m`,
        start_km_num: s.from / 1000, end_km_num: s.to / 1000,
      })),
  }), [geometry, filters.routeVersionId, filters.segmentSetId, filters.segmentIds])
  const hasGeometry = !!(routes.length || segments.some(s => s.coordinates.length > 1))

  function fit(coordinates: [number, number][]) {
    if (coordinates.length < 2) return
    const bounds = new LngLatBounds()
    coordinates.forEach(point => bounds.extend(point))
    instance.current?.fitBounds(bounds, { padding: 42, maxZoom: 16, duration: 350 })
  }
  const allCoordinates = () => [...routes.flatMap(r => r.coordinates), ...segments.flatMap(s => s.coordinates)]

  useEffect(() => {
    const container = node.current
    if (!container || !hasGeometry) return
    try {
      const map = new MapLibre({ container, style: getMapLibreStyle('SATELLITE'), center: [0, 0], zoom: 1 })
      const observer = new ResizeObserver(() => {
        if (container.clientWidth && container.clientHeight) map.resize()
      })
      observer.observe(container)
      instance.current = map
      map.once('load', () => {
        map.addSource('report-geometry', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addLayer({
          id: 'report-road-fill', type: 'fill', source: 'report-geometry',
          filter: ['==', ['get', 'role'], 'surface'],
          paint: { 'fill-color': '#64748B', 'fill-opacity': 0.6 },
        })
        map.addLayer({
          id: 'report-road-edges', type: 'line', source: 'report-geometry',
          filter: ['==', ['get', 'role'], 'outer-edge'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#5EEAD4', 'line-width': 2 },
        })
        map.addLayer({
          id: 'report-lines', type: 'line', source: 'report-geometry',
          filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!', ['has', 'role']]],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-width': 3, 'line-color': ['case', ['has', 'segmentId'], '#60A5FA', '#CBD5E1'] },
        })
        map.addLayer({
          id: 'report-selection', type: 'line', source: 'report-geometry',
          filter: ['==', ['get', 'segmentId'], ''],
          paint: { 'line-width': 8, 'line-color': '#f97316' },
        })
        map.addLayer({
          id: 'report-segment-markers', type: 'circle', source: 'report-geometry',
          filter: ['==', ['get', 'role'], 'segment-boundary'],
          paint: { 'circle-radius': 4, 'circle-color': '#0F172A', 'circle-stroke-width': 2, 'circle-stroke-color': '#FFFFFF' },
        })
        map.on('click', 'report-lines', event => {
          const id = event.features?.[0]?.properties?.segmentId
          if (typeof id === 'string') setSelected(id)
        })
        setReady(true)
        setMapError('')
      })
      return () => { observer.disconnect(); instance.current = null; setReady(false); map.remove() }
    } catch {
      setMapError('Trình duyệt không khởi tạo được bình đồ tuyến.')
    }
  }, [hasGeometry])

  useEffect(() => {
    if (!ready) return
    const source = instance.current?.getSource<GeoJSONSource>('report-geometry')
    const boundaries = new Map<string, [number, number]>()
    for (const { coordinates } of segments) {
      if (coordinates.length < 2) continue
      for (const point of [coordinates[0], coordinates[coordinates.length - 1]]) {
        boundaries.set(point.map(value => value.toFixed(7)).join(','), point)
      }
    }
    source?.setData({ type: 'FeatureCollection', features: [
      ...routes.flatMap(roadSurface),
      ...Array.from(boundaries.values(), coordinates => ({
        type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates }, properties: { role: 'segment-boundary' },
      })),
      ...routes.map(row => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: row.coordinates }, properties: {} })),
      ...segments.filter(row => row.coordinates.length > 1).map(row => ({
        type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: row.coordinates }, properties: { segmentId: row.id },
      })),
    ] })
    fit(allCoordinates())
  }, [ready, routes, segments])

  useEffect(() => {
    if (ready && instance.current) setMapLayerVisibility(instance.current, layer === 'satellite' ? 'SATELLITE' : 'VECTOR')
  }, [ready, layer])
  useEffect(() => {
    if (ready) instance.current?.setFilter('report-selection', ['==', ['get', 'segmentId'], selected])
  }, [ready, selected])

  return <RiskDeteriorationSection projectName={projectName} loading={loading} error={error} mapError={mapError}
    wrapLayerControls renderLayout={renderLayout}
    warnings={geometry?.warnings} hasMapGeometry={hasGeometry && !mapError} segments={segments}
    activeSegmentId={selected} mapContainerRef={node} mapLayer={layer} setMapLayer={setLayer}
    onFocusSegment={row => { setSelected(row.id); fit(row.coordinates) }}
    onFitBounds={() => fit(allCoordinates())} onZoomIn={() => instance.current?.zoomIn()} onZoomOut={() => instance.current?.zoomOut()} />
}
