import { useDeferredValue, useLayoutEffect, useRef } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { pm12InfiniteQueryOptions, type DroneMissionOperationsItem, type Pm12Session } from '../../../api/pm12'
import { flightDeadlineRefreshInterval, flightDroneLabel, flightError, flightErrorCode, flightId, flightLateLabel, flightMissionLabel,
  flightTimeLabel, listFlightRoutes, type FlightMissionTiming } from '../../../api/services/pm12FlightService'
import type { HubProject } from '../../../types/domain'
import { Button } from '../../../components/arc/button/button'
import { ErrorState } from '../../../components/ui/StateBlocks'
import './flightWorkspace.css'

type FlightOperationsRow = DroneMissionOperationsItem & FlightMissionTiming

const stateLabels: Record<string, string> = { OFFERED: 'Đã giao', ACCEPTED: 'Đã nhận', DECLINED: 'Đã từ chối' }

export function FlightOperationsList({ session, projects }: { session: Pm12Session; projects: HubProject[] }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const requestedProject = params.get('flightProject') ?? ''
  const projectId = projects.some(project => project.id === requestedProject) ? requestedProject : ''
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, state: location.state })
  }
  return <section className="pm-flight">
    <div className="pm-flight-head">
      <div>
        <h1 className="pm-flight-title">Chuyến bay</h1>
        {projectId && <p className="pm-flight-meta">{projects.find(project => project.id === projectId)?.name}</p>}
      </div>
      {projectId && <Link className="rg-btn rg-btn-primary" state={{ surveyListSearch: params.toString() }}
        to={'/pm/surveys/create?' + new URLSearchParams({ mode: 'b6', projectId })}>
        <Plus size={16} aria-hidden="true" />Tạo chuyến bay</Link>}
    </div>
    {projectId ? <ProjectFlights key={projectId} projectId={projectId} session={session} params={params} change={change} />
      : <p className="rg-empty">{projects.length ? 'Chọn dự án trên thanh đầu trang để xem chuyến bay.' : 'Chưa có dự án được phép đọc.'}</p>}
  </section>
}

function ProjectFlights({ projectId, session, params, change }: {
  projectId: string; session: Pm12Session; params: URLSearchParams; change: (key: string, value: string) => void
}) {
  const location = useLocation()
  const restoredScroll = useRef(false)
  const scroll = (location.state as { surveyListY?: number } | null)?.surveyListY
  const search = (params.get('missionSearch') ?? '').slice(0, 80)
  const deferredSearch = useDeferredValue(search.trim())
  const requestedState = params.get('missionState') ?? ''
  const state = Object.prototype.hasOwnProperty.call(stateLabels, requestedState) ? requestedState : ''
  const requestedRoute = params.get('missionRoute')
  const routeId = flightId(requestedRoute) ? requestedRoute : ''
  const requestedOperator = params.get('missionOperator')
  const operatorId = flightId(requestedOperator) ? requestedOperator : ''
  const queryClient = useQueryClient()
  const routes = useQuery({
    queryKey: ['b6-routes', ...session, projectId], retry: false,
    queryFn: ({ signal }) => listFlightRoutes(projectId, signal),
  })
  const options = pm12InfiniteQueryOptions(session, 'searchProjectDroneMissions', {
    projectId, search: deferredSearch || undefined, state: state || undefined,
    routeId: routeId || undefined, operatorId: operatorId || undefined, limit: 25,
  })
  const missions = useInfiniteQuery({
    ...options,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) => {
      if (state.fetchStatus !== 'idle') return false
      const rows: FlightOperationsRow[] = state.data?.pages.flatMap(page => page.items ?? []) ?? []
      // A pagination fetch updates the cache timestamp without rereading earlier pages.
      const lastFullRead = state.fetchMeta?.fetchMore ? 0 : state.dataUpdatedAt
      return flightDeadlineRefreshInterval(rows.filter(row => row.projectId === projectId),
        Math.max(lastFullRead, state.errorUpdatedAt))
    },
  })
  useLayoutEffect(() => {
    if (missions.isSuccess && !restoredScroll.current && typeof scroll === 'number') {
      restoredScroll.current = true
      window.scrollTo(0, scroll)
    }
  }, [missions.isSuccess, scroll])
  const rows: FlightOperationsRow[] = missions.data?.pages.flatMap(page => page.items ?? []) ?? []
  const projectRows = rows.filter((row): row is FlightOperationsRow & { missionId: string } =>
    Boolean(row.missionId) && row.projectId === projectId)
  const unique = [...new Map(projectRows.map(row => [row.missionId, row])).values()]
  const priority = unique.filter(row => row.needsSupplement)
  const browseState = { surveyListSearch: params.toString(), surveyListY: window.scrollY }
  const detailHref = (id: string) => '/pm/drone-mission/' + id + '?' + new URLSearchParams({ mode: 'b6', projectId })
  const error = missions.error ?? routes.error
  const reset = () => void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })
  return <>
    <div className="pm-flight-filters">
      <label className="grid gap-1 text-sm">Mã chuyến, UUID hoặc người điều khiển
        <input className="rg-input" type="search" maxLength={80} value={search} onChange={event => change('missionSearch', event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">Tuyến
        <select className="rg-input" value={routeId} onChange={event => change('missionRoute', event.target.value)}>
          <option value="">Tất cả tuyến</option>
          {routes.data?.map(route => <option key={route.routeId} value={route.routeId}>{route.routeId}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Trạng thái
        <select className="rg-input" value={state} onChange={event => change('missionState', event.target.value)}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(stateLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
    {operatorId && <Button size="sm" variant="secondary" onClick={() => change('missionOperator', '')}>Xóa lọc theo người điều khiển</Button>}
    <Link state={browseState} to={'/pm/drone-mission?' + new URLSearchParams({ mode: 'b6', projectId })} className="rg-link inline-flex min-h-10 items-center">Hàng chờ ứng viên AI</Link>
    {error && <ErrorState title="Không đọc được dữ liệu chuyến bay" message={flightError(error)}
      onRetry={() => { if (routes.isError) void routes.refetch(); if (missions.isError) reset() }} />}
    {(missions.isPending || deferredSearch !== search.trim()) ? <p role="status">Đang đọc chuyến bay…</p> : <>
      {!missions.isError && unique.length > 0 ? <>
        <h2 id="pm-flight-list-title" className="pm-flight-list-title">{unique.length} chuyến bay đã tải</h2>
        <div className="pm-flight-list">
          <section className="rg-panel pm-flight-ledger" aria-labelledby="pm-flight-list-title">
            <div className="pm-flight-ledger-label">STT</div>
            <ol role="list">{unique.map((row, index) => <li key={row.missionId} className="pm-flight-card">
              <span className="pm-flight-meta pt-3">{index + 1}</span>
              <div className="min-w-0">
                <div className="pm-flight-card-head">
                  <Link state={browseState} className="rg-link pm-flight-card-title" to={detailHref(row.missionId)}>
                    {flightMissionLabel(row.missionCode)}<ChevronRight size={14} className="shrink-0" aria-hidden="true" />
                  </Link>
                  <div className="pm-flight-card-status">
                    {stateLabels[row.state ?? ''] ?? row.state ?? '—'}
                    {row.needsSupplement && <span className="block text-[var(--warning)]">Cần bổ sung</span>}
                  </div>
                </div>
                <dl className="pm-flight-meta flex flex-wrap gap-x-4 gap-y-2">
                  <div><dt>Tuyến</dt><dd>{row.routeId ?? '—'}</dd></div>
                  <div><dt>Người điều khiển</dt><dd>{row.operatorId
                    ? <button type="button" className="rg-link min-h-6 text-left" aria-pressed={row.operatorId === operatorId}
                      onClick={() => change('missionOperator', row.operatorId ?? '')}>{row.operatorName ?? row.operatorId}</button>
                    : '—'}</dd></div>
                  <div><dt>Thiết bị</dt><dd>{flightDroneLabel(row)}</dd></div>
                  <div><dt>Hạn nộp</dt><dd>{flightTimeLabel(row.dueAt)}
                    <span className={row.isLate === true ? 'block font-semibold text-[var(--warning)]' : 'block'}>{flightLateLabel(row)}</span>
                  </dd></div>
                  <div><dt>Giao</dt><dd>{flightTimeLabel(row.assignedAt)}</dd></div>
                  <div><dt>Nhận</dt><dd>{flightTimeLabel(row.acceptedAt)}</dd></div>
                  <div><dt>Nộp đủ lần đầu</dt><dd>{flightTimeLabel(row.firstSubmittedAt)}</dd></div>
                </dl>
              </div>
            </li>)}</ol>
          </section>
          {priority.length > 0 && <aside className="rg-panel pm-flight-priority" aria-labelledby="pm-flight-priority-title">
            <div className="pm-flight-head p-3">
              <h2 id="pm-flight-priority-title" className="pm-flight-list-title">Cần bổ sung</h2>
              <span className="pm-flight-meta">{priority.length} chuyến đã tải</span>
            </div>
            <ul role="list">{priority.map(row => <li key={row.missionId}>
              <Link state={browseState} className="rg-link pm-flight-head font-mono" to={detailHref(row.missionId)}>
                {flightMissionLabel(row.missionCode)}<ChevronRight size={14} aria-hidden="true" />
              </Link>
            </li>)}</ul>
          </aside>}
        </div>
      </> : !missions.isError && <p className="rg-empty">Không có chuyến bay phù hợp.</p>}
      {missions.hasNextPage && !missions.isError && <Button size="sm" variant="secondary" disabled={missions.isFetching}
        onClick={() => void missions.fetchNextPage()}>Tải thêm chuyến bay</Button>}
      {flightErrorCode(missions.error) === 'invalid_cursor' && <Button size="sm" onClick={reset}>Về trang đầu</Button>}
    </>}
  </>
}
