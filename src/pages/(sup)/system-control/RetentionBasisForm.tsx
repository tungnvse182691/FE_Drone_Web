import React, { useState } from 'react'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { retentionService, type RetentionBasisSnapshot } from '../../../api/services/retentionService'
import { Empty, Feedback, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { RgCheckbox, RgTextarea } from '../../../components/ui/FormControls'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { retentionClassificationLabel } from './retentionReasonLabels'

interface Obligation {
  id?: string
  warrantyId?: string
  scope?: string | null
  status?: string | null
  handoverDate?: string | null
  warrantyEndDate?: string | null
  endDate?: string | null
  roadSectionName?: string | null
  [key: string]: unknown
}

function formatObligationLabel(o: Obligation, idx: number, projectName?: string, fallbackWarrantyEnd?: string): string {
  const parts: string[] = [`Nghĩa vụ bảo hành #${idx + 1}`]
  if (o.roadSectionName) parts.push(`Tuyến ${o.roadSectionName}`)
  else if (projectName) parts.push(`Dự án ${projectName}`)
  if (o.scope) parts.push(o.scope === 'PROJECT' ? 'Phạm vi toàn dự án' : String(o.scope))
  const endDate = o.warrantyEndDate || o.endDate || fallbackWarrantyEnd
  if (endDate) parts.push(`Hết hạn bảo hành: ${endDate}`)
  if (o.status) parts.push(o.status === 'ACTIVE' ? 'Đang hiệu lực' : String(o.status))
  return parts.join(' · ')
}

/** Xác nhận căn cứ lưu trữ của một tệp: chọn nghĩa vụ bảo hành áp dụng (từ BE), nhập lý do, PUT …/retention/files/{id}/basis. */
export const RetentionBasisForm: React.FC<{
  projectId: string
  projectName?: string
  warrantyEndDate?: string
  fileId: string
  initialFile: { basisSnapshot?: RetentionBasisSnapshot | null; applicableObligations?: Obligation[] }
}> = ({ projectId, projectName, warrantyEndDate, fileId, initialFile }) => {
  const [reviewedFile] = useState(initialFile)
  const obligations = ((reviewedFile.applicableObligations || []) as Obligation[])
    .map((o, idx) => ({
      id: String(o.warrantyId || o.id || ''),
      displayLabel: formatObligationLabel(o, idx, projectName, warrantyEndDate),
    }))
    .filter((o) => o.id)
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
      const view = await retentionService.confirmRetentionBasis(projectId, fileId, chosen, reason, reviewedFile.basisSnapshot ?? null)
      setMessage(
        `Đã xác nhận căn cứ lưu trữ (phiên bản ${view?.revision ?? '—'}, phân loại: ${retentionClassificationLabel(view?.classification)}).`,
      )
      setReason('')
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { code?: string; title?: string } }; message?: string }
      setError(err.response ? `HTTP ${err.response.status} ${err.response.data?.code || err.response.data?.title || ''}` : err.message || 'Lỗi không xác định')
    } finally { setBusy(false); guard.release() }
  }
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <PanelShell as="div" icon="verified_user" title="Xác nhận căn cứ lưu trữ" className="mt-3" data-testid="retention-basis-form">
      <p className="text-[11px] text-[var(--text-secondary)]">
        Chọn nghĩa vụ bảo hành áp dụng cho tệp này và nhập lý do xác nhận. Kết quả xác nhận sẽ làm căn cứ cho lượt kiểm tra điều kiện lưu trữ tiếp theo.
      </p>
      {obligations.length === 0 && <Empty icon="shield">Tệp không có nghĩa vụ bảo hành áp dụng; xác nhận với danh sách rỗng nếu phù hợp.</Empty>}
      {obligations.length > 0 && (
        <div className="space-y-1.5">
          {obligations.map((o) => (
            <div key={o.id} className={`rg-row rounded-lg border p-2.5 space-y-1 ${chosen.includes(o.id) ? '!border-[var(--accent)] bg-[var(--accent-subtle)]' : 'border-[var(--border)]'}`}>
              <RgCheckbox
                disabled={busy}
                checked={chosen.includes(o.id)}
                onCheckedChange={() => toggle(o.id)}
                label={o.displayLabel}
              />
              <details className="pl-6 text-[11px] text-[var(--text-muted)]">
                <summary className="cursor-pointer">Mã kỹ thuật nghĩa vụ</summary>
                <div className="mt-1 flex items-center gap-2 font-mono">
                  <span className="truncate">{o.id}</span>
                  <CopyButton value={o.id} label="Sao chép" variant="plain" />
                </div>
              </details>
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
        placeholder="Nhập lý do xác nhận căn cứ lưu trữ (bắt buộc)..."
      />
      <Feedback error={error} message={message} />
      <div className="rg-footer">
        <PanelButton variant="primary" loading={busy} disabled={busy || !reason.trim()} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận căn cứ'}</PanelButton>
      </div>
    </PanelShell>
  )
}
