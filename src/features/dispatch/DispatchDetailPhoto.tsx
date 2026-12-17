import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Maximize2 } from 'lucide-react'
import type { Pm12Session } from '../../api/pm12'
import { caseProblemCode, verificationCaseService, type ReporterPhotoScope } from '../../api/services/verificationCaseService'
import { Dialog, DialogContent } from '../../components/arc/dialog/dialog'
import { useBlobUrl } from '../../hooks/useBlobUrl'

type PhotoProps = {
  session: Pm12Session
  scope: ReporterPhotoScope
  label: string
  onPermissionLost: () => void
}

function usePhoto({ session, scope, onPermissionLost }: PhotoProps, original: boolean, enabled: boolean) {
  const image = useQuery({
    queryKey: ['case-reporter-photo', session[0], scope.caseId, session, scope, original],
    queryFn: ({ signal }) => verificationCaseService.reporterPhoto(session, scope, original, signal),
    enabled, retry: false, gcTime: 0, staleTime: 0,
  })
  const status = isAxiosError(image.error) ? image.error.response?.status : undefined
  const denied = status === 401 || status === 403 || status === 404
  const expiresAt = image.data?.expiresAt
  const [expiredGrant, setExpiredGrant] = useState<number>()
  useEffect(() => {
    if (!denied) return
    onPermissionLost()
  }, [denied, onPermissionLost])
  useEffect(() => {
    if (expiresAt === undefined) return
    const timer = window.setTimeout(() => setExpiredGrant(expiresAt), Math.max(0, expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [expiresAt])
  const expired = expiresAt !== undefined && (expiresAt === expiredGrant || expiresAt <= Date.now())
  const url = useBlobUrl(enabled && !expired && !image.isFetching && !image.isError ? image.data?.image : undefined)
  return { ...image, url, denied, expired, status }
}

export function DispatchDetailPhoto(props: PhotoProps) {
  const { label } = props
  const button = useRef<HTMLButtonElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (visible || !frame.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true)
    })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [visible])
  const thumbnail = usePhoto(props, false, visible)
  const canOpen = !!thumbnail.url ||
    (thumbnail.status === 503 && caseProblemCode(thumbnail.error) === 'thumbnail_unavailable')
  return <div ref={frame} className="dispatch-detail__photo" tabIndex={-1}>
    {!thumbnail.denied && canOpen ? <button ref={button} type="button" className="dispatch-detail__photo-open"
      aria-label={`Mở ảnh gốc · ${label}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {thumbnail.url ? <>
        <img src={thumbnail.url} alt={label} />
        <span className="dispatch-detail__photo-enlarge" aria-hidden="true"><Maximize2 size={15} /></span>
      </> : 'Mở ảnh gốc'}
    </button> : thumbnail.isError || thumbnail.expired
      ? <div className="dispatch-detail__photo-state">
        <span>Không xem được ảnh</span>
        {!thumbnail.denied && <button type="button" onClick={() => void thumbnail.refetch()}>Tải lại ảnh</button>}
      </div>
      : <span className="dispatch-detail__photo-state" role="status">Đang tải ảnh…</span>}
    <Dialog open={open && canOpen && !thumbnail.denied} onOpenChange={setOpen}>
      <DialogContent title={label} className="dispatch-detail-dialog dispatch-detail-dialog--photo" onCloseAutoFocus={event => {
        event.preventDefault()
        const target = button.current ?? frame.current
        target?.focus({ preventScroll: true })
      }}>
        {open && canOpen && !thumbnail.denied && <OriginalPhoto {...props} />}
      </DialogContent>
    </Dialog>
  </div>
}

function OriginalPhoto(props: PhotoProps) {
  const photo = usePhoto(props, true, true)
  if (photo.url) return <img className="dispatch-detail-dialog__image" src={photo.url} alt={props.label} />
  if (photo.isError || photo.expired) return <div role="alert">
    <p>Không xem được ảnh gốc.</p>
    {!photo.denied && <button type="button" className="dispatch-detail__button" onClick={() => void photo.refetch()}>Tải lại ảnh</button>}
  </div>
  return <p role="status">Đang tải ảnh gốc…</p>
}
