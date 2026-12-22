import React, { useEffect, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { SkeletonBlock } from '../../../components/ui/StateBlocks'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import type { PhotoRef } from './types'
import { loadAcceptancePhoto } from '../../../api/services/acceptanceService'
import { beErrorText } from './acceptanceLabels'

export interface EvidencePhotoProps {
  projectId?: string
  photo?: PhotoRef | null
  alt: string
  /** Lý do không có ảnh (hiển thị khi photo rỗng). */
  emptyText?: string
  className?: string
  zoomable?: boolean
  /** contain = hiển thị đủ ảnh (không cắt); cover = lấp đầy khung. Mặc định cover (thumbnail). */
  fit?: 'cover' | 'contain'
  onRef?: (state: 'loading' | 'ok' | 'error' | 'none') => void
}

/** Ảnh nghiệm thu với 4 trạng thái tách bạch: đang tải / chưa có ảnh / lỗi tải (kèm thử lại) / có ảnh. Không dùng <img> hỏng. */
export const EvidencePhoto: React.FC<EvidencePhotoProps> = ({ projectId, photo, alt, emptyText = 'Chưa có ảnh', className = '', zoomable = true, fit = 'cover', onRef }) => {
  const epoch = useAuthStore(state => state.authEpoch)
  const query = useQuery({
    queryKey: ['acceptance-photo', epoch, projectId, photo?.source, photo?.taskId, photo?.repair?.packageId,
      photo?.repair?.itemId, photo?.fileId, photo?.checksum, photo?.contentPath],
    queryFn: ({ signal }) => loadAcceptancePhoto(projectId!, photo!, signal),
    enabled: !!photo && !!projectId,
    staleTime: photo?.checksum ? 600_000 : 30_000,
    meta: { image: true },
  })
  const url = useBlobUrl(query.data)
  const [brokenUrl, setBrokenUrl] = useState<string>()
  const [zoom, setZoom] = useState(false)
  useEffect(() => setZoom(false), [url])
  const error = url && brokenUrl === url ? 'Trình duyệt không thể hiển thị nội dung ảnh.'
    : !url && query.error ? beErrorText(query.error) : ''
  const state = !photo ? 'none' : error ? 'error' : url ? 'ok' : 'loading'
  useEffect(() => { onRef?.(state) }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`relative w-full h-full ${className}`}>
      {state === 'ok' && (
        <>
          <img src={url} alt={alt} onError={() => setBrokenUrl(url)} className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} onClick={zoomable ? (e) => { e.stopPropagation(); setZoom(true) } : undefined} style={zoomable ? { cursor: 'zoom-in' } : undefined} />
          <PageModalSlot
            isOpen={zoom}
            onClose={() => setZoom(false)}
            breadcrumbs={[
              { label: 'Hồ sơ nghiệm thu', onClick: () => setZoom(false) },
              { label: alt || 'Xem ảnh đầy đủ' },
            ]}
            title={alt || 'Ảnh hiện trường'}
            backLabel="Thu nhỏ"
            keepBackButton
            actions={
              <ArcButton variant="secondary" size="sm" onClick={() => setZoom(false)}>
                Thu nhỏ
              </ArcButton>
            }
          >
            <div className="rg-holo-card p-4 bg-black/80 flex items-center justify-center min-h-[420px]">
              <img src={url} alt={alt} className="max-w-full max-h-[75vh] object-contain rounded-xl" />
            </div>
          </PageModalSlot>
        </>
      )}
      {state === 'loading' && (
        <div role="status" className="absolute inset-0 flex items-center justify-center p-2">
          <SkeletonBlock className="w-full h-full rounded-xl" />
        </div>
      )}
      {state === 'none' && (
        <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] text-[var(--rg-text-muted)] bg-[var(--rg-surface-subtle)]">{emptyText}</div>
      )}
      {state === 'error' && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[11px] text-rose-400 bg-rose-500/12 overflow-auto">
          <span className="font-semibold">Không tải được ảnh</span>
          <span className="break-words max-w-full leading-snug">{error}</span>
          <ArcButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setBrokenUrl(undefined)
              void query.refetch()
            }}
          >
            Thử lại
          </ArcButton>
        </div>
      )}
    </div>
  )
}
export default EvidencePhoto
