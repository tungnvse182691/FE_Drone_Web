import React, { useEffect, useState } from 'react'
import { retentionService, type RetentionBasisSnapshot } from '../../../api/services/retentionService'
import { Empty, Feedback, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { RgCheckbox, RgTextarea } from '../../../components/ui/FormControls'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

interface Obligation { id?: string; warrantyId?: string; [key: string]: unknown }

/** Xác nhận căn cứ lưu trữ của một tệp: chọn nghĩa vụ bảo hành áp dụng (từ BE), nhập lý do, PUT …/retention/files/{id}/basis. */
export const RetentionBasisForm: React.FC<{
  projectId: string
  fileId: string
  initialFile?: { basisSnapshot?: RetentionBasisSnapshot | null; applicableObligations?: Obligation[] } | null
}> = ({ projectId, fileId, initialFile }) => {
  const [obligations, setObligations] = useState<{ id: string; label: string }[]>(() => {
    const rows = (initialFile?.applicableObligations || []) as Obligation[]
    return rows.map((o) => ({ id: String(o.warrantyId || o.id || ''), label: JSON.stringify(o) })).filter((o) => o.id)
  })
  const [chosen, setChosen] = useState<string[]>([])
  const [basisSnapshot, setBasisSnapshot] = useState<RetentionBasisSnapshot | null>(() => initialFile?.basisSnapshot ?? null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (initialFile) {
      setBasisSnapshot(initialFile.basisSnapshot ?? null)
      const rows = (initialFile.applicableObligations || []) as Obligation[]
      setObligations(rows.map((o) => ({ id: String(o.warrantyId || o.id || ''), label: JSON.stringify(o) })).filter((o) => o.id))
      return
    }
    const controller = new AbortController()
    retentionService.getRetentionFile(projectId, fileId, controller.signal).then((f) => {
      if (controller.signal.aborted) return
      setBasisSnapshot(f.basisSnapshot)
      const rows = (f.applicableObligations || []) as Obligation[]
      setObligations(rows.map((o) => ({ id: String(o.warrantyId || o.id || ''), label: JSON.stringify(o) })).filter((o) => o.id))
    }).catch((e) => { if (!controller.signal.aborted) setError(e?.response ? `HTTP ${e.response.status} ${e.response.data?.code || ''}` : e.message) })
    return () => controller.abort()
  }, [projectId, fileId, initialFile])

  const submit = async () => {
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const view = await retentionService.confirmRetentionBasis(projectId, fileId, chosen, reason, basisSnapshot)
      setMessage(`Đã xác nhận căn cứ lưu trữ (phiên bản ${view?.revision ?? '—'}, phân loại ${view?.classification || '—'}).`); setReason('')
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { code?: string; title?: string } }; message?: string }
      setError(err.response ? `HTTP ${err.response.status} ${err.response.data?.code || err.response.data?.title || ''}` : err.message || 'Lỗi không xác định')
    } finally { setBusy(false); guard.release() }
  }
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <PanelShell as="div" icon="verified_user" title="Xác nhận căn cứ lưu trữ" className="mt-3" data-testid="retention-basis-form">
      {obligations.length === 0 && <Empty icon="shield">Tệp không có nghĩa vụ bảo hành áp dụng; xác nhận với danh sách rỗng.</Empty>}
      {obligations.length > 0 && (
        <div className="space-y-1.5">
          {obligations.map((o) => (
            <div key={o.id} className={`rg-row rounded-lg border p-2 ${chosen.includes(o.id) ? '!border-[var(--accent)] bg-[var(--accent-subtle)]' : 'border-[var(--border)]'}`}>
              <RgCheckbox
                disabled={busy}
                checked={chosen.includes(o.id)}
                onCheckedChange={() => toggle(o.id)}
                label={o.id}
              />
            </div>
          ))}
        </div>
      )}
      <RgTextarea
        aria-label="Lý do xác nhận căn cứ lưu trữ"
        label="Lý do xác nhận căn cứ lưu trữ"
        rows={2}
        maxLength={1000}
        disabled={busy}
        value={reason}
        onValueChange={setReason}
        placeholder="Lý do"
      />
      <Feedback error={error} message={message} />
      <div className="rg-footer">
        <PanelButton variant="primary" loading={busy} disabled={busy || !reason.trim()} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận căn cứ'}</PanelButton>
      </div>
    </PanelShell>
  )
}
