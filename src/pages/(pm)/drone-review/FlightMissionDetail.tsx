import { flightRouteLabel, flightText } from '../surveys/flightLabels'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Calendar, Route, User } from 'lucide-react'
import { readPm12, type Pm12Session } from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { changeFlight, clipReviewIds, flightAiLabel, flightDeadlineRefreshInterval, flightDroneLabel, flightError, flightLateLabel, flightSession,
  flightMissionLabel, flightPositions, flightTimeLabel, groupFlightLegs, listFlightRoutes, pinnedFlightRoute, readFlightMission, supplementableFlightLegs,
  type FlightMission, type FlightPosition } from '../../../api/services/pm12FlightService'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { Button } from '../../../components/arc/button/button'
import { flightRangeLabel, FlightRouteDiagram, flightMetres } from '../create-survey/FlightRouteDiagram'
import { FlightRouteMap } from '../create-survey/FlightRouteMap'
import { FlightRouteWidths } from '../create-survey/FlightRouteWidths'
import { FlightClipPlayer } from './FlightClipPlayer'
import '../surveys/flightWorkspace.css'
import '../surveys/missionOffice.css'

export const flightMissionKey = (session: Pm12Session, projectId: string, missionId: string) =>
  ['b6-mission', ...session, projectId, missionId] as const
const stripName = (strip: string) => flightPositions[strip as FlightPosition] ?? (flightText(strip) || 'Dải quay')
const states: Record<string, string> = {
  OFFERED: 'Đã giao', ACCEPTED: 'Đã nhận', DECLINED: 'Đã từ chối', PASSED: 'Đạt', PENDING: 'Đang chờ',
  GPS_GAP: 'Thiếu GPS', SUPPLEMENT_REQUIRED: 'Cần bổ sung', MEDIA_VALIDATED: 'Đã kiểm tệp',
  VALIDATING: 'Đang kiểm tệp', SYSTEM_RETRY: 'Đang thử lại', SYSTEM_ERROR: 'Lỗi xử lý',
}
const status = (state?: string) => state ? states[state] ?? state : 'Chưa có dữ liệu'

export function FlightMissionDetail({ session, projectId, missionId, back }: {
  session: Pm12Session; projectId: string; missionId: string; back: ReactNode
}) {
  const query = useQuery({ queryKey: flightMissionKey(session, projectId, missionId), retry: false,
    queryFn: ({ signal }) => readFlightMission(projectId, missionId, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) => state.data && state.fetchStatus === 'idle'
      ? flightDeadlineRefreshInterval([state.data.mission], Math.max(state.dataUpdatedAt, state.errorUpdatedAt))
      : false,
  })
  if (query.isError) return <>{back}<ErrorState title="Không đọc được chuyến bay" message={flightError(query.error)} onRetry={() => void query.refetch()} /></>
  if (!query.data) return <>{back}<p role="status" className="rg-empty">Đang đọc chuyến bay…</p></>
  return <MissionInspection key={JSON.stringify([session, projectId, missionId])} session={session} projectId={projectId} back={back}
    mission={query.data.mission} etag={query.data.etag} refreshing={query.isFetching} />
}

function MissionInspection({ session, projectId, mission, etag, refreshing, back }: {
  session: Pm12Session; projectId: string; mission: FlightMission; etag: string; refreshing: boolean; back: ReactNode
}) {
  const client = useQueryClient()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<'review' | 'supplement' | null>(null)
  const [seen, setSeen] = useState('')
  const [checked, setChecked] = useState('')
  const [pending, setPending] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [supplemented, setSupplemented] = useState<string[]>([])
  const request = useRef<{ fingerprint: string; key: string } | null>(null)
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])
  const route = pinnedFlightRoute(mission)
  const grouped = groupFlightLegs(mission.legs)
  const numberedLegs = grouped.flatMap((group, index) => group.map(leg => ({ leg, number: index + 1 })))
  const strips = [...new Set(numberedLegs.map(({ leg }) => leg.stripId))]
  const selected = mission.legs.find(leg => leg.legId === params.get('leg')) ?? grouped[0]?.[0]
  const aiParams = new URLSearchParams({ mode: 'b6', projectId, view: 'ai' })
  if (selected) aiParams.set('leg', selected.legId)
  const clip = mission.clips.find(item => item.legId === selected?.legId)
  const reviewIds = clip ? clipReviewIds(mission, clip) : []
  const reviewKey = JSON.stringify([etag, selected?.legId, clip?.clipId, clip?.videoFileId, reviewIds])
  const eligible = supplementableFlightLegs(mission).filter(leg => !supplemented.includes(leg.legId))
  const reviewAvailable = reviewIds.length > 0
  const supplementAvailable = eligible.length > 0
  useEffect(() => {
    if ((dialog === 'review' && !reviewAvailable) || (dialog === 'supplement' && !supplementAvailable)) setDialog(null)
  }, [dialog, reviewAvailable, supplementAvailable])
  const toggleDialog = (kind: 'review' | 'supplement', open: boolean) => {
    if (running.current) return
    setError('')
    if (open && kind === 'supplement' && selected && !pending.length && eligible.some(leg => leg.legId === selected?.legId)) {
      setPending([selected.legId])
    }
    if (open && kind === 'review') setChecked('')
    setDialog(open ? kind : null)
  }
  const submit = async (event: FormEvent, kind: 'review' | 'supplement') => {
    event.preventDefault()
    if (running.current || refreshing) return
    const legIds = eligible.filter(leg => pending.includes(leg.legId)).map(leg => leg.legId)
    const text = reason.trim()
    if (kind === 'review' ? !reviewIds.length || seen !== reviewKey || checked !== reviewKey
      : !legIds.length || !text || text.length > 1000) return
    const body = kind === 'review' ? { reviewIds } : { legIds, reason: text }
    const fingerprint = JSON.stringify([etag, body])
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() }
    const current = flightSession(useAuthStore.getState())
    if (!current || session.some((part, index) => part !== current[index])) return
    const controller = new AbortController()
    running.current = controller
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const readback = await changeFlight(projectId, mission, etag, request.current.key, body, controller.signal)
      client.setQueryData(flightMissionKey(session, projectId, mission.missionId), readback)
      void client.resetQueries({ queryKey: ['pm12', ...session, 'searchProjectDroneMissions'] })
      void client.resetQueries({ queryKey: ['pm12', ...session, 'searchProjectAiCandidates'] })
      if (controller.signal.aborted) return
      if (kind === 'supplement') {
        setSupplemented(previous => [...previous, ...legIds])
        setPending([])
        setReason('')
      }
      setDialog(null)
      setNotice(kind === 'review' ? 'Đã xác nhận dải quay.' : 'Đã gửi yêu cầu bổ sung.')
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(flightError(failure))
      setChecked('')
      setSeen('')
      void client.invalidateQueries({ queryKey: flightMissionKey(session, projectId, mission.missionId), exact: true })
    } finally {
      running.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  // The mission snapshot pins geometry and IDs. The operations list supplies display names.
  const routes = useQuery({
    queryKey: ['b6-routes', ...session, projectId], retry: false,
    queryFn: ({ signal }) => listFlightRoutes(projectId, signal),
  })
  const routeIndex = routes.data?.findIndex(item => item.routeId === mission.routeId) ?? -1
  const summary = useQuery({
    queryKey: ['b6-mission-label', ...session, projectId, mission.missionId, mission.missionCode, mission.operatorId],
    enabled: !!mission.missionCode, retry: false,
    queryFn: async ({ signal }) => {
      const page = await readPm12('searchProjectDroneMissions', { projectId, search: mission.missionCode!, limit: 25 }, signal)
      return page.items?.find(item => item.missionId === mission.missionId && item.operatorId === mission.operatorId) ?? null
    },
  })
  const operator = flightText(summary.data?.operatorName)
  return <div className="pm-flight flight-work mission-review">
    <div className="pm-flight-head">
      <div>
        <h1 className="pm-flight-title">{flightMissionLabel(mission.missionCode)}</h1>
        <p className="pm-flight-meta pm-flight-mission-meta">
          <span><Route size={14} aria-hidden="true" />{flightRouteLabel(routes.data?.[routeIndex] ?? route ?? mission, routeIndex)}</span>
          <span><User size={14} aria-hidden="true" />{operator || 'Chưa có tên người điều khiển'}</span>
          <span><Calendar size={14} aria-hidden="true" />Hạn nộp {flightTimeLabel(mission.dueAt)}</span>
        </p>
      </div>
      {back}
    </div>
    <dl className="panel mission-summary">
      <div><dt className="font-semibold">Trạng thái chuyến</dt><dd>{status(mission.state)}</dd></div>
      <div><dt className="font-semibold">Tình trạng hạn nộp</dt>
        <dd className={mission.isLate === true ? 'font-semibold text-[var(--warning)]' : undefined}>{flightLateLabel(mission)}</dd>
      </div>
      <div><dt className="font-semibold">Thiết bị</dt><dd className="break-all">{flightText(flightDroneLabel(mission)) || 'Chưa có tên'}</dd></div>
      <div><dt className="font-semibold">Thời điểm giao</dt><dd>{flightTimeLabel(mission.assignedAt)}</dd></div>
      <div><dt className="font-semibold">Thời điểm nhận</dt><dd>{flightTimeLabel(mission.acceptedAt)}</dd></div>
      <div><dt className="font-semibold">Nộp đủ lần đầu</dt><dd>{flightTimeLabel(mission.firstSubmittedAt)}</dd></div>
    </dl>
    <div className="pm-flight-board">
      <section className="panel pm-flight-planning pm-flight-panel">
        <div>
          <h2 className="pm-flight-list-title">Chặng và độ phủ</h2>
          <p className="pm-flight-meta">{grouped.length} khoảng lý trình · {strips.length} dải · {mission.clips.length} đoạn quay hiện hành</p>
        </div>
        {!strips.length && <p className="mission-empty">Chưa có chặng được giao.</p>}
        {strips.map(strip => <div className="mission-strip" key={strip}>
          <h3>{stripName(strip)}</h3>
          <div className="mission-leg-options" role="group" aria-label={stripName(strip)}>
            {numberedLegs.filter(({ leg }) => leg.stripId === strip).map(({ leg, number }) =>
              <button key={leg.legId} type="button" className="mission-leg"
                disabled={busy} aria-pressed={leg.legId === selected?.legId}
                onClick={() => {
                  const next = new URLSearchParams(params)
                  next.set('leg', leg.legId)
                  setParams(next, { replace: true, state: location.state })
                }}>
                <strong>Chặng {number}</strong>
                <span className="pm-flight-meta">{flightRangeLabel(leg)}</span>
                {leg.parentLegId && <span className="pm-flight-meta">Bổ sung</span>}
                {mission.missingLegIds.includes(leg.legId) && <span className="pm-flight-meta">Thiếu độ phủ</span>}
              </button>)}
          </div>
        </div>)}
        {mission.missingIntervals.length > 0 && <details className="text-sm"><summary>Khoảng còn thiếu</summary>
          <ul>{mission.missingIntervals.map((part, index) => <li key={index}>{stripName(part.stripId)} · {flightRangeLabel(part)}</li>)}</ul>
        </details>}
        {mission.coverage.length > 0 && <details className="text-sm"><summary>Độ phủ theo đoạn và vị trí</summary>
          <ul>{mission.coverage.map(part => <li key={part.sectionId + ':' + part.stripId}>
            {route?.sections.filter(section => section.sectionId === part.sectionId).map(flightRangeLabel).join(', ') || 'Đoạn tuyến'} · {stripName(part.stripId)} · {flightMetres(part.coveredM)} / {flightMetres(part.requiredM)} m</li>)}</ul>
        </details>}
      </section>
      <div className="pm-flight-inspect pm-flight-stack">
        <section className="panel pm-flight-panel">
          <div className="pm-flight-head">
            <h2 className="pm-flight-list-title">Phân tích AI</h2>
            <p className="mission-state">{flightAiLabel(mission.aiState)}</p>
          </div>
          {eligible.length > 0 && <Dialog open={dialog === 'supplement'} onOpenChange={open => toggleDialog('supplement', open)}>
            <DialogTrigger asChild>
              <Button type="button" className="w-full" disabled={busy || refreshing}>Yêu cầu bổ sung ({eligible.length})</Button>
            </DialogTrigger>
            <DialogContent className="mission-modal" title="Yêu cầu bổ sung" description={flightMissionLabel(mission.missionCode)}>
              <form className="mission-decision" onSubmit={event => void submit(event, 'supplement')}>
                <p className="text-sm">Chọn chặng cần bổ sung. Các đoạn quay đã đạt sẽ được giữ nguyên.</p>
                <fieldset className="mission-selection">
                  <legend className="sr-only">Chặng cần bổ sung</legend>
                  {eligible.map(leg => <label key={leg.legId} className="mission-check">
                  <input type="checkbox" disabled={busy} checked={pending.includes(leg.legId)} onChange={event => {
                    const add = event.target.checked
                    setPending(previous => add ? [...previous, leg.legId] : previous.filter(id => id !== leg.legId))
                  }} />{stripName(leg.stripId)} · {flightRangeLabel(leg)}</label>)}
                </fieldset>
                <label className="pm-flight-field">Lý do bổ sung (tối đa 1.000 ký tự)
                  <textarea className="ux-input" rows={4} value={reason} required maxLength={1000} disabled={busy} onChange={event => setReason(event.target.value)} />
                </label>
                {busy && <p role="status">Đang gửi và đọc lại chuyến bay…</p>}
                {error && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
                <div className="mission-actions">
                  <DialogClose asChild><Button type="button" variant="secondary" disabled={busy}>Hủy</Button></DialogClose>
                  <Button type="submit" disabled={busy || refreshing || !reason.trim() || !eligible.some(leg => pending.includes(leg.legId))}>Gửi yêu cầu</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>}
          <Link className={'btn w-full' + (eligible.length ? '' : ' btn-primary')} state={location.state}
            to={'/pm/drone-mission/' + mission.missionId + '?' + aiParams}>Xem ứng viên AI của chuyến</Link>
        </section>
        <section className="panel pm-flight-panel" aria-label="Kiểm tra chặng">
          <h2 aria-live="polite" className="font-semibold">{selected ? stripName(selected.stripId) + ' · ' + flightRangeLabel(selected) : 'Chưa có chặng'}</h2>
          {clip ? <FlightClipPlayer key={reviewKey} session={session} fileId={clip.videoFileId} paused={dialog !== null}
            onSeen={value => setSeen(value ? reviewKey : '')} />
            : <p className="rg-empty">Chưa có đoạn quay để kiểm tra.</p>}
          <dl className="mission-quality">
            <div><dt>Đoạn quay</dt><dd>{clip ? status(clip.state) : 'Chưa có đoạn quay hiện hành'}</dd></div>
            <div><dt>GPS</dt><dd>{status(clip?.gpsState)}</dd></div>
            <div><dt>Chất lượng tệp</dt><dd>{status(clip?.qualityState)}</dd></div>
            <div><dt>Bề rộng</dt><dd>{reviewIds.length ? 'Chờ xác nhận dải quay' : 'Không có lượt xác nhận đang chờ cho đoạn quay này'}</dd></div>
            <div><dt>Chiều dài đã phủ</dt><dd>{mission.roadCoveredM == null ? 'Chưa có dữ liệu' : flightMetres(mission.roadCoveredM) + ' m'}</dd></div>
            <div><dt>Chiều dài đạt bề rộng</dt><dd>{mission.roadWidthCoveredM == null ? 'Chưa có dữ liệu' : flightMetres(mission.roadWidthCoveredM) + ' m'}</dd></div>
          </dl>
          {clip?.reason && <p className="mission-reason">{clip.reason}</p>}
          {reviewAvailable && seen !== reviewKey && <p className="pm-flight-meta">Xem đoạn quay hiện hành để xác nhận dải quay.</p>}
          {!!reviewIds.length && <Dialog open={dialog === 'review'} onOpenChange={open => toggleDialog('review', open)}>
            <DialogTrigger asChild>
              <Button type="button" disabled={seen !== reviewKey || busy || refreshing}>Xác nhận dải quay</Button>
            </DialogTrigger>
            <DialogContent className="mission-modal" title="Xác nhận dải quay" description={flightMissionLabel(mission.missionCode)}>
              <form className="mission-decision" onSubmit={event => void submit(event, 'review')}>
                <ul className="mission-selection">{mission.pendingStripReviews.filter(review => reviewIds.includes(review.reviewId)).map(review =>
                  <li key={review.reviewId}>{stripName(review.stripId)} · {flightRangeLabel(review)}</li>)}</ul>
                <label className="mission-check"><input type="checkbox" required disabled={seen !== reviewKey || busy}
                  checked={checked === reviewKey && seen === reviewKey} onChange={event => setChecked(event.target.checked ? reviewKey : '')} />
                  Tôi đã kiểm tra đoạn quay hiện hành và xác nhận bề rộng dải này.</label>
                {busy && <p role="status">Đang gửi và đọc lại chuyến bay…</p>}
                {error && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
                <div className="mission-actions">
                  <DialogClose asChild><Button type="button" variant="secondary" disabled={busy}>Hủy</Button></DialogClose>
                  <Button type="submit" disabled={seen !== reviewKey || checked !== reviewKey || busy || refreshing}>Xác nhận dải quay</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>}
        </section>
        {error && !dialog && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
      <section className="panel pm-flight-mapping pm-flight-panel">
        <h2 className="pm-flight-list-title">Vị trí chặng</h2>
        {route ? <>
          <p className="pm-flight-meta">Hình học khi giao
            {selected && ' · ' + stripName(selected.stripId) + ' · ' + flightRangeLabel(selected)}</p>
          <FlightRouteDiagram sections={route.sections} selected={selected} />
          <FlightRouteMap route={route} selected={selected} />
          <FlightRouteWidths sections={route.sections} />
        </> : <p role="status">Chưa có bản chụp hình học khi giao chuyến bay.</p>}
      </section>
    </div>
  </div>
}
