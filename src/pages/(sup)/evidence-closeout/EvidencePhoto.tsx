import React, { useEffect, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { SkeletonBlock } from '../../../components/ui/StateBlocks'
import type { PhotoRef } from './types'
import { loadAcceptancePhoto } from '../../../api/services/acceptanceService'
import { beErrorText } from './acceptanceLabels'

export interface EvidencePhotoProps {
  projectId?: string
  photo?: PhotoRef | null
  alt: string
  emptyText?: string
  className?: string
  zoomable?: boolean
  fit?: 'cover' | 'contain'
  onRef?: (state: 'loading' | 'ok' | 'error' | 'none') => void
}

export const EvidencePhoto: React.FC<EvidencePhotoProps> = ({
  projectId,
  photo,
  alt,
  emptyText = 'Chưa có ảnh',
  className = '',
  zoomable = true,
  fit = 'cover',
  onRef,
}) => {
  const [url, setUrl] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [zoom, setZoom] = useState(false)
  const key = photo
    ? `${photo.source}:${photo.taskId}:${photo.fileId}:${photo.repair?.packageId}:${photo.repair?.itemId}:${photo.checksum}`
    : ''

  useEffect(() => {
    let revoked = ''
    const controller = new AbortController()
    setUrl('')
    setError('')
    setZoom(false)
    if (!photo || !projectId) {
      setLoading(false)
      return
    }
    setLoading(true)
    loadAcceptancePhoto(projectId, photo, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        revoked = URL.createObjectURL(blob)
        setUrl(revoked)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(beErrorText(e))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [projectId, key, attempt])

  const state: 'loading' | 'ok' | 'error' | 'none' = !photo
    ? 'none'
    : loading
    ? 'loading'
    : error
    ? 'error'
    : url
    ? 'ok'
    : 'loading'
  useEffect(() => {
    onRef?.(state)
  }, [state])

  return (
    <div className={`relative w-full h-full ${className}`}>
      {state === 'ok' && (
        <>
          <img
            src={url}
            alt={alt}
            onError={() => setError('Trình duyệt không thể hiển thị nội dung ảnh.')}
            className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
            onClick={
              zoomable
                ? (e) => {
                    e.stopPropagation()
                    setZoom(true)
                  }
                : undefined
            }
            style={zoomable ? { cursor: 'zoom-in' } : undefined}
          />
          <PageModalSlot
            isOpen={zoom}
            onClose={() => setZoom(false)}
            breadcrumbs={[
              { label: 'Hồ sơ nghiệm thu', onClick: () => setZoom(false) },
              { label: alt || 'Xem ảnh đầy đủ' },
            ]}
            title={alt || 'Ảnh hiện trường'}
            backLabel="Thu nhỏ"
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
        <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] text-[var(--rg-text-muted)] bg-[var(--rg-surface-subtle)]">
          {emptyText}
        </div>
      )}
      {state === 'error' && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[11px] text-rose-400 bg-rose-500/12 overflow-auto"
        >
          <span className="font-semibold">Không tải được ảnh</span>
          <span className="break-words max-w-full leading-snug">{error}</span>
          <ArcButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setAttempt((n) => n + 1)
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
