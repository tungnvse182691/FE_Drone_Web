import { useAuthStore } from '../../../store/authStore'
import { useDetectionFrame } from './DetectionFrame'
import React, { useState, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { flushSync } from 'react-dom'
import { CircleCheck, Hand, ImageOff, PlaneTakeoff, RefreshCw, Ruler, Sparkles } from 'lucide-react'
import { AIDetectionItem } from './types'
import { detectionLocation } from './detectionLocation'

export interface MissionViewportProps {
  captureFrameRef: React.Ref<() => boolean>
  isPlaying: boolean
  pauseAtDetection: boolean
  setIsPlaying: (value: boolean) => void
  playbackSpeed: number
  detectionSeek: { id: string } | null
  onPlaybackDetection: (id: string | null) => void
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
  sourceItem?: AIDetectionItem | null
  onBufferingChange?: (blocked: boolean) => void
}

export const MissionViewport = React.memo(function MissionViewport({
  captureFrameRef,
  viewerMode,
  corridorMapContainerRef,
  isAiOverlayVisible,
  detections,
  selectedDetectionId,
  onSelectDetection,
  selectedItem, sourceItem, onBufferingChange, isPlaying, setIsPlaying, playbackSpeed, detectionSeek, scrubSeek, onTimeChange, onDuration, pauseAtDetection, onPlaybackDetection
}: MissionViewportProps) {
  const activeItem = selectedItem || detections.find((d) => d.id === selectedDetectionId) || sourceItem || null
  const mediaItem = sourceItem === undefined ? activeItem : sourceItem
  const callbacks = useRef({ onDuration, onTimeChange, setIsPlaying, onBufferingChange, onPlaybackDetection })
  callbacks.current = { onDuration, onTimeChange, setIsPlaying, onBufferingChange, onPlaybackDetection }
  const location = detectionLocation(activeItem)
  const [imageErrorMap, setImageErrorMap] = useState<Record<string, boolean>>({})

  const handleImageError = (id: string) => {
    setImageErrorMap((prev) => ({ ...prev, [id]: true }))
  }

  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user?.id)
  const videoId = mediaItem?.sourceVideoFileId
  const videoKey = JSON.stringify([epoch, actor, mediaItem?.projectId, mediaItem?.datasetVersionId, mediaItem?.jobId,
    mediaItem?.workId, mediaItem?.attemptId, mediaItem?.runId, videoId, mediaItem?.sourceVideoFileVersion])
  const consumedDetectionSeek = useRef<typeof detectionSeek>(null)
  const pendingSelection = !!detectionSeek && detectionSeek !== consumedDetectionSeek.current && detectionSeek.id === activeItem?.id
  const [missedFrame, setMissedFrame] = useState<{ key: string; item: AIDetectionItem } | null>(null)
  const stillItem = !pendingSelection && missedFrame?.key === videoKey ? missedFrame.item : activeItem
  const fileId = stillItem?.frameFileId
  const fileVersion = stillItem?.frameFileVersion
  const imageKey = JSON.stringify([epoch, fileId, fileVersion])
  const isCurrentImgError = !!imageErrorMap[imageKey]

  const video = useRef<HTMLVideoElement>(null)
  const hasFrameClock = typeof HTMLVideoElement.prototype.requestVideoFrameCallback === 'function'
  const [videoRevision, setVideoRevision] = useState(0)
  const lastPosition = useRef<{ key: string; ms: number; detection: boolean } | null>(null)
  const [videoError, setVideoError] = useState('')
  const [slowSeek, setSlowSeek] = useState(false)
  const [activeBuffering, setActiveBuffering] = useState<{ buffering: boolean; aheadSec: number }>({ buffering: false, aheadSec: 0 })
  const [readyVideo, setReadyVideo] = useState('')
  const [presented, setPresented] = useState<{ key: string; ms: number } | null>(null)
  const [selectedFrame, setSelectedFrame] = useState<{ key: string; id: string } | null>(null)
  const [stillRect, setStillRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const stillImage = useRef<HTMLImageElement>(null)
  const [imageRect, setImageRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const seekVideo = useRef<(ms: number, detection?: boolean) => void>(() => {})
  const pendingDeferredSeekMs = useRef<number | null>(null)
  const consumedScrubSeek = useRef(scrubSeek)
  const playbackScope = useMemo(() => detections.filter(d => videoId && mediaItem?.workId && mediaItem.jobId &&
    d.sourceVideoFileId === videoId && d.sourceVideoFileVersion === mediaItem.sourceVideoFileVersion &&
    d.workId === mediaItem.workId && d.jobId === mediaItem.jobId &&
    d.projectId === mediaItem.projectId && d.datasetVersionId === mediaItem.datasetVersionId &&
    d.attemptId === mediaItem.attemptId && d.runId === mediaItem.runId), [detections, videoKey])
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
  const selectedStill = selectedFrame?.key === videoKey && selectedFrame.id === activeItem?.id && !selectedFrameConfirmed
  const useStill = !videoId || !!videoError || pendingSelection || (!isPlaying && (missedFrame?.key === videoKey || selectedStill))
  const frame = useDetectionFrame(stillItem, viewerMode === 'ORTHO' && useStill)
  const frameUrl = frame.data || ''
  const frameError = frame.error?.message
  const stillDetections = stillItem && fileId ? playbackScope.filter(item => item.frameFileId === fileId && item.frameFileVersion === fileVersion) : []
  const drawnDetections = useStill ? frameUrl && !isCurrentImgError ? (stillDetections.length ? stillDetections : stillItem ? [stillItem] : []) : [] : visibleDetections
  const drawnRect = useStill ? stillRect : imageRect

  useImperativeHandle(captureFrameRef, () => () => {
    const element = useStill ? stillImage.current : video.current
    if (viewerMode !== 'ORTHO' || !element) return false
    if (element instanceof HTMLVideoElement && (element.seeking || element.readyState < 2)) return false
    const width = element instanceof HTMLVideoElement ? element.videoWidth : element.naturalWidth
    const height = element instanceof HTMLVideoElement ? element.videoHeight : element.naturalHeight
    if (!width || !height) return false

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return false

    try {
      context.drawImage(element, 0, 0)
      const link = document.createElement('a')
      link.href = canvas.toDataURL('image/png')
      link.download = useStill ? `${stillItem?.code || 'anh-ai'}.png` : `khung-video-${Math.round((element as HTMLVideoElement).currentTime * 1000)}ms.png`
      link.click()
      return true
    } catch {
      return false
    }
  }, [viewerMode, useStill, stillItem?.code])
  useLayoutEffect(() => {
    const image = stillImage.current
    if (!image) return
    const resize = () => {
      const { clientWidth, clientHeight, naturalWidth, naturalHeight } = image
      if (!naturalWidth || !naturalHeight) return
      const scale = Math.min(clientWidth / naturalWidth, clientHeight / naturalHeight)
      const width = naturalWidth * scale, height = naturalHeight * scale
      setStillRect({ left: (clientWidth - width) / 2, top: (clientHeight - height) / 2, width, height })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(image)
    image.addEventListener('load', resize)
    resize()
    return () => { observer.disconnect(); image.removeEventListener('load', resize) }
  }, [frameUrl, viewerMode, isCurrentImgError, useStill])
  const frameLimit = videoId && (!hasFrameClock
    ? 'Trình duyệt này chưa được xác minh cách đồng bộ mốc thời gian video với dữ liệu AI.'
    : !playbackScope.length || playbackScope.some(d => d.timestampMs == null || !Number.isSafeInteger(d.timestampMs) || d.timestampMs < 0 || !d.frameFileId || !d.rawBbox)
      ? 'Chưa đủ timestampMs, frameFileId, boundingBox hoặc tham chiếu job của phát hiện để vẽ trên video.'
      : frameDetections?.length && !visibleDetections.length ? 'Nhiều khung hình có cùng timestampMs. Máy chủ chưa cung cấp PTS chính xác hoặc chỉ số khung hình để phân biệt.' : '')

  useLayoutEffect(() => {
    setVideoError(''); setSlowSeek(false); callbacks.current.setIsPlaying(false); setReadyVideo(''); setPresented(null); setImageRect(null)
    callbacks.current.onPlaybackDetection(null)
    const element = video.current
    if (!element) return
    let alive = true, callback = 0
    // At loadeddata, before playback or seeking, Chromium exposes the demuxer
    // start via currentTime. FT95 subtracts that origin from the frame PTS.
    let origin: number | undefined = hasFrameClock ? undefined : 0
    let pending = lastPosition.current?.key === videoKey ? lastPosition.current : undefined
    let lastFrameMs: number | undefined
    let frameDuringSeek: number | undefined
    let expectedDetectionMs: number | undefined
    let lastPlaybackMs: number | undefined
    let stoppedAtMs: number | undefined
    let presentedMarker: number | undefined
    let blocked: boolean | undefined
    const reportBuffer = (value: boolean) => {
      if (blocked === value) return
      blocked = value
      callbacks.current.onBufferingChange?.(value)
    }
    const bufferUpdate = () => {
      let ahead = 0
      for (let i = 0; i < element.buffered.length; i++) {
        if (element.buffered.start(i) <= element.currentTime && element.buffered.end(i) >= element.currentTime) {
          ahead = element.buffered.end(i) - element.currentTime
          break
        }
      }
      const remaining = Number.isFinite(element.duration) ? Math.max(0, element.duration - element.currentTime) : 2
      const activeMediaDemand = !element.paused || element.seeking
      const needsBuffer = activeMediaDemand && (element.readyState < 2 || ahead < Math.min(2, remaining))
      reportBuffer(needsBuffer)
      setActiveBuffering(prev => {
        const rounded = Math.round(ahead * 10) / 10
        return prev.buffering === needsBuffer && prev.aheadSec === rounded ? prev : { buffering: needsBuffer, aheadSec: rounded }
      })
    }
    const waiting = () => {
      if (!element.paused || element.seeking) {
        reportBuffer(true)
        setActiveBuffering(prev => (prev.buffering ? prev : { ...prev, buffering: true }))
      }
    }
    const onPauseClear = () => {
      reportBuffer(false)
      setActiveBuffering(prev => (prev.buffering ? { ...prev, buffering: false } : prev))
    }
    let seekTimer: number | undefined
    const clearSeekTimer = () => window.clearTimeout(seekTimer)
    const seeking = () => {
      // The seek command already cleared the previous presentation. A queued
      // seeking event may arrive after the decoder has delivered the new frame.
      if (expectedDetectionMs === undefined) clearFrame()
      clearSeekTimer()
      setSlowSeek(false)
      seekTimer = window.setTimeout(() => {
        if (element.seeking && !element.error) setSlowSeek(true)
      }, 15_000)
    }
    reportBuffer(false)
    const resize = () => {
      const { clientWidth, clientHeight, videoWidth, videoHeight } = element
      if (!clientWidth || !clientHeight || !videoWidth || !videoHeight) return
      const scale = Math.min(clientWidth / videoWidth, clientHeight / videoHeight)
      const width = videoWidth * scale, height = videoHeight * scale
      setImageRect({ left: (clientWidth - width) / 2, top: (clientHeight - height) / 2, width, height })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    const clearFrame = () => {
      lastFrameMs = undefined
      frameDuringSeek = undefined
      presentedMarker = undefined
      setPresented(null)
      callbacks.current.onPlaybackDetection(null)
    }
    const seek = (ms: number, detection = false) => {
      if (!Number.isFinite(ms) || ms < 0) return
      const targetPosition = { key: videoKey, ms, detection }
      lastPosition.current = targetPosition
      stoppedAtMs = detection ? ms : undefined
      if (origin === undefined || element.readyState < 1) { pending = targetPosition; return }
      if (detection && lastFrameMs === ms && !element.seeking) return
      // Candidate timestamps round the frame PTS to milliseconds. A seek at the
      // center of that interval can decode the previous frame (77.035 vs 77.035292).
      const target = origin + (detection ? ms + 0.5 : ms) / 1000
      if (target === element.currentTime) {
        expectedDetectionMs = detection && hasFrameClock ? ms : undefined
        return
      }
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
      callbacks.current.onDuration(Number.isFinite(element.duration) ? Math.max(1, element.duration * 1000) : 1)
      if (!hasFrameClock) applyPending()
    }
    const positionMs = () => origin === undefined ? undefined : (element.currentTime - origin) * 1000
    const timeUpdate = () => {
      const ms = positionMs()
      if (ms === undefined) return
      callbacks.current.onTimeChange(Math.max(0, ms))
      bufferUpdate()
      if (element.paused || element.seeking) return
      lastPosition.current = { key: videoKey, ms: Math.max(0, ms), detection: false }
      const previous = lastPlaybackMs ?? ms
      lastPlaybackMs = ms
      if (!frameOptions.current.pauseAtDetection) return
      // If the browser skips presenting a marked frame, show its original AI image.
      const crossed = frameOptions.current.markers.find(mark => mark !== stoppedAtMs && previous <= mark && mark < ms)
      const item = crossed === undefined ? undefined : frameOptions.current.frames.get(crossed)?.find(hit => hit.rawBbox && hit.frameFileVersion)
      if (!item) return
      stoppedAtMs = crossed
      element.pause()
      setMissedFrame({ key: videoKey, item })
      callbacks.current.setIsPlaying(false)
    }
    const startPlayback = () => { expectedDetectionMs = undefined; lastPlaybackMs = positionMs(); bufferUpdate() }
    const present = (mediaTime: number) => {
      if (origin === undefined) return
      const ms = Math.round((mediaTime - origin) * 1000)
      if (expectedDetectionMs !== undefined && ms !== expectedDetectionMs) return
      if (ms === lastFrameMs) return
      lastFrameMs = ms
      const hits = frameOptions.current.frames.get(ms)
      if (!element.paused && frameOptions.current.pauseAtDetection && ms !== stoppedAtMs && hits?.length &&
          hits.every(item => item.frameFileId === hits[0].frameFileId) && hits.some(item => item.rawBbox)) {
        element.pause()
        stoppedAtMs = ms
        callbacks.current.setIsPlaying(false)
      }
      // Only exact marked frames need React overlay commits. Consecutive empty frames
      // keep an empty overlay without synchronously rendering at the video's frame rate.
      const marker = hits?.length ? ms : undefined
      if (marker !== presentedMarker) {
        presentedMarker = marker
        flushSync(() => {
          setPresented(marker === undefined ? null : { key: videoKey, ms })
          callbacks.current.onPlaybackDetection(!element.paused ? hits?.[0]?.id ?? null : null)
        })
      }
    }
    const loaded = () => {
      if (origin !== undefined || !element.paused || element.seeking || !Number.isFinite(element.currentTime)) return
      origin = element.currentTime
      const firstFrame = frameDuringSeek
      applyPending()
      setReadyVideo(videoKey)
      bufferUpdate()
      if (!element.seeking && firstFrame !== undefined) present(firstFrame)
    }
    const seeked = () => {
      clearSeekTimer()
      setSlowSeek(false)
      bufferUpdate()
      lastPlaybackMs = positionMs()
      const mediaTime = frameDuringSeek
      const expected = expectedDetectionMs
      frameDuringSeek = undefined
      // Chromium can present the target frame before it dispatches seeked.
      if (mediaTime !== undefined && origin !== undefined &&
          (expected === undefined || Math.round((mediaTime - origin) * 1000) === expected)) present(mediaTime)
    }
    const nextFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
      if (!alive || element !== video.current) return
      callback = element.requestVideoFrameCallback(nextFrame)
      if (origin === undefined || element.seeking) {
        if (expectedDetectionMs === undefined || origin === undefined || Math.round((mediaTime - origin) * 1000) === expectedDetectionMs) frameDuringSeek = mediaTime
        return
      }
      present(mediaTime)
    }
    element.addEventListener('loadedmetadata', metadata)
    element.addEventListener('loadeddata', loaded)
    element.addEventListener('loadeddata', bufferUpdate)
    element.addEventListener('resize', resize)
    element.addEventListener('timeupdate', timeUpdate)
    element.addEventListener('playing', startPlayback)
    element.addEventListener('seeking', seeking)
    element.addEventListener('seeked', seeked)
    element.addEventListener('emptied', clearFrame)
    element.addEventListener('waiting', waiting)
    element.addEventListener('stalled', waiting)
    element.addEventListener('pause', onPauseClear)
    element.addEventListener('progress', bufferUpdate)
    element.addEventListener('canplay', bufferUpdate)
    if (hasFrameClock) callback = element.requestVideoFrameCallback(nextFrame)
    if (!hasFrameClock) setReadyVideo(videoKey)
    if (element.readyState >= 1) metadata()
    if (element.readyState >= 2) loaded()
    if (element.readyState >= 2) bufferUpdate()
    return () => {
      alive = false
      clearSeekTimer()
      if (hasFrameClock) element.cancelVideoFrameCallback(callback)
      observer.disconnect()
      element.removeEventListener('loadedmetadata', metadata)
      element.removeEventListener('loadeddata', loaded)
      element.removeEventListener('loadeddata', bufferUpdate)
      element.removeEventListener('resize', resize)
      element.removeEventListener('timeupdate', timeUpdate)
      element.removeEventListener('playing', startPlayback)
      element.removeEventListener('seeking', seeking)
      element.removeEventListener('seeked', seeked)
      element.removeEventListener('emptied', clearFrame)
      element.removeEventListener('waiting', waiting)
      element.removeEventListener('stalled', waiting)
      element.removeEventListener('pause', onPauseClear)
      element.removeEventListener('progress', bufferUpdate)
      element.removeEventListener('canplay', bufferUpdate)
      callbacks.current.onBufferingChange?.(false)
      seekVideo.current = () => {}
    }
  }, [videoKey, videoRevision, hasFrameClock])

  useLayoutEffect(() => {
    if (!detectionSeek || detectionSeek === consumedDetectionSeek.current || viewerMode !== 'ORTHO' ||
        activeItem?.id !== detectionSeek.id || activeItem.timestampMs == null || !videoId) return
    consumedDetectionSeek.current = detectionSeek
    video.current?.pause()
    callbacks.current.setIsPlaying(false)
    setMissedFrame(null)
    setSelectedFrame({ key: videoKey, id: detectionSeek.id })
    // Defer paused video seek slightly so rapid Next/Previous clicks do not trigger a
    // storm of HTTP 206 Range requests that compete with the selected detection's still image.
    const targetMs = activeItem.timestampMs
    pendingDeferredSeekMs.current = targetMs
    const timer = window.setTimeout(() => {
      pendingDeferredSeekMs.current = null
      if (video.current && video.current.paused) {
        seekVideo.current(targetMs, true)
      }
    }, 450)
    return () => window.clearTimeout(timer)
  }, [detectionSeek, viewerMode, activeItem?.id, activeItem?.timestampMs, videoKey, videoId])

  useLayoutEffect(() => {
    if (scrubSeek && scrubSeek !== consumedScrubSeek.current) {
      consumedDetectionSeek.current = detectionSeek
      setSelectedFrame(null)
      setMissedFrame(null)
      seekVideo.current(scrubSeek.ms)
    }
    consumedScrubSeek.current = scrubSeek
  }, [scrubSeek, detectionSeek])

  useEffect(() => {
    const element = video.current
    if (!element) return
    element.playbackRate = playbackSpeed
  }, [playbackSpeed, videoKey, videoRevision])

  useEffect(() => {
    const element = video.current
    if (!element) return
    let active = true
    if (viewerMode === 'ORTHO' && isPlaying && (!hasFrameClock || readyVideo === videoKey)) {
      consumedDetectionSeek.current = detectionSeek
      if (pendingDeferredSeekMs.current !== null) {
        const ms = pendingDeferredSeekMs.current
        pendingDeferredSeekMs.current = null
        seekVideo.current(ms, true)
      }
      setSelectedFrame(null)
      setMissedFrame(null)
      void element.play().catch(() => {
        if (!active || element !== video.current) return
        setVideoError('Không phát được video nguồn trong phiên hiện tại.')
        callbacks.current.setIsPlaying(false)
      })
    } else element.pause()
    return () => { active = false }
  }, [isPlaying, videoKey, videoRevision, viewerMode, readyVideo, hasFrameClock, detectionSeek])

  return (
    <div className="relative w-full aspect-[16/10] bg-slate-900 overflow-hidden select-none group">
      {videoId && <video key={`${videoKey}:${videoRevision}`} ref={video}
        src={`/api/v1/files/${encodeURIComponent(videoId)}/content`}
        className={`absolute inset-0 w-full h-full object-contain ${viewerMode === 'GIS_MAP' ? 'invisible' : ''}`} playsInline preload="auto"
        onEnded={() => { callbacks.current.onBufferingChange?.(false); setIsPlaying(false) }}
        onError={() => { callbacks.current.onBufferingChange?.(false); setPresented(null); setVideoError('Không tải được video nguồn trong phiên hiện tại.'); setIsPlaying(false) }} />}
      {viewerMode === 'GIS_MAP' ? (
        <div className="w-full h-full relative">
          <div ref={corridorMapContainerRef} className="w-full h-full" />
          <div className="absolute top-3 left-3 bg-black/85 backdrop-blur-md px-3.5 py-2 rounded-xl text-white font-mono text-[11px] border border-white/10 z-10 pointer-events-none shadow-lg">
            <div className="flex items-center gap-1.5 font-bold text-[#F97316]">
              <PlaneTakeoff aria-hidden="true" size={14}/>
              <span>Hành lang bay Drone{location ? ` · ${location}` : ''}</span>
            </div>
            <div className="text-slate-300 text-[10px] mt-0.5">
              {detections.length} phát hiện AI · Điểm đánh dấu theo phân đoạn
            </div>
          </div>
        </div>
      ) : activeItem ? (
        <>
          {useStill && (!frameUrl || isCurrentImgError) && (
            <div className="absolute inset-0 z-[1] flex flex-col items-center justify-center bg-slate-900 text-slate-400 gap-2">
              {frame.isLoading && !isCurrentImgError ? (
                <>
                  <RefreshCw aria-hidden="true" size={28} className="animate-spin text-[var(--accent-ink)]"/>
                  <p className="text-xs">Đang tải khung hình phát hiện…</p>
                </>
              ) : (
                <>
                  <ImageOff aria-hidden="true" size={32}/>
                  <p className="text-xs">{frameError || 'Chưa có bằng chứng hình ảnh được phép đọc.'}</p>
                </>
              )}
            </div>
          )}
          {/* Ảnh trích xuất không ảnh Drone thực tế (Nếu load thành công sẽ phủ lên nền) */}
          {useStill && !isCurrentImgError && frameUrl && (
            <img
              ref={stillImage}
              alt={`Khung hình trích xuất mặt đường ${activeItem.code}`}
              className={`absolute inset-0 w-full h-full object-contain ${useStill ? 'z-[1]' : ''}`}
              decoding="async"
              src={frameUrl}
              onError={() => { handleImageError(imageKey) }}
            />
          )}

          {!useStill && !videoError && activeBuffering.buffering && (
            <div
              role="status"
              data-testid="video-buffering-indicator"
              className="absolute bottom-10 left-3 right-3 z-[4] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-slate-900/90 backdrop-blur-xs px-3 py-2 text-xs text-amber-100 shadow-lg"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <RefreshCw aria-hidden="true" size={14} className="animate-spin text-amber-400"/>
                Đang tải thêm dữ liệu video (đã đệm {activeBuffering.aheadSec.toFixed(1)}s) · Bạn vẫn có thể bấm Sau/Trước để thẩm định ảnh.
              </span>
            </div>
          )}

          {(videoError || slowSeek) && (
            <div className="absolute bottom-10 left-3 right-3 z-[4] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-lg">
              <p role={videoError ? 'alert' : 'status'}>{videoError || 'Tải đến vị trí đã chọn lâu hơn dự kiến.'}</p>
              <button
                type="button"
                className="rounded-lg border border-slate-400/70 px-2.5 py-1 font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                onClick={() => setVideoRevision(value => value + 1)}
              >
                Tải lại video
              </button>
            </div>
          )}
          {/* Vignette Shadow Overlay trắc địa */}
          <div className="absolute inset-0 z-[2] bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none"></div>

          {/* Huy hiệu thông tin trích xuất góc trên bên trái */}
          <div className="absolute top-3 left-3 z-[3] bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg px-3 py-1.5 text-white flex items-center gap-2 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="font-mono text-xs font-bold text-[#FEF08A]">{activeItem.code}</span>
            {location && <span className="text-xs font-semibold">{location}</span>}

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
                    style={{ backgroundColor: item.bbox?.borderColor || '#F97316' }}
                    className="absolute -top-7 left-0 text-white px-2 py-0.5 rounded shadow flex items-center gap-1.5 whitespace-nowrap text-[11px] font-mono font-bold"
                  >
                    <Sparkles aria-hidden="true" size={13} className="text-white"/>
                    <span>
                      {item.type}{Number.isFinite(item.confidence) ? ' · ' + item.confidence + '%' : ''}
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
                    <>{item.status === 'APPROVED' ? <CircleCheck aria-hidden="true" size={12} className="text-emerald-400" /> : <Ruler aria-hidden="true" size={12} className="text-amber-400" />}</>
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
          <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-[#F97316] mb-3 shadow-lg">
            <Hand aria-hidden="true" size={32}/>
          </div>
          <h4 className="text-white text-sm font-bold mb-1">Chưa trích xuất khung hình</h4>
          <p className="text-slate-400 text-xs max-w-sm leading-relaxed">
            Chọn phát hiện trong danh sách để xem bằng chứng.
          </p>
        </div>
      )}
    </div>
  )
})
