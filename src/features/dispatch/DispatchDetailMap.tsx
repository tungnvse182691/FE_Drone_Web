import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { MapPin } from 'lucide-react'
import type { GeoJSONSource } from 'maplibre-gl'
import type { Pm12Session } from '../../api/pm12'
import { isCaseId, type RoutingCandidate } from '../../api/services/verificationCaseService'
import { routingMapService, sameRoutingVersion } from '../../api/services/routingMapService'
import { isMapPosition } from '../../pages/(pm)/alignment/operationsMapGeometry'
import { getMapLibreStyle, Map, Marker, NavigationControl } from '../../utils/maplibre'

const routeSource = 'dispatch-routes'
const maxMapLatitude = 85.051129

export function DispatchDetailMap({ session, location, selected, reportLabel }: {
  session: Pm12Session
  location?: [number, number]
  selected?: RoutingCandidate
  reportLabel: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<Map | null>(null)
  const [bbox, setBbox] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const longitude = location?.[0]
  const latitude = location?.[1]
  const canMap = isMapPosition(location)

  useEffect(() => {
    if (!container.current || longitude === undefined || latitude === undefined || !canMap) return
    setMapError(false)
    setReady(false)
    setBbox(undefined)
    let instance: Map
    try {
      instance = new Map({
        container: container.current,
        style: getMapLibreStyle('STREETS'),
        center: [longitude, latitude],
        zoom: 16,
        minZoom: 10,
        scrollZoom: false,
        trackResize: false,
        attributionControl: { compact: true },
      })
    } catch {
      setMapError(true)
      return
    }

    map.current = instance
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    const marker = new Marker({ color: '#c2410c', anchor: 'bottom' }).setLngLat([longitude, latitude]).addTo(instance)
    marker.getElement().setAttribute('aria-hidden', 'true')
    function captureBounds() {
      const bounds = instance.getBounds()
      const west = bounds.getWest(), east = bounds.getEast()
      const wraps = west < -180 || east > 180
      setBbox([
        wraps ? -180 : west,
        Math.max(-maxMapLatitude, bounds.getSouth()),
        wraps ? 180 : east,
        Math.min(maxMapLatitude, bounds.getNorth()),
      ].map(value => value.toFixed(6)).join(','))
    }
    instance.on('moveend', captureBounds)
    instance.on('error', () => setMapError(true))
    instance.on('sourcedata', event => {
      if (event.sourceId === 'streets-tiles' && event.isSourceLoaded) setMapError(false)
    })
    instance.on('style.load', () => {
      instance.addSource(routeSource, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      instance.addLayer({
        id: 'dispatch-route-lines', type: 'line', source: routeSource,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['get', 'selected'], '#c2410c', '#1e40af'],
          'line-width': ['case', ['get', 'selected'], 4, 2],
          'line-opacity': ['case', ['get', 'selected'], 1, 0.75],
        },
      })
      setReady(true)
      captureBounds()
    })
    const resize = new ResizeObserver(() => { instance.resize(); captureBounds() })
    resize.observe(container.current)
    return () => {
      resize.disconnect()
      marker.remove()
      instance.remove()
      map.current = null
    }
  }, [attempt, canMap, longitude, latitude])

  const routes = useQuery({
    queryKey: ['dispatch-detail-map', session, bbox],
    enabled: canMap && !!bbox,
    queryFn: ({ signal }) => routingMapService.readMap({ bbox, includeHistorical: true, signal }),
    retry: false,
    gcTime: 0,
  })
  const version = selected && isCaseId(selected.roadSectionId) && isCaseId(selected.routeVersionId) &&
    selected.routeId.toLowerCase() === selected.routeVersionId.toLowerCase()
    ? { projectId: selected.projectId, roadSectionId: selected.roadSectionId, routeVersionId: selected.routeVersionId }
    : undefined
  const features = useMemo(() => (routes.isError ? [] : routes.data?.features ?? []).filter(feature =>
    feature.geometry.coordinates.length >= 2 && feature.geometry.coordinates.every(isMapPosition)),
  [routes.data, routes.isError])
  const matched = version && features.find(feature => sameRoutingVersion(feature.properties, version))
  const comparable = features.some(feature => feature.properties.isCurrent || feature === matched)

  useEffect(() => {
    if (!ready) return
    const source = map.current?.getSource<GeoJSONSource>(routeSource)
    source?.setData({
      type: 'FeatureCollection',
      features: features.filter(feature => feature.properties.isCurrent || feature === matched).map(feature => ({
        ...feature,
        properties: { selected: feature === matched },
      })),
    })
  }, [ready, features, matched])

  const status = !canMap ? (location ? 'Vị trí nằm ngoài vùng hiển thị của bản đồ.' : 'Phản ánh chưa có tọa độ hợp lệ.')
    : mapError ? 'Không tải được bản đồ nền.'
    : routes.isError ? 'Không đọc được tuyến trong vùng này.'
    : !ready || routes.isPending ? 'Đang tải bản đồ…'
    : selected && !matched ? 'Không tìm thấy đúng phiên bản đoạn đường trong vùng bản đồ.'
    : !comparable ? 'Không tìm thấy tuyến trong vùng bản đồ.' : undefined
  const unauthorized = isAxiosError(routes.error) && [401, 403, 404].includes(routes.error.response?.status ?? 0)

  return <section className="dispatch-detail__map" aria-label="Bản đồ vị trí phản ánh">
    {canMap && <div className="dispatch-detail__canvas" ref={container} />}
    {canMap && <div className="dispatch-detail__map-label"><MapPin size={16} aria-hidden="true" />{reportLabel}</div>}
    {status && <div className="dispatch-detail__map-status" role={mapError || routes.isError ? 'alert' : 'status'}>
      <span>{unauthorized ? 'Không có quyền đọc tuyến trong vùng này.' : status}</span>
      {mapError && <button type="button" onClick={() => setAttempt(value => value + 1)}>Tải lại bản đồ</button>}
      {!mapError && routes.isError && <button type="button" onClick={() => void routes.refetch()}>Đọc lại tuyến</button>}
    </div>}
  </section>
}
