import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { surveyService } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { detectionBoxStyle } from './droneTelemetry'
import type { AIDetectionItem } from './types'

/**
 * Bounded, authEpoch-isolated Object URL + Image.decode() cache for AI Review frames.
 * Eliminates the 1-frame undefined flash from useEffect-based URL creation and pre-decodes
 * prefetched frames so Next/Previous switching renders immediately without re-decoding.
 */
const MAX_FRAME_URL_CACHE = 48
interface CachedFrameUrl { url: string; epoch: number }
const frameUrlByBlob = new WeakMap<Blob, CachedFrameUrl>()
const frameUrlLru: Array<{ blob: Blob; url: string; epoch: number }> = []
let activeCacheEpoch = -1

function evictAllFrameUrls() {
  while (frameUrlLru.length > 0) {
    const entry = frameUrlLru.pop()!
    frameUrlByBlob.delete(entry.blob)
    try { URL.revokeObjectURL(entry.url) } catch { /* ignore */ }
  }
}

export function getOrCreateDecodedFrameUrl(epoch: number, blob?: Blob): string | undefined {
  if (activeCacheEpoch !== epoch) {
    evictAllFrameUrls()
    activeCacheEpoch = epoch
  }
  if (!blob) return undefined
  const existing = frameUrlByBlob.get(blob)
  if (existing && existing.epoch === epoch) {
    const idx = frameUrlLru.findIndex(e => e.blob === blob)
    if (idx >= 0 && idx < frameUrlLru.length - 1) {
      const [entry] = frameUrlLru.splice(idx, 1)
      frameUrlLru.push(entry)
    }
    return existing.url
  }
  const url = URL.createObjectURL(blob)
  const record: CachedFrameUrl = { url, epoch }
  frameUrlByBlob.set(blob, record)
  frameUrlLru.push({ blob, url, epoch })
  // Pre-decode asynchronously so <img> paints on the first frame when switched to.
  if (typeof Image !== 'undefined') {
    const preImg = new Image()
    preImg.src = url
    if (typeof preImg.decode === 'function') {
      void preImg.decode().catch(() => { /* ignore decode errors; <img> handles fallback */ })
    }
  }
  while (frameUrlLru.length > MAX_FRAME_URL_CACHE) {
    const oldest = frameUrlLru.shift()!
    frameUrlByBlob.delete(oldest.blob)
    try { URL.revokeObjectURL(oldest.url) } catch { /* ignore */ }
  }
  return url
}

if (typeof (useAuthStore as { subscribe?: unknown } | undefined)?.subscribe === 'function') {
  useAuthStore.subscribe((state, previous) => {
    if (state.authEpoch !== previous.authEpoch || !state.isAuthenticated) {
      evictAllFrameUrls()
      activeCacheEpoch = state.authEpoch
    }
  })
}

export function detectionFrameQueryOptions(
  epoch: number,
  item: Pick<AIDetectionItem, 'projectId' | 'frameFileId' | 'frameFileVersion'>,
) {
  const fileId = item.frameFileId!
  return {
    queryKey: ['ai-detection-frame', epoch, item.projectId, fileId, item.frameFileVersion] as const,
    staleTime: item.frameFileVersion ? 600_000 : 30_000,
    meta: { image: true },
    queryFn: ({ signal }: { signal: AbortSignal }) => surveyService.readFrameImage(fileId, signal),
  }
}

export function usePrefetchNeighborFrames(
  neighbors: Array<Pick<AIDetectionItem, 'projectId' | 'frameFileId' | 'frameFileVersion'> | undefined>,
  currentFrameFileId: string | undefined,
  enabled: boolean,
) {
  const epoch = useAuthStore(state => state.authEpoch)
  const queryClient = useQueryClient()
  const key = neighbors.map(n => `${n?.projectId || ''}:${n?.frameFileId || ''}:${n?.frameFileVersion || ''}`).join('|')
  useEffect(() => {
    if (!enabled) return
    const seen = new Set<string>()
    for (const item of neighbors) {
      if (!item?.frameFileId || seen.has(item.frameFileId)) continue
      seen.add(item.frameFileId)
      const opts = detectionFrameQueryOptions(epoch, item)
      const existing = queryClient.getQueryData<Blob>(opts.queryKey)
      if (existing) {
        getOrCreateDecodedFrameUrl(epoch, existing)
      } else {
        void queryClient.prefetchQuery(opts).then(() => {
          const blob = queryClient.getQueryData<Blob>(opts.queryKey)
          if (blob) getOrCreateDecodedFrameUrl(epoch, blob)
        })
      }
      if (seen.size >= 6) break // bounded prefetch: selected + at most 5 neighbor frames
    }
  }, [enabled, epoch, currentFrameFileId, key, queryClient]) // eslint-disable-line react-hooks/exhaustive-deps
}

const MAX_BG_FRAME_PREFETCH = 40
const BG_FRAME_CONCURRENCY = 2

/**
 * Bounded background frame prefetcher: warms up to 40 unique detection frames (2 concurrent slots)
 * after immediate neighbors, pausing automatically during playback/buffering and never sharing across authEpoch.
 */
export function useBackgroundFramePrefetch(
  items: Array<Pick<AIDetectionItem, 'projectId' | 'frameFileId' | 'frameFileVersion'>>,
  enabled: boolean,
  paused: boolean,
) {
  const epoch = useAuthStore(state => state.authEpoch)
  const queryClient = useQueryClient()
  const [cachedCount, setCachedCount] = useState(0)

  const uniqueFrames: Array<Pick<AIDetectionItem, 'projectId' | 'frameFileId' | 'frameFileVersion'>> = []
  const seenIds = new Set<string>()
  for (const item of items) {
    if (!item.frameFileId || seenIds.has(item.frameFileId)) continue
    seenIds.add(item.frameFileId)
    uniqueFrames.push(item)
  }
  const totalUniqueFrames = uniqueFrames.length
  const frameSignature = uniqueFrames.slice(0, MAX_BG_FRAME_PREFETCH).map(i => `${i.frameFileId}:${i.frameFileVersion || ''}`).join('|')

  useEffect(() => {
    const countCached = () => {
      let ready = 0
      for (const item of uniqueFrames) {
        const opts = detectionFrameQueryOptions(epoch, item)
        if (queryClient.getQueryState(opts.queryKey)?.status === 'success') ready++
      }
      setCachedCount(ready)
    }
    countCached()
    if (!enabled || paused || uniqueFrames.length === 0) return

    let cancelled = false
    const queue = uniqueFrames.slice(0, MAX_BG_FRAME_PREFETCH)
    let cursor = 0

    const worker = async () => {
      while (!cancelled) {
        const idx = cursor++
        if (idx >= queue.length) return
        const item = queue[idx]
        const opts = detectionFrameQueryOptions(epoch, item)
        if (queryClient.getQueryState(opts.queryKey)?.status === 'success') continue
        try {
          await queryClient.prefetchQuery(opts)
          const blob = queryClient.getQueryData<Blob>(opts.queryKey)
          if (blob && !cancelled) getOrCreateDecodedFrameUrl(epoch, blob)
        } catch {
          // Foreground viewer handles real image errors explicitly.
        }
        if (!cancelled) countCached()
      }
    }

    const timer = setTimeout(() => {
      if (cancelled) return
      for (let w = 0; w < BG_FRAME_CONCURRENCY; w++) void worker()
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [enabled, paused, epoch, frameSignature, queryClient]) // eslint-disable-line react-hooks/exhaustive-deps

  return { prefetchedFrameCount: cachedCount, totalUniqueFrames }
}

export function useDetectionFrame(item: Pick<AIDetectionItem, 'projectId' | 'frameFileId' | 'frameFileVersion'> | null | undefined, enabled: boolean) {
  const epoch = useAuthStore(state => state.authEpoch)
  const fileId = item?.frameFileId
  const query = useQuery({
    queryKey: ['ai-detection-frame', epoch, item?.projectId, fileId, item?.frameFileVersion],
    enabled: !!fileId && enabled,
    staleTime: item?.frameFileVersion ? 600_000 : 30_000,
    meta: { image: true },
    queryFn: ({ signal }) => surveyService.readFrameImage(fileId!, signal),
  })
  const url = enabled ? getOrCreateDecodedFrameUrl(epoch, query.data) : undefined
  return { data: url, isLoading: enabled && !!fileId && query.isPending, isError: query.isError, error: query.error }
}

export function DetectionFrame({ item, thumbnail = false }: { item: AIDetectionItem; thumbnail?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState('')
  useEffect(() => {
    if (!thumbnail || visible) return
    const target = container.current
    if (!target) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true)
    }, { rootMargin: '100px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [thumbnail, visible])

  const fileId = item.frameFileId
  const frame = useDetectionFrame(item, !thumbnail || visible)
  const broken = !!frame.data && frame.data === brokenUrl
  const style = detectionBoxStyle(item.rawBbox)
  return <div ref={container} className={thumbnail ? 'w-32 max-w-full' : 'flex justify-center'}>
    {frame.data && !broken ? (
      <div className="relative inline-block max-w-full overflow-hidden rounded-lg bg-slate-900">
        <img src={frame.data} alt="Khung hình phát hiện AI"
          className={thumbnail ? 'block h-auto w-full' : 'block h-auto max-h-[65dvh] max-w-full'}
          onError={() => setBrokenUrl(frame.data || '')} />
        {style && <span aria-hidden="true" data-testid="detection-frame-box"
          className="pointer-events-none absolute border-2" style={{ ...style, borderColor: item.bbox.borderColor }} />}
      </div>
    ) : <p className="grid min-h-20 place-items-center rounded-lg bg-slate-50 p-2 text-center text-xs text-slate-600">
      {frame.isError || broken ? 'Không tải được ảnh khung hình.' : fileId ? 'Đang tải ảnh khung hình…' : 'Chưa có ảnh khung hình.'}
    </p>}
  </div>
}
