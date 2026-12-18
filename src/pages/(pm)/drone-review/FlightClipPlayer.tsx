import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Play, Pause } from 'lucide-react'
import { selectPm12Session, type Pm12Session } from '../../../api/pm12'
import { readFlightClip, retryFlightClip } from '../../../api/services/pm12FlightMedia'
import { flightError, type FlightMission } from '../../../api/services/pm12FlightService'
import { useAuthStore } from '../../../store/authStore'

export function flightTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  return [Math.floor(whole / 60), whole % 60].map(value => String(value).padStart(2, '0')).join(':')
}

interface FlightClipPlayerProps {
  fileId: string; version?: string; session: Pm12Session; timestampMs?: number; overlay?: React.ReactNode; sourceAspect?: number
  onSeen?: (seen: boolean) => void; onTime?: (seconds: number) => void; paused?: boolean
}

export function FlightClipPlayer(props: FlightClipPlayerProps) {
  const { session, fileId, version } = props
  const current = useAuthStore(state => {
    const active = selectPm12Session(state)
    return !!active && session.every((value, index) => active[index] === value)
  })
  return current ? <FlightPreview key={JSON.stringify([...session, fileId, version])} {...props} /> : null
}

const previewGenerating = (status: string | undefined) => status === 'PENDING' || status === 'PROCESSING'

function FlightPreview({ fileId, version, session, timestampMs, overlay, sourceAspect, onSeen, onTime, paused }: FlightClipPlayerProps) {
  const client = useQueryClient()
  const video = useRef<HTMLVideoElement>(null)
  const retryRequest = useRef<AbortController | null>(null)
  const checkedAbsent = useRef(false)
  const recoveredPlayback = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState('')
  const stream = useQuery({
    queryKey: ['b6-clip', ...session, fileId, version], retry: false, gcTime: 0, staleTime: 0,
    queryFn: async ({ signal }) => {
      const preview = await readFlightClip(fileId, signal, version)
      if (preview.status === 'ABSENT' && version === undefined && !checkedAbsent.current) {
        checkedAbsent.current = true
        // W33 owns the selected clip. Match its active read by session and current file.
        const missions = client.getQueryCache().findAll({
          queryKey: ['b6-mission', ...session], type: 'active',
          predicate: query => (query.state.data as { mission: FlightMission } | undefined)
            ?.mission.clips.some(clip => clip.videoFileId === fileId) === true,
        })
        if (!missions.length) return preview
        await client.refetchQueries({
          type: 'active', predicate: query => missions.includes(query),
        }, { cancelRefetch: false, throwOnError: true })
        signal.throwIfAborted()
        const stillCurrent = missions.some(query => (query.state.data as { mission: FlightMission } | undefined)
          ?.mission.clips.some(clip => clip.videoFileId === fileId))
        if (!stillCurrent) return preview
        return readFlightClip(fileId, signal, version)
      }
      return preview
    },
    refetchInterval: query => previewGenerating(query.state.data?.status) && query.state.status !== 'error'
      ? Math.min(15_000, 2_000 * 2 ** Math.min(3, query.state.dataUpdateCount - 1)) : false,
  })
  useEffect(() => () => retryRequest.current?.abort(), [])
  useEffect(() => {
    if (stream.isError || (stream.data && stream.data.status !== 'READY')) onSeen?.(false)
  }, [stream.isError, stream.data, onSeen])
  const seek = (element: HTMLVideoElement, time: number) => {
    if (Number.isFinite(element.duration)) element.currentTime = Math.min(element.duration, Math.max(0, time))
  }
  useEffect(() => {
    const element = video.current
    if (element && timestampMs !== undefined) {
      element.pause()
      seek(element, timestampMs / 1000)
    }
  }, [timestampMs])
  useEffect(() => { if (paused) video.current?.pause() }, [paused])

  const toggle = async () => {
    const element = video.current
    if (!element) return
    if (!element.paused) { element.pause(); return }
    if (element.ended) seek(element, 0)
    try { await element.play() } catch {
      if (video.current === element) setError('Không phát được đoạn quay.')
    }
  }
  const resetPlayback = () => {
    setError('')
    setPlaying(false)
    setDuration(0)
    setSeconds(0)
    onSeen?.(false)
  }
  const reread = () => {
    recoveredPlayback.current = false
    checkedAbsent.current = false
    resetPlayback()
    void stream.refetch()
  }
  const regenerate = async () => {
    if (retryRequest.current) return
    const controller = new AbortController()
    retryRequest.current = controller
    setRetrying(true)
    setRetryError('')
    resetPlayback()
    try {
      await retryFlightClip(fileId, controller.signal)
      if (!controller.signal.aborted) {
        recoveredPlayback.current = false
        await stream.refetch()
      }
    } catch (failure) {
      if (!controller.signal.aborted) setRetryError(flightError(failure))
    } finally {
      retryRequest.current = null
      if (!controller.signal.aborted) setRetrying(false)
    }
  }
  const playbackFailed = () => {
    resetPlayback()
    if (recoveredPlayback.current) {
      setError('Không đọc được nội dung bản xem nhanh.')
      return
    }
    recoveredPlayback.current = true
    void stream.refetch()
  }
  if (retrying || previewGenerating(stream.data?.status) && !stream.isError) {
    return <p role="status" className="rg-empty">Đang tạo bản xem nhanh…</p>
  }
  if (stream.isPending || stream.isFetching) return <p role="status" className="rg-empty">Đang kiểm tra quyền và bản xem nhanh…</p>
  if (stream.isError || error) return <div className="space-y-2">
    <p role="alert">{error || flightError(stream.error)}</p>
    <button type="button" className="btn" onClick={reread}>Đọc lại video</button>
  </div>
  if (stream.data?.status === 'ABSENT') return <div className="space-y-2">
    <p role="status">Chưa có bản xem nhanh.</p>
    <button type="button" className="btn" onClick={reread}>Đọc lại video</button>
  </div>
  if (stream.data?.status === 'FAILED') return <div className="space-y-2">
    <p role="alert">Không tạo được bản xem nhanh.</p>
    {retryError && <p role="alert">{retryError}</p>}
    {version === undefined && <button type="button" className="btn" onClick={() => void regenerate()}>Thử tạo lại bản xem nhanh</button>}
  </div>
  if (stream.data?.status !== 'READY') return null
  return <div className={timestampMs === undefined ? 'pm-flight-player' : 'pm-flight-player ai-stage'}>
    <div className="bg-black">
      <div className="relative mx-auto max-w-full overflow-hidden"
      style={sourceAspect ? { aspectRatio: sourceAspect, width: 'min(100%, ' + 52 * sourceAspect + 'vh)' } : undefined}>
      <video ref={video} className={sourceAspect ? 'block h-full w-full object-contain' : 'block w-full max-h-[52vh]'} src={stream.data.stream.url}
        crossOrigin="use-credentials"
        playsInline preload="metadata" aria-label="Đoạn quay hiện hành"
        onLoadedMetadata={event => {
          const element = event.currentTarget
          setDuration(Number.isFinite(element.duration) ? element.duration : 0)
          if (timestampMs !== undefined) seek(element, timestampMs / 1000)
        }}
        onTimeUpdate={event => {
          const time = event.currentTarget.currentTime
          setSeconds(time)
          onTime?.(time)
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onPlaying={() => onSeen?.(true)}
        onError={playbackFailed} />
      {overlay}
      </div>
    </div>
    <div className={timestampMs === undefined ? 'pm-flight-player-controls' : 'pm-flight-player-controls clip-bar'} aria-label="Điều khiển đoạn quay" role="group">
      <button type="button" aria-label={playing ? 'Tạm dừng đoạn quay' : 'Phát đoạn quay'} className="btn min-h-11 min-w-11"
        onClick={() => void toggle()}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
      <input type="range" className="min-w-0 flex-1" aria-label="Tua đoạn quay" min={0} max={duration || 1} step={0.01}
        value={duration ? Math.min(seconds, duration) : 0} disabled={!duration}
        onChange={event => {
          if (video.current) {
            video.current.pause()
            seek(video.current, Number(event.target.value))
            setSeconds(video.current.currentTime)
          }
        }} />
      <span className="text-xs tabular-nums">{flightTime(seconds)} / {duration ? flightTime(duration) : '—'}</span>
    </div>
  </div>
}
