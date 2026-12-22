import { Film, MonitorPlay, VideoOff } from 'lucide-react'
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sourceVideoService, sourceVideosOf, SourceVideoError, type SourceVideoPreview, type SourceVideoStream, type SourceVideoRef } from '../../../api/services/sourceVideoService'
import { Empty, Feedback, PanelButton, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { BackgroundRefreshPill, MediaLoadingOverlay } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

const videoErrorText = (error: SourceVideoError) => ({ pending: "Tệp chưa được xác minh.", forbidden: "Bạn không có quyền đọc video.", auth: "Phiên đăng nhập không còn hiệu lực.", "not-found": "Không tìm thấy video.", storage: "Kho lưu trữ video tạm thời không khả dụng.", integrity: "Tệp video không vượt qua kiểm tra tính toàn vẹn.", mime: "Tệp có định dạng không phù hợp.", size: "Tệp vượt giới hạn cho phép.", timeout: "Quá thời gian đọc video.", network: "Mất kết nối khi đọc video.", transport: "Chưa thể kết nối đến nguồn video.", aborted: "Đã dừng đọc video.", other: "Không đọc được video nguồn." }[error.kind])

const mb = (n?: number) => (typeof n !== 'number' ? '—' : n < 1048576 ? `${(n / 1024).toFixed(1).replace('.', ',')} KB` : `${(n / 1048576).toFixed(2).replace('.', ',')} MB`)
const videoFormatLabel = (mediaType?: string | null) => {
  if (!mediaType) return 'Video'
  const lower = mediaType.toLowerCase()
  if (lower.includes('mp4')) return 'MP4'
  if (lower.includes('webm')) return 'WebM'
  if (lower.includes('quicktime') || lower.includes('mov')) return 'MOV'
  return 'Video'
}
const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '—')
const MEDIA_ERROR: Record<number, string> = {
  1: 'Trình phát bị hủy tải.',
  2: 'Lỗi mạng khi trình phát đọc video.',
  3: 'Trình duyệt không giải mã được video.',
  4: 'Trình phát không đọc được video này.',
}

/**
 * Phát bản xem trước của video khảo sát, với thao tác mở và tải tệp nguồn riêng.
 * Dùng `key={datasetId}` ở nơi gọi để hủy tải khi đổi bản nộp.
 */
export const SourceVideoPanel: React.FC<{ sourceFiles: SourceVideoRef[]; versionNo?: number | null }> = ({ sourceFiles, versionNo }) => {
  const videos = sourceVideosOf(sourceFiles)
  const [openId, setOpenId] = useState('')
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState<SourceVideoPreview | null>(null)
  const [loaded, setLoaded] = useState<SourceVideoStream | null>(null)
  const [error, setError] = useState('')
  const [mediaError, setMediaError] = useState('')
  const [duration, setDuration] = useState<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const loadedRef = useRef<SourceVideoStream | null>(null)
  const epoch = useAuthStore((s) => s.authEpoch)
  const role = useAuthStore((s) => s.user?.role)
  const canRetry = role === RoleCode.PROJECT_MANAGER || role === RoleCode.SUPERVISOR
  const player = loaded ?? (preview?.status === 'READY' ? preview.stream : null)
  const playerUrl = player?.url
  const preparing = preview?.status === 'PENDING' || preview?.status === 'PROCESSING'
  const activeVideo = videos.find((video) => video.fileId === openId)

  const release = useCallback(() => {
    abortRef.current?.abort(); abortRef.current = null
    loadedRef.current?.release(); loadedRef.current = null
  }, [])
  const close = useCallback(() => {
    release(); setOpenId(''); setLoaded(null); setPreview(null); setLoading(false); setError(''); setMediaError(''); setDuration(null)
  }, [release])
  // Rời panel / đổi bản nộp (key) / đổi phiên đăng nhập: hủy request và giải phóng blob, không giữ video cũ.
  useEffect(() => () => release(), [release])
  useEffect(() => { close() }, [epoch, close])

  const open = useCallback(async (ref: SourceVideoRef, mode: 'preview' | 'original' | 'retry' | 'refresh' | 'diagnose' = 'preview') => {
    if (mode === 'retry' && abortRef.current) return
    release()
    if (mode !== 'refresh' && mode !== 'diagnose') {
      if (mode !== 'retry') setPreview(null)
      setLoaded(null); setMediaError(''); setDuration(null)
      setLoading(true)
    }
    setError(''); setOpenId(ref.fileId)
    const ctl = new AbortController(); abortRef.current = ctl
    const stale = () => ctl.signal.aborted || useAuthStore.getState().authEpoch !== epoch
    try {
      if (mode === 'original') {
        const stream = await sourceVideoService.openStream(ref, ctl.signal)
        if (stale()) { stream.release(); return }
        loadedRef.current = stream; setLoaded(stream)
      } else {
        const result = await sourceVideoService.openPreview(ref, ctl.signal, mode === 'retry', mode === 'diagnose')
        if (stale()) return
        if (result.status !== 'READY') { setMediaError(''); setDuration(null) }
        setPreview(result)
      }
    } catch (e) {
      if (stale()) return
      console.warn('Survey video playback:', e)
      if (mode !== 'retry') setPreview(null)
      setMediaError('')
      setError(e instanceof SourceVideoError && e.kind !== 'other'
        ? videoErrorText(e)
        : mode === 'original' ? 'Không đọc được video nguồn.'
          : mode === 'retry' ? 'Không thể yêu cầu tạo lại bản xem trước.' : 'Không đọc được bản xem trước.')
    } finally {
      if (abortRef.current === ctl) {
        abortRef.current = null
        setLoading(false)
      }
    }
  }, [epoch, release])

  useEffect(() => {
    if (!activeVideo || !preparing) return
    const timer = window.setTimeout(() => { void open(activeVideo, 'refresh') }, 5000)
    return () => window.clearTimeout(timer)
  }, [activeVideo, open, preparing, preview])

  // Tải toàn tệp và kiểm SHA-256 trước khi chuyển cho trình tải của trình duyệt.
  const [downloading, setDownloading] = useState('')
  const [dlError, setDlError] = useState<SourceVideoError | null>(null)
  const downloadAbortRef = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    setDownloading(''); setDlError(null)
    return () => {
      downloadAbortRef.current?.abort()
      downloadAbortRef.current = null
    }
  }, [epoch])
  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    if (!video || !playerUrl) return
    // React StrictMode may detach and reattach this ref without setting JSX props again.
    video.src = playerUrl
    return () => {
      video.removeAttribute('src')
      video.load()
    }
  }, [playerUrl])
  const download = async (ref: SourceVideoRef) => {
    if (downloadAbortRef.current) return
    const ctl = new AbortController()
    downloadAbortRef.current = ctl
    const stale = () => ctl.signal.aborted || useAuthStore.getState().authEpoch !== epoch
    setDownloading(ref.fileId); setDlError(null)
    try {
      const v = await sourceVideoService.loadBlob(ref, ctl.signal)
      if (stale()) { v.release(); return }
      setTimeout(() => v.release(), 10000)
      const a = document.createElement('a')
      a.href = v.url; a.download = `video-nguon-${ref.fileId.slice(0, 8)}.${/webm/i.test(v.mediaType) ? 'webm' : /quicktime/i.test(v.mediaType) ? 'mov' : 'mp4'}`
      document.body.appendChild(a); a.click(); a.remove()
    } catch (e) {
      if (!stale()) setDlError(e instanceof SourceVideoError ? e : new SourceVideoError('other', (e as Error).message))
    } finally {
      if (downloadAbortRef.current === ctl) {
        downloadAbortRef.current = null
        setDownloading('')
      }
    }
  }
  return (
    <div className="space-y-3" data-testid="source-video-panel">
      <SectionTitle icon={<Film aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Video nguồn của bản nộp{typeof versionNo === 'number' ? ` · bản ${versionNo}` : ''}</SectionTitle>
      {dlError && <Feedback error={videoErrorText(dlError)} />}
      {videos.length === 0 ? (
        <Empty icon={<VideoOff aria-hidden="true" size={18} className="text-[var(--accent-ink)] shrink-0" />}>Chưa có video nguồn trong bản nộp</Empty>
      ) : (
        <ul className="space-y-2" data-testid="source-video-list">
          {videos.map((f) => {
            const active = openId === f.fileId
            return (
              <li key={f.fileId} className={`rounded-lg border px-3 py-2 transition-colors ${active ? 'border-[var(--border-strong)] bg-[var(--accent-subtle)]' : 'border-[var(--border)] bg-[var(--surface-raised)]'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="rg-panel-icon !h-7 !w-7"><MonitorPlay aria-hidden="true" size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--foreground)] truncate">{active && loaded?.fileName ? loaded.fileName : "Video nguồn"}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Pill tone="neutral">Video khảo sát</Pill>
                      <span>{videoFormatLabel(f.mediaType)}</span><span>·</span><span className="tabular-nums">{mb(f.sizeBytes)}</span>
                    </p>
                  </div>
                  {active
                    ? <PanelButton onClick={close} aria-label="Đóng video nguồn">{loading ? 'Hủy tải' : 'Đóng'}</PanelButton>
                    : <PanelButton variant="primary" disabled={loading} onClick={() => { void open(f) }} aria-label="Xem video nguồn">Xem video nguồn</PanelButton>}
                  <PanelButton disabled={!!downloading} onClick={() => { void download(f) }} aria-label="Tải tệp nguồn">{downloading === f.fileId ? 'Đang tải…' : 'Tải tệp nguồn'}</PanelButton>
                </div>
                {active && (
                  <div className="mt-3 space-y-2">
                    {loading && (
                      <MediaLoadingOverlay
                        label="Đang kiểm tra quyền và mở luồng phát..."
                        hint="Đang nạp siêu dữ liệu video nguồn"
                        onCancel={close}
                        cancelLabel="Hủy tải"
                      />
                    )}
                    {error && <Feedback error={error} />}
                    {preparing && <BackgroundRefreshPill label="Đang chuẩn bị bản xem trước video..." />}
                    {preview?.status === 'ABSENT' && <p className="text-xs text-slate-500">Chưa có bản xem trước cho video này.</p>}
                    {!loading && !error && preview?.status === 'FAILED' && <Feedback error="Không tạo được bản xem trước." />}
                    {!loading && (player || preview?.status === 'ABSENT' || preview?.status === 'FAILED' || error) && (
                      <div className="flex flex-wrap gap-2">
                        {loaded
                          ? <PanelButton onClick={() => { void open(f) }}>Mở bản xem trước</PanelButton>
                          : <PanelButton onClick={() => { void open(f, 'original') }}>Mở video gốc</PanelButton>}
                        {preview?.status === 'FAILED' && canRetry && <PanelButton onClick={() => { void open(f, 'retry') }}>Thử tạo lại bản xem trước</PanelButton>}
                        {(error || (mediaError && !loaded)) && preview?.status !== 'FAILED' && <PanelButton onClick={() => { void open(f) }}>Đọc lại bản xem trước</PanelButton>}
                      </div>
                    )}
                    {player && (
                      <>
                        <video
                          key={player.url}
                          ref={attachVideo}
                          data-testid="source-video-player"
                          controls
                          preload="metadata"
                          playsInline
                          className="w-full max-h-[420px] rounded-lg bg-black"
                          onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); setMediaError('') }}
                          onError={(e) => {
                            const playerError = e.currentTarget.error
                            if (!playerError) return
                            console.warn('Survey video media error:', playerError.code, playerError.message)
                            setMediaError(MEDIA_ERROR[playerError.code] || 'Không phát được video.')
                            // The media element does not expose the HTTP status. Recheck preview metadata and Range.
                            if (!loaded && !abortRef.current) void open(f, 'diagnose')
                          }}
                        />
                        {mediaError && <Feedback error={mediaError} />}
                        <p className="text-[11px] text-slate-500" data-testid="source-video-info">
                          {loaded ? 'Video gốc' : 'Bản xem trước'} · {duration !== null ? `Thời lượng ${clock(duration)} · ` : ''}{mb(player.sizeBytes)}
                          {player.rangeSupported === false && ' · Tua có thể phải chờ tải.'}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
