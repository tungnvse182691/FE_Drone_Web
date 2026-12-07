import { useState } from 'react'
import { offlineError, pendingOfflinePackage, prepareOfflinePackage } from '../../api/services/offlineCoordinationService'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { Feedback, Field, PanelButton } from '../../components/ui/PanelKit'

export function OfflinePackagePrepare({ projectId, onPrepared }: {
  projectId: string
  onPrepared: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const guard = useSubmitGuard()
  let pending: ReturnType<typeof pendingOfflinePackage> = null
  let journalError = false
  try { pending = pendingOfflinePackage(projectId) } catch { journalError = true }

  async function submit() {
    if (journalError || (!pending?.hasReceipt && !file) || !guard.acquire()) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const raw = pending?.hasReceipt ? undefined : await file?.text()
      try {
        await prepareOfflinePackage(projectId, raw)
      } catch (err) {
        const waiting = pendingOfflinePackage(projectId)
        const text = offlineError(err)
        setError(waiting?.hasReceipt
          ? 'Đã nhận biên nhận. Vui lòng đọc lại kết quả.'
          : waiting ? `${text} Yêu cầu đang chờ đối chiếu.` : text)
        return
      }
      setMessage('Đã chuẩn bị gói ngoại tuyến.')
      setFile(null)
      onPrepared()
    } catch (err) {
      console.warn('Offline package input could not be read', err)
      setError('Không đọc được tệp hoặc yêu cầu đang chờ.')
    } finally {
      setBusy(false)
      guard.release()
    }
  }

  return <details className="rg-holo-card rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
    <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--foreground)]">Chuẩn bị gói ngoại tuyến</summary>
    <div className="space-y-3 border-t border-[var(--border)] p-4">
      {journalError ? <Feedback error="Không đọc được yêu cầu đang chờ." /> : <>
        {pending?.hasReceipt
          ? <p className="text-xs text-[var(--text-secondary)]">Máy chủ đã nhận yêu cầu. Đọc lại để xác nhận kết quả.</p>
          : <Field label={pending ? 'Chọn lại tệp ban đầu' : 'Tệp gói mã hóa đã ký'}>
              <input key={message} type="file" accept=".json,application/json" aria-label="Tệp gói mã hóa đã ký"
                disabled={busy} className="rg-field w-full" onChange={event => { setFile(event.target.files?.[0] ?? null); setError('') }} />
            </Field>}
        <Feedback error={error} message={message} />
        <div>
          <PanelButton variant="primary" loading={busy} disabled={busy || (!pending?.hasReceipt && !file)} onClick={() => void submit()}>
            {pending?.hasReceipt ? 'Đọc lại kết quả' : pending ? 'Đối chiếu yêu cầu' : 'Chuẩn bị gói'}
          </PanelButton>
        </div>
      </>}
    </div>
  </details>
}
