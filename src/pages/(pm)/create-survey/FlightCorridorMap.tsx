import { surveyBandDisplay } from './surveyBandDisplay'
import React, { useRef, useEffect } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../../utils/maplibre'
import { Card } from '../../../components/ui/Card'
import { Icon } from '../../../components/ui/Icon'
import { ProjectRouteConfig } from './types'

interface FlightCorridorMapProps {
  targetBand?: string
  currentProject?: ProjectRouteConfig
  fullRouteCoords: [number, number][]
  surveySegmentCoords: [number, number][]
  sKm: number
  eKm: number
  flightDistanceKm: number
}

export const FlightCorridorMap: React.FC<FlightCorridorMapProps> = ({
  targetBand = '',
  currentProject,
  fullRouteCoords,
  surveySegmentCoords,
  sKm,
  eKm,
  flightDistanceKm
}) => {
  const band = surveyBandDisplay(currentProject?.serverGeometry,currentProject?.serverSet,sKm,eKm,targetBand)
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])

  const hasGeometry = !!currentProject?.hasAlignment && fullRouteCoords.length >= 2
  const lastFocus = useRef<[number, number][] | null>(null)

  useEffect(() => {
    if (!mapContainerRef.current || !hasGeometry) return

    const midCoord =
      surveySegmentCoords[Math.floor(surveySegmentCoords.length / 2)] ||
      fullRouteCoords[0]

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: getMapLibreStyle('SATELLITE'),
      center: midCoord,
      zoom: 14.5,
      minZoom: 9,
      maxZoom: 20,
      pitch: 32
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right')

    map.on('load', () => {
      // Full Route Source
      map.addSource('full-route-source', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: []
        }
      })

      // Layer 1A: Nét mờ phát sáng cho toàn tuyến
      map.addLayer({
        id: 'full-route-glow',
        type: 'line',
        source: 'full-route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#64748B',
          'line-width': 6,
          'line-opacity': 0.35
        }
      })

      // Layer 1B: Nét đứt tim tuyến dự án
      map.addLayer({
        id: 'full-route-core',
        type: 'line',
        source: 'full-route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#CBD5E1',
          'line-width': 2.5,
          'line-dasharray': [3, 2]
        }
      })

      // Survey Segment Source
      map.addSource('survey-segment-source', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: []
        }
      })

      // Layer 2A: Hành lang bay phủ màu
      map.addLayer({
        id: 'survey-segment-glow',
        type: 'line',
        source: 'survey-segment-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#0284C7',
          'line-width': 18,
          'line-opacity': 0.45
        }
      })

      // Layer 2B: Lõi tim đường khảo sát
      map.addLayer({
        id: 'survey-segment-core',
        type: 'line',
        source: 'survey-segment-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#f97316',
          'line-width': 4.5
        }
      })

      map.addSource('selected-band-source',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
      map.addLayer({id:'selected-band-fill',type:'fill',source:'selected-band-source',filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#f97316','fill-opacity':0.25}})
      map.addLayer({id:'selected-band-line',type:'line',source:'selected-band-source',paint:{'line-width':4,'line-color':'#f97316'}})
    })

    const resize = new ResizeObserver(() => map.resize())
    resize.observe(map.getContainer())
    mapInstanceRef.current = map
    return () => {
      resize.disconnect()
      markersRef.current.forEach(marker => marker.remove())
      markersRef.current = []
      lastFocus.current = null
      map.remove()
      mapInstanceRef.current = null
    }
  }, [hasGeometry])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return
    const update = () => {
      const setLine = (id: string, coordinates: [number, number][]) => {
        map.getSource<maplibregl.GeoJSONSource>(id)?.setData({
          type: 'FeatureCollection',
          features: coordinates.length >= 2 ? [{
            type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: {},
          }] : [],
        })
      }
      setLine('full-route-source', fullRouteCoords)
      setLine('survey-segment-source', surveySegmentCoords)
      map.getSource<maplibregl.GeoJSONSource>('selected-band-source')?.setData(band.data)
      map.setPaintProperty('selected-band-line', 'line-color',
        targetBand === 'LEFT_EDGE' ? '#0284C7' : targetBand === 'RIGHT_EDGE' ? '#E5484D' : '#f97316')
      const validSegmentCoords = surveySegmentCoords
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []

      if (validSegmentCoords.length > 0) {
        const startPoint = validSegmentCoords[0]
        const endPoint = validSegmentCoords[validSegmentCoords.length - 1]

        // Marker Cất cánh
        const startEl = document.createElement('div')
        startEl.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; cursor:pointer;" class="group">
            <div style="background:#2F9E44; color:#FFFFFF; font-size:10px; font-weight:bold; padding:2px 7px; border-radius:6px; border:1px solid #FFFFFF; box-shadow:0 3px 8px rgba(0,0,0,0.5); margin-bottom:3px; white-space:nowrap; font-family:monospace;">
              Đầu phạm vi: Km ${sKm}
            </div>
            <div style="width:14px; height:14px; background:#2F9E44; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 10px #2F9E44;"></div>
          </div>
        `
        const startMarker = new maplibregl.Marker({ element: startEl })
          .setLngLat(startPoint)
          .addTo(map)
        markersRef.current.push(startMarker)

        // Marker Hạ cánh
        const endEl = document.createElement('div')
        endEl.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; cursor:pointer;" class="group">
            <div style="background:#E5484D; color:#FFFFFF; font-size:10px; font-weight:bold; padding:2px 7px; border-radius:6px; border:1px solid #FFFFFF; box-shadow:0 3px 8px rgba(0,0,0,0.5); margin-bottom:3px; white-space:nowrap; font-family:monospace;">
              Cuối phạm vi: Km ${eKm}
            </div>
            <div style="width:14px; height:14px; background:#E5484D; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 10px #E5484D;"></div>
          </div>
        `
        const endMarker = new maplibregl.Marker({ element: endEl })
          .setLngLat(endPoint)
          .addTo(map)
        markersRef.current.push(endMarker)

      }

      const focus = validSegmentCoords.length >= 2 ? validSegmentCoords : fullRouteCoords
      if (lastFocus.current === focus) return
      const bounds = new maplibregl.LngLatBounds()
      focus.forEach(point => bounds.extend(point))
      const camera = map.cameraForBounds(bounds, {
        padding: { top: 85, bottom: 75, left: 65, right: 65 },
        maxZoom: 19,
        bearing: map.getBearing(),
      })
      if (!camera) return
      lastFocus.current = focus
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) map.jumpTo(camera)
      else map.flyTo({ ...camera, duration: 1750 })
    }
    if (map.getSource('full-route-source')) update()
    else map.once('load', update)
    return () => { map.off('load', update) }
  }, [hasGeometry, sKm, eKm, fullRouteCoords, surveySegmentCoords, currentProject, targetBand])

  return (
    <Card>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
            <Icon name="flight_takeoff" size={16} className="text-[var(--accent-ink)]" />
            <span>Hành Lang Bay Trắc Dọc (MapLibre GIS)</span>
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-secondary)] font-semibold flex items-center gap-1">
            <Icon name="satellite_alt" size={12} className="text-[var(--accent-ink)]" />
            <span>Vệ Tinh MapLibre</span>
          </span>
        </div>

        {/* Map Canvas */}
        {!hasGeometry ? (
          <div className="w-full h-80 lg:h-[clamp(21rem,49vh,34rem)] rounded-xl overflow-hidden relative shadow-inner border border-[var(--border)] bg-[var(--surface-subtle)] flex flex-col items-center justify-center p-6 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)]">
              <Icon name="wrong_location" size={24} />
            </div>
            <p className="text-sm font-bold text-[var(--foreground)]">
              {currentProject?.hasAlignment ? 'Đã có tuyến và bộ phân đoạn; chưa có tọa độ hiển thị được hỗ trợ' : `Dự án [${currentProject?.code}] chưa có bộ phân đoạn công bố phù hợp`}
            </p>
            <p className="text-xs text-[var(--text-muted)] max-w-xs leading-relaxed">
              {currentProject?.hasAlignment ? 'Chưa đủ dữ liệu hoặc adapter CRS để vẽ bản đồ; không suy rằng tuyến chưa được thiết lập.' : 'Đọc lại tuyến đã xác nhận và bộ phân đoạn PUBLISHED của dự án để chọn phạm vi khảo sát.'}
            </p>
          </div>
        ) : (
          <div className="w-full h-80 lg:h-[clamp(21rem,49vh,34rem)] rounded-xl overflow-hidden relative shadow-inner border border-[var(--border)]">
            <div ref={mapContainerRef} className="w-full h-full" />

            {/* Overlay Badge - Chi tiết tuyến dự án */}
            <div className="absolute top-2.5 left-2.5 bg-[color-mix(in_oklab,var(--surface-raised)_94%,transparent)] backdrop-blur-md text-[var(--foreground)] px-2.5 py-1.5 rounded-lg text-[10px] font-mono pointer-events-none z-10 border border-[var(--border)] shadow-lg flex flex-col gap-0.5 max-w-[calc(100%-1.25rem)]">
              <div className="text-[var(--accent-ink)] font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]"></span>
                <span>Tuyến Khảo Sát:</span>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] font-sans font-semibold truncate">
                [{currentProject?.code}] {currentProject?.name}
              </div>
              <div className="text-[var(--foreground)] font-bold text-xs break-words">
                {Number.isFinite(sKm) && Number.isFinite(eKm) ? `Km ${sKm} → Km ${eKm} (${flightDistanceKm} km)` : 'Chưa chọn phạm vi segment'}
              </div>
            </div>

            {/* Map Legend */}
            <div className="absolute bottom-2.5 left-2.5 bg-[color-mix(in_oklab,var(--surface-raised)_94%,transparent)] backdrop-blur-sm text-[var(--foreground)] px-2 py-1.5 rounded-md text-[9px] pointer-events-none z-10 border border-[var(--border)] flex items-center gap-3">
              <div className="flex items-center gap-1">
                <span className="w-3 h-1 bg-[var(--text-muted)] border border-[var(--border)]"></span>
                <span>Toàn tuyến dự án</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-1.5 bg-[#f97316] rounded-xs shadow-xs"></span>
                <span className="text-[var(--accent-ink)] font-bold">Đoạn chọn bay</span>
              </div>
            </div>
          </div>
        )}

        <p role="status" className="text-[11px] text-[var(--text-secondary)] break-words">{band.message}</p>
        {/* Telemetry Summary Cards: Chuẩn theo thông số trắc địa Backend Candidate3 */}
        <div className="grid grid-cols-2 gap-2 text-center text-xs pt-1">
          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg p-2.5">
            <div className="text-[10px] text-[var(--text-muted)] flex items-center justify-center gap-1">
              <Icon name="straighten" size={13} className="text-[var(--accent-ink)]" />
              <span>Cự ly khảo sát</span>
            </div>
            <div className="font-bold text-[var(--foreground)] text-sm mt-0.5 font-mono">
              {Number.isFinite(sKm) && Number.isFinite(eKm) ? `${flightDistanceKm.toFixed(3)} km` : 'Chưa chọn phạm vi'}
            </div>
          </div>

          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg p-2.5">
            <div className="text-[10px] text-[var(--text-muted)] flex items-center justify-center gap-1">
              <Icon name="alt_route" size={13} className="text-sky-600" />
              <span>Đoạn lý trình</span>
            </div>
            <div className="font-bold text-[var(--foreground)] text-xs mt-0.5 font-mono truncate" title={Number.isFinite(sKm) && Number.isFinite(eKm) ? `Km ${sKm} → Km ${eKm}` : undefined}>
              {Number.isFinite(sKm) && Number.isFinite(eKm) ? `${sKm} → ${eKm}` : 'Chưa chọn phạm vi'}
            </div>
          </div>

        </div>


      </div>
    </Card>
  )
}
