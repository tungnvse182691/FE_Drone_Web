import { ChevronRight } from 'lucide-react'
import { lazy, Suspense, useCallback, useId, useMemo, useState, type ReactNode } from 'react'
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
import { isMapPosition, operationsRouteGeometry, type MapPosition } from '../alignment/operationsMapGeometry'
import { routeDensityQuery, routeMapQuery, type RouteMapRead } from '../alignment/operationsMapReads'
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
  [...new Set((route.sections ?? []).map(section => section.name || section.code).filter(Boolean))].join(' · ') || route.routeId

export type MapSelection = { routeId?: string; roadSectionId: string; defectId: string }

type Props = {
  projectId: string
  allDefects?: boolean
  initialStatus?: string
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

function ProjectOperationsMap({ projectId, session, onOpenAlignment, allDefects, initialStatus, selection, onSelectionChange }: Props & { session: Pm12Session }) {
  const titleId = useId()
  const [routeFilter, setRouteFilter] = useState<{ search?: string; locked?: boolean }>({})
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
  const availableRoutes = [...new Map(routes.filter(item => item.routeId && item.projectId === projectId)
    .map(item => [item.routeId, item])).values()]
  const unfiltered = !routeFilter.search && routeFilter.locked === undefined
  const activeRouteId = selectedRouteId ?? (allDefects && unfiltered ? '' : availableRoutes[0]?.routeId)
  const showProjectDefects = activeRouteId === '' || (routesRead.isSuccess && unfiltered && !availableRoutes.length)
  const route = availableRoutes.find(item => item.routeId === activeRouteId)
  const routeRead = useQuery(routeMapQuery(session, projectId, route?.routeId ?? '', route?.geometryVersion))
  const geometry = route && !routeRead.isError ? routeRead.data : undefined

  const routeList = <section className="rg-geo-panel grid gap-2" aria-label="Tuyến bảo hành">
    <div className="rg-geo-panel-head"><h3>Tuyến bảo hành</h3><span>{availableRoutes.length} tuyến đã tải</span></div>
    <MapToolButton aria-pressed={showProjectDefects} onClick={() => setSelectedRouteId('')}>Toàn dự án · điểm lỗi</MapToolButton>
    {!!availableRoutes.length && <ol className="rg-geo-points">
      {availableRoutes.map((item, index) => <li key={item.routeId}>
        <button type="button" className="rg-geo-point" aria-pressed={item.routeId === route?.routeId}
          onClick={() => setSelectedRouteId(item.routeId)}>
          <span className="rg-geo-point-number">{index + 1}</span>
          <span><strong>{routeLabel(item)}</strong>{item.locked && <small>Đang giữ tuyến</small>}</span>
          <ChevronRight aria-hidden="true" size={15} />
        </button>
      </li>)}
    </ol>}
    {routesRead.hasNextPage && !routesRead.isError && (
      <MapToolButton disabled={routesRead.isFetching} onClick={() => void routesRead.fetchNextPage()}>Tải thêm tuyến</MapToolButton>
    )}
  </section>


  return (
    <section className="rg-geo-workspace rg-holo-card min-w-0 rounded-xl p-4 space-y-4" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-lg font-bold font-display">Bản đồ tuyến và khiếm khuyết</h2>
        {onOpenAlignment && <MapToolButton onClick={onOpenAlignment}>Hình học và phân đoạn</MapToolButton>}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        const locked = values.get('locked')
        const nextFilter = { search: String(values.get('search') ?? '').trim(), locked: locked === '' ? undefined : locked === 'true' }
        if ((routeFilter.search ?? '') !== nextFilter.search || routeFilter.locked !== nextFilter.locked) {
          setSelectedRouteId(undefined)
          setRouteFilter(nextFilter)
        }
      }}>
        <label className="grid min-w-0 gap-1 text-xs">Tìm tuyến
          <input name="search" type="search" maxLength={255} placeholder="Tên đoạn, mã tuyến hoặc mã việc" className={inputClass} />
        </label>
        <label className="grid gap-1 text-xs">Khóa tuyến
          <select name="locked" className={inputClass}>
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
      {route?.locked && <p role="status" className="break-words text-sm">
        Tuyến đang bị giữ{route.heldByTaskCode ? ` · Việc ${route.heldByTaskCode}` : ''}
      </p>}
      {route && routeRead.isLoading && <p role="status" className="text-sm">Đang tải hình học tuyến…</p>}
      {route && routeRead.isError && <p role="alert" className="flex flex-wrap gap-2 text-sm">
        Không tải được hình học tuyến. {routeRead.error.message}
        <MapToolButton onClick={() => { void routesRead.refetch(); void routeRead.refetch() }}>Tải lại tuyến</MapToolButton>
      </p>}
      {geometry?.sourceCurrent === false && <p role="status" className="text-sm text-[var(--accent-ink)]">Nguồn hình học đã thay đổi. Bản đồ đang hiển thị phiên bản tuyến đã lưu.</p>}
      {(route || showProjectDefects) ? <OperationsDefects
        key={route?.routeId ?? ''}
        projectId={projectId}
        session={session}
        route={route}
        initialStatus={initialStatus}
        geometry={geometry}
        routeList={routeList}
        selection={selection}
        onSelectionChange={onSelectionChange}
      /> : routeList}
    </section>
  )
}

function OperationsDefects({ projectId, session, route, geometry, routeList, initialStatus, selection, onSelectionChange }: {
  initialStatus?: string
  projectId: string
  session: Pm12Session
  route?: OperationsRoute
  geometry?: RouteMapRead
  routeList: ReactNode
  selection?: MapSelection
  onSelectionChange?: (selection: MapSelection) => void
}) {
  const [localSectionId, setLocalSectionId] = useState('')
  const [filters, setFilters] = useState<{ search?: string; severity?: string; status?: string }>({ status: initialStatus })
  const [localDefectId, setLocalDefectId] = useState('')
  const [evidenceOpen, setEvidenceOpen] = useState('')
  const [widthIndex, setWidthIndex] = useState<number>()
  const [densityEnabled, setDensityEnabled] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const density = useQuery(routeDensityQuery(session, projectId,
    densityEnabled ? route?.routeId ?? '' : '', from, to))
  const sections = (route?.sections ?? []).filter(section => section.roadSectionId)
  const sectionId = selection?.roadSectionId ?? localSectionId
  const selectedId = selection?.defectId ?? localDefectId
  const section = sections.find(item => item.roadSectionId === sectionId)
  const read = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsDefects', {
    projectId, routeId: route?.routeId, roadSectionId: section?.roadSectionId, limit: 25, ...filters,
  }))
  const records = useMemo(() => {
    if (read.isError) return []
    const byId = new Map<string, OperationsDefect & { defectId: string }>()
    for (const item of read.data?.pages.flatMap(page => page.items ?? []) ?? []) {
      if (item.defectId && item.projectId === projectId) byId.set(item.defectId, { ...item, defectId: item.defectId })
    }
    return [...byId.values()]
  }, [read.data, read.isError, projectId])
  const pins = useMemo(() => records.map((item, index) => ({
    id: item.defectId, label: `${item.typeName || item.typeCode || 'Khiếm khuyết'}${item.defectCode ? ' · ' + item.defectCode : ''}`,
    number: index + 1, position: item.coordinates,
  })), [records])
  const selectDefect = useCallback((id: string) => {
    if (onSelectionChange) onSelectionChange({ routeId: route?.routeId ?? selection?.routeId, roadSectionId: sectionId, defectId: id })
    else setLocalDefectId(id)
    setWidthIndex(undefined)
    setEvidenceOpen(openId => openId === id ? openId : '')
  }, [onSelectionChange, route?.routeId, sectionId, selection?.routeId])
  const selected = records.find(item => item.defectId === selectedId)
  const fromM = section?.fromM, toM = section?.toM
  const widthRange = widthIndex === undefined ? undefined : geometry?.sections[widthIndex]
  const routeDisplay = useMemo(() => geometry
    ? operationsRouteGeometry(geometry.centerline, geometry.sections,
      widthRange ?? (fromM != null && toM != null ? { fromM, toM } : undefined))
    : undefined, [geometry, fromM, toM, widthRange])
  const widthRows = routeDisplay?.canDrawEdges ? geometry?.sections ?? [] : []
  const maxWidth = widthRows.reduce((max, section) => Math.max(max, section.widthM), 0)

  return (
    <>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        selectDefect('')
        setFilters({
          search: String(values.get('search') ?? '').trim(),
          severity: String(values.get('severity') || '') || undefined,
          status: String(values.get('status') || '') || undefined,
        })
      }}>
        {sections.length > 0 && <label className="grid min-w-0 gap-1 text-xs">Đoạn đường
          <select className={inputClass} value={section?.roadSectionId ?? ''} onChange={event => {
            const roadSectionId = event.target.value
            if (onSelectionChange) {
              onSelectionChange({ routeId: route?.routeId, roadSectionId, defectId: '' })
              setWidthIndex(undefined)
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
          <input name="search" type="search" maxLength={255} placeholder="Mã lỗi, loại lỗi, đoạn đường" className={inputClass} />
        </label>
        <label className="grid gap-1 text-xs">Mức độ
          <select name="severity" className={inputClass}>
            <option value="">Tất cả</option>
            {Object.entries(severityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">Trạng thái
          <select name="status" defaultValue={initialStatus ?? ''} className={inputClass}>
            <option value="">Tất cả</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <MapToolButton type="submit">Tìm lỗi</MapToolButton>
      </form>

      {geometry && !routeDisplay?.canDrawEdges && <p role="status" className="text-sm">
        Chưa có hồ sơ bề rộng liên tục để vẽ hai mép đường.
      </p>}
      <div className="rg-geo-layout">
        <section className="rg-geo-map-panel rg-geo-panel">
          <div className="rg-geo-panel-head">
            <h3>Vị trí theo tuyến</h3>
            {read.isSuccess && <span>{records.length} lỗi đã tải</span>}
          </div>
          <OperationsMapCanvas
            data={routeDisplay?.data ?? emptyGeometry}
            focusLine={routeDisplay?.selectedLine ?? geometry?.centerline ?? emptyLine}
            pins={pins}
            selectedId={selected?.defectId ?? ''}
            onSelect={selectDefect}
            crossSection={widthRange ? routeDisplay?.crossSection : undefined}
            density={route ? {
              points: density.isError ? emptyLine : density.data?.points ?? emptyLine,
              enabled: densityEnabled,
              onToggle: () => setDensityEnabled(value => !value),
            } : undefined}
          />
          {densityEnabled && route && <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs">Từ ngày
              <input className={inputClass} type="date" value={from} onChange={event => setFrom(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs">Đến trước ngày
              <input className={inputClass} type="date" value={to} onChange={event => setTo(event.target.value)} />
            </label>
            <div role="status" className="text-xs text-[var(--text-secondary)]">
              {from && to ? from >= to ? 'Ngày kết thúc phải sau ngày bắt đầu.'
                : density.isLoading ? 'Đang tải mật độ…'
                : density.data && !density.isError ? `${quantity.format(density.data.count)} lỗi xác nhận${density.data.count > 0 && !density.data.points.length ? ' · Chưa có điểm để hiển thị' : ''}` : ''
                : 'Chọn khoảng ngày (giờ Việt Nam).'}
            </div>
            {density.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
              Không tải được mật độ tuyến.
              <MapToolButton onClick={() => void density.refetch()}>Thử lại</MapToolButton>
            </div>}
          </div>}
          {widthRows.length > 0 && <div className="grid gap-2">
            <div className="rg-geo-panel-head">
              <h3>Bề rộng mặt đường</h3><span>Cùng tỷ lệ, chọn đoạn để xem gần</span>
            </div>
            <div className="rg-geo-widths">
              {widthRows.map((row, index) => <button key={row.fromM} type="button" aria-pressed={widthIndex === index}
                onClick={() => { selectDefect(''); setWidthIndex(index) }}>
                <span>Đoạn {index + 1}</span><strong>{quantity.format(row.widthM)} m</strong>
                <span className="rg-geo-width-scale" aria-hidden="true"><i style={{ width: `${row.widthM / maxWidth * 100}%` }} /></span>
                <small>{quantity.format(row.fromM)} – {quantity.format(row.toM)} m</small>
              </button>)}
            </div>
          </div>}
          <p className="text-xs text-[var(--text-secondary)]">Số ghim tương ứng với số thứ tự trong danh sách lỗi.</p>
        </section>
        <aside className="grid min-w-0 gap-4">
          <section className="rg-geo-panel grid min-w-0 gap-2" aria-label="Khiếm khuyết">
            <div className="rg-geo-panel-head"><h3>Khiếm khuyết</h3></div>
            {read.isLoading && <p role="status" className="text-sm">Đang tải khiếm khuyết…</p>}
            {read.isError && <p role="alert" className="text-sm">
              Không tải được danh sách khiếm khuyết.
              <MapToolButton onClick={() => void read.refetch()}>Thử lại</MapToolButton>
            </p>}
            {read.isSuccess && !records.length && <p role="status" className="text-sm">Không có khiếm khuyết phù hợp.</p>}
            {selected && <div key={selected.defectId} className="rounded-lg border border-[var(--border)] p-2 text-xs break-words" aria-live="polite">
              <p className="font-bold">{selected.typeName || selected.typeCode || 'Khiếm khuyết'}</p>
              {selected.defectCode && <p>{selected.defectCode}</p>}
              <p>{isMapPosition(selected.coordinates) ? selected.coordinates.join(', ') : 'Chưa có tọa độ hiển thị'}</p>
              {session[2] === RoleCode.PROJECT_MANAGER && <div className="mt-1 space-y-1">
                <MapToolButton aria-expanded={evidenceOpen === selected.defectId}
                  onClick={() => setEvidenceOpen(openId => openId === selected.defectId ? '' : selected.defectId)}>
                  {evidenceOpen === selected.defectId ? 'Ẩn minh chứng' : 'Xem minh chứng'}
                </MapToolButton>
                {evidenceOpen === selected.defectId && (
                  <Suspense fallback={<p role="status">Đang mở minh chứng…</p>}>
                    <DefectSourcesPanel projectId={projectId} defectId={selected.defectId} />
                  </Suspense>
                )}
              </div>}
            </div>}
            {!!records.length && <ol className="rg-geo-points">
              {records.map((item, index) => <li key={item.defectId}>
                <button type="button" className="rg-geo-point"
                  aria-pressed={item.defectId === selected?.defectId} onClick={() => selectDefect(item.defectId)}>
                  <span className="rg-geo-point-number">{index + 1}</span>
                  <span className="min-w-0">
                    <strong>{item.typeName || item.typeCode || 'Khiếm khuyết'}</strong>
                    {item.defectCode && <small className="font-mono">{item.defectCode}</small>}
                    <small>
                      {[severityLabels[item.severity ?? ''] ?? item.severity, statusLabels[item.status ?? ''] ?? item.status,
                        !isMapPosition(item.coordinates) ? 'Chưa có tọa độ' : undefined].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <ChevronRight aria-hidden="true" size={15} />
                </button>
              </li>)}
            </ol>}
            {read.hasNextPage && !read.isError && (
              <MapToolButton disabled={read.isFetching} onClick={() => void read.fetchNextPage()}>Tải thêm lỗi</MapToolButton>
            )}
          </section>
          {routeList}
        </aside>
      </div>
    </>
  )
}
