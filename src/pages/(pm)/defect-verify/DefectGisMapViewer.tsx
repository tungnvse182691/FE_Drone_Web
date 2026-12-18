import { buildRoadCorridorOutline } from '../../../components/v2/buildRoadCorridorOutline'
import { RoadMapSurface } from '../../../components/v2/RoadMap'
import React, { useRef, useEffect, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../../utils/maplibre'
import { fetchProjectGeo, geoErrorMessage, type ProjectGeo } from '../../../api/services/defectGeoService'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import { Icon } from '../../../components/ui/Icon'
import { Defect } from '../../../types/domain'
import { Severity } from '../../../types/enums'
import { severityLabel } from '../../../utils/severity'
import type { DroneGps } from '../drone-review/droneTelemetry'

interface DefectGisMapViewerProps {
  defect: Defect
  severity: Severity
  segmentSetId?: string | null
  droneGps?: DroneGps
  loadingGps?: boolean
}

export const DefectGisMapViewer: React.FC<DefectGisMapViewerProps> = ({ defect, severity, segmentSetId, droneGps, loadingGps }) => {
  const [expanded, setExpanded] = useState(false)
  const [mapType, setMapType] = useState<'SATELLITE' | 'VECTOR'>('VECTOR')
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<maplibregl.Map | null>(null)

  const [geo, setGeo] = useState<{ status: 'loading' | 'ready' | 'empty' | 'error'; data: ProjectGeo | null; error?: string }>({
    status: 'loading',
    data: null
  })

  useEffect(() => {
    let alive = true
    setGeo({ status: 'loading', data: null })
    fetchProjectGeo(defect.project_id, defect.route_version_id, segmentSetId)
      .then((data) => alive && setGeo(data ? { status: 'ready', data } : { status: 'empty', data: null }))
      .catch((err) => alive && setGeo({ status: 'error', data: null, error: geoErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [defect.project_id, defect.route_version_id, segmentSetId])

  const corridorCoords = geo.data?.corridor
  const road = geo.data?.road
  const hasDefectGps = Number.isFinite(defect.gps_lng) && Math.abs(defect.gps_lng) <= 180 &&
    Number.isFinite(defect.gps_lat) && Math.abs(defect.gps_lat) <= 90
  const lng = hasDefectGps ? defect.gps_lng : droneGps?.point?.lng
  const lat = hasDefectGps ? defect.gps_lat : droneGps?.point?.lat
  const gpsLabel = hasDefectGps ? 'GPS khiếm khuyết' : 'GPS Drone'
  const hasPoint = lng !== undefined && lat !== undefined
  const canShowMap = hasPoint || !!corridorCoords
  const locationText = hasPoint
    ? `${gpsLabel} · ${hasDefectGps ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : droneGps?.text}`
    : loadingGps ? 'Đang tải GPS Drone…' : 'Chưa xác định vị trí'
  const initialCenter = useRef<maplibregl.LngLatLike | undefined>(undefined)
  initialCenter.current = corridorCoords?.[Math.floor(corridorCoords.length / 2)] ?? (hasPoint ? [lng, lat] : undefined)

  useEffect(() => {
    if (!mapContainerRef.current || !canShowMap || !initialCenter.current) return

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: getMapLibreStyle(mapType === 'SATELLITE' ? 'SATELLITE' : 'STREETS'),
      center: initialCenter.current,
      scrollZoom: true,
      zoom: 15,
      minZoom: 11,
      maxZoom: 22,
      pitch: 35
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right')
    mapInstanceRef.current = map
    const resize = new ResizeObserver(() => map.resize())
    resize.observe(map.getContainer())
    return () => {
      resize.disconnect()
      map.remove()
      mapInstanceRef.current = null
    }
  }, [canShowMap, mapType])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !corridorCoords) return
    const drawCorridor = () => {
      const line = road?.wgs84Centerline
      const widths = road?.widthProfile
      const edges = road && line?.type === 'LineString' && Array.isArray(line.coordinates) &&
        line.coordinates.every(point => Array.isArray(point) && point.length === 2) &&
        road?.metadataStatus !== 'LEGACY_INCOMPLETE' && Array.isArray(widths) && widths.length &&
        widths.every(width => width != null) && Math.abs(widths[widths.length - 1].toOffsetMeters - road.lengthMeters) <= 0.001
        ? buildRoadCorridorOutline(line.coordinates, widths.map(width => ({
          fromM: width.fromOffsetMeters, toM: width.toOffsetMeters, widthM: width.widthMeters,
        }))) : []
      const data: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
        type: 'FeatureCollection',
        features: [corridorCoords, ...edges].map((coordinates, index) => ({
          type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { edge: index > 0 },
        })),
      }
      const source = map.getSource<maplibregl.GeoJSONSource>('highway-route')
      if (source) {
        source.setData(data)
        return
      }
      map.addSource('highway-route', {
        type: 'geojson', tolerance: 0, maxzoom: 22,
        data,
      })

      map.addLayer({
        id: 'highway-line',
        filter: ['==', ['get', 'edge'], false],
        maxzoom: edges.length === 2 ? 17 : 24,
        type: 'line',
        source: 'highway-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#f97316',
          'line-width': 2.5
        }
      })
      map.addLayer({
        id: 'highway-edges', type: 'line', source: 'highway-route', minzoom: 17,
        filter: ['==', ['get', 'edge'], true],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#c2410c', 'line-width': 1.25 },
      })

    }
    if (map.isStyleLoaded()) drawCorridor()
    else map.once('load', drawCorridor)
    return () => {
      map.off('load', drawCorridor)
      if (mapInstanceRef.current === map && map.getSource('highway-route')) {
        map.removeLayer('highway-edges')
        map.removeLayer('highway-line')
        map.removeSource('highway-route')
      }
    }
  }, [canShowMap, mapType, corridorCoords, road])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || lng === undefined || lat === undefined) return
    map.flyTo({ center: [lng, lat], zoom: 17.5, duration: 1100 })
  }, [canShowMap, mapType, defect.id, lng, lat])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || lng === undefined || lat === undefined) return
    const el = document.createElement('div')
    el.setAttribute('aria-label', gpsLabel)
    el.innerHTML = `
      <div style="position:relative; display:flex; align-items:center; justify-content:center;">
        <div style="position:absolute; width:36px; height:36px; background:rgba(239,68,68,0.3); border:2px solid #EF4444; border-radius:50%; animation:ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
        <div style="position:relative; width:20px; height:20px; background:#DC2626; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 10px rgba(220,38,38,0.8);"></div>
      </div>
    `
    const popup = document.createElement('div')
    popup.className = 'p-1.5 text-xs text-stone-700'
    const title = document.createElement('strong')
    title.className = 'block text-red-600'
    title.textContent = defect.code
    const details = document.createElement('div')
    details.textContent = `${formatDefectTypeLabel(defect.defect_type)} · ${severityLabel(severity)}`
    const location = document.createElement('div')
    location.textContent = locationText
    popup.append(title, details, location)
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([lng, lat])
      .setPopup(new maplibregl.Popup({ offset: 25 }).setDOMContent(popup))
      .addTo(map)
    return () => { marker.remove() }
  }, [canShowMap, mapType, lng, lat, gpsLabel, locationText, defect.code, defect.defect_type, severity])

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Icon name="map" size={16} className="text-[var(--accent-ink)]" />
          <span>Vị trí hư hỏng</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-[var(--surface-subtle)] p-0.5 border border-[var(--border)] text-[11px] gap-0.5">
            <button
              type="button"
              onClick={() => setMapType('SATELLITE')}
              className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                mapType === 'SATELLITE' ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs font-bold' : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
              }`}
            >
              Vệ tinh
            </button>
            <button
              type="button"
              onClick={() => setMapType('VECTOR')}
              className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                mapType === 'VECTOR' ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs font-bold' : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
              }`}
            >
              ???ng ph?
            </button>
          </div>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-stone-50 aspect-video">
        {canShowMap ? (
          <RoadMapSurface label="Vị trí hư hỏng" expanded={expanded} onCollapse={() => setExpanded(false)}>
            <button type="button" data-map-expand="" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
              className="absolute bottom-3 left-3 z-10 rounded-md border bg-white px-3 py-2 text-xs font-semibold shadow-sm">
              {expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
            </button>
            <div ref={mapContainerRef} className="w-full h-full" />
            <div className="absolute top-3 left-3 bg-[var(--surface)]/92 backdrop-blur-md px-3.5 py-2 rounded-xl text-[var(--foreground)] font-mono text-[11px] border border-[var(--border)] pointer-events-none z-10 shadow-lg">
              <div className="flex items-center gap-1.5 font-bold text-[var(--accent-ink)]">
                <Icon name="location_on" size={14} />
                <span>{locationText}</span>
              </div>
            </div>
          </RoadMapSurface>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-stone-600 text-xs px-6 text-center">
            <Icon name="location_off" size={28} />
            <p>
              {geo.status === 'loading' && !loadingGps
                ? 'Đang tải hình học tuyến…'
                : geo.status === 'error'
                ? `Lỗi máy chủ: ${geo.error}`
                : locationText}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
