import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronsLeft, ChevronsRight, Crosshair, Check } from 'lucide-react'
import { pm12InfiniteQueryOptions, type Pm12Session } from '../../../api/pm12'
import { flightDueAtFromInput, flightError, flightErrorCode, flightId, flightPositions, flightRanges, isFlightDueAtError,
  listFlightRoutes, offerFlight, readFlightRoute,
  type FlightOffer, type FlightPosition, type FlightRoute } from '../../../api/services/pm12FlightService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { Button } from '../../../components/arc/button/button'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { FlightRouteDiagram, flightRangeLabel } from './FlightRouteDiagram'
import { FlightRouteMap } from './FlightRouteMap'
import { FlightRouteWidths } from './FlightRouteWidths'
import { flightListReturnSearch } from '../surveys/surveyListNavigation'
import '../surveys/flightWorkspace.css'
import { verificationCaseService } from '../../../api/services/verificationCaseService'

import { useAuthStore } from '../../../store/authStore'
import { flightRouteLabel, flightText } from '../surveys/flightLabels'
import { RouteSetupDialog } from '../alignment/RouteSetupDialog'

type DraftGuard = { busy: boolean; dirty: boolean; uncertain: boolean }
const emptyGuard: DraftGuard = { busy: false, dirty: false, uncertain: false }

function PositionIcon({ position }: { position: FlightPosition }) {
  const Icon = { LEFT_EDGE: ChevronsLeft, LEFT_LANE: ArrowLeft, CENTER: Crosshair, RIGHT_LANE: ArrowRight, RIGHT_EDGE: ChevronsRight }[position]
  return <><Icon size={20} aria-hidden="true" /><Check className="flight-check" size={13} aria-hidden="true" /></>
}

type VerificationTarget = FlightOffer['verificationTargets'][number]

export function CreateFlightMission({ session, requestedProject, requestedRoute, verificationParams }: {
  session: Pm12Session; requestedProject: string; requestedRoute: string; verificationParams: URLSearchParams
}) {
  const location = useLocation()
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  const [guard, setGuard] = useState(emptyGuard)
  const epoch = useAuthStore(state => state.authEpoch)
  const committed = useRef(false)
  const locked = guard.busy || guard.uncertain
  const mayLeave = () => committed.current || (!guard.busy && (!guard.dirty || window.confirm(guard.uncertain
    ? 'Chưa rõ chuyến đã được giao chưa. Rời đi sẽ mất yêu cầu gửi lại. Bạn muốn tiếp tục?'
    : 'Bỏ các thay đổi chưa giao và rời bản nháp?')))
  useBlocker(() => useAuthStore.getState().authEpoch === epoch && !mayLeave())
  useBeforeUnload(event => {
    if (!committed.current && (guard.busy || guard.dirty)) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
  const scope = { locked, mayLeave, setGuard, onCommitted: () => { committed.current = true } }
  const catalog = useQuery({ ...projectCatalogQuery(...session), refetchOnWindowFocus: false, refetchOnReconnect: false })
  const [selection, setSelection] = useState(requestedProject)
  const projectId = catalog.data?.find(project => project.id === selection || project.code === selection)?.id ?? ''
  const target = { caseId: verificationParams.get('caseId') ?? '', reportId: verificationParams.get('reportId') ?? '',
    pointId: verificationParams.get('pointId') ?? '' }
  const verificationRequested = ['caseId', 'reportId', 'pointId', 'verification'].some(key => verificationParams.has(key))
  const fullTarget = Object.values(target).every(flightId)
  const verification = useQuery({
    queryKey: ['b6-verification-target', ...session, projectId, target.caseId, target.reportId, target.pointId, requestedRoute],
    refetchOnWindowFocus: false, refetchOnReconnect: false, enabled: verificationRequested && fullTarget && projectId === requestedProject && !!projectId, retry: false,
    queryFn: async ({ signal }) => {
      const route = await verificationCaseService.dispatchRoute(session, projectId, target, requestedRoute, signal)
      return route.routeId
    },
  })
  const projectField = <label className="pm-flight-field">Dự án
    <select className="ux-input" value={projectId} onChange={event => mayLeave() && setSelection(event.target.value)}
      disabled={locked || verificationRequested || catalog.isPending || catalog.isError}>
      <option value="">Chọn dự án</option>
      {catalog.data?.map(project => <option key={project.id} value={project.id}>{[flightText(project.code), flightText(project.name)].filter(Boolean).join(' · ') || 'Dự án chưa có tên'}</option>)}
    </select>
  </label>
  const canPlan = !!projectId && (!verificationRequested || verification.isSuccess && !catalog.isError)
  return <section className="pm-flight flight-builder">
    <div className="pm-flight-head">
      <h1 className="pm-flight-title">Tạo chuyến bay</h1>
      <Link className="rg-link pm-flight-back" state={location.state}
        to={'/pm/surveys?' + flightListReturnSearch(
          (location.state as { surveyListSearch?: string } | null)?.surveyListSearch, projectId,
        )}>
        <ArrowLeft size={16} aria-hidden="true" />Danh sách chuyến
      </Link>
    </div>
    {catalog.isError && <ErrorState title="Không đọc được dự án" message={flightError(catalog.error)} onRetry={() => void catalog.refetch()} />}
    {!canPlan && <div className="panel pm-flight-toolbar">{projectField}</div>}
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {verificationRequested && !catalog.isPending && (!fullTarget || !projectId || projectId !== requestedProject) && <p role="alert" className="rg-alert rg-alert-warn">Cần dự án, hồ sơ, báo cáo và điểm xác minh hợp lệ để giao bay.</p>}
    {verificationRequested && fullTarget && projectId && projectId === requestedProject && verification.isPending && <p role="status">Đang đối chiếu điểm xác minh…</p>}
    {verification.isError && <ErrorState title="Không xác minh được điểm giao bay" message={flightError(verification.error)}
      onRetry={() => void verification.refetch()} />}
    {canPlan &&
      <CreateProjectFlight scope={scope} projectField={projectField} key={projectId + ':' + (verification.data ?? '')} projectId={projectId} session={session}
        requestedRoute={verification.data ?? (selection === requestedProject ? requestedRoute : '')}
        target={verificationRequested ? target : undefined} />}
  </section>
}

function CreateProjectFlight({ projectId, session, requestedRoute, target, projectField, scope }: {
  scope: { locked: boolean; mayLeave: () => boolean; setGuard: (guard: DraftGuard) => void; onCommitted: () => void }
  projectId: string; session: Pm12Session; requestedRoute: string; target?: VerificationTarget; projectField: ReactNode
}) {
  const [routeId, setRouteId] = useState(requestedRoute)
  const routes = useQuery({ queryKey: ['b6-routes', ...session, projectId], retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: ({ signal }) => listFlightRoutes(projectId, signal) })
  const [routeSetupTarget, setRouteSetupTarget] = useState<{ routeId?: string } | null>(null)
  const activeRoute = routes.data?.some(route => route.routeId === routeId) ? routeId : ''
  const route = useQuery({ queryKey: ['b6-route', ...session, projectId, activeRoute], retry: false, enabled: !!activeRoute,
    queryFn: ({ signal }) => readFlightRoute(projectId, activeRoute, signal) })
  return <div className="pm-flight-stack">
    <div className="panel pm-flight-toolbar pm-flight-scope">
      {projectField}
      <label className="pm-flight-field">Tuyến đã công bố
        <select className="ux-input" value={activeRoute} disabled={scope.locked || !!target || routes.isPending}
          onChange={event => scope.mayLeave() && setRouteId(event.target.value)}>
          <option value="">Chọn tuyến</option>
          {routes.data?.map((item, index) => <option key={item.routeId} value={item.routeId}>{flightRouteLabel(item, index)}</option>)}
        </select>
      </label>
    </div>
    {routes.isPending || route.isLoading ? <p role="status">Đang đọc tuyến…</p> : null}
    {routes.isError && <ErrorState title="Không đọc được danh sách tuyến" message={flightError(routes.error)} onRetry={() => void routes.refetch()} />}
    {route.isError && <ErrorState title="Không đọc được hình học tuyến" message={flightError(route.error)} onRetry={() => void route.refetch()} />}
    {routes.isSuccess && !routes.data.length && <div className="rg-empty flex flex-wrap items-center gap-3">
      <span>Dự án chưa có tuyến để giao bay.</span>
      <button type="button" className="btn" onClick={() => setRouteSetupTarget({})}>Thiết lập tuyến vận hành</button>
    </div>}
    {route.data?.sourceCurrent === false && activeRoute && <div role="status" className="panel flex flex-wrap items-center justify-between gap-2 p-3 text-sm text-[var(--brand)]">
      <span>Nguồn hình học của tuyến này đã thay đổi. Hãy cập nhật tuyến trước khi giao bay mới.</span>
      <button type="button" className="btn" onClick={() => setRouteSetupTarget({ routeId: activeRoute })}>Cập nhật tuyến</button>
    </div>}
    {target && routes.isSuccess && !activeRoute && <p role="alert">Tuyến của điểm xác minh chưa có trong danh sách tuyến.</p>}
    {target && <p className="text-sm break-all">Đã đối chiếu điểm xác minh</p>}
    {route.data && activeRoute && <FlightDraft setGuard={scope.setGuard} onCommitted={scope.onCommitted} key={activeRoute} projectId={projectId} route={route.data} session={session}
      target={target} onRefreshRoute={async () => { await route.refetch() }} />}
    {routeSetupTarget && (
      <RouteSetupDialog
        projectId={projectId}
        routeId={routeSetupTarget.routeId}
        onClose={() => setRouteSetupTarget(null)}
        onSaved={(savedRouteId) => {
          void routes.refetch()
          if (savedRouteId) setRouteId(savedRouteId)
          void route.refetch()
        }}
      />
    )}
  </div>
}

function FlightDraft({ projectId, route, session, target, onRefreshRoute, setGuard, onCommitted }: {
  setGuard: (guard: DraftGuard) => void; onCommitted: () => void
  projectId: string; route: FlightRoute; session: Pm12Session; target?: VerificationTarget; onRefreshRoute: () => Promise<void>
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const ranges = flightRanges(route.sections)
  const [selected, setSelected] = useState(0)
  const [positions, setPositions] = useState<Record<string, FlightPosition[]>>({})
  const [operatorId, setOperatorId] = useState('')
  const [reviewedVersion, setReviewedVersion] = useState(route.geometryVersion)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dueInput, setDueInput] = useState('')
  const [dueError, setDueError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const locked = busy || uncertain
  const dirty = !!operatorId || !!dueInput || !!Object.keys(positions).length
  useEffect(() => {
    setGuard?.({ busy, dirty, uncertain })
    return () => setGuard?.(emptyGuard)
  }, [busy, dirty, uncertain, setGuard])
  const request = useRef<{ fingerprint: string; offer: FlightOffer; key: string; sent: boolean } | null>(null)
  const running = useRef(false)
  const operatorField = useRef<HTMLSelectElement>(null)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])
  const operatorOptions = pm12InfiniteQueryOptions(session, 'W40', {
    projectId, routeId: route.routeId, role: 'OPERATOR', limit: 50,
  })
  const operators = useInfiniteQuery({ ...operatorOptions, refetchOnWindowFocus: !locked, refetchOnReconnect: !locked })
  const people = operators.data?.pages.flatMap(page => page.items ?? []) ?? []
  const range = ranges[selected] ?? ranges[0]
  const positionList = (fromM: number) => positions[fromM] ?? ['CENTER']
  const videoCount = ranges.reduce((total, part) => total + positionList(part.fromM).length, 0)
  const needsReview = reviewedVersion !== route.geometryVersion
  const ready = route.sourceCurrent !== false && ranges.length > 0 && ranges.every(part => positionList(part.fromM).length)
    && videoCount <= 200 && !needsReview && people.some(person => person.userId === operatorId) && !operators.isError
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((!ready && !uncertain) || running.current) return
    const dueAt = flightDueAtFromInput(dueInput)
    if (!dueAt) {
      setDueError(dueInput ? 'Hạn nộp không hợp lệ.' : 'Vui lòng chọn hạn nộp.')
      return
    }
    const legs = ranges.flatMap(part => (Object.keys(flightPositions) as FlightPosition[])
      .filter(position => positionList(part.fromM).includes(position)).map(stripId => ({ ...part, stripId })))
    const body = { dueAt, routeId: route.routeId, operatorId, geometryVersion: route.geometryVersion,
      planMode: 'MISSION_POSITIONS' as const, verificationTargets: target ? [target] : [] }
    const fingerprint = JSON.stringify([body, legs])
    if (!request.current || (!uncertain && request.current.fingerprint !== fingerprint)) {
      request.current = { fingerprint, key: crypto.randomUUID(), sent: false,
        offer: { ...body, legs: legs.map(leg => ({ ...leg, legId: crypto.randomUUID() })) } }
    }
    const pending = request.current
    running.current = true
    setBusy(true)
    setError('')
    setDueError('')
    try {
      // An identical retry must reach W32 even if the first write changed point eligibility.
      if (target && !pending.sent) {
        const fresh = await verificationCaseService.dispatchRoute(session, projectId, target, route.routeId)
        if (!live.current) return
        if (fresh.geometryVersion !== route.geometryVersion) {
          setReviewedVersion('')
          await onRefreshRoute()
          throw new Error('Hình học tuyến đã thay đổi. Kiểm tra lại các chặng trước khi giao bay.')
        }
      }
      if (!live.current) return
      pending.sent = true
      const { mission } = await offerFlight(projectId, pending.offer, pending.key)
      await queryClient.invalidateQueries({ queryKey: ['pm12', ...session, 'searchProjectDroneMissions'], refetchType: 'none' })
      if (target) {
        void queryClient.invalidateQueries({ queryKey: ['case-operations', session] })
        void queryClient.invalidateQueries({ queryKey: ['pm12', ...session, 'searchProjectVerificationInbox'] })
      }
      setUncertain(false)
      if (live.current) onCommitted?.()
      if (live.current) navigate('/pm/drone-mission/' + mission.missionId + '?' + new URLSearchParams({ mode: 'b6', projectId }),
        { replace: true, state: location.state })
    } catch (failure) {
      if (!live.current) return
      const response = (failure as { response?: { status?: number; config?: { method?: string } } } | null)?.response
      const status = response?.status
      const unknownResult = pending.sent && (!status || status >= 500 || status === 408 || response?.config?.method === 'get')
      setUncertain(unknownResult)
      if (!unknownResult) pending.sent = false
      if (isFlightDueAtError(failure)) setDueError('Máy chủ từ chối hạn nộp. Vui lòng kiểm tra lại.')
      else setError(flightError(failure))
      if (!unknownResult && flightErrorCode(failure) === 'geometry_changed') {
        pending.sent = false
        setReviewedVersion('')
        await onRefreshRoute()
      }
    } finally {
      running.current = false
      if (live.current) setBusy(false)
    }
  }
  return <div className="pm-flight-board">
    <section className="panel pm-flight-planning pm-flight-panel">
      <div>
        <h2 className="pm-flight-list-title">Chặng và vị trí quay</h2>
        <p className="pm-flight-meta">{ranges.length} chặng · {videoCount} ô nộp video · Tối đa 3.000 m mỗi chặng</p>
      </div>
      {route.sourceCurrent === false && <p role="alert">Nguồn tuyến đã thay đổi. Cần cập nhật tuyến trước khi giao bay.</p>}
      {!ranges.length && <p role="alert">Tuyến chưa có các khoảng bề rộng và lý trình liên tục để lập chặng.</p>}
      <div className="pm-flight-legs" role="group" aria-label="Chặng">{ranges.map((part, index) => <button type="button" className="btn pm-flight-leg"
        key={part.fromM} disabled={busy} aria-pressed={part === range} onClick={() => setSelected(index)}>
        <strong>Chặng {index + 1}</strong>
        <span className="pm-flight-meta">{flightRangeLabel(part)}</span>
        <span className="pm-flight-meta">{positionList(part.fromM).map(position => flightPositions[position]).join(' · ') || 'Chưa chọn vị trí'}</span>
      </button>)}</div>
      {range && <fieldset className="pm-flight-position-field" disabled={locked}>
        <legend className="text-sm font-semibold">Vị trí quay ({flightRangeLabel(range)})</legend>
        <div className="flight-position-options">
          {(Object.entries(flightPositions) as [FlightPosition, string][]).map(([position, label]) =>
            <label key={position} className="flight-position-card"><input type="checkbox"
              checked={positionList(range.fromM).includes(position)}
              onChange={event => {
                const current = positionList(range.fromM)
                const next = event.target.checked ? [...current, position] : current.filter(value => value !== position)
                setPositions(previous => ({ ...previous, [range.fromM]: next }))
              }} /><PositionIcon position={position} />{label}</label>)}
        </div>
        {!positionList(range.fromM).length && <p className="text-sm text-[var(--bad)]">Chọn ít nhất một vị trí quay.</p>}
      </fieldset>}
      {videoCount > 200 && <p role="alert">Chuyến bay vượt quá 200 ô nộp video.</p>}
      {needsReview && <Button size="sm" variant="secondary" disabled={locked} onClick={() => setReviewedVersion(route.geometryVersion)}>Đã kiểm tra lại tuyến và chặng</Button>}
      <button type="button" className="btn pm-flight-jump" disabled={locked || operators.isPending}
        onClick={() => operatorField.current?.focus()}>Chọn người điều khiển</button>
    </section>
    <form className="panel pm-flight-inspect pm-flight-panel" onSubmit={event => void submit(event)}>
      <h2 className="pm-flight-list-title">Giao chuyến bay</h2>
      <label className="pm-flight-field">Người điều khiển
        <select ref={operatorField} className="ux-input" value={operatorId} onChange={event => setOperatorId(event.target.value)} disabled={locked || operators.isPending} required>
          <option value="">Chọn người điều khiển</option>
          {people.filter(person => flightId(person.userId)).map((person, index) => <option key={person.userId} value={person.userId}>{flightText(person.displayName) || 'Người điều khiển ' + (index + 1)}</option>)}
        </select>
      </label>
      {operators.isSuccess && !people.length && <p className="text-sm">Chưa có người điều khiển đủ điều kiện cho tuyến.</p>}
      {operators.isError && <ErrorState title="Không đọc được danh sách người điều khiển" message={flightError(operators.error)}
        onRetry={() => void queryClient.resetQueries({ queryKey: operatorOptions.queryKey, exact: true })} />}
      {operators.hasNextPage && !operators.isError && <Button type="button" size="sm" variant="secondary" disabled={locked || operators.isFetching}
        onClick={() => void operators.fetchNextPage()}>Tải thêm người điều khiển</Button>}
      <label className="pm-flight-field">Hạn nộp (giờ Việt Nam)
        <input className="ux-input" type="datetime-local" required disabled={locked}
          value={dueInput} aria-invalid={dueError ? true : undefined}
          aria-describedby={dueError ? 'flight-due-error' : undefined}
          onChange={event => { setDueInput(event.target.value); setDueError('') }} />
      </label>
      {dueError && <p id="flight-due-error" role="alert" className="text-sm text-[var(--bad)]">{dueError}</p>}
      {error && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
      {uncertain && <p role="status" className="text-sm">Chưa nhận được xác nhận. Gửi lại sẽ dùng nguyên yêu cầu trước.</p>}
      <Button type="submit" className="w-full" disabled={(!ready && !uncertain) || busy}>{busy ? 'Đang giao chuyến…' : uncertain ? 'Gửi lại yêu cầu' : 'Giao chuyến bay'}</Button>
    </form>
    <section className="panel pm-flight-mapping pm-flight-panel">
      <h2 className="pm-flight-list-title">Vị trí chặng</h2>
      {route.centerline?.length ? <FlightRouteMap route={route} selected={range} /> : <p>Chưa có tim tuyến để vẽ bản đồ.</p>}
      <FlightRouteDiagram sections={route.sections} selected={range} />
      <FlightRouteWidths sections={route.sections} />
    </section>
  </div>
}
