import { lazy, Suspense, useEffect, useId, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Image, Map, Scan, Video } from 'lucide-react'
import type { AiCandidateOperationsItemDto, AiCandidateTraceDto, Pm12Session } from '../../../api/pm12'
import { readFlightFrame, verifyFlightCandidateFiles } from '../../../api/services/pm12FlightMedia'
import { candidateDecisionTag, currentCandidateClip, flightError, flightMissionLabel, isFlightSourceNotReady, matchesCandidateSource, readFlightMission,
  readMissionCandidate } from '../../../api/services/pm12FlightService'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { FlightClipPlayer, flightTime } from './FlightClipPlayer'
import { flightRouteLabel, flightText } from '../surveys/flightLabels'
import { FlightCandidateDecision } from './FlightCandidateDecision'

const RoutingMapView = lazy(() => import('../ai-review/RoutingMapView').then(module => ({ default: module.RoutingMapView })))

function Thumbnail({ session, projectId, trace }: { session: Pm12Session; projectId: string; trace: AiCandidateTraceDto }) {
  const [broken, setBroken] = useState(false)
  const frame = useQuery({
    queryKey: ['b6-frame', ...session, projectId, trace.frameFileId, trace.frameFileVersion],
    queryFn: ({ signal }) => readFlightFrame(trace.frameFileId!, trace.frameFileVersion!, signal),
    retry: false, gcTime: 0, staleTime: 30_000,
  })
  const src = useBlobUrl(frame.isError || frame.isFetching ? undefined : frame.data)
  if (frame.isError || broken) return <small>Ảnh lỗi</small>
  return src ? <img src={src} alt="" onError={() => setBroken(true)} /> : <small>Đang tải…</small>
}

function region(trace?: AiCandidateTraceDto) {
  const { x, y, width, height } = trace?.boundingBox ?? {}
  if (x === undefined || y === undefined || width === undefined || height === undefined ||
      ![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 ||
      x + width > 1 || y + height > 1) return undefined
  return { left: x * 100 + '%', top: y * 100 + '%', width: width * 100 + '%', height: height * 100 + '%' }
}

export function FlightCandidateEvidence({ row, rows, session, projectId, mode, setMode, paused, navigation, showRegion, toggleRegion, updateDraft, onSelect, onSourceUnavailable }: {
  row: AiCandidateOperationsItemDto; rows: AiCandidateOperationsItemDto[]; session: Pm12Session; projectId: string
  updateDraft: (dirty: boolean, busy: boolean) => void
  paused: boolean; navigation: ReactNode
  mode: 'photo' | 'video'; setMode: (mode: 'photo' | 'video') => void; showRegion: boolean; toggleRegion: () => void
  onSelect: (row: AiCandidateOperationsItemDto) => void; onSourceUnavailable: (error: unknown) => void
}) {
  const [time, setTime] = useState<number>()
const defectCodeLabels: Record<string, string> = {
  ALLIGATOR_CRACK: 'Nứt mạng lưới (da cá sấu)',
  LONGITUDINAL_CRACK: 'Nứt dọc mặt đường',
  OBLIQUE_CRACK: 'Nứt xiên',
  POTHOLE: 'Ổ gà mặt đường',
  REPAIR_PATCH: 'Vết vá',
  TRANSVERSE_CRACK: 'Nứt ngang mặt đường',
}

  const typeLabel = (code?: string | null) =>
    (code && defectCodeLabels[code]) || flightText(code) || 'Ứng viên AI'
  const [mapOpen, setMapOpen] = useState(false)
  const [brokenPhoto, setBrokenPhoto] = useState(false)
  const mapId = useId()
  const source = useQuery({
    queryKey: ['b6-candidate-evidence', ...session, projectId, row.missionId, row.candidateId, row.version, row.decision, row.canDecide],
    enabled: row.sourceStatus === 'READY', retry: false, gcTime: 0, refetchOnWindowFocus: 'always',
    queryFn: async ({ signal }) => {
      const pending = row.decision === 'UNDECIDED'
      const candidate = pending ? await readMissionCandidate(projectId, row.missionId!, row.candidateId!, signal) : null
      if (pending && !candidate) return null
      const { mission } = await readFlightMission(projectId, row.missionId!, signal)
      const trace = candidate?.trace ?? row.trace
      const clip = currentCandidateClip(row, mission)
      if (!clip || !trace || (pending && !matchesCandidateSource(row, candidate, mission))) {
        throw new Error('W12, hàng chờ và clip hiện hành không khớp.')
      }
      await verifyFlightCandidateFiles(trace.frameFileId!, trace.frameFileVersion!, clip.videoFileId, trace.sourceVideoFileVersion!, signal)
      return { mission, point: candidate ? candidate.point : row.point, trace, clip, tag: candidateDecisionTag(row, candidate, mission) }
    },
  })
  useEffect(() => {
    if (isFlightSourceNotReady(source.error)) onSourceUnavailable(source.error)
  }, [source.error, onSourceUnavailable])
  const evidence = source.isFetching || source.isError || row.sourceStatus !== 'READY' ? undefined : source.data
  const frame = useQuery({
    queryKey: ['b6-frame', ...session, projectId, evidence?.trace.frameFileId, evidence?.trace.frameFileVersion],
    enabled: !!evidence && mode === 'photo', retry: false, gcTime: 0,
    queryFn: ({ signal }) => readFlightFrame(evidence!.trace.frameFileId!, evidence!.trace.frameFileVersion!, signal),
  })
  const photo = useBlobUrl(frame.isError || frame.isFetching ? undefined : frame.data)
  const box = showRegion && region(evidence?.trace)
  const overlay = box ? <span aria-hidden="true" className="ai-box" style={box} /> : null
  const point = evidence?.point
  const located = evidence?.trace.coordinateSystem === 'EPSG:4326' && point &&
    Number.isFinite(point.latitude) && Math.abs(point.latitude!) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude!) <= 180
  const ratio = evidence?.trace.frameWidth && evidence.trace.frameHeight && evidence.trace.frameWidth > 0 && evidence.trace.frameHeight > 0
    ? evidence.trace.frameWidth / evidence.trace.frameHeight : undefined
  const clipFrames = evidence ? rows.filter(item => currentCandidateClip(item, evidence.mission)?.clipId === evidence.clip.clipId &&
    item.trace?.clipGeneration === evidence.trace.clipGeneration && item.trace?.sourceVideoFileVersion === evidence.trace.sourceVideoFileVersion)
    .sort((a, b) => a.trace!.timestampMs! - b.trace!.timestampMs!) : []
  const frameIndex = clipFrames.indexOf(row)
  const start = Math.max(0, Math.min(frameIndex - 1, clipFrames.length - 3))
  const visibleTime = time ?? (evidence?.trace.timestampMs ?? 0) / 1000
  const playbackFrame = mode === 'video' && time !== undefined
    ? [...clipFrames].reverse().find(item => item.trace!.timestampMs! / 1000 <= visibleTime) : row

  return <div className="ai-grid pm-flight-ai-grid">
    <section className="panel pm-flight-panel" aria-label="Bằng chứng ứng viên AI">
      <div className="pm-flight-head">
        <dl className="pm-flight-ai-sources text-sm">
          <div><dt className="pm-flight-meta">{evidence && flightRouteLabel(evidence.mission.route ?? evidence.mission)}</dt><dd>{flightMissionLabel(flightText(evidence?.mission.missionCode))}</dd></div>
          {evidence && <div>
            <dt className="pm-flight-meta">{mode === 'photo' ? 'Ảnh khung hình' : 'Đoạn quay'}</dt>
            <dd className="tabular-nums">{flightTime(evidence.trace.timestampMs! / 1000)}</dd>
          </div>}
        </dl>
        {evidence && <div className="pm-flight-segment" role="group" aria-label="Chế độ xem nguồn AI">
          <button type="button" aria-pressed={mode === 'video'}
            onClick={() => { setTime(undefined); setMode('video') }}><Video size={16} aria-hidden="true" />Đoạn quay</button>
          <button type="button" aria-pressed={mode === 'photo'} onClick={() => setMode('photo')}><Image size={16} aria-hidden="true" />Ảnh</button>
        </div>}
      </div>
      {row.sourceStatus !== 'READY' ? <p role="status">{row.sourceStatus === 'HISTORICAL'
        ? 'Nguồn thuộc bản clip lưu lịch sử. Quyết định đã khóa.' : 'Nguồn khung hình đang chờ xác minh.'}</p> :
        source.isError ? <ErrorState title="Không xác minh được nguồn ứng viên" message={flightError(source.error)}
          onRetry={() => void source.refetch()} /> : source.data === null && !source.isFetching
          ? <p className="rg-empty">Không có ứng viên phù hợp.</p>
          : !evidence ? <p role="status">Đang đối chiếu khung hình và clip…</p> : <>
          {mode === 'photo' ? (frame.isError || brokenPhoto ? <ErrorState title="Không đọc được ảnh khung hình" message={brokenPhoto ? 'Ảnh không hiển thị được.' : flightError(frame.error)}
            onRetry={() => { setBrokenPhoto(false); void frame.refetch() }} /> : photo
            ? <div className="pm-flight-player ai-stage flex justify-center"><div className="relative">
              <img className="block max-h-[52vh] max-w-full object-contain" src={photo} onError={() => setBrokenPhoto(true)} alt="Khung hình chứa phát hiện AI" />
              {overlay}
            </div></div> : <p role="status">Đang đọc ảnh khung hình…</p>)
            : <FlightClipPlayer key={evidence.clip.clipId} fileId={evidence.clip.videoFileId} session={session}
              version={evidence.trace.sourceVideoFileVersion!} timestampMs={evidence.trace.timestampMs!} sourceAspect={ratio}
              onTime={setTime} paused={paused} overlay={ratio && Math.abs(visibleTime * 1000 - evidence.trace.timestampMs!) <= 250 ? overlay : undefined} />}
        </>}
        <div className="pm-flight-tools pm-flight-ai-tools">
          {navigation}
          {evidence && <div className="flex flex-wrap gap-2">
            <button type="button" className="btn pm-flight-choice" disabled={!region(evidence.trace)} aria-pressed={showRegion}
              onClick={toggleRegion}><Scan size={16} aria-hidden="true" />Vùng AI</button>
            {located && <button type="button" className="btn" aria-expanded={mapOpen} aria-controls={mapId}
              onClick={() => setMapOpen(value => !value)}><Map size={16} aria-hidden="true" />Bản đồ<ChevronDown size={14} aria-hidden="true" /></button>}
          </div>}
        </div>
        {evidence && <>
          {!located && <p className="pm-flight-meta">Chưa có tọa độ hợp lệ cho ứng viên này.</p>}
          {located && <>
            <p className="pm-flight-meta">GPS {point.latitude!.toFixed(6)}, {point.longitude!.toFixed(6)}
              {Number.isFinite(point.accuracyMeters) && point.accuracyMeters! >= 0 && ' · ±' + point.accuracyMeters + ' m'}</p>
            <div id={mapId} className="map-shell" hidden={!mapOpen}>
              {mapOpen && <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
                <RoutingMapView gps={{ lat: point.latitude!, lng: point.longitude! }} company={false}
                  selectionKey={row.candidateId!} focus={null} />
              </Suspense>}
            </div>
          </>}
          {clipFrames.length > 0 && <div className="space-y-2">
            <div className="pm-flight-head">
              <h2 className="pm-flight-list-title">Khung hình</h2>
              <span className="pm-flight-meta">{clipFrames.length} khung đã tải</span>
            </div>
            <div className="film" role="group" aria-label="Khung hình trong clip hiện hành">
              {clipFrames.slice(start, start + 3).map(item => <button type="button" key={item.candidateId} className="btn pm-flight-choice"
              aria-current={playbackFrame?.candidateId === item.candidateId ? 'true' : undefined}
              aria-pressed={item.candidateId === row.candidateId}
              onClick={() => onSelect(item)}>
                <Thumbnail session={session} projectId={projectId} trace={item.trace!} />
                <span><strong>{flightTime(item.trace!.timestampMs! / 1000)}</strong>
                <small>{typeLabel(item.code)}</small></span>
              </button>)}
            </div>
          </div>}
        </>}
    </section>
    <aside className="panel pm-flight-panel ai-verdict" aria-label="Quyết định thẩm định">
      <div className="border-b border-[var(--line)] pb-3">
        <p className="pm-flight-meta tabular-nums">Ứng viên {rows.indexOf(row) + 1}</p>
        <h2 className="text-lg font-semibold">{typeLabel(row.code)}</h2>
      </div>
      {!source.isError && row.sourceStatus === 'READY' && source.data?.tag ? <FlightCandidateDecision key={row.version} row={row} session={session} projectId={projectId}
        tag={source.data.tag} refreshing={source.isFetching} updateDraft={updateDraft} onSourceUnavailable={onSourceUnavailable} />
        : <p role="status" className="pm-flight-locked text-sm">Chưa thể thay đổi quyết định của ứng viên này.</p>}
    </aside>
  </div>
}
