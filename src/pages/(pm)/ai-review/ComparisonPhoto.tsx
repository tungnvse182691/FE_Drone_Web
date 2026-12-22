import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { PhotoLightboxModal } from '../../../components/common/PhotoLightboxModal'
import type { CaseReportEvidence } from '../../../api/services/caseReportService'
import { caseReportPhotoQuery } from '../../../api/services/caseReportQueries'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { useAuthStore } from '../../../store/authStore'

export function useComparisonReportPhoto(caseId: string, reportId: string, evidence?: CaseReportEvidence, enabled = true) {
  const epoch = useAuthStore(state => state.authEpoch)
  const photo = useQuery({
    ...caseReportPhotoQuery(epoch, caseId, reportId, evidence),
    enabled: enabled && !!evidence,
  })
  const url = useBlobUrl(enabled ? photo.data : undefined)
  return {
    url,
    loading: Boolean(enabled && evidence && !url && (photo.isPending || photo.isFetching)),
    error: photo.isError ? 'Không tải được ảnh minh chứng.' : false as string | false,
    onRetry: () => { void photo.refetch() },
  }
}

export function ComparisonPhoto({ title, url, loading, error, onRetry, imageOnly = false, large = false, inDialog = false }: {
  title: string; url?: string; loading?: boolean; error?: string | false; onRetry?: () => void; imageOnly?: boolean; large?: boolean; inDialog?: boolean
}) {
  const [zoom, setZoom] = useState(false)
  const [failedUrl, setFailedUrl] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const size = large ? 'aspect-video' : 'h-36'
  if (!url || failedUrl === url) {
    const message = error || (failedUrl && failedUrl === url ? 'Không hiển thị được ảnh.' : '')
    return (
      <div
        data-testid="comparison-photo-box"
        className={`flex ${size} w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-center text-xs text-[var(--text-secondary)]`}
        role={message ? 'alert' : 'status'}
      >
        {loading && !message ? (
          <div className="flex flex-col items-center gap-2 w-full animate-pulse">
            <div className="h-16 w-24 rounded bg-[var(--surface-muted)]" />
            <span>Đang tải ảnh…</span>
          </div>
        ) : (
          <>
            <span>{message || 'Chưa có ảnh minh chứng.'}</span>
            {message && onRetry && (
              <button
                type="button"
                onClick={() => { setFailedUrl(''); onRetry() }}
                className="font-semibold underline text-[var(--accent-ink)] cursor-pointer"
              >
                Thử lại ảnh
              </button>
            )}
          </>
        )}
      </div>
    )
  }
  return <>
    <button
      ref={trigger}
      type="button"
      data-testid="comparison-photo-box"
      aria-label={`Phóng to ${title.toLowerCase()}`}
      className={`relative flex ${size} w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]`}
      onClick={() => setZoom(true)}
    >
      <img src={url} alt={title} className={large ? 'absolute inset-0 h-full w-full object-contain' : 'mx-auto max-h-36 max-w-full object-contain'} onError={() => setFailedUrl(url)} />
    </button>
    {zoom && inDialog && <AppDialog open size="xl" title={title} onOpenChange={setZoom}>
      <img src={url} alt={title} className="mx-auto max-h-[75dvh] w-full object-contain" />
    </AppDialog>}
    {zoom && !inDialog && createPortal(<div onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); setZoom(false) }
    }}><PhotoLightboxModal isOpen imageOnly={imageOnly} title={title} primaryPhotoUrl={url} primaryPhotoLabel={title} onClose={() => setZoom(false)} /></div>,
      trigger.current?.closest('dialog[open]') ?? document.body)}
  </>
}
