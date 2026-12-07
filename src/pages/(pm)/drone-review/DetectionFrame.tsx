import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { surveyService } from '../../../api/services/surveyService'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { useAuthStore } from '../../../store/authStore'
import { detectionBoxStyle } from './droneTelemetry'
import type { AIDetectionItem } from './types'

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
    const seen = new Set<string>(currentFrameFileId ? [currentFrameFileId] : [])
    for (const item of neighbors) {
      if (!item?.frameFileId || seen.has(item.frameFileId)) continue
      seen.add(item.frameFileId)
      void queryClient.prefetchQuery(detectionFrameQueryOptions(epoch, item))
      if (seen.size >= 3) break // strictly bounded: current + at most 2 neighbors
    }
  }, [enabled, epoch, currentFrameFileId, key, queryClient]) // eslint-disable-line react-hooks/exhaustive-deps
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
  const url = useBlobUrl(enabled ? query.data : undefined)
  return { data: url, isError: query.isError, error: query.error }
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
