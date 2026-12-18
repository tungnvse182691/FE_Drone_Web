import { lazy, Suspense, useMemo } from 'react'
import type { FlightRange, FlightRoute } from '../../../api/services/pm12FlightService'
import { isMapPosition, operationsRouteGeometry } from '../alignment/operationsMapGeometry'
import 'maplibre-gl/dist/maplibre-gl.css'

const OperationsMapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas')
  .then(module => ({ default: module.OperationsMapCanvas })))
const noPins: [] = []
const noPinSelection = () => {}

export function FlightRouteMap({ route, selected }: { route: FlightRoute; selected?: FlightRange }) {
  const geometry = useMemo(() => operationsRouteGeometry(route.centerline, route.sections, selected), [route, selected])
  if (route.centerline.length < 2 || !route.centerline.every(isMapPosition)) {
    return <p role="status">Không đủ tọa độ để vẽ tuyến.</p>
  }
  return <Suspense fallback={<p role="status">Đang tải bản đồ tuyến…</p>}>
    <OperationsMapCanvas data={geometry.data} focusLine={geometry.selectedLine ?? route.centerline}
      pins={noPins} selectedId="" onSelect={noPinSelection} legend={false} />
  </Suspense>
}
