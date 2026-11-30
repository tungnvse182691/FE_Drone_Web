import { useAuthStore } from '../../../store/authStore'
import { apiClient } from '../../../api/client'
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Icon } from '../../../components/ui/Icon'
import { AIDetectionItem } from './types'
import { detectionLocation } from './detectionLocation'

export interface MissionViewportProps {
  isPlaying: boolean
  pauseAtDetection: boolean
  setIsPlaying: (value: boolean) => void
  playbackSpeed: number
  detectionSeek: number
  scrubSeek: { ms: number } | null
  onTimeChange: (value: number) => void
  onDuration: (value: number) => void
  viewerMode: 'ORTHO' | 'GIS_MAP'
  corridorMapContainerRef: React.RefObject<HTMLDivElement | null>
  isAiOverlayVisible: boolean
  detections: AIDetectionItem[]
  selectedDetectionId: string | null
  onSelectDetection: (item: AIDetectionItem) => void
  selectedItem?: AIDetectionItem | null
}

export const MissionViewport: React.FC<MissionViewportProps> = ({
  viewerMode,
  corridorMapContainerRef,
  isAiOverlayVisible,
  detections,
  selectedDetectionId,
  onSelectDetection,
  selectedItem, isPlaying, setIsPlaying, playbackSpeed, detectionSeek, scrubSeek, onTimeChange, onDuration, pauseAtDetection
}) => {
  const activeItem = selectedItem || detections.find((d) => d.id === selectedDetectionId) || null
  const location = detectionLocation(activeItem)
  const [imageErrorMap, setImageErrorMap] = useState<Record<string, boolean>>({})

  const handleImageError = (id: string) => {
    setImageErrorMap((prev) => ({ ...prev, [id]: true }))
  }

  const epoch = useAuthStore(state => state.authEpoch)
  const videoId = activeItem?.sourceVideoFileId
  const videoKey = JSON.stringify([epoch, activeItem?.projectId, activeItem?.datasetVersionId, activeItem?.jobId,
    activeItem?.workId, activeItem?.runId, videoId])
  const [missedFrame, setMissedFrame] = useState<{ key: string; item: AIDetectionItem } | null>(null)
  const stillItem = missedFrame?.key === videoKey ? missedFrame.item : activeItem
  const fileId = stillItem?.frameFileId
  const fileVersion = stillItem?.frameFileVersion
  const imageKey = `${epoch}:${fileId}:${fileVersion}`
  const [frame, setFrame] = useState<{ key: string; url: string } | null>(null)
  const [frameError, setFrameError] = useState('')
  useEffect(() => {
    const controller = new AbortController(); let objectUrl = ''
    setFrame(null); setFrameError('')
    if (!fileId || !fileVersion) return () => controller.abort()
    apiClient.get<Blob>(`/files/${encodeURIComponent(fileId)}/content`, {responseType:'blob',signal:controller.signal}).then(response => {
      if (controller.signal.aborted) return
      if (!['image/jpeg','image/png'].includes(response.data.type.split(';')[0])) throw new Error('Không phải ảnh')
      objectUrl = URL.createObjectURL(response.data); setFrame({key:imageKey,url:objectUrl})
    }).catch(() => { if (!controller.signal.aborted) setFrameError('Không thể tải ảnh nguồn trong phiên và quyền hiện tại.') })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [epoch, fileId, fileVersion])
  const frameUrl = frame?.key === imageKey ? frame.url : ''
  const isCurrentImgError = stillItem ? imageErrorMap[stillItem.id] : false

  const video = useRef<HTMLVideoElement>(null)
  const hasFrameClock = /\b(?:Headless)?Chrome\//.test(navigator.userAgent) &&
    typeof HTMLVideoElement.prototype.requestVideoFrameCallback === 'function'
  const [videoError, setVideoError] = useState('')
  const [readyVideo, setReadyVideo] = useState('')
  const [presented, setPresented] = useState<{ key: string; ms: number } | null>(null)
  const [selectedFrame, setSelectedFrame] = useState<string | null>(null)
  const [stillRect, setStillRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const stillImage = useRef<HTMLImageElement>(null)
  const [imageRect, setImageRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const seekVideo = useRef<(ms: number, detection?: boolean) => void>(() => {})
  const consumedScrubSeek = useRef(scrubSeek)
  const playbackScope = useMemo(() => detections.filter(d => videoId && activeItem?.workId && activeItem.jobId &&
    d.sourceVideoFileId === videoId && d.workId === activeItem.workId && d.jobId === activeItem.jobId &&
    d.projectId === activeItem.projectId && d.datasetVersionId === activeItem.datasetVersionId &&
    d.runId === activeItem.runId), [detections, videoKey])
  const frames = useMemo(() => {
    const byTime = new Map<number, AIDetectionItem[]>()
    for (const d of playbackScope) {
      const ms = d.timestampMs
      if (ms == null || !Number.isSafeInteger(ms) || ms < 0 || !d.frameFileId) continue
      const bucket = byTime.get(ms)
      if (bucket) bucket.push(d)
      else byTime.set(ms, [d])
    }
    return byTime
  }, [playbackScope])
  const markers = useMemo(() => [...frames.keys()].sort((a, b) => a - b), [frames])
  const frameOptions = useRef({ frames, markers, pauseAtDetection })
  frameOptions.current = { frames, markers, pauseAtDetection }
  const frameDetections = presented?.key === videoKey ? frames.get(presented.ms) : undefined
  // Distinct frame artifacts at the same millisecond cannot be distinguished by this contract.
  const visibleDetections = frameDetections?.every(d => d.frameFileId === frameDetections[0].frameFileId) ? frameDetections : []
  const selectedFrameConfirmed = presented?.key === videoKey && presented.ms === activeItem?.timestampMs &&
    visibleDetections.some(item => item.id === activeItem?.id)
  const useStill = !videoId || !!videoError || (!isPlaying && (missedFrame?.key === videoKey || selectedFrame === imageKey && !selectedFrameConfirmed))
  const stillDetections = stillItem && fileId ? playbackScope.filter(item => item.frameFileId === fileId && item.frameFileVersion === fileVersion) : []
  const drawnDetections = useStill ? frameUrl && !isCurrentImgError ? (stillDetections.length ? stillDetections : stillItem ? [stillItem] : []) : [] : visibleDetections
  const drawnRect = useStill ? stillRect : imageRect
  useLayoutEffect(() => {
    const image = stillImage.current
    if (!image) return
    const resize = () => {
      const { clientWidth, clientHeight, naturalWidth, naturalHeight } = image
      if (!naturalWidth || !naturalHeight) return
      const scale = Math.max(clientWidth / naturalWidth, clientHeight / naturalHeight)
      const width = naturalWidth * scale, height = naturalHeight * scale
      setStillRect({ left: (clientWidth - width) / 2, top: (clientHeight - height) / 2, width, height })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(image)
    image.addEventListener('load', resize)
    resize()
    return () => { observer.disconnect(); image.removeEventListener('load', resize) }
  }, [frameUrl, viewerMode, isCurrentImgError])
  const frameLimit = videoId && (!hasFrameClock
    ? 'Trình duyệt này chưa được xác minh cách đồng bộ mốc thời gian video với dữ liệu AI.'
    : !playbackScope.length || playbackScope.some(d => d.timestampMs == null || !Number.isSafeInteger(d.timestampMs) || d.timestampMs < 0 || !d.frameFileId || !d.rawBbox)
      ? 'Chưa đủ timestampMs, frameFileId, boundingBox hoặc tham chiếu job của phát hiện để vẽ trên video.'
      : frameDetections?.length && !visibleDetections.length ? 'Nhiều khung hình có cùng timestampMs. Máy chủ chưa cung cấp PTS chính xác hoặc chỉ số khung hình để phân biệt.' : '')

  useLayoutEffect(() => {
    setVideoError(''); setIsPlaying(false); setReadyVideo(''); setPresented(null); setImageRect(null)
    const element = video.current
    if (!element) return
    let alive = true, callback = 0
    // At loadeddata, before playback or seeking, Chromium exposes the demuxer
    // start via currentTime. FT95 subtracts that origin from the frame PTS.
    let origin: number | undefined = hasFrameClock ? undefined : 0
    let pending: { ms: number; detection: boolean } | undefined
    let lastFrameMs: number | undefined
    let frameDuringSeek: number | undefined
    let expectedDetectionMs: number | undefined
    let lastPlaybackMs: number | undefined
    let stoppedAtMs: number | undefined
    const resize = () => {
      const { clientWidth, clientHeight, videoWidth, videoHeight } = element
      if (!clientWidth || !clientHeight || !videoWidth || !videoHeight) return
      const scale = Math.max(clientWidth / videoWidth, clientHeight / videoHeight)
      const width = videoWidth * scale, height = videoHeight * scale
      setImageRect({ left: (clientWidth - width) / 2, top: (clientHeight - height) / 2, width, height })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    const clearFrame = () => {
      lastFrameMs = undefined
      frameDuringSeek = undefined
      setPresented(null)
    }
    const seek = (ms: number, detection = false) => {
      if (!Number.isFinite(ms) || ms < 0) return
      stoppedAtMs = detection ? ms : undefined
      if (origin === undefined || element.readyState < 1) { pending = { ms, detection }; return }
      if (detection && lastFrameMs === ms && !element.seeking) return
      const target = origin + ms / 1000
      if (target === element.currentTime) return
      clearFrame()
      expectedDetectionMs = detection && hasFrameClock ? ms : undefined
      element.currentTime = Math.min(Number.isFinite(element.duration) ? element.duration : target, target)
    }
    seekVideo.current = seek
    const applyPending = () => {
      if (!pending) return
      const target = pending
      pending = undefined
      seek(target.ms, target.detection)
    }
    const metadata = () => {
      resize()
      onDuration(Number.isFinite(element.duration) ? Math.max(1, element.duration * 1000) : 1)
      if (!hasFrameClock) applyPending()
    }
    const positionMs = () => origin === undefined ? undefined : (element.currentTime - origin) * 1000
    const timeUpdate = () => {
      const ms = positionMs()
      if (ms === undefined) return
      onTimeChange(Math.max(0, ms))
      if (element.paused || element.seeking) return
      const previous = lastPlaybackMs ?? ms
      lastPlaybackMs = ms
      if (!frameOptions.current.pauseAtDetection) return
      // If the browser skips presenting a marked frame, show its original AI image.
      const crossed = frameOptions.current.markers.find(mark => mark !== stoppedAtMs && previous <= mark && mark < ms)
      const item = crossed === undefined ? undefined : frameOptions.current.frames.get(crossed)?.find(hit => hit.rawBbox && hit.frameFileVersion)
      if (!item) return
      stoppedAtMs = crossed
      element.pause()
      if (crossed !== undefined && origin !== undefined) element.currentTime = origin + crossed / 1000
      setMissedFrame({ key: videoKey, item })
      setIsPlaying(false)
    }
    const startPlayback = () => { lastPlaybackMs = positionMs() }
    const present = (mediaTime: number) => {
      if (origin === undefined) return
      const ms = Math.round((mediaTime - origin) * 1000)
      if (ms === lastFrameMs) return
      lastFrameMs = ms
      const hits = frameOptions.current.frames.get(ms)
      if (!element.paused && frameOptions.current.pauseAtDetection && ms !== stoppedAtMs && hits?.length &&
          hits.every(item => item.frameFileId === hits[0].frameFileId) && hits.some(item => item.rawBbox)) {
        element.pause()
        stoppedAtMs = ms
        setIsPlaying(false)
      }
      flushSync(() => setPresented({ key: videoKey, ms }))
    }
    const loaded = () => {
      if (origin !== undefined || !element.paused || element.seeking || !Number.isFinite(element.currentTime)) return
      origin = element.currentTime
      const firstFrame = frameDuringSeek
      applyPending()
      setReadyVideo(videoKey)
      if (!element.seeking && firstFrame !== undefined) present(firstFrame)
    }
    const seeked = () => {
      lastPlaybackMs = positionMs()
      const mediaTime = frameDuringSeek
      const expected = expectedDetectionMs
      frameDuringSeek = undefined
      expectedDetectionMs = undefined
      // Chromium can present the target frame before it dispatches seeked.
      if (mediaTime !== undefined && origin !== undefined &&
          (expected === undefined || Math.round((mediaTime - origin) * 1000) === expected)) present(mediaTime)
    }
    const nextFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
      if (!alive || element !== video.current) return
      callback = element.requestVideoFrameCallback(nextFrame)
      if (origin === undefined || element.seeking) { frameDuringSeek = mediaTime; return }
      present(mediaTime)
    }
    element.addEventListener('loadedmetadata', metadata)
    element.addEventListener('loadeddata', loaded)
    element.addEventListener('resize', resize)
    element.addEventListener('timeupdate', timeUpdate)
    element.addEventListener('playing', startPlayback)
    element.addEventListener('seeking', clearFrame)
    element.addEventListener('seeked', seeked)
    element.addEventListener('emptied', clearFrame)
    if (hasFrameClock) callback = element.requestVideoFrameCallback(nextFrame)
    if (element.readyState >= 1) metadata()
    if (element.readyState >= 2) loaded()
    return () => {
      alive = false
      if (hasFrameClock) element.cancelVideoFrameCallback(callback)
      observer.disconnect()
      element.removeEventListener('loadedmetadata', metadata)
      element.removeEventListener('loadeddata', loaded)
      element.removeEventListener('resize', resize)
      element.removeEventListener('timeupdate', timeUpdate)
      element.removeEventListener('playing', startPlayback)
      element.removeEventListener('seeking', clearFrame)
      element.removeEventListener('seeked', seeked)
      element.removeEventListener('emptied', clearFrame)
      seekVideo.current = () => {}
    }
  }, [videoKey, viewerMode, hasFrameClock, onDuration, onTimeChange, setIsPlaying])

  useLayoutEffect(() => {
    if (!activeItem || viewerMode !== 'ORTHO') return
    video.current?.pause()
    setIsPlaying(false)
    setMissedFrame(null)
    setSelectedFrame(`${epoch}:${activeItem.frameFileId}:${activeItem.frameFileVersion}`)
    if (activeItem.timestampMs != null) seekVideo.current(activeItem.timestampMs, true)
  }, [videoKey, viewerMode, activeItem?.id, activeItem?.timestampMs, activeItem?.frameFileId, activeItem?.frameFileVersion, detectionSeek, setIsPlaying])
  useLayoutEffect(() => {
    if (scrubSeek && scrubSeek !== consumedScrubSeek.current) {
      setSelectedFrame(null)
      setMissedFrame(null)
      seekVideo.current(scrubSeek.ms)
    }
    consumedScrubSeek.current = scrubSeek
  }, [scrubSeek])

  useEffect(() => {
    const element = video.current
    if (!element) return
    let active = true
    element.playbackRate = playbackSpeed
    if (isPlaying && (!hasFrameClock || readyVideo === videoKey)) {
      setSelectedFrame(null)
      setMissedFrame(null)
      void element.play().catch(() => {
        if (!active || element !== video.current) return
        setVideoError('Không phát được video nguồn trong phiên hiện tại.')
        setIsPlaying(false)
      })
    } else element.pause()
    return () => { active = false }
  }, [isPlaying, playbackSpeed, videoKey, viewerMode, setIsPlaying, readyVideo, hasFrameClock])

  return (
    <div className="relative w-full aspect-[16/10] bg-slate-900 overflow-hidden select-none group">
      {viewerMode === 'GIS_MAP' ? (
        <div className="w-full h-full relative">
          <div ref={corridorMapContainerRef} className="w-full h-full" />
          <div className="absolute top-3 left-3 bg-black/85 backdrop-blur-md px-3.5 py-2 rounded-xl text-white font-mono text-[11px] border border-white/10 z-10 pointer-events-none shadow-lg">
            <div className="flex items-center gap-1.5 font-bold text-[#C9A227]">
              <Icon name="flight_takeoff" size={14} />
              <span>Hành lang bay Drone{location ? ` · ${location}` : ''}</span>
            </div>
            <div className="text-slate-300 text-[10px] mt-0.5">
              {detections.length} điểm phát hiện AI được ghim trực tiếp theo tọa độ WGS84 • Bấm marker để xem chi tiết
            </div>
          </div>
        </div>
      ) : activeItem ? (
        <>
          {(!frameUrl || isCurrentImgError) && <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-slate-400 gap-2"><Icon name="image_not_supported" size={32} /><p className="text-xs">{frameError || 'Chưa có bằng chứng hình ảnh được phép đọc.'}</p></div>}
          {/* Ảnh trích xuất không ảnh Drone thực tế (Nếu load thành công sẽ phủ lên nền) */}
          {!isCurrentImgError && frameUrl && (
            <img
              ref={stillImage}
              key={activeItem.id}
              alt={`Khung hình trích xuất mặt đường ${activeItem.code}`}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity animate-in fade-in ${useStill ? 'z-[1]' : ''}`}
              src={frameUrl}
              onError={() => { if (stillItem) handleImageError(stillItem.id) }}
            />
          )}

          {videoId && <video key={videoKey} ref={video}
            src={`/api/v1/files/${encodeURIComponent(videoId)}/content`} poster={frameUrl || undefined}
            className="absolute inset-0 w-full h-full object-cover" playsInline preload="auto"
            onEnded={() => setIsPlaying(false)}
            onError={() => { setPresented(null); setVideoError('Không tải được video nguồn trong phiên hiện tại.'); setIsPlaying(false) }} />}
          {videoError && <p role="alert" className="absolute bottom-10 left-3 text-xs text-white bg-slate-900">{videoError}</p>}
          {/* Vignette Shadow Overlay trắc địa */}
          <div className="absolute inset-0 z-[2] bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none"></div>

          {/* Huy hiệu thông tin trích xuất góc trên bên trái */}
          <div className="absolute top-3 left-3 z-[3] bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg px-3 py-1.5 text-white flex items-center gap-2 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-mono text-xs font-bold text-[#FEF08A]">{activeItem.code}</span>
            {location && <span className="text-xs font-semibold">{location}</span>}
            {isCurrentImgError && (
              <span className="text-[10px] text-amber-300 bg-amber-950/70 border border-amber-700/60 px-1.5 py-0.5 rounded">
                Mô phỏng trắc địa
              </span>
            )}
          </div>

          {isAiOverlayVisible && !videoError && (frameLimit || useStill && videoId) &&
            <p role="status" className="absolute bottom-10 left-3 right-3 z-[3] text-xs text-white bg-slate-900">{useStill && frameUrl && !isCurrentImgError ? 'Đang xem ảnh AI gốc. Chưa xác nhận được đúng khung video.' : useStill ? 'Chưa xác nhận được đúng khung video. Đang tìm ảnh AI gốc.' : 'Chưa thể đồng bộ khung bao với video này.'}</p>}
          {isAiOverlayVisible && drawnRect && drawnDetections.length ? (
            <div className="absolute z-[3] pointer-events-none" style={drawnRect}>
              {drawnDetections.map(item => {
                const box = item.rawBbox
                if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
                    box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0 ||
                    box.x + box.width > 1 || box.y + box.height > 1) return null
                return <div
                  key={item.id}
                  data-video-detection={item.id}
                  onClick={() => onSelectDetection(item)}
                  style={{
                    top: `${box.y * 100}%`,
                    left: `${box.x * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                    borderColor: item.bbox.borderColor
                  }}
                  className={`absolute pointer-events-auto border-2 rounded-lg cursor-pointer shadow-[0_0_24px_rgba(201,162,39,0.7)] ring-2 ring-white/90 ${item.bbox.isDashed ? 'border-dashed' : 'border-solid'}`}
                >
                  {/* 4 Góc ngắm trắc địa (Precision Corner Marks) */}
                  <div className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-white"></div>
                  <div className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-white"></div>
                  <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-white"></div>
                  <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-white"></div>

                  {/* Tag nhãn AI phía trên Bounding Box */}
                  <div
                    style={{ backgroundColor: item.bbox?.borderColor || '#C9A227' }}
                    className="absolute -top-7 left-0 text-white px-2 py-0.5 rounded shadow flex items-center gap-1.5 whitespace-nowrap text-[11px] font-mono font-bold"
                  >
                    <Icon name="auto_awesome" size={13} className="text-white" />
                    <span>
                      [AI {item.code}] {item.type} • {item.confidence}%
                    </span>
                  </div>

                  {/* Kích thước hình học đo đạc phía dưới */}
                  <div
                    className={`absolute -bottom-6 right-0 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-medium shadow border whitespace-nowrap flex items-center gap-1 ${
                      item.status === 'APPROVED'
                        ? 'bg-slate-900/95 text-emerald-300 border-emerald-600/70'
                        : 'bg-slate-900/95 text-amber-300 border-slate-700/60'
                    }`}
                  >
                    <Icon
                      name={item.status === 'APPROVED' ? 'check_circle' : 'straighten'}
                      size={12}
                      className={item.status === 'APPROVED' ? 'text-emerald-400' : 'text-amber-400'}
                    />
                    <span>{item.bbox?.dims || 'Chờ đo thực tế'}</span>
                  </div>
                </div>
              })}
            </div>
          ) : null}

          {/* Tâm ngắm trắc địa Drone Nadir Reticle */}
          <div className="absolute inset-0 z-[3] pointer-events-none flex items-center justify-center opacity-30">
            <div className="w-12 h-12 border border-white rounded-full flex items-center justify-center">
              <div className="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </div>

          {/* Thông tin trích xuất trắc địa góc dưới bên trái */}
        </>
      ) : (
        /* Màn hình chờ khi chưa chọn lỗi nào */
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-900">
          <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-[#C9A227] mb-3 shadow-lg">
            <Icon name="touch_app" size={32} />
          </div>
          <h4 className="text-white text-sm font-bold mb-1">Chưa trích xuất khung hình</h4>
          <p className="text-slate-400 text-xs max-w-sm leading-relaxed">
            Vui lòng bấm vào một khiếm khuyết trong <strong>Danh sách phát hiện AI</strong> bên phải để trích xuất khung ảnh độ phân giải cao và khung nhận diện trắc địa.
          </p>
        </div>
      )}
    </div>
  )
}
