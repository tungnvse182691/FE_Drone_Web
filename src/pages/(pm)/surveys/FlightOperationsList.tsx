import { flightRouteLabel, flightText } from './flightLabels'
import { useDeferredValue, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, List, Plus, Plane, SlidersHorizontal } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { pm12InfiniteQueryOptions, type DroneMissionAiState, type DroneMissionOperationsItem, type Pm12Input, type Pm12Session } from '../../../api/pm12'
import { flightAiLabel, flightDeadlineRefreshInterval, flightDroneLabel, flightError, flightErrorCode, flightId, flightLateLabel, flightMissionLabel,
  flightTimeLabel, listFlightRoutes, type FlightMissionTiming } from '../../../api/services/pm12FlightService'
import type { HubProject } from '../../../types/domain'
import { Button } from '../../../components/arc/button/button'
import { ErrorState } from '../../../components/ui/StateBlocks'
import './flightWorkspace.css'
import './missionOffice.css'

type FlightOperationsRow = DroneMissionOperationsItem & FlightMissionTiming

const stateLabels: Record<string, string> = { OFFERED: 'Đã giao', ACCEPTED: 'Đã nhận', DECLINED: 'Đã từ chối' }

const aiStates: DroneMissionAiState[] = [
  'NOT_CONNECTED', 'WAITING_FOR_CLIPS', 'PROCESSING', 'RETRYING', 'FAILED', 'COMPLETED',
]
const sortLabels = {
  codeAsc: 'Mã chuyến tăng dần', codeDesc: 'Mã chuyến giảm dần',
  dueAtAsc: 'Hạn nộp sớm nhất', dueAtDesc: 'Hạn nộp muộn nhất',
} satisfies Record<NonNullable<Pm12Input<'searchProjectDroneMissions'>['sort']>, string>
type MissionFilters = { missionRoute: string; missionState: string; missionSupplement: string }

function FlightFilters({ filters, routes, apply }: {
  filters: MissionFilters; routes: { routeId: string }[]; apply: (filters: MissionFilters) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(filters)
  const filterCount = Object.values(filters).filter(Boolean).length
  const change = (key: keyof MissionFilters, value: string) => setDraft(current => ({ ...current, [key]: value }))
  return <Dialog open={open} onOpenChange={next => { if (next) setDraft(filters); setOpen(next) }}>
    <DialogTrigger asChild>
      <button type="button" className="btn"><SlidersHorizontal size={16} aria-hidden />Bộ lọc{filterCount ? ' (' + filterCount + ')' : ''}</button>
    </DialogTrigger>
    <DialogContent className="ux-filter mission-modal" title="Lọc chuyến bay">
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); apply(draft); setOpen(false) }}>
        <label className="pm-flight-field">Tuyến
          <select className="ux-input" value={draft.missionRoute} onChange={event => change('missionRoute', event.target.value)}>
            <option value="">Tất cả tuyến</option>
            {draft.missionRoute && !routes.some(route => route.routeId === draft.missionRoute) &&
              <option value={draft.missionRoute}>Tuyến đang lọc</option>}
            {routes.map((route, index) => <option key={route.routeId} value={route.routeId}>{flightRouteLabel(route, index)}</option>)}
          </select>
        </label>
        <label className="pm-flight-field">Trạng thái chuyến
          <select className="ux-input" value={draft.missionState} onChange={event => change('missionState', event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(stateLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="pm-flight-field">Bổ sung
          <select className="ux-input" value={draft.missionSupplement} onChange={event => change('missionSupplement', event.target.value)}>
            <option value="">Tất cả chuyến</option>
            <option value="true">Cần bổ sung</option>
            <option value="false">Không cần bổ sung</option>
          </select>
        </label>
        <div className="mission-actions">
          <button className="btn" type="button" onClick={() =>
            setDraft({ missionRoute: '', missionState: '', missionSupplement: '' })}>Xóa bộ lọc</button>
          <button className="btn btn-primary" type="submit">Áp dụng</button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

export function FlightOperationsList({ session, projects }: { session: Pm12Session; projects: HubProject[] }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const queryClient = useQueryClient()
  const requestedProject = params.get('flightProject') ?? params.get('projectId') ?? ''
  const projectId = projects.some(project => project.id === requestedProject) ? requestedProject : ''
  useFlightListReturn(!projectId)
  const changeFilters = (values: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    if (next.toString() === params.toString()) return
    queryClient.removeQueries({ queryKey: ['pm12', ...session, 'searchProjectDroneMissions'], type: 'inactive' })
    setParams(next, { replace: true, state: location.state })
  }
  return <section className="pm-flight flight-work mission-directory">
    <div className="pm-flight-head">
      <div>
        <h1 className="pm-flight-title">Chuyến bay</h1>
        {projectId && <p className="pm-flight-meta">{projects.find(project => project.id === projectId)?.name}</p>}
      </div>
      {projectId
        ? <FlightListLink className="btn btn-primary" id="pm-flight-create"
          to={createFlightHref(projectId)} search={params.toString()}>
          <Plus size={16} aria-hidden="true" />Tạo chuyến bay
        </FlightListLink>
        : projects.length > 0 && <FlightProjectPicker projects={projects} search={params.toString()} />}
    </div>
    {projectId ? <ProjectFlights key={projectId} projectId={projectId} session={session} params={params} changeFilters={changeFilters} />
      : <p className="panel mission-empty">{projects.length ? 'Chọn dự án trên thanh đầu trang để xem chuyến bay.' : 'Chưa có dự án được phép đọc.'}</p>}
  </section>
}

function createFlightHref(projectId: string) {
  return '/pm/surveys/create?' + new URLSearchParams({ mode: 'b6', projectId })
}

function flightListState(search: string, id: string) {
  return { surveyListSearch: search, surveyListY: window.scrollY, surveyListFocus: id }
}

function useFlightListReturn(ready: boolean) {
  const { state } = useLocation()
  const restored = useRef(false)
  useLayoutEffect(() => {
    const saved = state as { surveyListY?: number; surveyListFocus?: string } | null
    if (!ready || restored.current || typeof saved?.surveyListY !== 'number') return
    restored.current = true
    if (saved.surveyListFocus) document.getElementById(saved.surveyListFocus)?.focus()
    window.scrollTo(0, saved.surveyListY)
  }, [ready, state])
}

function FlightListLink({ id, to, search, className, children }: {
  id: string; to: string; search: string; className?: string; children: ReactNode
}) {
  const navigate = useNavigate()
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to, { state: flightListState(search, id) })
  }
  return <Link id={id} to={to} className={className} onClick={follow}>{children}</Link>
}

function FlightProjectPicker({ projects, search }: { projects: HubProject[]; search: string }) {
  const navigate = useNavigate()
  const [projectId, setProjectId] = useState('')
  const valid = projects.some(project => project.id === projectId)
  return <Dialog onOpenChange={open => { if (open) setProjectId('') }}>
    <DialogTrigger asChild>
      <button id="pm-flight-create" type="button" className="btn btn-primary">
        <Plus size={16} aria-hidden="true" />Tạo chuyến bay
      </button>
    </DialogTrigger>
    <DialogContent className="mission-modal" title="Chọn dự án" description="Chọn dự án để lập chuyến bay.">
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault()
        if (valid) navigate(createFlightHref(projectId), { state: flightListState(search, 'pm-flight-create') })
      }}>
        <label className="pm-flight-field">Dự án
          <select className="ux-input" required value={valid ? projectId : ''} onChange={event => setProjectId(event.target.value)}>
            <option value="">Chọn dự án</option>
            {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <div className="mission-actions">
          <DialogClose asChild><button className="btn" type="button">Hủy</button></DialogClose>
          <button className="btn btn-primary" type="submit" disabled={!valid}>Tiếp tục</button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

function ProjectFlights({ projectId, session, params, changeFilters }: {
  projectId: string; session: Pm12Session; params: URLSearchParams; changeFilters: (values: Record<string, string>) => void
}) {
  const search = (params.get('missionSearch') ?? '').slice(0, 80)
  const deferredSearch = useDeferredValue(search.trim())
  const requestedState = params.get('missionState') ?? ''
  const state = Object.prototype.hasOwnProperty.call(stateLabels, requestedState) ? requestedState : ''
  const requestedRoute = params.get('missionRoute')
  const routeId = flightId(requestedRoute) ? requestedRoute : ''
  const aiState = aiStates.find(value => value === params.get('missionAi'))
  const requestedSupplement = params.get('missionSupplement')
  const needsSupplement = requestedSupplement === 'true' ? true : requestedSupplement === 'false' ? false : undefined
  const requestedSort = params.get('missionSort')
  const sort = (Object.keys(sortLabels) as (keyof typeof sortLabels)[]).find(value => value === requestedSort)
  const requestedOperator = params.get('missionOperator')
  const operatorId = flightId(requestedOperator) ? requestedOperator : ''
  const queryClient = useQueryClient()
  const routes = useQuery({
    queryKey: ['b6-routes', ...session, projectId], retry: false,
    queryFn: ({ signal }) => listFlightRoutes(projectId, signal),
  })
  const options = pm12InfiniteQueryOptions(session, 'searchProjectDroneMissions', {
    projectId, search: deferredSearch || undefined, state: state || undefined,
    routeId: routeId || undefined, operatorId: operatorId || undefined, aiState, needsSupplement, sort, limit: 25,
  })
  const missions = useInfiniteQuery({
    ...options,
    getNextPageParam: (page, _pages, _param, params) =>
      page.nextCursor && !params.includes(page.nextCursor) ? page.nextCursor : undefined,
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
  useFlightListReturn(missions.isSuccess && deferredSearch === search.trim())
  const rows: FlightOperationsRow[] = missions.data?.pages.flatMap(page => page.items ?? []) ?? []
  const projectRows = rows.filter((row): row is FlightOperationsRow & { missionId: string } =>
    Boolean(row.missionId) && row.projectId === projectId)
  const unique = [...new Map(projectRows.map(row => [row.missionId, row])).values()]
  const priority = unique.filter(row => row.needsSupplement).map(row => ({
    row,
    legs: (row.supplementLegs ?? []).filter(leg => flightId(leg.legId) &&
      (leg.state === 'GPS_GAP' || leg.state === 'SUPPLEMENT_REQUIRED')),
  }))
  const priorityLegCount = priority.reduce((count, entry) => count + entry.legs.length, 0)
  const browseSearch = params.toString()
  const detailHref = (id: string, leg?: string) => '/pm/drone-mission/' + id + '?' +
    new URLSearchParams({ mode: 'b6', projectId, ...(leg ? { leg } : {}) })
  const nextCursor = missions.data?.pages.at(-1)?.nextCursor
  const repeatedCursor = !!nextCursor && !!missions.data?.pageParams.includes(nextCursor)
  const routeLabels = new Map(routes.data?.map((route, index) => [route.routeId, flightRouteLabel(route, index)]))
  const error = missions.error ?? routes.error
  const reset = () => void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })
  return <>
    <div className="panel pm-flight-toolbar">
      <div className="pm-flight-head">
        <h2 id="pm-flight-list-title" className="pm-flight-list-title" aria-live="polite">
          {missions.isSuccess && deferredSearch === search.trim() ? unique.length + ' chuyến bay đã tải' : 'Danh sách chuyến bay'}
        </h2>
        <FlightListLink search={browseSearch} id="pm-flight-ai-queue" className="btn"
          to={'/pm/drone-mission?' + new URLSearchParams({ mode: 'b6', projectId })}>
          <List size={16} aria-hidden="true" />Hàng chờ ứng viên AI
        </FlightListLink>
      </div>
      <div className="ux-toolbar pm-flight-filters">
        <label className="pm-flight-field">Mã chuyến hoặc người điều khiển
          <input className="ux-input" type="search" maxLength={80} value={search}
            onChange={event => changeFilters({ missionSearch: event.target.value })} />
        </label>
        <label className="pm-flight-field">Sắp xếp
          <select className="ux-input" value={sort ?? ''} onChange={event => changeFilters({ missionSort: event.target.value })}>
            <option value="">Ưu tiên chuyến cần bổ sung</option>
            {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="pm-flight-field">Trạng thái AI
          <select className="ux-input" value={aiState ?? ''} onChange={event => changeFilters({ missionAi: event.target.value })}>
            <option value="">Tất cả trạng thái AI</option>
            {aiStates.map(state => <option key={state} value={state}>{flightAiLabel(state)}</option>)}
          </select>
        </label>
        <FlightFilters filters={{ missionRoute: routeId, missionState: state,
          missionSupplement: needsSupplement === undefined ? '' : String(needsSupplement) }}
          routes={routes.data ?? []} apply={changeFilters} />
      </div>
      {(routeId || state || needsSupplement !== undefined || operatorId) && <div className="ux-chips mission-chips">
        {routeId && <button type="button" onClick={() => changeFilters({ missionRoute: '' })}>{routeLabels.get(routeId) ?? 'Tuyến đang lọc'} ×</button>}
        {state && <button type="button" onClick={() => changeFilters({ missionState: '' })}>{stateLabels[state]} ×</button>}
        {needsSupplement !== undefined && <button type="button" onClick={() => changeFilters({ missionSupplement: '' })}>{needsSupplement ? 'Cần bổ sung' : 'Không cần bổ sung'} ×</button>}
        {operatorId && <button type="button" onClick={() => changeFilters({ missionOperator: '' })}>Xóa lọc theo người điều khiển ×</button>}
      </div>}
    </div>
    {error && <ErrorState title="Không đọc được dữ liệu chuyến bay" message={flightError(error)}
      onRetry={() => { if (routes.isError) void routes.refetch(); if (missions.isError) reset() }} />}
    {(missions.isPending || deferredSearch !== search.trim()) ? <p role="status">Đang đọc chuyến bay…</p> : <>
      {!missions.isError && unique.length > 0 ? <>
        <div className="mission-list">
          {priority.length > 0 && <aside className="panel pm-flight-priority" aria-labelledby="pm-flight-priority-title">
            <div className="pm-flight-head mission-priority-title">
              <h2 id="pm-flight-priority-title" className="pm-flight-list-title">Chặng cần xử lý</h2>
              <span className="pm-flight-meta">{priorityLegCount} chặng</span>
            </div>
            <div className="pm-flight-ledger-label">STT</div>
            <ul role="list">{priority.map(({ row, legs }) => <li key={row.missionId} className="pm-flight-priority-group">
              <h3>
                <FlightListLink search={browseSearch} id={'pm-flight-priority-' + row.missionId}
                  className="mission-priority-code" to={detailHref(row.missionId)}>
                  {flightMissionLabel(row.missionCode)}<ChevronRight size={14} aria-hidden="true" />
                </FlightListLink>
              </h3>
              {legs.length ? <ol role="list">{legs.map((leg, index) => <li key={leg.legId} className="pm-flight-priority-row">
                <span className="pm-stt">{index + 1}</span>
                <FlightListLink search={browseSearch} id={'pm-flight-leg-' + row.missionId + '-' + leg.legId}
                  className="mission-leg-link" to={detailHref(row.missionId, leg.legId)}>
                  <span className="min-w-0">
                    <b className="block">Chặng cần xử lý {index + 1}</b>
                    {leg.state === 'GPS_GAP' ? 'Thiếu GPS' : 'Cần bổ sung'}
                  </span>
                  <ChevronRight size={14} className="ml-auto shrink-0" aria-hidden="true" />
                </FlightListLink>
              </li>)}</ol> : <p className="pm-flight-meta">Mở chuyến bay để kiểm tra chặng cần bổ sung.</p>}
            </li>)}</ul>
          </aside>}
          <section className="pm-flight-ledger" aria-labelledby="pm-flight-list-title">
            <div className="pm-flight-ledger-label">STT</div>
            <ol role="list">{unique.map((row, index) => <li key={row.missionId} className="panel mission-card">
              <span className="pm-stt">{index + 1}</span>
              <div className="min-w-0">
                <div className="pm-flight-head mission-identity">
                  <Plane size={18} aria-hidden />
                  <FlightListLink search={browseSearch} id={'pm-flight-row-' + row.missionId}
                    className="mission-code" to={detailHref(row.missionId)}>
                    {flightMissionLabel(row.missionCode)}<ChevronRight size={14} className="shrink-0" aria-hidden="true" />
                  </FlightListLink>
                  <div className="mission-state" data-state={row.state}>
                    {stateLabels[row.state ?? ''] ?? row.state ?? '—'}
                    {row.needsSupplement && <span className="mission-attention">Cần bổ sung</span>}
                  </div>
                </div>
                <dl className="mission-facts">
                  <div><dt>Tuyến</dt><dd>{routeLabels.get(row.routeId ?? '') ?? 'Tuyến chưa có tên'}</dd></div>
                  <div><dt>Người điều khiển</dt><dd>{row.operatorId
                    ? <button type="button" className="rg-link min-h-6 text-left" aria-pressed={row.operatorId === operatorId}
                      onClick={() => changeFilters({ missionOperator: row.operatorId ?? '' })}>{flightText(row.operatorName) || 'Lọc theo người này'}</button>
                    : '—'}</dd></div>
                  <div><dt>Trạng thái AI</dt><dd>{flightAiLabel(row.aiState)}</dd></div>
                  <div><dt>Thiết bị</dt><dd>{flightText(flightDroneLabel(row)) || 'Chưa có tên'}</dd></div>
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
        </div>
      </> : !missions.isError && <p className="panel mission-empty">Không có chuyến bay phù hợp.</p>}
      {repeatedCursor && <ErrorState title="Không thể tải thêm chuyến bay" message="Máy chủ trả lại trang đã đọc." onRetry={reset} />}
      {missions.hasNextPage && !missions.isError && <Button size="sm" variant="secondary" disabled={missions.isFetching}
        onClick={() => void missions.fetchNextPage({ cancelRefetch: false })}>Tải thêm chuyến bay</Button>}
      {flightErrorCode(missions.error) === 'invalid_cursor' && <Button size="sm" onClick={reset}>Về trang đầu</Button>}
    </>}
  </>
}
