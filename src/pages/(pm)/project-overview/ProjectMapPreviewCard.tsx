import { ArrowUpRight, ChevronRight, MapPin } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CrewPreview } from '../../../components/ui/CrewPreview'
import { useShallow } from 'zustand/react/shallow'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { FeatureCollection, LineString } from 'geojson'
import {
  pm12InfiniteQueryOptions, selectPm12Session,
  type OperationsDefect, type OperationsRoute, type Pm12Session,
} from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { MapToolButton } from '../../../components/ui/MapWorkspaceBar'
import { isMapPosition, operationsRouteGeometry, publishedSectionRange, type MapPosition } from '../alignment/operationsMapGeometry'
import { routeMapQuery, type RouteMapRead } from '../alignment/operationsMapReads'
import { filteredDensityQuery, versionedDensityQuery, viewportPinsQuery, viewportRoutesQuery, type MapPinStatus } from '../../../api/services/operationsViewportService'
import { isInViewport, type ViewportBounds } from '../../../utils/operationsViewport'
import { mapReadDenied } from './ViewportOperationsMap'
import { OperationsMapCanvas } from './OperationsMapCanvas'

const DefectSourcesPanel = lazy(() =>
  import('../defect-verify/DefectSourcesPanel').then(module => ({ default: module.DefectSourcesPanel })))

const emptyGeometry: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
const emptyLine: MapPosition[] = []
const quantity = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const inputClass = 'min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1.5 text-sm'
const severityLabels: Record<string, string> = {
  CRITICAL: 'Nghiêm trọng', HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp', UNKNOWN: 'Chưa xác định',
}
const statusLabels: Record<string, string> = { VERIFIED: 'Đã xác minh', RESOLVED: 'Đã xử lý', CLOSED: 'Đã đóng' }
const routeLabel = (route: OperationsRoute) =>
  route.routeName || [...new Set((route.sections ?? []).map(section => section.name || section.code).filter(Boolean))].join(' · ') || 'Tuyến bảo hành'

export type MapSelection = { routeId?: string; roadSectionId: string; defectId: string }

type RouteFilter = { search?: string; locked?: boolean }
type DefectFilter = { search?: string; severity?: string; status?: string; typeCode?: string; sort?: 'codeAsc' | 'codeDesc' | 'severityAsc' | 'severityDesc' | 'fromMAsc' | 'fromMDesc' }
export type MapFilters = { routes: RouteFilter; defects: DefectFilter }

type Props = {
  projectId: string
  allDefects?: boolean
  layout?: 'map' | 'gallery' | 'preview'
  startAtProject?: boolean
  title?: string
  filters?: MapFilters
  onFiltersChange?: (filters: MapFilters, selection: MapSelection) => void
  onOpenAlignment?: () => void
  selection?: MapSelection
  onSelectionChange?: (selection: MapSelection) => void
}

export function ProjectMapPreviewCard(props: Props) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const allowed = session?.[2] === RoleCode.PROJECT_MANAGER || session?.[2] === RoleCode.SUPERVISOR
  if (!allowed || !session || !props.projectId) return null

  return <ProjectOperationsMap key={JSON.stringify([...session, props.projectId])} {...props} session={session} />
}

function ProjectOperationsMap({ projectId, session, onOpenAlignment, allDefects, layout = 'map', startAtProject, title, filters, onFiltersChange, selection, onSelectionChange }: Props & { session: Pm12Session }) {
  const titleId = useId()
  const [localRouteFilter, setLocalRouteFilter] = useState<RouteFilter>({})
  const routeFilter = filters?.routes ?? localRouteFilter
  const [localRouteId, setLocalRouteId] = useState<string | undefined>()
  const selectedRouteId = selection ? selection.routeId : localRouteId
  function setSelectedRouteId(routeId: string | undefined) {
    if (onSelectionChange) onSelectionChange({ routeId, roadSectionId: '', defectId: '' })
    else setLocalRouteId(routeId)
  }
  const routesRead = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsRoutes', {
    projectId, limit: 25, ...routeFilter,
  }))
  const routes = routesRead.isError ? [] : routesRead.data?.pages.flatMap(page => page.items ?? []) ?? []
  const availableRoutes = [...new Map(routes.filter(item => item.routeId && item.projectId?.toLowerCase() === projectId.toLowerCase())
    .map(item => [item.routeId, item])).values()]
  const unfiltered = !routeFilter.search && routeFilter.locked === undefined
  const activeRouteId = selectedRouteId ?? ((allDefects || startAtProject) && unfiltered ? '' : availableRoutes[0]?.routeId)
  const showProjectDefects = activeRouteId === '' || (routesRead.isSuccess && unfiltered && !availableRoutes.length)
  const route = availableRoutes.find(item => item.routeId === activeRouteId)
  const routeRead = useQuery(routeMapQuery(session, projectId, route?.routeId ?? '', route?.geometryVersion))
  const geometry = route && !routeRead.isError ? routeRead.data : undefined
  const denied = mapReadDenied(routesRead.error) || mapReadDenied(routeRead.error)

  const routeNames = new Map(availableRoutes.flatMap(item => item.routeId ? [[item.routeId, routeLabel(item)]] : []))
  const routeList = <section className="rg-geo-panel grid gap-2" aria-label="Tuyến bảo hành">
    <div className="rg-geo-panel-head"><h3>Tuyến bảo hành</h3><span>{availableRoutes.length} tuyến đã tải</span></div>
      <form className="rg-geo-filters" onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        const locked = values.get('locked')
        const nextFilter = { search: String(values.get('search') ?? '').trim(), locked: locked === '' ? undefined : locked === 'true' }
        if ((routeFilter.search ?? '') !== nextFilter.search || routeFilter.locked !== nextFilter.locked) {
          if (filters && onFiltersChange) {
            onFiltersChange({ ...filters, routes: nextFilter }, {
              routeId: undefined,
              roadSectionId: '',
              defectId: '',
            })
          } else {
            setSelectedRouteId(undefined)
            setLocalRouteFilter(nextFilter)
          }
        }
      }}>
        <label className="grid min-w-0 gap-1 text-xs">Tìm tuyến
          <input name="search" defaultValue={routeFilter.search} type="search" maxLength={255} placeholder="Tên đoạn, mã tuyến hoặc mã việc" className={inputClass} />
        </label>
        <label className="grid gap-1 text-xs">Khóa tuyến
          <select name="locked" defaultValue={routeFilter.locked?.toString() ?? ''} className={inputClass}>
            <option value="">Tất cả</option>
            <option value="true">Đang giữ tuyến</option>
            <option value="false">Không khóa</option>
          </select>
        </label>
        <MapToolButton type="submit">Tìm tuyến</MapToolButton>
      </form>
      {routesRead.isLoading && <p role="status" className="text-sm">Đang tải danh sách tuyến…</p>}
      {routesRead.isError && <p role="alert" className="flex flex-wrap gap-2 text-sm">
        Không tải được danh sách tuyến.
        <MapToolButton onClick={() => void routesRead.refetch()}>Thử lại</MapToolButton>
      </p>}
      {routesRead.isSuccess && !availableRoutes.length && <p role="status" className="text-sm">Không có tuyến phù hợp.</p>}
    <MapToolButton aria-pressed={showProjectDefects} onClick={() => setSelectedRouteId('')}>Toàn dự án · điểm lỗi</MapToolButton>
    {!!availableRoutes.length && <><div className="rg-geo-list-heading" aria-hidden="true">STT</div><ol className="rg-geo-points">
      {availableRoutes.map((item, index) => <li key={item.routeId}>
        <button type="button" className="rg-geo-point" aria-pressed={item.routeId === route?.routeId}
          onClick={() => setSelectedRouteId(item.routeId)}>
          <span className="rg-geo-point-number">{index + 1}</span>
          <span><strong>{routeLabel(item)}</strong>{item.locked && <small>Đang giữ tuyến</small>}</span>
          <ChevronRight aria-hidden="true" size={15} />
        </button>
      </li>)}
    </ol></>}
    {routesRead.hasNextPage && !routesRead.isError && (
      <MapToolButton disabled={routesRead.isFetching} onClick={() => void routesRead.fetchNextPage()}>Tải thêm tuyến</MapToolButton>
    )}
  </section>


  return (
    <section className="rg-geo-workspace rg-holo-card min-w-0 rounded-xl p-4 space-y-4" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-lg font-bold font-display">{title ?? 'Bản đồ tuyến và khiếm khuyết'}</h2>
        {onOpenAlignment && <MapToolButton onClick={onOpenAlignment}>Hình học và phân đoạn</MapToolButton>}
      </div>
      {!denied && route?.locked && <p role="status" className="break-words text-sm">
        Tuyến đang bị giữ{route.heldByTaskCode ? ` · Việc ${route.heldByTaskCode}` : ''}
      </p>}
      {route && routeRead.isLoading && <p role="status" className="text-sm">Đang tải hình học tuyến…</p>}
      {route && routeRead.isError && <p role="alert" className="flex flex-wrap gap-2 text-sm">
        Không tải được hình học tuyến. {routeRead.error.message}
        <MapToolButton onClick={() => { void routesRead.refetch(); void routeRead.refetch() }}>Tải lại tuyến</MapToolButton>
      </p>}
      {geometry?.sourceCurrent === false && <p role="status" className="text-sm text-[var(--accent-ink)]">Nguồn hình học đã thay đổi. Bản đồ đang hiển thị phiên bản tuyến đã lưu.</p>}
      {!denied && ((route || showProjectDefects) ? <OperationsDefects
        key={route?.routeId ?? ''}
        projectId={projectId}
        session={session}
        route={route}
        filter={filters?.defects}
        onFilterChange={filters && onFiltersChange ? (defects, nextSelection) => {
          onFiltersChange({ ...filters, defects }, nextSelection)
        } : undefined}
        geometry={geometry}
        showViewportRoutes={unfiltered}
        layout={layout}
        routeNames={routeNames}
        routeList={routeList}
        selection={selection}
        onSelectionChange={onSelectionChange}
      /> : routeList)}
    </section>
  )
}

function OperationsDefects({ projectId, session, route, geometry, showViewportRoutes, routeList, layout, routeNames, filter, onFilterChange, selection, onSelectionChange }: {
  filter?: DefectFilter
  onFilterChange?: (filter: DefectFilter, selection: MapSelection) => void
  projectId: string
  session: Pm12Session
  route?: OperationsRoute
  geometry?: RouteMapRead
  showViewportRoutes: boolean
  routeList: ReactNode
  layout: NonNullable<Props['layout']>
  routeNames: Map<string, string>
  selection?: MapSelection
  onSelectionChange?: (selection: MapSelection) => void
}) {
  const location = useLocation()
  const gallery = layout === 'gallery'
  const isPm = session[2] === RoleCode.PROJECT_MANAGER
  const [localSectionId, setLocalSectionId] = useState('')
  const [localFilter, setLocalFilter] = useState<DefectFilter>({})
  const filters = filter ?? localFilter
  const [localDefectId, setLocalDefectId] = useState('')
  const [evidenceOpen, setEvidenceOpen] = useState('')
  const [widthSelection, setWidthSelection] = useState<{ version: string; index: number }>()
  const widthIndex = widthSelection?.version === geometry?.geometryVersion ? widthSelection?.index : undefined
  const [densityEnabled, setDensityEnabled] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [viewport, setViewport] = useState<{ bounds?: ViewportBounds | null; revision: number }>({ revision: 0 })
  const { bounds, revision } = viewport
  const onViewportChange = useCallback((next: ViewportBounds | null | undefined) => {
    setViewport(previous => ({ bounds: next, revision: previous.revision + 1 }))
  }, [])
  const sections = (route?.sections ?? []).filter(section => section.roadSectionId)
  const sectionId = selection?.roadSectionId ?? localSectionId
  const selectedId = selection?.defectId ?? localDefectId
  const section = sections.find(item => item.roadSectionId === sectionId)
  const { sort = 'codeAsc', ...apiFilters } = filters
  const validDateRange = !!from && !!to && from < to
  const filtered = !!(apiFilters.search || apiFilters.severity || apiFilters.status || apiFilters.typeCode || section)
  const filteredMode = !!route && densityEnabled && filtered && validDateRange
  const density = useQuery(versionedDensityQuery(session, projectId,
    densityEnabled && !filtered ? route?.routeId ?? '' : '', geometry?.geometryVersion ?? '', from, to))
  const filteredDensity = useQuery(filteredDensityQuery(session, filteredMode, {
    ...apiFilters, projectId, routeId: route?.routeId ?? '', roadSectionId: section?.roadSectionId, from, to,
  }))
  const activeDensity = filtered ? filteredDensity : density
  const usePortfolioPins = !gallery && !route && !apiFilters.search && !apiFilters.severity && !apiFilters.typeCode &&
    (!apiFilters.status || Object.prototype.hasOwnProperty.call(statusLabels, apiFilters.status))
  const viewportPins = useInfiniteQuery(viewportPinsQuery(session, {
    projectId, bounds: usePortfolioPins ? bounds : undefined, revision,
    status: usePortfolioPins ? apiFilters.status as MapPinStatus | undefined : undefined,
  }))
  const viewportRoutes = useInfiniteQuery(viewportRoutesQuery(session, { projectId, bounds: !gallery && !route && showViewportRoutes ? bounds : undefined, revision }))
  const read = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsDefects', {
    projectId, routeId: route?.routeId, roadSectionId: section?.roadSectionId, limit: 25, sort, ...apiFilters,
  }))
  const records = useMemo(() => {
    if (filteredMode ? filteredDensity.isError : read.isError) return []
    const byId = new Map<string, OperationsDefect & { defectId: string }>()
    const rows = filteredMode ? filteredDensity.data?.records : read.data?.pages.flatMap(page => page.items ?? [])
    for (const item of rows ?? []) {
      if (item.defectId && item.projectId?.toLowerCase() === projectId.toLowerCase()) byId.set(item.defectId, { ...item, defectId: item.defectId })
    }
    const items = [...byId.values()]
    if (!filteredMode) return items
    return items.sort((a, b) => {
      const left = Date.parse(a.reportedAt ?? '') || 0
      const right = Date.parse(b.reportedAt ?? '') || 0
      return sort.endsWith('Desc') ? right - left : left - right
    })
  }, [read.data, read.isError, filteredMode, filteredDensity.data, filteredDensity.isError, projectId, sort])
  const denied = [read.error, densityEnabled ? activeDensity.error : undefined, viewportPins.error, viewportRoutes.error].some(mapReadDenied)
  const pins = useMemo(() => {
    if (denied || !bounds) return []
    if (usePortfolioPins) {
      if (viewportPins.isError) return []
      return [...new Map(viewportPins.data?.pages.flatMap(page =>
        page.items.map(item => [item.defectId.toLowerCase(), item] as const))).values()].map((item, index) => ({
        id: item.defectId, label: item.defectCode || 'Khiếm khuyết', number: index + 1,
        position: item.coordinates, code: item.defectCode,
      }))
    }
    return records.flatMap((item, index) => isInViewport(item.coordinates, bounds) ? [{
      id: item.defectId, label: item.typeName || item.typeCode || 'Khiếm khuyết',
      number: index + 1, position: item.coordinates, code: item.defectCode,
    }] : [])
  }, [bounds, denied, records, usePortfolioPins, viewportPins.data, viewportPins.isError])
  const visibleGeometry = useMemo<FeatureCollection<LineString>>(() => {
    if (denied || viewportRoutes.isError) return emptyGeometry
    const routes = [...new Map(viewportRoutes.data?.pages.flatMap(page =>
      page.items.map(item => [item.routeId.toLowerCase(), item] as const))).values()]
    return { type: 'FeatureCollection', features: routes.flatMap(item =>
      operationsRouteGeometry(item.centerline, item.sections ?? []).data.features) }
  }, [denied, viewportRoutes.data, viewportRoutes.isError])
  const selectDefect = useCallback((id: string) => {
    if (onSelectionChange) onSelectionChange({ routeId: route?.routeId ?? selection?.routeId, roadSectionId: sectionId, defectId: id })
    else setLocalDefectId(id)
    setWidthSelection(undefined)
    setEvidenceOpen(openId => openId === id ? openId : '')
  }, [onSelectionChange, route?.routeId, sectionId, selection?.routeId])
  const selectedPin = denied ? undefined : pins.find(pin => pin.id === selectedId)
  const selected: OperationsDefect | undefined = denied ? undefined : records.find(item => item.defectId === selectedId) ??
    (selectedPin && { defectId: selectedPin.id, defectCode: selectedPin.code, coordinates: selectedPin.position })
  const widthRange = widthIndex === undefined ? undefined : geometry?.sections[widthIndex]
  const routeDisplay = useMemo(() => geometry
    ? operationsRouteGeometry(geometry.centerline, geometry.sections,
      widthRange ?? (section?.roadSectionId
        ? publishedSectionRange(geometry.sections, section.roadSectionId, section.roadSectionVersionId)
        : undefined))
    : undefined, [geometry, section, widthRange])
  const widthRows = routeDisplay?.canDrawEdges ? geometry?.sections ?? [] : []
  const maxWidth = widthRows.reduce((max, section) => Math.max(max, section.widthM), 0)

  function applyFilters(nextFilter: DefectFilter) {
    if (onFilterChange) {
      onFilterChange(nextFilter, { routeId: route?.routeId ?? selection?.routeId, roadSectionId: sectionId, defectId: '' })
      setWidthSelection(undefined)
      setEvidenceOpen('')
    } else {
      selectDefect('')
      setLocalFilter(nextFilter)
    }
  }

  const selectedDetails = selected?.defectId && isPm ? defectDetailsLink(selected.defectId) : undefined
  function defectDetailsLink(id: string) {
    const backParams = new URLSearchParams(location.search)
    backParams.set('projectId', projectId)
    backParams.set('defectId', id)
    return {
      to: '/pm/defects/' + encodeURIComponent(id) + '/verify?' + new URLSearchParams({ projectId }),
      state: { from: location.pathname + '?' + backParams + '#office-defect-' + encodeURIComponent(id) },
    }
  }

  useEffect(() => {
    if (!location.hash.startsWith('#office-defect-') || !records.some(item =>
      location.hash === '#office-defect-' + encodeURIComponent(item.defectId))) return
    const anchor = document.getElementById(location.hash.slice(1))
    anchor?.focus()
  }, [location.hash, records])

  const defectList = !denied && records.length > 0 && <>
    {!gallery && <div className="rg-geo-list-heading" aria-hidden="true">STT</div>}
    <ol className={gallery ? 'rg-defect-gallery' : 'rg-geo-points'}>
      {records.map((item, index) => {
        const title = item.typeName || item.typeCode || 'Hư hỏng'
        const detail = isPm ? defectDetailsLink(item.defectId) : undefined
        const itemAnchor = 'office-defect-' + encodeURIComponent(item.defectId)
        const tags = [severityLabels[item.severity ?? ''] ?? item.severity, statusLabels[item.status ?? ''] ?? item.status]
          .filter(Boolean).join(' · ')
        const routeName = item.routeIds?.map(id => routeNames.get(id)).filter(Boolean).join(' · ')
        if (gallery) return <li className="rg-defect-card" key={item.defectId}>
          <span className="rg-geo-point-number">{index + 1}</span>
          <div className="rg-defect-cover"><CrewPreview projectId={projectId} evidence={item.previewEvidence} /></div>
          <div className="rg-defect-card-body">
            {item.defectCode && <div className="case-code">{item.defectCode}</div>}
            <h3>{title}</h3>
            {routeName && <p>{routeName}</p>}
            <p>{tags}</p>
          </div>
          <div className="rg-defect-card-actions">
            {detail && <Link id={itemAnchor} className="rg-btn" {...detail}>Chi tiết <ArrowUpRight size={15} aria-hidden="true" /></Link>}
            {isMapPosition(item.coordinates) && <Link className="rg-btn"
              to={(isPm ? '/pm' : '/sup') + '/map?' + new URLSearchParams({ projectId, defectId: item.defectId })}>
              <MapPin size={15} aria-hidden="true" /> Vị trí
            </Link>}
          </div>
        </li>
        return <li className="rg-geo-defect-row" key={item.defectId}>
          <button type="button" className="rg-geo-point" aria-pressed={item.defectId === selected?.defectId}
            onClick={() => selectDefect(item.defectId)}>
            <span className="rg-geo-point-number">{index + 1}</span>
            <span className="min-w-0">
              <strong>{title}</strong>
              {item.defectCode && <small className="case-code">{item.defectCode}</small>}
              <small>{tags}{!isMapPosition(item.coordinates) && (tags ? ' · Thiếu GPS' : 'Thiếu GPS')}</small>
            </span>
          </button>
          {detail && <Link id={itemAnchor} className="rg-btn" aria-label={`Chi tiết ${item.defectCode || title}`} {...detail}>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>}
        </li>
      })}
    </ol>
  </>
  const readMore = !denied && !filteredMode && read.hasNextPage && !read.isError && (
    <MapToolButton disabled={read.isFetching} onClick={() => void read.fetchNextPage()}>Tải thêm lỗi</MapToolButton>
  )
  if (gallery) return <div className="grid min-w-0 gap-3">
    <form key={JSON.stringify(filters)} className="rg-geo-filters rg-defect-filters" onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      applyFilters({ ...filters, search: String(values.get('search') ?? '').trim(),
        severity: String(values.get('severity') ?? '') || undefined })
    }}>
      <label className="grid min-w-0 gap-1 text-sm">Tìm hồ sơ lỗi
        <input name="search" className={inputClass} type="search" maxLength={255} defaultValue={filters.search}
          placeholder="Mã lỗi, loại lỗi hoặc đoạn đường" />
      </label>
      <label className="grid gap-1 text-sm">Mức độ
        <select name="severity" defaultValue={filters.severity ?? ''} className={inputClass}>
          <option value="">Tất cả</option>
          {Object.entries(severityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <MapToolButton type="submit">Tìm lỗi</MapToolButton>
      {(filters.search || filters.severity || filters.typeCode || filters.status) &&
        <MapToolButton onClick={() => applyFilters({})}>Xóa lọc</MapToolButton>}
      {read.isSuccess && <output aria-live="polite">{records.length} lỗi đã tải</output>}
    </form>
    {read.isPending && <p role="status">Đang tải hồ sơ lỗi…</p>}
    {read.isError && <p role="alert">Không tải được kho lỗi. <MapToolButton onClick={() => void read.refetch()}>Thử lại</MapToolButton></p>}
    {read.isSuccess && !records.length && <p role="status">Không tìm thấy lỗi phù hợp.</p>}
    {defectList}
    {readMore}
  </div>

  return (
    <>
      {!denied && geometry && !routeDisplay?.canDrawEdges && <p role="status" className="text-sm">
        Chưa có hồ sơ bề rộng liên tục để vẽ hai mép đường.
      </p>}
      <div className="rg-geo-layout">
        <section className="rg-geo-map-panel rg-geo-panel">
          <div className="rg-geo-panel-head">
            <h3>Vị trí theo tuyến</h3>
            {!denied && (filteredMode ? filteredDensity.isSuccess : read.isSuccess) && <span>{records.length} lỗi đã tải</span>}
          </div>
          <OperationsMapCanvas
            data={denied ? emptyGeometry : routeDisplay?.data ?? visibleGeometry}
            focusLine={denied ? emptyLine : routeDisplay?.selectedLine ?? geometry?.centerline ?? emptyLine}
            pins={pins}
            selectedId={selected?.defectId ?? ''}
            onSelect={selectDefect}
            onViewportChange={onViewportChange}
            revealPoint={isMapPosition(selected?.coordinates) ? selected.coordinates : undefined}
            crossSection={!denied && widthRange ? routeDisplay?.crossSection : undefined}
            density={route ? {
              points: denied || activeDensity.isError ? [] : activeDensity.data?.points ?? [],
              enabled: densityEnabled,
              onToggle: () => setDensityEnabled(value => !value),
            } : undefined}
          />
          {!denied && bounds === null && <p role="status" className="text-sm">Phóng to vùng trong phạm vi 10° mỗi chiều để tải dữ liệu vùng nhìn.</p>}
          {(viewportPins.isFetching || viewportRoutes.isFetching) && <p role="status" className="text-sm">Đang tải vùng nhìn…</p>}
          {(viewportPins.isError || viewportRoutes.isError) && <p role="alert" className="text-sm">
            Không tải được dữ liệu vùng nhìn.
            <MapToolButton onClick={() => {
              if (viewportPins.isError) void viewportPins.refetch()
              if (viewportRoutes.isError) void viewportRoutes.refetch()
            }}>Thử lại</MapToolButton>
          </p>}
          {!denied && viewportRoutes.data?.pages.some(page => page.items.some(item => item.sourceCurrent === false)) &&
            <p role="status" className="text-sm">Một số tuyến đang hiển thị hình học đã lưu vì nguồn đã thay đổi.</p>}
          {!denied && viewportRoutes.hasNextPage && !viewportRoutes.isError && <MapToolButton
            disabled={viewportRoutes.isFetching} onClick={() => void viewportRoutes.fetchNextPage()}>Tải thêm tuyến trong vùng</MapToolButton>}
          {!denied && viewportPins.hasNextPage && !viewportPins.isError && <MapToolButton
            disabled={viewportPins.isFetching} onClick={() => void viewportPins.fetchNextPage()}>Tải thêm điểm trong vùng</MapToolButton>}
          {!denied && usePortfolioPins && viewportPins.isSuccess && pins.length === 0 &&
            <p role="status" className="text-sm">Không có điểm lỗi trong vùng nhìn.</p>}
          {usePortfolioPins && pins.length > 0 && <details>
            <summary>Điểm lỗi trong vùng nhìn ({pins.length})</summary>
            <ol className="rg-geo-points">{pins.map(pin => <li key={pin.id}>
              <button type="button" className="rg-geo-point" aria-pressed={selectedId === pin.id} onClick={() => selectDefect(pin.id)}>
                <span className="rg-geo-point-number">{pin.number}</span><span>{pin.label}</span>
              </button>
            </li>)}</ol>
          </details>}
          {densityEnabled && route && <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs">Từ ngày
              <input className={inputClass} type="date" value={from} onChange={event => setFrom(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs">Đến trước ngày
              <input className={inputClass} type="date" value={to} onChange={event => setTo(event.target.value)} />
            </label>
            <div role="status" className="text-xs text-[var(--text-secondary)]">
              {from && to ? from >= to ? 'Ngày kết thúc phải sau ngày bắt đầu.'
                : activeDensity.isLoading ? 'Đang tải mật độ…'
                : activeDensity.data && !activeDensity.isError && !denied
                  ? `${quantity.format(activeDensity.data.count)} lỗi ${filtered ? 'theo ngày báo cáo' : 'theo ngày xác nhận'}${activeDensity.data.count > 0 && !activeDensity.data.points.length ? ' · Chưa có điểm để hiển thị' : ''}`
                  : !filtered && !geometry ? 'Cần hình học đúng phiên bản để hiển thị mật độ.' : ''
                : 'Chọn khoảng ngày (giờ Việt Nam).'}
            </div>
            {activeDensity.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
              {activeDensity.error?.message || 'Không tải được mật độ tuyến.'}
              <MapToolButton onClick={() => void activeDensity.refetch()}>Thử lại</MapToolButton>
            </div>}
          </div>}
          {!denied && widthRows.length > 0 && <div className="grid gap-2">
            <div className="rg-geo-panel-head">
              <h3>Bề rộng mặt đường</h3><span>Cùng tỷ lệ, chọn đoạn để xem gần</span>
            </div>
            <div className="rg-geo-widths">
              {widthRows.map((row, index) => <button key={row.fromM} type="button" aria-pressed={widthIndex === index}
                onClick={() => { selectDefect(''); if (geometry) setWidthSelection({ version: geometry.geometryVersion, index }) }}>
                <span>Đoạn {index + 1}</span><strong>{quantity.format(row.widthM)} m</strong>
                <span className="rg-geo-width-scale" aria-hidden="true"><i style={{ width: `${row.widthM / maxWidth * 100}%` }} /></span>
                <small>{quantity.format(row.fromM)} – {quantity.format(row.toM)} m</small>
              </button>)}
            </div>
          </div>}
          {!denied && !usePortfolioPins && <p className="text-xs text-[var(--text-secondary)]">Số ghim tương ứng với số thứ tự trong danh sách lỗi.</p>}
        </section>
        <aside className="grid min-w-0 gap-4">
          <section className="rg-geo-panel grid min-w-0 gap-2" aria-label="Danh sách lỗi">
            <div className="rg-geo-panel-head"><h3>Điểm đã xác nhận</h3></div>
            <form className="rg-geo-filters" onSubmit={event => {
              event.preventDefault()
              const values = new FormData(event.currentTarget)
              const nextFilter = {
                search: String(values.get('search') ?? '').trim(),
                typeCode: String(values.get('typeCode') ?? '').trim() || undefined,
                severity: String(values.get('severity') || '') || undefined,
                status: String(values.get('status') || '') || undefined,
                sort: String(values.get('sort') || 'codeAsc') as DefectFilter['sort'],
              }
              applyFilters(nextFilter)
            }}>
              {sections.length > 0 && <label className="grid min-w-0 gap-1 text-xs">Đoạn đường
                <select className={inputClass} value={section?.roadSectionId ?? ''} onChange={event => {
                  const roadSectionId = event.target.value
                  if (onSelectionChange) {
                    onSelectionChange({ routeId: route?.routeId, roadSectionId, defectId: '' })
                    setWidthSelection(undefined)
                    setEvidenceOpen('')
                  } else {
                    setLocalSectionId(roadSectionId)
                    selectDefect('')
                  }
                }}>
                  <option value="">Tất cả đoạn</option>
                  {sections.map(item => <option key={item.roadSectionId} value={item.roadSectionId}>
                    {item.code || item.name || item.roadSectionId}{item.fromM != null && item.toM != null ? ` · ${item.fromM}–${item.toM} m` : ''}
                  </option>)}
                </select>
              </label>}
              <label className="grid min-w-0 gap-1 text-xs">Tìm khiếm khuyết
                <input name="search" defaultValue={filters.search} type="search" maxLength={255} placeholder="Mã lỗi, loại lỗi, đoạn đường" className={inputClass} />
              </label>
              <details className="rg-geo-filter-more">
                <summary>Bộ lọc nâng cao</summary>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs">Mã loại lỗi
                    <input name="typeCode" defaultValue={filters.typeCode} maxLength={255} className={inputClass} />
                  </label>
                  <label className="grid gap-1 text-xs">Mức độ
                    <select name="severity" defaultValue={filters.severity ?? ''} className={inputClass}>
                      <option value="">Tất cả</option>
                      {Object.entries(severityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs">Trạng thái
                    <select name="status" defaultValue={filters.status ?? ''} className={inputClass}>
                      <option value="">Tất cả</option>
                      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                </div>
              </details>
              <label className="grid gap-1 text-xs">Sắp xếp
                <select name="sort" defaultValue={filters.sort ?? 'codeAsc'} className={inputClass}>
                  <option value="codeAsc">Mã tăng dần</option>
                  <option value="codeDesc">Mã giảm dần</option>
                  <option value="severityAsc">Mức độ tăng dần</option>
                  <option value="severityDesc">Mức độ giảm dần</option>
                  <option value="fromMAsc">Lý trình tăng dần</option>
                  <option value="fromMDesc">Lý trình giảm dần</option>
                </select>
              </label>
              <MapToolButton type="submit">Tìm lỗi</MapToolButton>
            </form>
            {(filteredMode ? filteredDensity.isLoading : read.isLoading) && <p role="status" className="text-sm">Đang tải khiếm khuyết…</p>}
            {!filteredMode && read.isError && <p role="alert" className="text-sm">
              Không tải được danh sách khiếm khuyết.
              <MapToolButton onClick={() => void read.refetch()}>Thử lại</MapToolButton>
            </p>}
            {(filteredMode ? filteredDensity.isSuccess : read.isSuccess) && !records.length && <p role="status" className="text-sm">Không có khiếm khuyết phù hợp.</p>}
            {selected && <div key={selected.defectId} className="rounded-lg border border-[var(--border)] p-2 text-xs break-words" aria-live="polite">
              <p className="font-bold">{selected.typeName || selected.typeCode || 'Khiếm khuyết'}</p>
              {selected.defectCode && <p>{selected.defectCode}</p>}
              <p>{isMapPosition(selected.coordinates) ? selected.coordinates.join(', ') : 'Chưa có tọa độ hiển thị'}</p>
              {selectedDetails && <Link className="rg-btn" {...selectedDetails}>Chi tiết</Link>}
              {isPm && <div className="mt-1 space-y-1">
                <MapToolButton aria-expanded={evidenceOpen === selected.defectId}
                  onClick={() => setEvidenceOpen(openId => openId === selectedId ? '' : selectedId)}>
                  {evidenceOpen === selected.defectId ? 'Ẩn minh chứng' : 'Xem minh chứng'}
                </MapToolButton>
                {evidenceOpen === selected.defectId && (
                  <Suspense fallback={<p role="status">Đang mở minh chứng…</p>}>
                    <DefectSourcesPanel projectId={projectId} defectId={selectedId} />
                  </Suspense>
                )}
              </div>}
            </div>}
            {defectList}
            {readMore}
          </section>
          {routeList}
        </aside>
      </div>
    </>
  )
}
