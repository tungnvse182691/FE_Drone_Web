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
  obligationType?: string | null
  type?: string | null
  sourceType?: string | null
  scope?: string | null
  status?: string | null
  handoverDate?: string | null
  warrantyStartDate?: string | null
  startDate?: string | null
  warrantyEndDate?: string | null
  endDate?: string | null
  roadSectionName?: string | null
  description?: string | null
  [key: string]: unknown
}

const OBLIGATION_TYPE_VI: Record<string, string> = {
  WARRANTY: 'Nghĩa vụ bảo hành',
  HANDOVER: 'Nghĩa vụ bàn giao',
  PROJECT_WARRANTY: 'Nghĩa vụ bảo hành dự án',
  ROAD_SECTION_WARRANTY: 'Nghĩa vụ bảo hành tuyến đường',
}

function formatDateVN(value?: string | null): string {
  if (!value) return ''
  const trimmed = value.trim()
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) return trimmed
  const d = new Date(ms)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function formatBasisError(e: unknown): string {
  const err = e as { response?: { status?: number; data?: { code?: string; detail?: string; title?: string } }; message?: string }
  const status = err.response?.status
  const code = (err.response?.data?.code || '').toLowerCase()
  if (status === 403 || code === 'access_forbidden') {
    return 'Chỉ Kỹ sư giám sát có quyền xác nhận căn cứ lưu trữ cho dự án này.'
  }
  if (status === 412 || code.includes('concurrency') || code.includes('precondition') || code.includes('etag')) {
    return 'Phiên bản căn cứ hoặc kiểm kê đã thay đổi bởi phiên khác. Vui lòng đóng và mở lại chi tiết tệp để đọc dữ liệu mới nhất.'
  }
  if (status === 409) {
    if (code.includes('inventory')) return 'Dữ liệu kiểm kê của tệp chưa đầy đủ hoặc đã thay đổi; vui lòng kiểm tra lại điều kiện lưu trữ trước khi xác nhận.'
    if (code.includes('warranty') || code.includes('obligation')) return 'Danh sách nghĩa vụ bảo hành đã chọn chưa khớp đầy đủ với nghĩa vụ hiện hành của tệp.'
    return 'Không thể xác nhận căn cứ do trạng thái hồ sơ đã thay đổi. Vui lòng tải lại chi tiết tệp.'
  }
  return err.response?.data?.detail || err.message || 'Không thể xác nhận căn cứ lưu trữ. Vui lòng thử lại.'
}

function formatObligationLabel(o: Obligation, idx: number, projectName?: string, fallbackWarrantyEnd?: string): string {
  const rawType = String(o.obligationType || o.type || o.sourceType || '').toUpperCase()
  const typeLabel = OBLIGATION_TYPE_VI[rawType] || 'Nghĩa vụ bảo hành'
  const parts: string[] = [`${typeLabel} #${idx + 1}`]
  if (o.roadSectionName) parts.push(`Tuyến ${o.roadSectionName}`)
  else if (projectName) parts.push(`Dự án ${projectName}`)
  if (o.scope) parts.push(o.scope === 'PROJECT' ? 'Phạm vi toàn dự án' : String(o.scope))
  const startDate = formatDateVN(o.warrantyStartDate || o.startDate || o.handoverDate)
  const endDate = formatDateVN(o.warrantyEndDate || o.endDate || fallbackWarrantyEnd)
  if (startDate && endDate) parts.push(`Thời hạn: ${startDate} → ${endDate}`)
  else if (endDate) parts.push(`Hết hạn bảo hành: ${endDate}`)
  if (o.status) {
    const st = String(o.status).toUpperCase()
    parts.push(st === 'ACTIVE' ? 'Đang hiệu lực' : st === 'EXPIRED' ? 'Đã hết hạn' : String(o.status))
  }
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
  const [chosen, setChosen] = useState<string[]>(() => obligations.map((o) => o.id))
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const missingRequiredObligations = obligations.length > 0 && chosen.length !== obligations.length

  const submit = async () => {
    if (missingRequiredObligations) {
      setError('Cần chọn đầy đủ tất cả nghĩa vụ bảo hành hiện hành áp dụng cho tệp này theo quy định máy chủ.')
      return
    }
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const view = await retentionService.confirmRetentionBasis(projectId, fileId, chosen, reason, reviewedFile.basisSnapshot ?? null)
      setMessage(
        `Đã xác nhận căn cứ lưu trữ (phiên bản ${view?.revision ?? '—'}, phân loại: ${retentionClassificationLabel(view?.classification)}).`,
      )
      setReason('')
    } catch (e) {
      setError(formatBasisError(e))
    } finally { setBusy(false); guard.release() }
  }
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <PanelShell as="div" icon="verified_user" title="Xác nhận căn cứ lưu trữ" className="mt-3" data-testid="retention-basis-form">
      <p className="text-[11px] text-[var(--text-secondary)]">
        Thao tác này xác nhận các nghĩa vụ bảo hành liên quan đến tệp làm căn cứ đánh giá thời hạn lưu trữ; không phải nghiệm thu sửa chữa và không tự động xóa tệp.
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
      {missingRequiredObligations && (
        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
          Cần chọn đầy đủ tất cả nghĩa vụ bảo hành đang áp dụng cho tệp này trước khi xác nhận.
        </p>
      )}
      <Feedback error={error} message={message} />
      <div className="rg-footer">
        <PanelButton variant="primary" loading={busy} disabled={busy || !reason.trim() || missingRequiredObligations} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận căn cứ'}</PanelButton>
      </div>
    </PanelShell>
  )
}
