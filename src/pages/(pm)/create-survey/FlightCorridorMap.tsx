import { surveyBandDisplay } from './surveyBandDisplay'
import React, { useRef, useEffect, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../../utils/maplibre'
import { buildManualAccessPoint, formatCoord6, formatKm2, validateAccessPoint, type SurveyAccessPoint } from '../../../utils/accessPoint'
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
  accessPoint?: SurveyAccessPoint | null
  pickingAccessPoint?: boolean
  onTogglePickAccessPoint?: () => void
  onSelectAccessPoint?: (ap: SurveyAccessPoint) => void
  onClearAccessPoint?: () => void
  accessPointDisabled?: boolean
  accessPointError?: string
  accessPointNotice?: string
}

export const FlightCorridorMap: React.FC<FlightCorridorMapProps> = ({
  targetBand = '',
  currentProject,
  fullRouteCoords,
  surveySegmentCoords,
  sKm,
  eKm,
  flightDistanceKm,
  accessPoint = null,
  pickingAccessPoint = false,
  onTogglePickAccessPoint,
  onSelectAccessPoint,
  onClearAccessPoint,
  accessPointDisabled = false,
  accessPointError = '',
  accessPointNotice = '',
}) => {
  const band = surveyBandDisplay(currentProject?.serverGeometry,currentProject?.serverSet,sKm,eKm,targetBand)
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])
  const accessPointMarkerRef = useRef<maplibregl.Marker | null>(null)
  const [mapLoadError, setMapLoadError] = useState(false)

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
      setMapLoadError(false)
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

    map.on('error', () => {
      setMapLoadError(true)
    })

    const resize = new ResizeObserver(() => map.resize())
    resize.observe(map.getContainer())
    mapInstanceRef.current = map
    return () => {
      resize.disconnect()
      markersRef.current.forEach(marker => marker.remove())
      markersRef.current = []
      accessPointMarkerRef.current?.remove()
      accessPointMarkerRef.current = null
      lastFocus.current = null
      map.remove()
      mapInstanceRef.current = null
    }
  }, [hasGeometry])

  // Explicit click-to-pick mode for optional AccessPoint (drag/zoom never triggers click)
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !hasGeometry) return
    const canvas = map.getCanvas()
    const canPick = pickingAccessPoint && !accessPointDisabled
    canvas.style.cursor = canPick ? 'crosshair' : ''
    if (!canPick) return

    const handleMapClick = (event: maplibregl.MapMouseEvent) => {
      const { lng, lat } = event.lngLat
      try {
        const selected = buildManualAccessPoint(lng, lat)
        onSelectAccessPoint?.(selected)
      } catch {
        // Invalid coordinates are ignored and never written
      }
    }
    map.on('click', handleMapClick)
    return () => {
      map.off('click', handleMapClick)
      canvas.style.cursor = ''
    }
  }, [hasGeometry, pickingAccessPoint, accessPointDisabled, onSelectAccessPoint])

  // Distinct marker for selected AccessPoint (independent of route/segment bounds)
  useEffect(() => {
    const map = mapInstanceRef.current
    accessPointMarkerRef.current?.remove()
    accessPointMarkerRef.current = null
    if (!map || !hasGeometry || !accessPoint || validateAccessPoint(accessPoint)) return

    const apEl = document.createElement('div')
    apEl.setAttribute('data-testid', 'access-point-marker')
    apEl.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; cursor:pointer;">
        <div style="background:#7C3AED; color:#FFFFFF; font-size:10px; font-weight:700; padding:2px 8px; border-radius:6px; border:1.5px solid #FFFFFF; box-shadow:0 3px 10px rgba(0,0,0,0.45); margin-bottom:3px; white-space:nowrap; font-family:'Be Vietnam Pro',sans-serif;">
          Điểm tiếp cận
        </div>
        <div style="width:16px; height:16px; background:#7C3AED; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 12px rgba(124,58,237,0.85);"></div>
      </div>
    `
    accessPointMarkerRef.current = new maplibregl.Marker({ element: apEl })
      .setLngLat([accessPoint.point.longitude, accessPoint.point.latitude])
      .addTo(map)

    return () => {
      accessPointMarkerRef.current?.remove()
      accessPointMarkerRef.current = null
    }
  }, [hasGeometry, accessPoint])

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
              Đầu phạm vi: Km ${formatKm2(sKm)}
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
              Cuối phạm vi: Km ${formatKm2(eKm)}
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
              <div className="text-[var(--foreground)] font-bold text-xs break-words tabular-nums">
                {Number.isFinite(sKm) && Number.isFinite(eKm) ? `Km ${formatKm2(sKm)} → Km ${formatKm2(eKm)} (${formatKm2(flightDistanceKm)} km)` : 'Chưa chọn phạm vi segment'}
              </div>
            </div>

            {pickingAccessPoint && !accessPointDisabled && (
              <div
                role="status"
                data-testid="access-point-pick-banner"
                className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-[#7C3AED] text-white px-3 py-1.5 rounded-full text-[11px] font-semibold shadow-lg pointer-events-none z-10 whitespace-nowrap"
              >
                Nhấp trên bản đồ để đặt điểm tiếp cận (Esc để hủy)
              </div>
            )}

            {/* Map Legend */}
            <div className="absolute bottom-8 left-2.5 bg-[color-mix(in_oklab,var(--surface-raised)_94%,transparent)] backdrop-blur-sm text-[var(--foreground)] px-2 py-1.5 rounded-md text-[9px] pointer-events-none z-10 border border-[var(--border)] flex flex-wrap items-center gap-x-3 gap-y-1 max-w-[calc(100%-1.25rem)]">
              <div className="flex items-center gap-1">
                <span className="w-3 h-1 bg-[var(--text-muted)] border border-[var(--border)]"></span>
                <span>Toàn tuyến dự án</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-1.5 bg-[#f97316] rounded-xs shadow-xs"></span>
                <span className="text-[var(--accent-ink)] font-bold">Đoạn chọn bay</span>
              </div>
              {accessPoint && (
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED] border border-white"></span>
                  <span className="font-semibold">Điểm tiếp cận</span>
                </div>
              )}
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
            <div className="font-bold text-[var(--foreground)] text-sm mt-0.5 font-mono tabular-nums">
              {Number.isFinite(sKm) && Number.isFinite(eKm) ? `${formatKm2(flightDistanceKm)} km` : 'Chưa chọn phạm vi'}
            </div>
          </div>

          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg p-2.5">
            <div className="text-[10px] text-[var(--text-muted)] flex items-center justify-center gap-1">
              <Icon name="alt_route" size={13} className="text-sky-600" />
              <span>Đoạn lý trình</span>
            </div>
            <div className="font-bold text-[var(--foreground)] text-xs mt-0.5 font-mono tabular-nums truncate" title={Number.isFinite(sKm) && Number.isFinite(eKm) ? `Km ${formatKm2(sKm)} → Km ${formatKm2(eKm)}` : undefined}>
              {Number.isFinite(sKm) && Number.isFinite(eKm) ? `${formatKm2(sKm)} → ${formatKm2(eKm)}` : 'Chưa chọn phạm vi'}
            </div>
          </div>

        </div>

        {/* Điểm tiếp cận (tùy chọn) — chỉ gửi trong POST /survey-tasks */}
        {onTogglePickAccessPoint && (
          <div
            data-testid="access-point-section"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                <Icon name="pin_drop" size={15} className="text-[#7C3AED] shrink-0" />
                <span>Điểm tiếp cận (tùy chọn)</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="access-point-pick-toggle"
                  disabled={!hasGeometry || accessPointDisabled}
                  onClick={onTogglePickAccessPoint}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 ${
                    pickingAccessPoint
                      ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                      : 'bg-[var(--surface-raised)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Icon name={pickingAccessPoint ? 'close' : 'add_location_alt'} size={14} />
                  <span>
                    {pickingAccessPoint
                      ? 'Hủy chọn điểm'
                      : accessPoint
                        ? 'Đổi điểm trên bản đồ'
                        : 'Chọn trên bản đồ'}
                  </span>
                </button>
                {accessPoint && onClearAccessPoint && (
                  <button
                    type="button"
                    data-testid="access-point-clear"
                    disabled={accessPointDisabled}
                    onClick={onClearAccessPoint}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--danger)] hover:border-[var(--danger)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Xóa điểm
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Vị trí thực tế để phi công tiếp cận khu vực khảo sát (không bắt buộc; không tự suy diễn từ tim tuyến hay điểm cất cánh).
            </p>

            {accessPoint ? (
              <div
                data-testid="access-point-coords"
                className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-2.5 py-2"
              >
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Vĩ độ (Latitude)</div>
                  <div className="font-mono font-semibold text-[var(--foreground)] tabular-nums">
                    {formatCoord6(accessPoint.point.latitude)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Kinh độ (Longitude)</div>
                  <div className="font-mono font-semibold text-[var(--foreground)] tabular-nums">
                    {formatCoord6(accessPoint.point.longitude)}
                  </div>
                </div>
              </div>
            ) : (
              <p data-testid="access-point-empty" className="text-[11px] text-[var(--text-secondary)]">
                Chưa chọn điểm tiếp cận.
              </p>
            )}

            {accessPointNotice && (
              <p role="status" data-testid="access-point-notice" className="text-[11px] text-[var(--warning)]">
                {accessPointNotice}
              </p>
            )}

            {accessPointError && (
              <p role="alert" data-testid="access-point-error" className="text-[11px] text-[var(--danger)] font-medium">
                {accessPointError}
              </p>
            )}

            {mapLoadError && (
              <p role="status" data-testid="map-load-error" className="text-[11px] text-[var(--warning)]">
                Một phần nền bản đồ vệ tinh chưa tải được. Vẫn có thể thử lại hoặc bỏ trống điểm tiếp cận.
              </p>
            )}
          </div>
        )}


      </div>
    </Card>
  )
}
