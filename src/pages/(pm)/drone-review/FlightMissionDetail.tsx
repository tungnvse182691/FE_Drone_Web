import { useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import type { Pm12Session } from '../../../api/pm12'
import { changeFlight, clipReviewIds, flightDeadlineRefreshInterval, flightDroneLabel, flightError, flightLateLabel,
  flightPositions, flightTimeLabel, groupFlightLegs, readFlightMission, readFlightRoute,
  type FlightMission, type FlightPosition } from '../../../api/services/pm12FlightService'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { Button } from '../../../components/arc/button/button'
import { flightRangeLabel, FlightRouteDiagram, flightMetres } from '../create-survey/FlightRouteDiagram'
import { FlightRouteMap } from '../create-survey/FlightRouteMap'
import { FlightClipPlayer } from './FlightClipPlayer'
import '../surveys/flightWorkspace.css'

export const flightMissionKey = (session: Pm12Session, projectId: string, missionId: string) =>
  ['b6-mission', ...session, projectId, missionId] as const
const stripName = (strip: string) => flightPositions[strip as FlightPosition] ?? strip
const states: Record<string, string> = {
  OFFERED: 'Đã giao', ACCEPTED: 'Đã nhận', DECLINED: 'Đã từ chối', PASSED: 'Đạt', PENDING: 'Đang chờ',
  GPS_GAP: 'Thiếu GPS', SUPPLEMENT_REQUIRED: 'Cần bổ sung', MEDIA_VALIDATED: 'Đã kiểm tệp',
  VALIDATING: 'Đang kiểm tệp', SYSTEM_RETRY: 'Đang thử lại', SYSTEM_ERROR: 'Lỗi xử lý',
  NOT_CONNECTED: 'Chưa kết nối AI', READY: 'AI sẵn sàng', WAITING_COVERAGE: 'Chờ độ phủ',
}
const status = (state?: string) => state ? states[state] ?? state : 'Chưa có dữ liệu'

export function FlightMissionDetail({ session, projectId, missionId }: { session: Pm12Session; projectId: string; missionId: string }) {
  const query = useQuery({ queryKey: flightMissionKey(session, projectId, missionId), retry: false,
    queryFn: ({ signal }) => readFlightMission(projectId, missionId, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) => state.data && state.fetchStatus === 'idle'
      ? flightDeadlineRefreshInterval([state.data.mission], Math.max(state.dataUpdatedAt, state.errorUpdatedAt))
      : false,
  })
  if (query.isError) return <ErrorState title="Không đọc được chuyến bay" message={flightError(query.error)} onRetry={() => void query.refetch()} />
  if (!query.data) return <p role="status" className="rg-empty">Đang đọc chuyến bay…</p>
  return <MissionInspection session={session} projectId={projectId} mission={query.data.mission} etag={query.data.etag} refreshing={query.isFetching} />
}

function MissionInspection({ session, projectId, mission, etag, refreshing }: {
  session: Pm12Session; projectId: string; mission: FlightMission; etag: string; refreshing: boolean
}) {
  const client = useQueryClient()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [seen, setSeen] = useState('')
  const [checked, setChecked] = useState('')
  const [pending, setPending] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [supplemented, setSupplemented] = useState<string[]>([])
  const request = useRef<{ fingerprint: string; key: string } | null>(null)
  const running = useRef(false)
  const route = useQuery({
    queryKey: ['b6-route', ...session, projectId, mission.routeId], retry: false,
    queryFn: ({ signal }) => readFlightRoute(projectId, mission.routeId, signal),
  })
  const grouped = groupFlightLegs(mission.legs)
  const selected = mission.legs.find(leg => leg.legId === params.get('leg')) ?? grouped[0]?.[0]
  const aiParams = new URLSearchParams({ mode: 'b6', projectId, view: 'ai' })
  if (selected) aiParams.set('leg', selected.legId)
  const clip = mission.clips.find(item => item.legId === selected?.legId)
  const reviewIds = clip ? clipReviewIds(mission, clip) : []
  const reviewKey = JSON.stringify([etag, clip?.clipId, reviewIds])
  const eligible = mission.state === 'ACCEPTED' ? mission.legs.filter(leg => {
    if (!mission.missingLegIds.includes(leg.legId) || supplemented.includes(leg.legId)) return false
    const source = mission.clips.find(item => item.legId === leg.legId)
    return !source || !['VALIDATING', 'SYSTEM_RETRY', 'SYSTEM_ERROR'].includes(source.state)
  }) : []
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
    running.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const readback = await changeFlight(projectId, mission.missionId, etag, request.current.key, body)
      client.setQueryData(flightMissionKey(session, projectId, mission.missionId), readback)
      void client.resetQueries({ queryKey: ['pm12', ...session, 'searchProjectDroneMissions'] })
      void client.resetQueries({ queryKey: ['pm12', ...session, 'searchProjectAiCandidates'] })
      if (kind === 'supplement') {
        setSupplemented(previous => [...previous, ...legIds])
        setPending([])
        setReason('')
      }
      setNotice(kind === 'review' ? 'Đã xác nhận dải quay.' : 'Đã gửi yêu cầu bổ sung.')
    } catch (failure) {
      setError(flightError(failure))
      setChecked('')
      setSeen('')
      void client.invalidateQueries({ queryKey: flightMissionKey(session, projectId, mission.missionId), exact: true })
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return <div className="pm-flight">
    <div>
      <h1 className="text-xl font-semibold">Chuyến bay <span className="font-mono break-all">{mission.missionId}</span></h1>
      <p className="text-sm text-[var(--text-secondary)]">{status(mission.state)} · Tuyến {mission.routeId}</p>
      <p className="text-sm text-[var(--text-secondary)]">Người điều khiển {mission.operatorId}</p>
    </div>
    <dl className="pm-flight-metrics pm-flight-mission-metrics text-sm">
      <div><dt className="font-semibold">Hạn nộp</dt><dd>{flightTimeLabel(mission.dueAt)}</dd></div>
      <div><dt className="font-semibold">Tình trạng hạn nộp</dt>
        <dd className={mission.isLate === true ? 'font-semibold text-[var(--warning)]' : undefined}>{flightLateLabel(mission)}</dd>
      </div>
      <div><dt className="font-semibold">Thiết bị</dt><dd className="break-all">{flightDroneLabel(mission)}</dd></div>
      <div><dt className="font-semibold">Thời điểm giao</dt><dd>{flightTimeLabel(mission.assignedAt)}</dd></div>
      <div><dt className="font-semibold">Thời điểm nhận</dt><dd>{flightTimeLabel(mission.acceptedAt)}</dd></div>
      <div><dt className="font-semibold">Nộp đủ lần đầu</dt><dd>{flightTimeLabel(mission.firstSubmittedAt)}</dd></div>
    </dl>
    <div className="pm-flight-board">
      <section className="rg-panel pm-flight-planning p-4 space-y-4">
        <h2 className="font-semibold">Chặng và độ phủ</h2>
        <p className="pm-flight-meta">{grouped.length} khoảng lý trình · {mission.legs.length} ô nộp · {mission.clips.length} đoạn quay hiện hành</p>
        {grouped.map((group, index) => <fieldset key={group[0].fromM + ':' + group[0].toM} className="space-y-2">
          <legend className="text-sm font-semibold">Chặng {index + 1} · {flightRangeLabel(group[0])}</legend>
          <div className="pm-flight-legs">{group.map(leg => <button type="button" className="rg-btn pm-flight-leg"
            key={leg.legId} disabled={busy} aria-pressed={leg.legId === selected?.legId}
            onClick={() => {
              const next = new URLSearchParams(params)
              next.set('leg', leg.legId)
              setParams(next, { replace: true, state: location.state })
            }}><strong>{stripName(leg.stripId)}</strong>
              {leg.parentLegId && <span className="pm-flight-meta">Bổ sung</span>}
              {mission.missingLegIds.includes(leg.legId) && <span className="pm-flight-meta">Thiếu độ phủ</span>}
          </button>)}</div>
        </fieldset>)}
        {mission.missingIntervals.length > 0 && <details className="text-sm"><summary>Khoảng còn thiếu</summary>
          <ul>{mission.missingIntervals.map((part, index) => <li key={index}>{stripName(part.stripId)} · {flightRangeLabel(part)}</li>)}</ul>
        </details>}
        {mission.coverage.length > 0 && <details className="text-sm"><summary>Độ phủ theo đoạn và vị trí</summary>
          <ul>{mission.coverage.map(part => <li key={part.sectionId + ':' + part.stripId}>
            {part.sectionId} · {stripName(part.stripId)} · {flightMetres(part.coveredM)} / {flightMetres(part.requiredM)} m</li>)}</ul>
        </details>}
      </section>
      <div className="pm-flight-inspect min-w-0 space-y-4">
        <section className="rg-panel p-4 space-y-3">
          <div className="pm-flight-head">
            <h2 className="font-semibold">Phân tích AI</h2>
            <p className="pm-flight-meta">{status(mission.aiState)}</p>
          </div>
          <Link className="rg-btn" state={location.state}
            to={'/pm/drone-mission/' + mission.missionId + '?' + aiParams}>Xem ứng viên AI của chuyến</Link>
        </section>
        <section className="rg-panel p-4 space-y-3" aria-label="Kiểm tra chặng">
          <h2 className="font-semibold">{selected ? stripName(selected.stripId) + ' · ' + flightRangeLabel(selected) : 'Chưa có chặng'}</h2>
          {selected && <p className="text-xs font-mono break-all">{selected.legId}{selected.parentLegId && ' · Chặng gốc ' + selected.parentLegId}</p>}
          <dl className="pm-flight-metrics text-sm">
            <div><dt>Đoạn quay</dt><dd>{clip ? status(clip.state) : 'Chưa có đoạn quay hiện hành'}</dd></div>
            <div><dt>GPS</dt><dd>{status(clip?.gpsState)}</dd></div>
            <div><dt>Chất lượng tệp</dt><dd>{status(clip?.qualityState)}</dd></div>
            <div><dt>Bề rộng</dt><dd>{reviewIds.length ? 'Chờ xác nhận dải quay' : 'Không có lượt xác nhận đang chờ cho đoạn quay này'}</dd></div>
            <div><dt>Chiều dài đã phủ</dt><dd>{mission.roadCoveredM == null ? 'Chưa có dữ liệu' : flightMetres(mission.roadCoveredM) + ' m'}</dd></div>
            <div><dt>Chiều dài đạt bề rộng</dt><dd>{mission.roadWidthCoveredM == null ? 'Chưa có dữ liệu' : flightMetres(mission.roadWidthCoveredM) + ' m'}</dd></div>
          </dl>
          {clip?.reason && <p className="text-sm">{clip.reason}</p>}
          {clip && <><p className="font-mono break-all text-xs">{clip.clipId}</p>
            <FlightClipPlayer key={reviewKey} session={session} fileId={clip.videoFileId} onSeen={value => setSeen(value ? reviewKey : '')} /></>}
          {!!reviewIds.length && <form className="space-y-2" onSubmit={event => void submit(event, 'review')}>
            <ul className="text-sm">{mission.pendingStripReviews.filter(review => reviewIds.includes(review.reviewId)).map(review =>
              <li key={review.reviewId}>{stripName(review.stripId)} · {flightRangeLabel(review)}</li>)}</ul>
            <label className="flex gap-2 text-sm"><input type="checkbox" required disabled={seen !== reviewKey || busy}
              checked={checked === reviewKey && seen === reviewKey} onChange={event => setChecked(event.target.checked ? reviewKey : '')} />
              Tôi đã kiểm tra đoạn quay hiện hành và xác nhận bề rộng dải này.</label>
            <Button type="submit" size="sm" disabled={seen !== reviewKey || checked !== reviewKey || busy || refreshing}>Xác nhận dải quay</Button>
          </form>}
        </section>
        {eligible.length > 0 && <details className="rg-panel p-4">
          <summary className="font-semibold cursor-pointer">Yêu cầu bổ sung</summary>
          <form className="space-y-3 mt-3" onSubmit={event => void submit(event, 'supplement')}>
            {eligible.map(leg => <label key={leg.legId} className="flex gap-2 text-sm">
              <input type="checkbox" disabled={busy} checked={pending.includes(leg.legId)} onChange={event => {
                const add = event.target.checked
                setPending(previous => add ? [...previous, leg.legId] : previous.filter(id => id !== leg.legId))
              }} />{stripName(leg.stripId)} · {flightRangeLabel(leg)}</label>)}
            <label className="grid gap-1 text-sm">Lý do bổ sung
              <textarea className="rg-input" value={reason} required maxLength={1000} disabled={busy} onChange={event => setReason(event.target.value)} />
            </label>
            <Button type="submit" size="sm" disabled={busy || refreshing || !reason.trim() || !eligible.some(leg => pending.includes(leg.legId))}>Gửi yêu cầu</Button>
          </form>
        </details>}
        {busy && <p role="status">Đang gửi và đọc lại chuyến bay…</p>}
        {error && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
      <section className="rg-panel pm-flight-mapping p-4 space-y-3">
        <h2 className="font-semibold">Vị trí chặng</h2>
        {route.data && <>
          <p className="pm-flight-meta">Hình học tuyến hiện hành · {route.data.geometryVersion}</p>
          <FlightRouteDiagram sections={route.data.sections} />
          <FlightRouteMap route={route.data} />
        </>}
        {route.isPending && <p role="status">Đang đọc tuyến hiện hành…</p>}
        {route.isError && <ErrorState title="Không đọc được tuyến hiện hành" message={flightError(route.error)} onRetry={() => void route.refetch()} />}
      </section>
    </div>
  </div>
}
