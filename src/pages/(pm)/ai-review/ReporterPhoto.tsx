import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import type { Pm12Session } from '../../../api/pm12'
import { caseProblemCode, verificationCaseService, type ReporterPhotoScope } from '../../../api/services/verificationCaseService'
import { Button } from '../../../components/ui/Button'
import { Dialog, DialogContent } from '../../../components/arc/dialog/dialog'
import { useBlobUrl } from '../../../hooks/useBlobUrl'

function useReporterImage(session: Pm12Session, scope: ReporterPhotoScope, original: boolean, enabled: boolean) {
  const image = useQuery({
    queryKey: ['case-reporter-photo', session[0], scope.caseId, session, scope, original],
    queryFn: ({ signal }) => verificationCaseService.reporterPhoto(session, scope, original, signal),
    enabled, staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: true,
  })
  const expiresAt = image.data?.expiresAt
  const [expiredGrant, setExpiredGrant] = useState<number>()
  useEffect(() => {
    if (!expiresAt) return
    const timeout = window.setTimeout(() => setExpiredGrant(expiresAt), Math.max(0, expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [expiresAt])
  const expired = expiresAt !== undefined && (expiredGrant === expiresAt || expiresAt <= Date.now())
  const url = useBlobUrl(enabled && !expired && !image.isError && !image.isFetching ? image.data?.image : undefined)
  return { ...image, url, expired }
}

export function ReporterPhoto({ session, scope, label = 'Ảnh phản ánh' }: {
  session: Pm12Session; scope: ReporterPhotoScope; label?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [accessLost, setAccessLost] = useState(false)
  useEffect(() => {
    if (visible || !box.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true)
    })
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [visible])
  const preview = useReporterImage(session, scope, false, visible && !accessLost)
  const thumbnailUnavailable = isAxiosError(preview.error) && preview.error.response?.status === 503 &&
    caseProblemCode(preview.error) === 'thumbnail_unavailable'
  const unavailable = accessLost || preview.isError || preview.expired
  const showOriginal = (event: React.MouseEvent<HTMLButtonElement>) => {
    opener.current = event.currentTarget
    setOpen(true)
  }
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    const target = opener.current?.isConnected ? opener.current : box.current
    target?.focus({ preventScroll: true })
  }
  return <div ref={box} tabIndex={-1} className="min-h-8 min-w-0">
    {!accessLost && preview.url ? <Button type="button" variant="ghost" className="h-auto p-0"
      aria-label={`Mở ảnh gốc · ${label}`} onClick={showOriginal}>
      <img src={preview.url} alt={label} className="h-12 w-16 rounded object-cover" />
    </Button> : !accessLost && thumbnailUnavailable ? <Button size="sm" variant="outline" onClick={showOriginal}>Mở ảnh gốc</Button>
      : unavailable ? <div className="flex flex-wrap items-center gap-1">
        <span className="case-workspace-meta">Không xem được ảnh</span>
        <Button size="sm" variant="ghost" onClick={() => {
          if (accessLost) setAccessLost(false)
          else void preview.refetch()
        }}>Tải lại ảnh</Button>
      </div> : <span className="case-workspace-meta" role="status">Đang tải ảnh…</span>}
    <Dialog open={open && !accessLost && (!unavailable || thumbnailUnavailable)}
      onOpenChange={setOpen}>
      <DialogContent title={label} onCloseAutoFocus={restoreFocus}
        style={{ width: 'min(calc(100vw - 2rem), 56rem)' }}>
        {open && !accessLost && (!unavailable || thumbnailUnavailable) &&
          <ReporterOriginal session={session} scope={scope} label={label} onAccessLost={() => {
            setOpen(false)
            setAccessLost(true)
          }} />}
      </DialogContent>
    </Dialog>
  </div>
}

function ReporterOriginal({ session, scope, label, onAccessLost }: {
  session: Pm12Session; scope: ReporterPhotoScope; label: string; onAccessLost: () => void
}) {
  const original = useReporterImage(session, scope, true, true)
  const status = isAxiosError(original.error) ? original.error.response?.status : undefined
  useEffect(() => {
    if (status === 401 || status === 403 || status === 404 || status === 410) onAccessLost()
  }, [status, onAccessLost])
  return original.isError || original.expired ? <div role="alert">
      <p>Không xem được ảnh gốc.</p>
      <Button size="sm" variant="outline" onClick={() => void original.refetch()}>Tải lại ảnh</Button>
    </div> : original.url ? <img src={original.url} alt={label} className="mx-auto max-h-[62vh] max-w-full object-contain" />
      : <p role="status">Đang tải ảnh gốc…</p>
}
