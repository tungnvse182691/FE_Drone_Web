import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sourceVideoService, sourceVideosOf, SourceVideoError, type SourceVideoStream, type SourceVideoRef } from '../../../api/services/sourceVideoService'
import { Empty, Feedback, PanelButton, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { Icon } from '../../../components/ui/Icon'
import { useAuthStore } from '../../../store/authStore'

const videoErrorText = (error: SourceVideoError) => ({ pending: "Tệp chưa được xác minh.", forbidden: "Bạn không có quyền đọc video.", auth: "Phiên đăng nhập không còn hiệu lực.", "not-found": "Không tìm thấy video.", storage: "Kho lưu trữ video tạm thời không khả dụng.", integrity: "Tệp video không vượt qua kiểm tra tính toàn vẹn.", mime: "Tệp có định dạng không phù hợp.", size: "Tệp vượt giới hạn cho phép.", timeout: "Quá thời gian đọc video.", network: "Mất kết nối khi đọc video.", transport: "Chưa thể kết nối đến nguồn video.", aborted: "Đã dừng đọc video.", other: "Không đọc được video nguồn." }[error.kind])

const mb = (n?: number) => (typeof n !== 'number' ? '—' : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`)
const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '—')
const MEDIA_ERROR: Record<number, string> = {
  1: 'Trình phát bị hủy tải.',
  2: 'Lỗi mạng khi trình phát đọc video.',
  3: 'Trình duyệt không giải mã được video (hỏng dữ liệu hoặc codec không hỗ trợ).',
  4: 'Trình duyệt không hỗ trợ định dạng/codec của video này (MIME video/mp4 không bảo đảm codec tương thích).',
}

/**
 * Video nguồn của bản nộp (SURVEY_VIDEO) — chỉ đọc. Không tạo dataset/job/đánh giá/baseline khi xem.
 * Phát bằng thẻ <video> thật, tải toàn tệp qua sourceVideoService khi người dùng chọn tải.
 * Dùng `key={datasetId}` ở nơi gọi để đổi bản nộp thì hủy tải và giải phóng ObjectURL.
 */
export const SourceVideoPanel: React.FC<{ sourceFiles: SourceVideoRef[]; versionNo?: number | null }> = ({ sourceFiles, versionNo }) => {
  const videos = sourceVideosOf(sourceFiles)
  const [openId, setOpenId] = useState('')
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<{ loaded: number; total: number | null } | null>(null)
  const [loaded, setLoaded] = useState<SourceVideoStream | null>(null)
  const [error, setError] = useState<SourceVideoError | null>(null)
  const [mediaError, setMediaError] = useState('')
  const [duration, setDuration] = useState<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const loadedRef = useRef<SourceVideoStream | null>(null)
  const epoch = useAuthStore((s) => s.authEpoch)

  const release = useCallback(() => {
    abortRef.current?.abort(); abortRef.current = null
    loadedRef.current?.release(); loadedRef.current = null
  }, [])
  const close = useCallback(() => {
    release(); setOpenId(''); setLoaded(null); setLoading(false); setProgress(null); setError(null); setMediaError(''); setDuration(null)
  }, [release])
  // Rời panel / đổi bản nộp (key) / đổi phiên đăng nhập: hủy request và giải phóng blob, không giữ video cũ.
  useEffect(() => () => release(), [release])
  useEffect(() => { close() }, [epoch, close])

  const open = async (ref: SourceVideoRef) => {
    release(); setLoaded(null); setError(null); setMediaError(''); setDuration(null); setProgress(null)
    setOpenId(ref.fileId); setLoading(true)
    const ctl = new AbortController(); abortRef.current = ctl
    try {
      const v = await sourceVideoService.openStream(ref, ctl.signal)
      if (ctl.signal.aborted || useAuthStore.getState().authEpoch !== epoch) { v.release(); return }
      loadedRef.current = v; setLoaded(v)
    } catch (e) {
      if (ctl.signal.aborted || useAuthStore.getState().authEpoch !== epoch) return
      setError(e instanceof SourceVideoError ? e : new SourceVideoError('other', (e as Error).message))
    } finally {
      if (abortRef.current === ctl) setLoading(false)
    }
  }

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
    if (!video) return
    return () => {
      video.removeAttribute('src')
      video.load()
    }
  }, [])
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
  const pct = progress?.total ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : null
  return (
    <div className="space-y-3" data-testid="source-video-panel">
      <SectionTitle icon="movie">Video nguồn của bản nộp{typeof versionNo === 'number' ? ` · bản ${versionNo}` : ''}</SectionTitle>
      {dlError && <Feedback error={videoErrorText(dlError)} />}
      {videos.length === 0 ? (
        <Empty icon="videocam_off">Chưa có video nguồn trong bản nộp</Empty>
      ) : (
        <ul className="space-y-2" data-testid="source-video-list">
          {videos.map((f) => {
            const active = openId === f.fileId
            return (
              <li key={f.fileId} className={`rounded-lg border px-3 py-2 ${active ? 'border-brand-navy bg-brand-surfaceAlt' : 'border-brand-border bg-white'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="rg-panel-icon !h-7 !w-7"><Icon name="smart_display" size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-brand-dark truncate">{active && loaded?.fileName ? loaded.fileName : "Video nguồn"}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Pill tone="neutral">Video khảo sát</Pill>
                      <span>{f.mediaType || 'MIME chưa rõ'}</span><span>·</span><span>{mb(f.sizeBytes)}</span>
                    </p>
                  </div>
                  {active && (loading || loaded || error)
                    ? <PanelButton onClick={close} aria-label="Đóng video nguồn">{loading ? 'Hủy tải' : 'Đóng'}</PanelButton>
                    : <PanelButton variant="primary" disabled={loading} onClick={() => { void open(f) }} aria-label="Xem video nguồn">Xem video nguồn</PanelButton>}
                  <PanelButton disabled={!!downloading} onClick={() => { void download(f) }} aria-label="Tải tệp nguồn">{downloading === f.fileId ? 'Đang tải…' : 'Tải tệp nguồn'}</PanelButton>
                </div>
                {active && (
                  <div className="mt-3 space-y-2">
                    {loading && (
                      <div role="status" className="space-y-1">
                        <p className="text-[11px] text-slate-500">Đang kiểm tra quyền và mở luồng phát (HTTP Range)…</p>
                      </div>
                    )}
                    {error && <Feedback error={videoErrorText(error)} />}
                    {loaded && (
                      <>
                        <video
                          key={loaded.url}
                          ref={attachVideo}
                          data-testid="source-video-player"
                          src={loaded.url}
                          controls
                          preload="metadata"
                          playsInline
                          className="w-full max-h-[420px] rounded-lg bg-black"
                          onLoadedMetadata={(e) => setDuration((e.currentTarget as HTMLVideoElement).duration)}
                          onError={(e) => setMediaError(MEDIA_ERROR[(e.currentTarget as HTMLVideoElement).error?.code ?? 0] || 'Không phát được video.')}
                        />
                        {mediaError && <Feedback error={mediaError} />}
                        <p className="text-[11px] text-slate-500" data-testid="source-video-info">
                          {duration !== null ? `Thời lượng ${clock(duration)} · ` : ''}{mb(loaded.sizeBytes)} · {loaded.rangeSupported ? 'Phát dần qua HTTP Range.' : 'Máy chủ chưa xác nhận HTTP Range. Tua có thể phải chờ tải.'} Tua bằng thanh điều khiển của video (không phải timeline khung AI). Xem video không tạo đánh giá, baseline hay job. "Tải tệp nguồn" tải toàn tệp và kiểm tra tính toàn vẹn.</p>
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
