import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState } from 'react'
import type { FeatureCollection, LineString } from 'geojson'
import { pm12QueryOptions, type Pm12Session } from '../../../api/pm12'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { isMapPosition, operationsRouteGeometry, type MapPosition } from '../alignment/operationsMapGeometry'
import { routeMapQuery } from '../alignment/operationsMapReads'
import { operationError, readDenied } from './useOperationsDashboardState'

// An empty project needs the summary, but not the WebGL runtime.
const OperationsMapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas')
  .then(module => ({ default: module.OperationsMapCanvas })))

const emptyGeometry: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
const emptyLine: MapPosition[] = []
const pageSize = 25

export default function PmDashboardMap({ projectId, session }: { projectId: string; session: Pm12Session }) {
  const [selectedId, setSelectedId] = useState('')
  const routes = useQuery(pm12QueryOptions(session, 'SearchOperationsRoutes', { projectId, limit: 1 }))
  const route = routes.isError ? undefined : routes.data?.items?.find(item => item.projectId?.toLowerCase() === projectId.toLowerCase() && item.routeId)
  const geometry = useQuery(routeMapQuery(session, projectId, route?.routeId ?? '', route?.geometryVersion))
  const defects = useQuery(pm12QueryOptions(session, 'SearchOperationsDefects', { projectId, status: 'VERIFIED', limit: pageSize }))
  const error = routes.error ?? geometry.error ?? defects.error
  const denied = [routes.error, geometry.error, defects.error].some(readDenied)
  const pending = routes.isPending || (!!route && geometry.isPending) || defects.isPending
  const line = route && !geometry.isError ? geometry.data : undefined
  const display = useMemo(() => line && operationsRouteGeometry(line.centerline, line.sections), [line])
  const pins = useMemo(() => {
    const positions = new Map<string, { id: string; label: string; position: MapPosition }>()
    if (!defects.isError) {
      for (const item of defects.data?.items ?? []) {
        if (item.projectId?.toLowerCase() === projectId.toLowerCase() && item.defectId && isMapPosition(item.coordinates)) {
          positions.set(item.defectId, { id: item.defectId, label: item.typeName || item.typeCode || item.defectId, position: item.coordinates })
        }
      }
    }
    return [...positions.values()].map((pin, index) => ({ ...pin, number: index + 1 }))
  }, [projectId, defects.data, defects.isError])
  const focusPoints = useMemo(() => [...(display?.selectedLine ?? line?.centerline ?? emptyLine),
    ...pins.map(pin => pin.position)], [display, line, pins])
  const selected = pins.find(pin => pin.id === selectedId)

  const retry = () => {
    if (routes.isError) void routes.refetch()
    if (geometry.isError) {
      void routes.refetch()
      void geometry.refetch()
    }
    if (defects.isError) void defects.refetch()
  }
  return <div className="pm-map-content" aria-busy={pending && !denied}>
    {error && <ErrorState title="Không tải được một phần dữ liệu bản đồ"
      message={operationError(denied ? [routes.error, geometry.error, defects.error].find(readDenied) : error)} onRetry={retry} />}
    {!denied && (pending ? <p className="pm-map-placeholder" role="status">Đang tải tuyến và vị trí lỗi…</p> : <>
      {(display || pins.length > 0) ? <div className="pm-map-canvas">
        <Suspense fallback={<p className="pm-map-placeholder" role="status">Đang tải bản đồ…</p>}>
          <OperationsMapCanvas data={display?.data ?? emptyGeometry}
            focusLine={focusPoints}
            pins={pins} selectedId={selected?.id ?? ''} onSelect={setSelectedId} />
        </Suspense>
      </div> : !error && <p className="pm-map-placeholder">Chưa có tim tuyến hoặc vị trí lỗi để hiển thị.</p>}
      {(display || pins.length > 0) && <p className="pm-map-caption">
        {[display && (routes.data?.nextCursor ? 'Tim tuyến đầu tiên' : 'Tim tuyến'),
          pins.length > 0 && (defects.data?.nextCursor ? 'Vị trí lỗi đã xác nhận trong trang đầu' : 'Vị trí lỗi đã xác nhận')]
          .filter(Boolean).join(' · ')}
      </p>}
      {selected && <p className="pm-map-caption" aria-live="polite">{selected.label} · <span className="font-mono">{selected.id}</span></p>}
    </>)}
  </div>
}
