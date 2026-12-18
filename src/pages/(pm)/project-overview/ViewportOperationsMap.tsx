import { RouteWidthCards } from '../RouteMapLayout'
import { MapInspector, MapSearch } from './MapInspector'
import { useInfiniteQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { FeatureCollection, LineString } from 'geojson'
import type { Pm12Session } from '../../../api/pm12'
import { viewportPinsQuery, viewportRoutesQuery, type MapPinStatus, type ViewportRoute } from '../../../api/services/operationsViewportService'
import { MapToolButton } from '../../../components/ui/MapWorkspaceBar'
import type { ViewportBounds } from '../../../utils/operationsViewport'
import { operationsRouteGeometry, type MapPosition } from '../alignment/operationsMapGeometry'

const MapCanvas = lazy(() => import('./OperationsMapCanvas').then(module => ({ default: module.OperationsMapCanvas })))
const emptyLine: MapPosition[] = []

export function mapReadDenied(error: unknown) {
  return isAxiosError(error) && [401, 403, 404].includes(error.response?.status ?? 0)
}

type Props = {
  inspector?: boolean
  session: Pm12Session
  projectId?: string
  status?: MapPinStatus
  initialPoint?: MapPosition
  projectNames?: Record<string, string>
  fallback?: ReactNode
  onRetry?: () => void
  onRouteSelect?: (route?: ViewportRoute) => void
}

const routeKey = (route: ViewportRoute) => route.projectId + '/' + route.routeId

export function ViewportOperationsMap({ inspector, session, projectId, status, initialPoint, projectNames, onRouteSelect, onRetry, fallback }: Props) {
  const [viewport, setViewport] = useState<{ bounds?: ViewportBounds | null; revision: number }>({ revision: 0 })
  const { bounds, revision } = viewport
  const [mapUnavailable, setMapUnavailable] = useState(false)
  const showFallback = useCallback(() => setMapUnavailable(true), [])
  const [collapsed, setCollapsed] = useState(false)
  const [tab, setTab] = useState('routes')
  const [search, setSearch] = useState<Record<string, string>>({})
  const [selectedPin, setSelectedPin] = useState('')
  const [selectedRoute, setSelectedRoute] = useState('')
  const [width, setWidth] = useState<{
    version: string; index: number; section: ReturnType<typeof operationsRouteGeometry>['crossSection']
  }>()
  const [focus, setFocus] = useState<MapPosition[]>(emptyLine)
  const [initialFocus] = useState(() => initialPoint ? [initialPoint] : emptyLine)
  const routesRead = useInfiniteQuery(viewportRoutesQuery(session, { projectId, bounds, revision }))
  const pinsRead = useInfiniteQuery(viewportPinsQuery(session, { projectId, status, bounds, revision }))
  const denied = mapReadDenied(routesRead.error) || mapReadDenied(pinsRead.error)
  const routes = useMemo(() => denied || routesRead.isError ? [] : [...new Map(
    routesRead.data?.pages.flatMap(page => page.items.map(route => [routeKey(route), route] as const)),
  ).values()], [denied, routesRead.data, routesRead.isError])
  const pins = useMemo(() => denied || pinsRead.isError ? [] : [...new Map(
    pinsRead.data?.pages.flatMap(page => page.items.map(pin => [pin.projectId + '/' + pin.defectId, pin] as const)),
  ).entries()].map(([id, pin], index) => ({
    id, label: pin.defectCode || 'Khiếm khuyết', position: pin.coordinates, number: index + 1,
  })), [denied, pinsRead.data, pinsRead.isError])
  const data = useMemo<FeatureCollection<LineString>>(() => ({
    type: 'FeatureCollection',
    features: routes.flatMap(route => operationsRouteGeometry(route.centerline, route.sections ?? []).data.features
      .map(feature => ({
        ...feature, properties: { ...feature.properties, active: routeKey(route) === selectedRoute },
      }))),
  }), [routes, selectedRoute])
  const pin = pins.find(item => item.id === selectedPin)
  const selected = routes.find(route => routeKey(route) === selectedRoute)
  const selectedWidth = !denied && !routesRead.isError && (!routesRead.isSuccess || width?.version === selected?.geometryVersion)
    ? width : undefined
  const viewportChanged = useCallback((next: ViewportBounds | null | undefined) => {
    setViewport(previous => ({ bounds: next, revision: previous.revision + 1 }))
    if (inspector) return
    setSelectedPin('')
    setSelectedRoute('')
    onRouteSelect?.()
  }, [inspector, onRouteSelect])
  useEffect(() => { if (denied) onRouteSelect?.() }, [denied, onRouteSelect])
  const busy = !!bounds && !denied && (routesRead.isFetching || pinsRead.isFetching)

  const canvas = <>
    <Suspense fallback={<p role="status">Đang mở bản đồ…</p>}>
      <MapCanvas data={data} focusLine={focus} crossSection={selectedWidth?.section} legend={!inspector} initialFocus={initialFocus} pins={pins} selectedId={pin?.id ?? ''}
        onSelect={id => { setWidth(undefined); setSelectedPin(id); setCollapsed(false); setTab('points') }} onViewportChange={viewportChanged} onMapUnavailable={showFallback} />
    </Suspense>
  </>
  const notices = <>
    {mapUnavailable && !denied && fallback}
    {bounds === null && <p role="status">Phóng to vùng trong phạm vi 10° mỗi chiều để tải tuyến và lỗi.</p>}
    {busy && <p role="status">Đang tải dữ liệu trong vùng nhìn…</p>}
    {denied && <p role="alert">Không còn đọc được bản đồ trong phạm vi này.</p>}
    {(routesRead.isError || pinsRead.isError) && <div className="flex flex-wrap items-center gap-2">
      {!denied && <p role="alert">Không tải được {routesRead.isError && pinsRead.isError ? 'tuyến và điểm lỗi' :
        routesRead.isError ? 'tuyến' : 'điểm lỗi'} trong vùng nhìn.</p>}
      <MapToolButton onClick={() => { void routesRead.refetch(); void pinsRead.refetch(); onRetry?.() }}>Thử lại</MapToolButton>
    </div>}
    {routesRead.isSuccess && pinsRead.isSuccess && !routes.length && !pins.length && <p role="status">
      Không có tuyến hoặc lỗi có tọa độ trong vùng nhìn.
    </p>}
  </>
  if (inspector) {
    const projectName = (id: string) => projectNames?.[id.toLowerCase()] ?? ''
    const tools = (kind: string) => <form key={search[kind]} onSubmit={event => {
      event.preventDefault()
      setSearch({ ...search, [kind]: String(new FormData(event.currentTarget).get('search') ?? '').trim() })
    }}>
      <MapSearch label={kind === 'routes' ? 'Tìm tuyến đã tải' : 'Tìm điểm đã tải'} value={search[kind]} />
    </form>
    const list = (kind: string, items: { id: string; number: number; label: string; name: string; selected: boolean; choose: () => void }[]) => {
      const query = search[kind] ?? ''
      const matches = items.filter(item => (item.name + ' ' + item.label).toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')))
      const read = kind === 'routes' ? routesRead : pinsRead
      return <section className="map-results">
        {kind === 'routes' && tools(kind)}
        {read.isSuccess && !matches.length && <p role="status">{query.trim() ? 'Không tìm thấy kết quả phù hợp.' : kind === 'points' ? 'Chưa có điểm lỗi đã xác nhận trong vùng nhìn.' : 'Chưa có tuyến trong vùng nhìn.'}</p>}
        <ol className="rg-geo-points">{matches.map(item => <li key={item.id}>
          <button type="button" className="rg-geo-point" aria-pressed={item.selected} onClick={item.choose}>
            <span className="rg-geo-point-number">{item.number}</span>
            <span><strong>{item.label}</strong><small>{item.name}</small></span>
          </button>
        </li>)}</ol>
        {!denied && read.hasNextPage && !read.isError && <MapToolButton disabled={busy}
          onClick={() => void read.fetchNextPage()}>Tải thêm</MapToolButton>}
      </section>
    }
    const widths = selected && operationsRouteGeometry(selected.centerline, selected.sections ?? []).canDrawEdges &&
      <RouteWidthCards expanded widthRows={selected.sections} widthIndex={selectedWidth?.index} onChoose={index => {
        const { crossSection } = operationsRouteGeometry(selected.centerline, selected.sections, selected.sections[index])
        setSelectedPin('')
        setWidth({ index, section: crossSection, version: selected.geometryVersion })
      }} />
    return <MapInspector routeSelected={!!selected} widths={widths} tools={tools('points')} count={pins.length} active={tab} onChange={setTab} collapsed={collapsed} onCollapse={setCollapsed}
      routes={list('routes', routes.map((route, index) => ({
        id: routeKey(route), number: index + 1, name: projectName(route.projectId), selected: selected === route,
        label: `Tuyến ${index + 1}` + (route.sourceCurrent === false ? ' · Nguồn đã thay đổi' : ''),
        choose: () => {
          setWidth(undefined)
          setSelectedPin('')
          setSelectedRoute(selected === route ? '' : routeKey(route))
          setFocus(selected === route ? emptyLine : route.centerline)
        },
      })))}
      points={list('points', pins.map(item => ({
        id: item.id, number: item.number, name: projectName(item.id.split('/')[0]), label: item.label,
        selected: pin === item, choose: () => { setWidth(undefined); setSelectedPin(item.id); setFocus([item.position]) },
      })))}>
      {canvas}<div className="map-inspector-notices">{notices}</div>
    </MapInspector>
  }
  return <div className="min-w-0 space-y-2" aria-busy={busy}>
    {canvas}{notices}
    {routes.length > 0 && <label className="grid gap-1 text-sm">
      Tuyến trong vùng nhìn
      <select className="operations-filter" value={selected ? selectedRoute : ''} onChange={event => {
        const id = event.target.value
        setSelectedRoute(id)
        onRouteSelect?.(routes.find(route => routeKey(route) === id))
      }}>
        <option value="">Tất cả tuyến đã tải</option>
        {routes.map((route, index) => <option key={routeKey(route)} value={routeKey(route)}>
          {projectNames?.[route.projectId.toLowerCase()] ? projectNames[route.projectId.toLowerCase()] + ' · ' : ''}
          Tuyến {index + 1}{route.sourceCurrent === false ? ' · Nguồn hình học đã thay đổi' : ''}
        </option>)}
      </select>
    </label>}
    {routes.some(route => route.sourceCurrent === false) && <p role="status" className="text-sm">
      Một số tuyến đang hiển thị hình học đã lưu vì nguồn đã thay đổi.
    </p>}
    {!denied && routesRead.hasNextPage && !routesRead.isError && <MapToolButton disabled={busy}
      onClick={() => void routesRead.fetchNextPage()}>Tải thêm tuyến trong vùng</MapToolButton>}
    {pins.length > 0 && <details>
      <summary>Điểm lỗi trong vùng nhìn ({pins.length})</summary>
      <ol className="rg-geo-points">
        {pins.map(item => <li key={item.id}>
          <button className="rg-geo-point" type="button" aria-pressed={item.id === pin?.id} onClick={() => setSelectedPin(item.id)}>
            <span className="rg-geo-point-number">{item.number}</span>
            <span>{item.label}</span>
          </button>
        </li>)}
      </ol>
    </details>}
    {pin && <p aria-live="polite">{pin.label}</p>}
    {!denied && pinsRead.hasNextPage && !pinsRead.isError && <MapToolButton disabled={busy}
      onClick={() => void pinsRead.fetchNextPage()}>Tải thêm điểm lỗi trong vùng</MapToolButton>}
  </div>
}
