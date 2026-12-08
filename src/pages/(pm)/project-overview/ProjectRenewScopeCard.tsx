import React, { useState } from 'react'
import { lifecycleRenewService, type LifecycleView } from '../../../api/services/lifecycleRenewService'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, Field, KV, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { projectClosureLabel } from '../projects/projectClosureQuery'

const LIFECYCLE_KIND_LABEL: Record<string, string> = {
  DeclareConstruction: 'Khai báo hoàn thành thi công',
  ConfirmConstruction: 'Xác nhận hoàn thành thi công',
  OperationalClosure: 'Đóng vận hành dự án',
  RenewedHandlingScope: 'Gia hạn phạm vi xử lý sau đóng vận hành',
  '2': 'Đóng vận hành dự án',
}

/** Giám sát: gia hạn phạm vi xử lý sau khi dự án đã đóng vận hành. Dữ liệu vòng đời đọc từ BE. */
export const ProjectRenewScopeCard: React.FC<{
  projectId: string
  view?: LifecycleView
  readError: boolean
  onReload: () => Promise<unknown>
}> = ({ projectId, view, readError, onReload }) => {
  const [closureId, setClosureId] = useState('')
  const [scope, setScope] = useState('')
  const [basis, setBasis] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const closures = view ? lifecycleRenewService.closures(view) : []
  const submit = async () => {
    if (!view || !guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      await lifecycleRenewService.renew(projectId, view, { operationalClosureId: closureId, reason, handlingScope: scope, basis })
      setMessage('Đã ghi nhận gia hạn phạm vi xử lý.'); setScope(''); setBasis(''); setReason(''); await onReload()
    } catch (e) { setError(exportError(e)) } finally { setBusy(false); guard.release() }
  }
  const cls = 'rg-field w-full'

  if (view && closures.length === 0 && !readError && !error && !message) {
    return (
      <details
        data-testid="project-renew-scope"
        className="rg-holo-card rounded-2xl px-4 py-3 text-xs group"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-[var(--foreground)]">
          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[var(--accent-ink)] shrink-0">event_repeat</span>
            <span className="truncate">Gia hạn phạm vi xử lý sau đóng vận hành</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <Pill tone="neutral">{projectClosureLabel(view.operationalClosure) ?? 'Chưa đóng vận hành'}</Pill>
            <span className="material-symbols-outlined text-[16px] text-[var(--text-muted)] transition-transform group-open:rotate-180">expand_more</span>
          </span>
        </summary>
        <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-[var(--text-secondary)]">
          <p className="leading-relaxed">
            Dự án chưa có bản ghi đóng vận hành nên chưa áp dụng gia hạn phạm vi xử lý. Khi dự án đã đóng vận hành, Giám sát có thể ghi nhận phạm vi cần tiếp tục xử lý kèm căn cứ vào lịch sử vòng đời.
          </p>
          {view.history.length > 0 && (
            <div data-testid="lifecycle-history" className="space-y-1.5 pt-1">
              <SectionTitle icon="history">Lịch sử vòng đời</SectionTitle>
              <div className="space-y-1.5">
                {view.history.map((h) => (<p key={h.id} className="rg-row !py-2">{LIFECYCLE_KIND_LABEL[String(h.kind)] ?? String(h.kind)} · {h.recordedAtUtc ? new Date(h.recordedAtUtc).toLocaleString('vi-VN') : '—'}{h.reason ? ` — ${h.reason}` : ''}{h.handlingScope ? ` · phạm vi: ${h.handlingScope}` : ''}</p>))}
              </div>
            </div>
          )}
        </div>
      </details>
    )
  }

  return (
    <PanelShell
      icon="event_repeat"
      title="Gia hạn phạm vi xử lý sau đóng vận hành"
      subtitle="Chỉ áp dụng sau khi dự án đã có bản ghi đóng vận hành, dùng để ghi nhận phạm vi cần tiếp tục xử lý kèm căn cứ vào lịch sử vòng đời. Thao tác này không tự thay đổi ngày bảo hành."
      className="!p-5 !rounded-[16px]"
      data-testid="project-renew-scope"
    >
      <Feedback error={error} message={message} />
      {readError && <div role="alert" className="text-sm text-[var(--danger)]">
        Chưa tải được trạng thái đóng vận hành.
        <button type="button" className="ml-3 underline" onClick={() => { void onReload() }}>Thử lại</button>
      </div>}
      {!view && !readError && <Loading />}
      {view && (
        <div className="rg-subcard">
          <KV items={[
            { k: 'Đóng vận hành', v: projectClosureLabel(view.operationalClosure) ?? 'Chưa xác định' },
          ]} />
        </div>
      )}
      {view && closures.length === 0 && <Empty icon="event_busy">Dự án chưa có bản ghi đóng vận hành, chưa thể gia hạn phạm vi xử lý.</Empty>}
      {closures.length > 0 && (
        <>
          <div className="rg-grid">
            <Field label="Bản ghi đóng vận hành">
              <select aria-label="Bản ghi đóng vận hành" value={closureId} disabled={busy} onChange={(e) => setClosureId(e.target.value)} className={cls}>
                <option value="">Chọn bản ghi đóng vận hành</option>
                {closures.map((c) => (<option key={c.id} value={c.id}>#{c.id.slice(0, 8)} · {c.recordedAtUtc ? new Date(c.recordedAtUtc).toLocaleString('vi-VN') : '—'}</option>))}
              </select>
            </Field>
            <Field label="Phạm vi xử lý gia hạn" span="col-span-12 lg:col-span-4"><textarea aria-label="Phạm vi xử lý gia hạn" rows={2} maxLength={4000} disabled={busy} value={scope} onChange={(e) => setScope(e.target.value)} placeholder="Phạm vi xử lý" className={cls} /></Field>
            <Field label="Căn cứ gia hạn" span="col-span-12 lg:col-span-4"><textarea aria-label="Căn cứ gia hạn" rows={2} maxLength={2000} disabled={busy} value={basis} onChange={(e) => setBasis(e.target.value)} placeholder="Căn cứ" className={cls} /></Field>
            <Field label="Lý do gia hạn" span="col-span-12 lg:col-span-4"><textarea aria-label="Lý do gia hạn" rows={2} maxLength={2000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do" className={cls} /></Field>
          </div>
          <div className="rg-footer">
            <PanelButton variant="primary" loading={busy} disabled={busy || !closureId || !scope.trim() || !basis.trim() || !reason.trim()} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận gia hạn'}</PanelButton>
          </div>
        </>
      )}
      {view && view.history.length > 0 && (
        <div data-testid="lifecycle-history" className="space-y-2">
          <SectionTitle icon="history">Lịch sử vòng đời</SectionTitle>
          <div className="space-y-1.5">
            {view.history.map((h) => (<p key={h.id} className="rg-row !py-2">{LIFECYCLE_KIND_LABEL[String(h.kind)] ?? String(h.kind)} · {h.recordedAtUtc ? new Date(h.recordedAtUtc).toLocaleString('vi-VN') : '—'}{h.reason ? ` — ${h.reason}` : ''}{h.handlingScope ? ` · phạm vi: ${h.handlingScope}` : ''}</p>))}
          </div>
        </div>
      )}
    </PanelShell>
  )
}
