import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '@/components/ui/OverlayKit'
import { RgTextarea } from '@/components/ui/FormControls'
import { ErrorState } from '@/components/ui/StateBlocks'
import { fieldObservationService } from '@/api/services/fieldObservationService'
import { prepareUnifiedCommand, runUnifiedCommand, unifiedError, type UnifiedCommand } from '@/api/services/unifiedFieldService'
import { useAuthStore } from '@/store/authStore'
import { useToastStore } from '@/store/toastStore'
import { useBlobUrl } from '@/hooks/useBlobUrl'

export function useFieldScope() {
  const user = useAuthStore(s => s.user)
  const epoch = useAuthStore(s => s.authEpoch)
  return [epoch, user?.id, user?.role] as const
}

export const fieldPanel = 'space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4'
export const fieldText = 'text-sm text-[var(--text-secondary)]'
export const fieldDate = (value?: string) => value
  ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận'
export const fieldCode = (value: string) => value.slice(0, 8).toUpperCase()

export const fieldCommandStorageKey = (actor: string | undefined, path: string) => 'rg_unified_command:' + actor + ':' + path

export function FieldCommandDialog<T>({ title, path, etag, children, close, completed, payload, refresh, maxReason = 1000, reasonRequired = true }: {
  title: string; path: string; etag?: unknown; children?: ReactNode
  close: () => void; completed: (receipt: T) => void; refresh?: () => void
  payload: (reason: string) => object | Promise<object>; maxReason?: number; reasonRequired?: boolean
}) {
  const [epoch, actor] = useFieldScope()
  const journal = fieldCommandStorageKey(actor, path)
  const [pending, setPending] = useState<(UnifiedCommand & { title?: string }) | null>(() => {
    const value = sessionStorage.getItem(journal)
    try {
      const command = value ? JSON.parse(value) as Partial<UnifiedCommand> & { title?: string } : null
      return command && typeof command.key === 'string' && command.body && typeof command.body === 'object'
        ? command as UnifiedCommand & { title?: string } : null
    } catch {
      return null
    }
  })
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [journal, epoch])
  const assertActive = () => {
    const current = useAuthStore.getState()
    if (!mounted.current || !current.isAuthenticated || current.user?.id !== actor || current.authEpoch !== epoch) {
      throw new Error('Màn hình hoặc phiên làm việc đã thay đổi.')
    }
  }
  async function send() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setMessage('')
    try {
      const note = reason.trim()
      if (!pending && reasonRequired && (!note || note.length > maxReason)) throw new Error('Nhập lý do hợp lệ trước khi gửi.')
      const command = pending ?? { ...prepareUnifiedCommand(await payload(note), etag), title }
      assertActive()
      sessionStorage.setItem(journal, JSON.stringify(command))
      setPending(command)
      const result = await runUnifiedCommand<T>(path, command, assertActive)
      sessionStorage.removeItem(journal)
      assertActive()
      completed(result.data)
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined
      const pointWrite = path.includes('/field-repair-points/')
      const conflict = pointWrite && (status === 409 || status === 412)
      if (conflict || (status && [400, 403, 404, 409, 412, 422, 428].includes(status) && !pending)) {
        sessionStorage.removeItem(journal)
        setPending(null)
      }
      if (pointWrite && refresh && mounted.current && useAuthStore.getState().authEpoch === epoch &&
        (conflict || (isAxiosError(error) && (!status || status === 408 || status >= 500)))) {
        close()
        refresh()
        useToastStore.getState().error(conflict ? unifiedError(error) : 'Chưa xác nhận được kết quả. Đang tải lại điểm để đối soát trước khi thử lại.')
        return
      }
      if ((!status || status === 408 || status >= 500) && path.includes('/normal-repair-lots')) refresh?.()
      setMessage(unifiedError(error))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return <AppDialog open title={pending ? pending.title || "Đối soát yêu cầu đã gửi" : title} preventClose={busy} onOpenChange={open => { if (!open) close() }} footer={<>
    <Button variant="secondary" onClick={close} disabled={busy}>Đóng</Button>
    {refresh && (pending || message) && <Button variant="secondary" onClick={refresh} disabled={busy}>Đọc lại hồ sơ</Button>}
    <Button variant="primary" loading={busy} onClick={() => void send()}>{pending ? 'Đối soát yêu cầu đã gửi' : 'Xác nhận'}</Button>
  </>}>
    <div className="space-y-3">
      {pending ? <p className={fieldText}>Đang giữ nguyên yêu cầu đã gửi. Đọc lại hồ sơ hoặc đối soát yêu cầu này trước khi gửi thao tác mới.</p> : <>
        {children}
        {reasonRequired && <RgTextarea label="Lý do" maxLength={maxReason} value={reason} onValueChange={setReason} />}
      </>}
      {message && <p role="alert" className="text-sm text-[var(--danger)]">{message}</p>}
    </div>
  </AppDialog>
}

export function FieldPhotoButton({ fileId, name, projectId }: { fileId: string; name: string; projectId: string }) {
  const [open, setOpen] = useState(false)
  const scope = useFieldScope()
  const photo = useQuery({
    queryKey: ['unified-private-photo', ...scope, projectId, fileId],
    queryFn: ({ signal }) => fieldObservationService.readEvidenceContent(fileId, signal),
    enabled: open, retry: false, gcTime: 0,
  })
  const url = useBlobUrl(open ? photo.data : undefined)
  return <>
    <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{name}</Button>
    {open && <AppDialog open title={name} size="lg" onOpenChange={setOpen}>
      {photo.isPending && <p role="status">Đang tải ảnh…</p>}
      {photo.isError && <ErrorState message={unifiedError(photo.error)} onRetry={() => void photo.refetch()} />}
      {url && <img className="mx-auto h-auto max-w-full object-contain" src={url} alt={name} />}
    </AppDialog>}
  </>
}
