import { lazy, Suspense, useId, useState } from 'react'
import type { FlightRange, FlightRoute } from '../../../api/services/pm12FlightService'
import { isMapPosition, operationsRouteGeometry } from '../alignment/operationsMapGeometry'
import 'maplibre-gl/dist/maplibre-gl.css'

const OperationsMapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas')
  .then(module => ({ default: module.OperationsMapCanvas })))
const noPins: [] = []
const noPinSelection = () => {}

export function FlightRouteMap({ route, selected }: { route: FlightRoute; selected?: FlightRange }) {
  const [open, setOpen] = useState(false)
  const sectionId = useId()
  const centerline = route.centerline
  if (centerline.length < 2 || !centerline.every(isMapPosition)) return null

  return <>
    <button type="button" className="rg-btn" aria-controls={sectionId} aria-expanded={open}
      onClick={() => setOpen(value => !value)}>Bản đồ tuyến</button>
    <div id={sectionId} hidden={!open}>
      {open && <Suspense fallback={<p role="status">Đang tải bản đồ tuyến…</p>}>
        <FlightRouteMapCanvas route={route} selected={selected} />
      </Suspense>}
    </div>
  </>
}

function FlightRouteMapCanvas({ route, selected }: { route: FlightRoute; selected?: FlightRange }) {
  const geometry = operationsRouteGeometry(route.centerline, route.sections, selected)
  return <OperationsMapCanvas data={geometry.data} focusLine={geometry.selectedLine ?? route.centerline}
    pins={noPins} selectedId="" onSelect={noPinSelection} />
}
