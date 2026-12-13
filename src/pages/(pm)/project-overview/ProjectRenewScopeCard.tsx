import React, { useState } from 'react'
import { lifecycleRenewService, type LifecycleView } from '../../../api/services/lifecycleRenewService'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, Field, KV, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { projectClosureLabel } from '../projects/projectClosureQuery'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'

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
  const [open, setOpen] = useState(false)
  const [closureId, setClosureId] = useState('')
  const [scope, setScope] = useState('')
  const [basis, setBasis] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'operationalClosureId' | 'handlingScope' | 'basis' | 'reason'>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)

  const closures = view ? lifecycleRenewService.closures(view) : []
  const markTouched = (k: string) => setTouched((prev) => (prev[k] ? prev : { ...prev, [k]: true }))
  const closureError =
    fieldErrors.operationalClosureId ||
    ((submitAttempted || touched.closureId) && !closureId ? 'Vui lòng chọn bản ghi đóng vận hành làm căn cứ.' : undefined)
  const scopeError =
    fieldErrors.handlingScope ||
    (submitAttempted || touched.scope
      ? !scope.trim()
        ? 'Vui lòng nhập phạm vi xử lý cần gia hạn.'
        : scope.length > 4000
          ? 'Phạm vi xử lý tối đa 4.000 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)
  const basisError =
    fieldErrors.basis ||
    (submitAttempted || touched.basis
      ? !basis.trim()
        ? 'Vui lòng nhập căn cứ gia hạn phạm vi xử lý.'
        : basis.length > 2000
          ? 'Căn cứ gia hạn tối đa 2.000 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)
  const reasonError =
    fieldErrors.reason ||
    (submitAttempted || touched.reason
      ? !reason.trim()
        ? 'Vui lòng nhập lý do gia hạn.'
        : reason.length > 2000
          ? 'Lý do gia hạn tối đa 2.000 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)

  const submit = async () => {
    setSubmitAttempted(true)
    if (!view) return
    if (!closureId || !scope.trim() || scope.length > 4000 || !basis.trim() || basis.length > 2000 || !reason.trim() || reason.length > 2000) return
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage(''); setFieldErrors({})
    try {
      await lifecycleRenewService.renew(projectId, view, { operationalClosureId: closureId, reason, handlingScope: scope, basis })
      setMessage('Đã ghi nhận gia hạn phạm vi xử lý.'); setScope(''); setBasis(''); setReason(''); setTouched({}); setSubmitAttempted(false); await onReload()
      setOpen(false)
    } catch (e) {
      setFieldErrors(extractServerFieldErrors(e, {
        operationalClosureId: ['operationalClosureId'],
        handlingScope: ['handlingScope'],
        basis: ['basis'],
        reason: ['reason'],
      }))
      setError(exportError(e))
    } finally { setBusy(false); guard.release() }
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
      <Feedback error={open ? undefined : error} message={message} />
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
          <PanelButton onClick={() => setOpen(true)}>Gia hạn phạm vi xử lý</PanelButton>
          <AppDialog open={open} onOpenChange={setOpen} preventClose={busy} size="md"
            title="Gia hạn phạm vi xử lý" footer={<>
              <PanelButton disabled={busy} onClick={() => setOpen(false)}>Hủy</PanelButton>
              <PanelButton variant="primary" loading={busy} disabled={busy} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận gia hạn'}</PanelButton>
            </>}>
          <div className="rg-grid">
            <Field label="Bản ghi đóng vận hành" required error={closureError}>
              <select
                aria-label="Bản ghi đóng vận hành"
                aria-invalid={Boolean(closureError) || undefined}
                value={closureId}
                disabled={busy}
                onBlur={() => markTouched('closureId')}
                onChange={(e) => {
                  setClosureId(e.target.value)
                  if (error) setError('')
                  if (fieldErrors.operationalClosureId) setFieldErrors((p) => ({ ...p, operationalClosureId: undefined }))
                }}
                className={cls}
              >
                <option value="">Chọn bản ghi đóng vận hành</option>
                {closures.map((c) => (<option key={c.id} value={c.id}>#{c.id.slice(0, 8)} · {c.recordedAtUtc ? new Date(c.recordedAtUtc).toLocaleString('vi-VN') : '—'}</option>))}
              </select>
            </Field>
            <Field label="Phạm vi xử lý gia hạn" required hint="Tối đa 4.000 ký tự." error={scopeError}>
              <textarea
                aria-label="Phạm vi xử lý gia hạn"
                aria-invalid={Boolean(scopeError) || undefined}
                rows={2}
                maxLength={4000}
                disabled={busy}
                value={scope}
                onBlur={() => markTouched('scope')}
                onChange={(e) => {
                  setScope(e.target.value)
                  if (error) setError('')
                  if (fieldErrors.handlingScope) setFieldErrors((p) => ({ ...p, handlingScope: undefined }))
                }}
                placeholder="Phạm vi xử lý"
                className={cls}
              />
            </Field>
            <Field label="Căn cứ gia hạn" required hint="Tối đa 2.000 ký tự." error={basisError}>
              <textarea
                aria-label="Căn cứ gia hạn"
                aria-invalid={Boolean(basisError) || undefined}
                rows={2}
                maxLength={2000}
                disabled={busy}
                value={basis}
                onBlur={() => markTouched('basis')}
                onChange={(e) => {
                  setBasis(e.target.value)
                  if (error) setError('')
                  if (fieldErrors.basis) setFieldErrors((p) => ({ ...p, basis: undefined }))
                }}
                placeholder="Căn cứ"
                className={cls}
              />
            </Field>
            <Field label="Lý do gia hạn" required hint="Tối đa 2.000 ký tự." error={reasonError}>
              <textarea
                aria-label="Lý do gia hạn"
                aria-invalid={Boolean(reasonError) || undefined}
                rows={2}
                maxLength={2000}
                disabled={busy}
                value={reason}
                onBlur={() => markTouched('reason')}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (error) setError('')
                  if (fieldErrors.reason) setFieldErrors((p) => ({ ...p, reason: undefined }))
                }}
                placeholder="Lý do"
                className={cls}
              />
            </Field>
          </div>
            <Feedback error={error} />
          </AppDialog>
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
