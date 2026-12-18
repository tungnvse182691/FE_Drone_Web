import { useCallback, useMemo, useState } from 'react'
import { skipToken, useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { MapPin } from 'lucide-react'
import type { LngLatBounds } from 'maplibre-gl'
import type { Pm12Session } from '../../api/pm12'
import { routingMapService, type RoutingMapFeature } from '../../api/services/routingMapService'
import type { RoutingCandidate } from '../../api/services/verificationCaseService'
import { RoadMap, type RoadMapLayer, type RoadMapStatus } from '../../components/v2/RoadMap'
import { isMapPosition } from '../../pages/(pm)/alignment/operationsMapGeometry'
import { dispatchMapLines, findDispatchMapMatch } from './dispatchMapGeometry'

const label = 'Bản đồ vị trí phản ánh'
const maxMapLatitude = 85.051129
const noRoutes: RoutingMapFeature[] = []
const roundedLine = { 'line-cap': 'round', 'line-join': 'round' } as const

const routeLayers: RoadMapLayer[] = [
  {
    id: 'dispatch-current-routes', type: 'line', layout: roundedLine,
    filter: ['==', ['get', 'kind'], 'current'],
    paint: { 'line-color': '#075985', 'line-width': 2, 'line-opacity': 0.75 },
  },
  {
    id: 'dispatch-selected-route', type: 'line', layout: roundedLine,
    filter: ['!=', ['get', 'kind'], 'current'],
    paint: {
      'line-color': '#b53808',
      'line-width': [
        'interpolate', ['linear'], ['zoom'],
        14, ['case', ['==', ['get', 'kind'], 'edge'], 3, 4],
        17, ['case', ['==', ['get', 'kind'], 'edge'], 1.5, 4],
      ],
    },
  },
]

type DispatchDetailMapProps = {
  session: Pm12Session
  location?: [number, number]
  selected?: RoutingCandidate
  reportLabel: string
}

export function DispatchDetailMap({ session, location, selected, reportLabel }: DispatchDetailMapProps) {
  if (!isMapPosition(location)) {
    return <section className="dispatch-detail__map" aria-label={label}>
      <div className="dispatch-detail__map-status" role="status">
        {location ? 'Vị trí nằm ngoài vùng hiển thị của bản đồ.' : 'Phản ánh chưa có tọa độ hợp lệ.'}
      </div>
    </section>
  }

  return <DispatchRoadMap
    key={JSON.stringify([session, location])}
    session={session} location={location} selected={selected} reportLabel={reportLabel}
  />
}

function DispatchRoadMap({ session, location, selected, reportLabel }:
  Omit<DispatchDetailMapProps, 'location'> & { location: [number, number] }) {
  const [bbox, setBbox] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [mapStatus, setMapStatus] = useState<RoadMapStatus>('loading')
  const captureBounds = useCallback((bounds: LngLatBounds) => {
    const worldOffset = 360 * Math.floor((bounds.getCenter().lng + 180) / 360)
    setBbox([
      Math.max(-180, bounds.getWest() - worldOffset),
      Math.max(-maxMapLatitude, bounds.getSouth()),
      Math.min(180, bounds.getEast() - worldOffset),
      Math.min(maxMapLatitude, bounds.getNorth()),
    ].map(value => value.toFixed(6)).join(','))
  }, [])

  const routes = useQuery({
    queryKey: ['dispatch-detail-map', session, bbox],
    queryFn: bbox ? ({ signal }) => routingMapService.readMap({ bbox, includeHistorical: true, signal }) : skipToken,
    retry: false,
    gcTime: 0,
  })
  const features = routes.isError ? noRoutes : routes.data?.features ?? noRoutes
  const matched = findDispatchMapMatch(features, selected)
  const version = matched?.properties

  const geometry = useQuery({
    queryKey: ['dispatch-detail-geometry', session, version?.projectId, version?.roadSectionId, version?.routeVersionId],
    queryFn: version ? ({ signal }) => routingMapService.readVersionGeometry(version, signal) : skipToken,
    retry: false,
    gcTime: 0,
  })
  const geometryData = geometry.isError ? undefined : geometry.data
  const roads = useMemo(() => dispatchMapLines(features, matched, geometryData), [features, matched, geometryData])

  const unauthorized = isAxiosError(routes.error) && [401, 403, 404].includes(routes.error.response?.status ?? 0)
  const status = mapStatus === 'error' ? 'Không tải được bản đồ nền.'
    : routes.isError ? (unauthorized ? 'Không có quyền đọc tuyến trong vùng này.' : 'Không đọc được tuyến trong vùng này.')
    : mapStatus === 'loading' || routes.isPending ? 'Đang tải bản đồ…'
    : selected && !matched ? 'Không tìm thấy đúng phiên bản đoạn đường trong vùng bản đồ.'
    : geometry.isError ? 'Không đọc được hình học của phiên bản đoạn đường đã chọn.'
    : matched && geometry.isPending ? 'Đang đọc hình học đoạn đường…'
    : !roads.features.length ? 'Không tìm thấy tuyến trong vùng bản đồ.' : undefined

  function reloadMap() {
    setMapStatus('loading')
    setBbox(undefined)
    setAttempt(value => value + 1)
  }

  return <section className="dispatch-detail__map dispatch-detail__map--road">
    <RoadMap key={attempt} label={label} center={location} showMarker roads={roads} layers={routeLayers}
      onStatusChange={setMapStatus} onViewportChange={captureBounds}>
      <div className="dispatch-detail__map-label"><MapPin size={16} aria-hidden="true" />{reportLabel}</div>
      {status && <div className="dispatch-detail__map-status" role={mapStatus === 'error' || routes.isError || geometry.isError ? 'alert' : 'status'}>
        <span>{status}</span>
        {mapStatus === 'error' && <button type="button" onClick={reloadMap}>Tải lại bản đồ</button>}
        {mapStatus !== 'error' && routes.isError && <button type="button" onClick={() => void routes.refetch()}>Đọc lại tuyến</button>}
        {mapStatus === 'ready' && geometry.isError && <button type="button" onClick={() => void geometry.refetch()}>Đọc lại hình học</button>}
      </div>}
    </RoadMap>
  </section>
}
