import { AppDialog } from '../../../components/ui/OverlayKit'
import { PanelButton } from '../../../components/ui/PanelKit'
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { defectLifecycleError, defectLifecycleService } from '../../../api/services/defectLifecycleService'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { useAuthStore } from '../../../store/authStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

type Props = Parameters<typeof defectLifecycleService.closure>[0]
type View = Awaited<ReturnType<typeof defectLifecycleService.closure>>

export function DefectClosurePanel({ projectId, packageId, itemId }: Props) {
  const ref = { projectId, packageId, itemId }
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const [view, setView] = useState<View>()
  const [loadError, setLoadError] = useState('')
  const [writeError, setWriteError] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [reload, setReload] = useState(0)
  const guard = useSubmitGuard()
  let pending: ReturnType<typeof defectLifecycleService.pending> = null
  let journalError = ''
  try { pending = defectLifecycleService.pending(ref) } catch (error) { journalError = defectLifecycleError(error) }

  useEffect(() => {
    const controller = new AbortController()
    setView(undefined); setLoadError('')
    defectLifecycleService.closure({ projectId, packageId, itemId }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setView(result) })
      .catch(error => { if (!controller.signal.aborted) setLoadError(defectLifecycleError(error)) })
    return () => controller.abort()
  }, [projectId, packageId, itemId, reload])

  const canSubmit = !busy && !journalError && (!!pending || (!!view?.canClose && !!reason.trim()))
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!canSubmit || !guard.acquire()) return
    setBusy(true); setWriteError('')
    try {
      const result = await defectLifecycleService.close(ref, reason, view)
      setView(result); setReason(''); setLoadError(''); setOpen(false)
      // Đồng bộ toàn bộ cache liên quan (Repair, Acceptance, Dashboard, Case/Inbox, Defect, Project Overviews)
      if (result.closed && useAuthStore.getState().authEpoch === authEpoch) {
        invalidateRepairWorkflow(queryClient, authEpoch, user?.id, user?.role, projectId)
        void queryClient.invalidateQueries({ queryKey: ['project-overviews'] })
        void queryClient.invalidateQueries({ queryKey: ['ai-inbox'] })
        void queryClient.invalidateQueries({ queryKey: ['triage-cases'] })
        void queryClient.invalidateQueries({ queryKey: ['defect'] })
      }
    } catch (error) {
      setWriteError(defectLifecycleError(error))
      setReload(n => n + 1)
    } finally { guard.release(); setBusy(false) }
  }

  return <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--foreground)] p-4 text-sm space-y-2" data-testid="defect-closure-panel">
    <h2 className="font-bold">Đóng khiếm khuyết</h2>
    {view && <p className="text-[var(--text-secondary)]">Khiếm khuyết #{view.defectId.slice(0, 8).toUpperCase()} · Tách biệt với nghiệm thu hạng mục.</p>}
    {view?.closed && <p role="status" className="font-semibold text-emerald-700 dark:text-emerald-300">Khiếm khuyết đã đóng.{view.closure?.at && ` Ngày ghi nhận: ${new Date(view.closure.at).toLocaleString('vi-VN')}.`}</p>}
    {view?.blocker && <p role="status" className="text-[var(--text-secondary)]">{view.blocker}</p>}
    {!view && !loadError && <p role="status" className="text-[var(--text-muted)]">Đang đối chiếu hồ sơ vòng đời…</p>}
    {loadError && <p role="alert" className="text-[var(--danger)]">Không đọc được hồ sơ: {loadError}</p>}
    {(journalError || writeError) && <p role="alert" className="text-[var(--danger)]">{journalError || writeError}</p>}
    {(loadError || view?.blocker || writeError) && <button type="button" disabled={busy} className="underline text-xs" onClick={() => setReload(n => n + 1)}>Đọc lại hồ sơ</button>}
    {(pending || view?.canClose) && !journalError &&
      <PanelButton onClick={() => setOpen(true)}>{pending ? 'Mở yêu cầu đang chờ' : 'Đóng khiếm khuyết'}</PanelButton>}
    <AppDialog open={open} onOpenChange={setOpen} title="Đóng khiếm khuyết" preventClose={busy} size="sm">
    <form className="space-y-3" onSubmit={submit}>
      {(loadError || journalError || writeError) && <p role="alert" className="text-[var(--danger)]">{journalError || writeError || loadError}</p>}
      <label className="grid gap-1">Lý do đóng khiếm khuyết
        <textarea className="rg-field" maxLength={2000} required disabled={busy || !!pending} value={pending?.body.reason ?? reason} onChange={e => setReason(e.target.value)} />
      </label>
      {pending && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">{pending.received ? 'Đã nhận phản hồi ghi; chỉ đối chiếu lại, không gửi lệnh mới.' : 'Kết quả lần gửi trước chưa rõ; thử lại đúng yêu cầu đã lưu.'}</p>}
      <div className="rg-footer">
        <PanelButton type="button" disabled={busy} onClick={() => setOpen(false)}>Hủy</PanelButton>
        <PanelButton type="submit" variant="primary" loading={busy} disabled={!canSubmit}>
          {busy ? 'Đang xử lý…' : pending?.received ? 'Đối chiếu biên nhận' : pending ? 'Thử lại yêu cầu đang chờ' : 'Xác nhận đóng khiếm khuyết'}
        </PanelButton>
      </div>
    </form>
    </AppDialog>
  </section>
}
