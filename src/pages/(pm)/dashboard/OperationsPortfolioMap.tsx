import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState } from 'react'
import type { FeatureCollection, LineString } from 'geojson'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { OperationsProjectTotals, Pm12Session } from '../../../api/pm12'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { isMapPosition, operationsRouteGeometry } from '../alignment/operationsMapGeometry'
import { routeMapQuery } from '../alignment/operationsMapReads'
import { officePath, routeWarranties, type OfficeRole } from './operationsDashboardModel'
import { operationError, readDenied } from './useOperationsDashboardState'

const MapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas')
  .then(module => ({ default: module.OperationsMapCanvas })))
const emptyGeometry: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
const warrantyStatuses: Record<string, string> = { ACTIVE: 'Đang bảo hành', EXPIRED: 'Hết hạn', PENDING: 'Chưa hiệu lực' }

function warrantyLabel(scope: string, section?: number) {
  return scope === 'PROJECT' ? 'Toàn dự án' : scope === 'ROAD_SECTION'
    ? section ? 'Đoạn ' + section : 'Đoạn đường' : 'Bảo hành'
}

export default function OperationsPortfolioMap({ role, projects, session, onRefresh }: {
  role: OfficeRole
  projects: OperationsProjectTotals[]
  session: Pm12Session
  onRefresh: () => void
}) {
  const [selection, setSelection] = useState('')
  const routes = useMemo(() => projects.flatMap(project => (project.mapRoutes ?? []).flatMap((route, index) => {
    if (!project.projectId || !route?.routeId) return []
    return [{
      id: JSON.stringify([project.projectId, route.routeId]), projectId: project.projectId, route,
      label: (project.name || project.projectCode || 'Dự án') + ' · Tuyến ' + (index + 1),
    }]
  })), [projects])
  const selected = routes.find(row => row.id === selection)
  const geometry = useQuery(routeMapQuery(session, selected?.projectId ?? '', selected?.route.routeId ?? '',
    selected?.route.geometryVersion))
  const denied = readDenied(geometry.error)
  const line = geometry.isError ? undefined : geometry.data
  const display = useMemo(() => line && operationsRouteGeometry(line.centerline, line.sections), [line])
  const pins = useMemo(() => routes.flatMap((row, index) => isMapPosition(row.route.start) &&
    !(denied && row.projectId === selected?.projectId) ? [{
      id: row.id, label: row.label, position: row.route.start, number: index + 1,
    }] : []), [routes, denied, selected?.projectId])
  const positions = useMemo(() => pins.map(pin => pin.position), [pins])
  return <section className="operations-panel pm-dashboard-map" aria-label="Bản đồ và bảo hành">
    <header className="operations-panel-head">
      <h2>Bản đồ và bảo hành</h2>
      {selected && !denied && <Link className="rg-link" to={officePath(role, 'map', new URLSearchParams({ projectId: selected.projectId }))}>
        Bản đồ dự án <ArrowUpRight size={15} aria-hidden="true" />
      </Link>}
    </header>
    {routes.length > 0 && <label className="operations-message operations-counter-project">Tuyến trên bản đồ
      <select className="operations-filter" value={selected?.id ?? ''} onChange={event => setSelection(event.target.value)}>
        <option value="">Tất cả tuyến trong phạm vi</option>
        {routes.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
      </select>
    </label>}
    {selected && geometry.isFetching && <p className="operations-message" role="status">Đang tải hình học tuyến…</p>}
    {selected && geometry.isError && <ErrorState className="operations-message" title="Không tải được hình học tuyến"
      message={operationError(geometry.error)} onRetry={() => { onRefresh(); void geometry.refetch() }} />}
    {(pins.length > 0 || display) ? <>
      <div className="pm-map-canvas operations-portfolio-canvas">
        <Suspense fallback={<p className="operations-message" role="status">Đang mở bản đồ…</p>}>
          <MapCanvas data={display?.data ?? emptyGeometry} focusLine={display?.selectedLine ?? line?.centerline ?? positions}
            pins={pins} selectedId={denied ? '' : selection} onSelect={setSelection} legend={false} />
        </Suspense>
      </div>
      <p className="operations-message">Ghim đánh dấu điểm đầu tuyến. Chọn tuyến để xem tim tuyến và bảo hành.</p>
    </> : <p className="operations-message">Chưa có tọa độ tuyến để hiển thị.</p>}
    {projects.filter(project => denied ? project.projectId !== selected?.projectId
      : !selected || project.projectId === selected.projectId).map(project => {
      const warranties = routeWarranties(project, selected ? selected.route.roadSectionIds ?? [] : undefined)
      return <details className="operations-warranties" key={project.projectId} open={selected ? true : undefined}>
        <summary>{project.name || project.projectCode || 'Dự án'} · Bảo hành</summary>
        {warranties.length ? <ul>{warranties.map(({ warranty, section }) => (
          <li key={warranty.warrantyId}>
            <strong>{warrantyLabel(warranty.scope, section)}</strong>
            {warranty.roadSectionId && !section && <small className="font-mono break-all">{warranty.roadSectionId}</small>}
            {warranty.warrantyEndDate && <time dateTime={warranty.warrantyEndDate}>Hết hạn {warranty.warrantyEndDate.split('-').reverse().join('/')}</time>}
            {warranty.status && <small>{warrantyStatuses[warranty.status] ?? warranty.status}</small>}
          </li>
        ))}</ul> : <p>Chưa có thông tin bảo hành trong phạm vi này.</p>}
      </details>
    })}
  </section>
}
