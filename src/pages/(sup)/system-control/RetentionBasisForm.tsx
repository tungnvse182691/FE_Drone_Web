import React, { useState } from 'react'
import { retentionService, type RetentionBasisSnapshot } from '../../../api/services/retentionService'
import { Empty, Feedback, Field, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

interface Obligation { id?: string; warrantyId?: string }
export interface ReviewedRetentionFile {
  applicableObligations: Obligation[]
  basisSnapshot: RetentionBasisSnapshot | null
}

/** Xác nhận căn cứ lưu trữ của một tệp: chọn nghĩa vụ bảo hành áp dụng (từ BE), nhập lý do, PUT …/retention/files/{id}/basis. */
export const RetentionBasisForm: React.FC<{ projectId: string; fileId: string; initialFile: ReviewedRetentionFile }> = ({ projectId, fileId, initialFile }) => {
  const [reviewedFile] = useState(initialFile)
  const obligations = reviewedFile.applicableObligations
    .map((obligation) => String(obligation.warrantyId || obligation.id || '')).filter(Boolean)
  const [chosen, setChosen] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const submit = async () => {
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const view = await retentionService.confirmRetentionBasis(projectId, fileId, chosen, reason, reviewedFile.basisSnapshot)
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
          {obligations.map((id) => (<label key={id} className={`rg-row flex cursor-pointer items-start gap-2 !py-2 ${chosen.includes(id) ? '!border-brand-navy' : ''}`}><input type="checkbox" className="mt-0.5 accent-brand-navy" disabled={busy} checked={chosen.includes(id)} onChange={() => toggle(id)} /><span className="break-all font-mono">{id}</span></label>))}
        </div>
      )}
      <Field label="Lý do xác nhận căn cứ lưu trữ"><textarea aria-label="Lý do xác nhận căn cứ lưu trữ" rows={2} maxLength={1000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do" className="rg-field w-full" /></Field>
      <Feedback error={error} message={message} />
      <div className="rg-footer">
        <PanelButton variant="primary" loading={busy} disabled={busy || !reason.trim()} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận căn cứ'}</PanelButton>
      </div>
    </PanelShell>
  )
}
