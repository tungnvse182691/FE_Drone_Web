import { proposalModeLabel, proposalStateLabel } from './proposalLabels'
import React, { useEffect, useRef, useState } from 'react'
import { repairItemActions, type CorrectionResult } from '../../../api/services/repairItemActions'
import { repairWorkflowService, type RepairItem } from '../../../api/services/repairWorkflowService'
import { Feedback, Field, KV, PanelButton } from '../../../components/ui/PanelKit'
import { Icon } from '../../../components/ui/Icon'
import { Button as ArcButton } from '@/components/arc/button/button'
import { exportError } from '../../../api/services/projectExportService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useToastStore } from '../../../store/toastStore'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'

type ActionKey = 'cancel' | 'continue' | 'correct' | 'review'
const ACTION_LABEL: Record<ActionKey, string> = {
  cancel: 'Hủy hạng mục',
  continue: 'Tạo hạng mục thông thường kế tiếp',
  correct: 'Hiệu chỉnh quyết định',
  review: 'Yêu cầu xem xét lại kết quả',
}
const RESULT_LABEL: Record<CorrectionResult, string> = {
  UNREPAIRED: 'Chưa sửa',
  REPORTED_AWAITING_REVIEW: 'Đã báo, chờ xem xét',
  CONFIRMED: 'Đã xác nhận',
}
const resultText = (r?: string | null) => (r ? RESULT_LABEL[r as CorrectionResult] || r : 'Chưa có kết quả')

export function eligibleActionsForItem(item: RepairItem, isPM: boolean, isSupervisor: boolean): ActionKey[] {
  const canCorrect =
    Boolean(item.effectiveDecisionId) &&
    item.state !== 'Cancelled' &&
    (item.mode === 'Normal'
      ? isSupervisor && ['Confirmed', 'CorrectionRequired'].includes(item.state)
      : isPM)

  if (!isPM) {
    return canCorrect ? ['correct'] : []
  }

  const out: ActionKey[] = []
  if (canCorrect) out.push('correct')
  if (!['Cancelled', 'Confirmed'].includes(item.state)) out.push('cancel')
  if (['Cancelled', 'CorrectionRequired'].includes(item.state)) out.push('continue')
  if (['Confirmed', 'CorrectionRequired'].includes(item.state)) out.push('review')
  return out
}

export interface RepairItemActionTriggerProps {
  projectId: string
  packageId: string
  item: RepairItem
  itemIndex: number
  isPM: boolean
  isSupervisor: boolean
  onDone: () => void
}

/**
 * Nút thao tác cấp hạng mục (mở modal hiệu chỉnh quyết định / ngoại lệ khi đúng quyền và điều kiện).
 * Không render panel mặc định chiếm diện tích trong hồ sơ sửa chữa.
 */
export const RepairItemActionTrigger: React.FC<RepairItemActionTriggerProps> = ({
  projectId,
  packageId,
  item,
  itemIndex,
  isPM,
  isSupervisor,
  onDone,
}) => {
  const actions = eligibleActionsForItem(item, isPM, isSupervisor)
  const [modalOpen, setModalOpen] = useState(false)
  const [action, setAction] = useState<ActionKey>(actions[0] || 'correct')
  const [reason, setReason] = useState('')
  const [repairPlan, setRepairPlan] = useState('')
  const [checklistVersion, setChecklistVersion] = useState('')
  const [result, setResult] = useState<CorrectionResult | ''>('')
  const [basis, setBasis] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [current, setCurrent] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error'; item?: RepairItem; error?: string }>({ status: 'idle' })
  const guard = useSubmitGuard()
  const toast = useToastStore()
  const seq = useRef(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  useCaseNavigationState(modalOpen && Boolean(reason || repairPlan || checklistVersion || result || basis), busy)

  const readCurrent = async () => {
    const my = ++seq.current
    setCurrent({ status: 'loading' })
    try {
      const fresh = await repairWorkflowService.detail(projectId, packageId, item.id)
      if (seq.current === my) setCurrent({ status: 'ready', item: fresh })
    } catch (e) {
      if (seq.current === my) setCurrent({ status: 'error', error: exportError(e) })
    }
  }

  useEffect(() => {
    if (!modalOpen) return
    setAction(actions[0] || 'correct')
    setError(''); setMessage(''); setConfirming(false)
    void readCurrent()
  }, [modalOpen, projectId, packageId, item.id])

  if (actions.length === 0) return null

  const live = current.status === 'ready' && current.item?.id === item.id ? current.item : undefined
  const correctionBlock = action !== 'correct'
    ? ''
    : current.status === 'loading'
      ? 'Đang đọc trạng thái hạng mục từ máy chủ…'
      : current.status === 'error'
        ? 'Không đọc được trạng thái hiện hành của hạng mục nên tạm khóa hiệu chỉnh.'
        : !live
          ? ''
          : (item.mode === 'Normal' ? !isSupervisor : !isPM)
            ? `Hạng mục ${item.mode === 'Normal' ? 'thông thường do Giám sát' : 'xử lý nhanh do PM'} hiệu chỉnh quyết định.`
            : live.state === 'Cancelled'
              ? 'Hạng mục đã hủy; không thể hiệu chỉnh quyết định.'
              : !live.effectiveDecisionId
                ? 'Hạng mục chưa có quyết định hiệu lực nên chưa thể hiệu chỉnh.'
                : isSupervisor && !isPM && !['Confirmed', 'CorrectionRequired'].includes(live.state)
                  ? 'Trạng thái hiện hành của hạng mục chưa cho phép hiệu chỉnh.'
                  : ''

  const ready =
    !!reason.trim() &&
    !correctionBlock &&
    (action !== 'continue' || (!!repairPlan.trim() && !!checklistVersion.trim())) &&
    (action !== 'correct' || (!!basis.trim() && !!result && !!live))

  const submit = async () => {
    if (!ready || !guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      if (action === 'cancel') await repairItemActions.cancel(projectId, packageId, item.id, reason.trim())
      else if (action === 'continue') await repairItemActions.continueNormally(projectId, packageId, item.id, { repairPlan: repairPlan.trim(), checklistVersion: checklistVersion.trim(), reason: reason.trim() })
      else if (action === 'correct') await repairItemActions.correct(projectId, packageId, item.id, { result: result as CorrectionResult, reason: reason.trim(), basisText: basis })
      else await repairItemActions.requestReview(projectId, packageId, item.id, reason.trim())
      setConfirming(false)
      let done = `Đã thực hiện: ${ACTION_LABEL[action]}.`
      try {
        const fresh = await repairWorkflowService.detail(projectId, packageId, item.id)
        setCurrent({ status: 'ready', item: fresh })
        done += ` Trạng thái mới: ${proposalStateLabel(fresh.state)}, kết quả: ${resultText(fresh.result)}.`
      } catch {
        done += ' Chưa đọc lại được trạng thái mới; vui lòng tải lại để đối chiếu.'
      }
      setMessage(done)
      toast.show('info', done, 'amber')
      setReason(''); setRepairPlan(''); setChecklistVersion(''); setBasis(''); setResult('')
      setModalOpen(false)
      onDone()
    } catch (e) {
      setConfirming(false)
      setError(exportError(e))
    } finally {
      setBusy(false); guard.release()
    }
  }

  const triggerLabel = actions.length === 1 && actions[0] === 'correct'
    ? 'Hiệu chỉnh quyết định'
    : actions.includes('correct')
      ? 'Hiệu chỉnh / Ngoại lệ'
      : 'Xử lý ngoại lệ'

  return (
    <>
      <ArcButton
        type="button"
        variant="secondary"
        size="sm"
        data-testid={`item-action-trigger-${item.id}`}
        onClick={() => setModalOpen(true)}
      >
        {triggerLabel}
      </ArcButton>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${triggerLabel} — Hạng mục ${itemIndex + 1}`}
          data-testid="repair-item-action-modal"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 text-xs shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h4 className="text-sm font-bold text-[var(--foreground)]">
                  {actions.length === 1 ? ACTION_LABEL[actions[0]] : `Xử lý hạng mục ${itemIndex + 1}`}
                </h4>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Hạng mục {itemIndex + 1} · {proposalModeLabel(item.mode)} · {proposalStateLabel(live?.state ?? item.state)}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--foreground)] cursor-pointer"
              >
                Đóng
              </button>
            </div>

            {actions.length > 1 && (
              <Field label="Loại thao tác">
                <select
                  aria-label="Loại thao tác hạng mục"
                  value={action}
                  disabled={busy}
                  onChange={(e) => { setAction(e.target.value as ActionKey); setError('') }}
                  className="rg-field w-full"
                >
                  {actions.map((a) => (<option key={a} value={a}>{ACTION_LABEL[a]}</option>))}
                </select>
              </Field>
            )}

            <div data-testid="item-current-state">
              {current.status === 'loading' && <p className="rg-hint">Đang đọc trạng thái hiện hành từ máy chủ…</p>}
              {current.status === 'error' && (
                <div className="rg-alert rg-alert-error">
                  <Icon name="error" size={16} className="mt-px" />
                  <p role="alert" className="min-w-0 break-words">Không đọc được trạng thái hạng mục: {current.error}</p>
                  <PanelButton onClick={() => { void readCurrent() }}>Thử lại</PanelButton>
                </div>
              )}
              {live && (
                <KV items={[
                  { k: 'Trạng thái hiện hành', v: proposalStateLabel(live.state) },
                  { k: 'Kết quả hiện hành', v: resultText(live.result) },
                ]} />
              )}
            </div>

            {action === 'continue' && (
              <>
                <Field label="Phương án sửa chữa">
                  <textarea aria-label="Phương án sửa chữa" rows={2} disabled={busy} value={repairPlan} onChange={(e) => setRepairPlan(e.target.value)} placeholder="Nhập phương án sửa chữa" className="rg-field w-full" />
                </Field>
                <Field label="Phiên bản checklist">
                  <input aria-label="Phiên bản checklist" disabled={busy} value={checklistVersion} onChange={(e) => setChecklistVersion(e.target.value)} placeholder="Ví dụ: v1" className="rg-field w-full" />
                </Field>
              </>
            )}

            {action === 'correct' && (
              <>
                <Field label="Kết quả sau hiệu chỉnh">
                  <select aria-label="Kết quả sau hiệu chỉnh" disabled={busy} value={result} onChange={(e) => setResult(e.target.value as CorrectionResult | '')} className="rg-field w-full">
                    <option value="">Chọn kết quả sau hiệu chỉnh</option>
                    {(Object.keys(RESULT_LABEL) as CorrectionResult[]).map((k) => (<option key={k} value={k}>{RESULT_LABEL[k]}</option>))}
                  </select>
                </Field>
                <Field label="Căn cứ hiệu chỉnh">
                  <textarea aria-label="Căn cứ hiệu chỉnh" rows={2} disabled={busy} value={basis} onChange={(e) => setBasis(e.target.value)} placeholder="Nhập căn cứ hiệu chỉnh (bắt buộc)" className="rg-field w-full" />
                </Field>
              </>
            )}

            <Field label="Lý do">
              <textarea aria-label="Lý do thao tác hạng mục" rows={2} maxLength={2000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nhập lý do rõ ràng (bắt buộc)" className="rg-field w-full" />
            </Field>

            {correctionBlock && (
              <div className="rg-alert rg-alert-warn" data-testid="correction-lock">
                <Icon name="warning" size={16} className="mt-px" />
                <p>{correctionBlock}</p>
              </div>
            )}
            <Feedback error={error} message={message} />

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setModalOpen(false)}>
                Hủy
              </ArcButton>
              <PanelButton
                variant={action === 'cancel' ? 'danger' : 'primary'}
                loading={busy}
                disabled={busy || !ready}
                onClick={() => { if (action === 'correct') setConfirming(true); else void submit() }}
              >
                {busy ? 'Đang gửi…' : action === 'correct' ? 'Xác nhận hiệu chỉnh' : ACTION_LABEL[action]}
              </PanelButton>
            </div>

            {confirming && live && result && (
              <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-label="Xác nhận hiệu chỉnh" data-testid="correction-confirm">
                <div className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 text-xs shadow-2xl">
                  <h4 className="text-sm font-bold text-[var(--foreground)]">Xác nhận hiệu chỉnh quyết định</h4>
                  <KV items={[
                    { k: 'Hạng mục', v: `Hạng mục ${itemIndex + 1} · ${proposalModeLabel(item.mode)}` },
                    { k: 'Kết quả hiện hành', v: resultText(live.result) },
                    { k: 'Kết quả sau hiệu chỉnh', v: resultText(result) },
                    { k: 'Căn cứ', v: basis.trim() },
                    { k: 'Lý do', v: reason.trim() },
                  ]} />
                  <p className="rg-hint">Hiệu chỉnh thay thế quyết định hiệu lực hiện hành, lưu vào lịch sử và không tự động đóng khiếm khuyết.</p>
                  <div className="flex justify-end gap-2 pt-2">
                    <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setConfirming(false)}>Quay lại</ArcButton>
                    <PanelButton variant="primary" loading={busy} disabled={busy} onClick={() => { void submit() }}>Xác nhận hiệu chỉnh</PanelButton>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
