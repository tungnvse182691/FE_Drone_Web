import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { PhotoLightboxModal } from '../../../components/common/PhotoLightboxModal'
import { caseReportService, type CaseReportEvidence } from '../../../api/services/caseReportService'
import { useAuthStore } from '../../../store/authStore'

export function useComparisonReportPhoto(caseId: string, reportId: string, evidence?: CaseReportEvidence, enabled = true) {
  const epoch = useAuthStore(state => state.authEpoch)
  const photo = useQuery({
    queryKey: ['comparison-report-photo', epoch, caseId, reportId, evidence?.evidenceId, evidence?.fileVersion],
    queryFn: ({ signal }) => caseReportService.image(caseId, reportId, evidence!, signal),
    enabled: enabled && !!evidence,
    staleTime: 30_000,
    gcTime: 30_000,
    retry: false,
  })
  const [image, setImage] = useState<{ data: Blob; url: string }>()
  useEffect(() => {
    if (!photo.data) return
    const url = URL.createObjectURL(photo.data)
    setImage({ data: photo.data, url })
    return () => URL.revokeObjectURL(url)
  }, [photo.data])
  return {
    url: image?.data && image.data === photo.data ? image.url : undefined,
    loading: photo.isFetching,
    error: photo.isError && 'Không tải được ảnh minh chứng.',
  }
}

export function ComparisonPhoto({ title, url, loading, error }: {
  title: string; url?: string; loading?: boolean; error?: string | false
}) {
  const [zoom, setZoom] = useState(false)
  const [failedUrl, setFailedUrl] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  if (!url || failedUrl === url) {
    const message = error || (failedUrl && failedUrl === url ? 'Không hiển thị được ảnh.' : '')
    return <p className="text-slate-500" role={message ? 'alert' : undefined}>
      {message || (loading ? 'Đang tải ảnh…' : 'Chưa có ảnh minh chứng.')}
    </p>
  }
  return <>
    <button ref={trigger} type="button" aria-label={`Phóng to ${title.toLowerCase()}`} className="block w-full cursor-zoom-in rounded border border-slate-200 bg-slate-50" onClick={() => setZoom(true)}>
      <img src={url} alt={title} className="mx-auto h-32 max-w-full object-contain" onError={() => setFailedUrl(url)} />
    </button>
    {zoom && createPortal(<div onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); setZoom(false) }
    }}><PhotoLightboxModal isOpen title={title} primaryPhotoUrl={url} primaryPhotoLabel={title} onClose={() => setZoom(false)} /></div>,
      trigger.current?.closest('dialog[open]') ?? document.body)}
  </>
}
