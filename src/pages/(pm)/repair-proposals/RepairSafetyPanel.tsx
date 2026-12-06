import React, { useCallback, useEffect, useRef, useState } from 'react'
import { repairSafetyService, safetyResolutionService, type SafetyView, type TemporarySafetySources } from '../../../api/services/repairSafetyService'
import { SafetyResolveForm } from './SafetyResolveForm'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { fieldTaskReadService } from '../../../api/services/fieldTaskReadService'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { exportError } from '../../../api/services/projectExportService'
import { RgCheckbox, RgInput, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { Feedback, Field, KV, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { Icon } from '../../../components/ui/Icon'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

type Load<T> = { status: 'idle' | 'loading' | 'error' | 'ready'; data?: T; etag?: string; error?: string }
const short = (id: string) => id.slice(0, 8).toUpperCase()

/**
 * PM giao biện pháp an toàn thi công cho Crew đang thi công hạng mục Normal; xem lại biện pháp theo mã.
 * Nghĩa vụ an toàn tạm thời lấy từ GET .../items/{itemId}/temporary-safety-obligations (không lấy FormalRepair từ road-coverage).
 * Crew bắt buộc khớp binding hiện hành của hạng mục. Lắp đặt/kiểm tra/xác nhận cảnh báo do Crew thực hiện trên mobile.
 */
export const RepairSafetyPanel: React.FC<{ projectId: string; packageId: string; items: RepairItem[] }> = ({ projectId, packageId, items }) => {
  const normal = items.filter((i) => i.mode === 'Normal' && !['Confirmed', 'Cancelled'].includes(i.state))
  const [itemId, setItemId] = useState('')
  const [src, setSrc] = useState<Load<TemporarySafetySources>>({ status: 'idle' })
  const [crew, setCrew] = useState<Load<{ id: string; name: string }>>({ status: 'idle' })
  const [safetyId, setSafetyId] = useState('')
  const [schedule, setSchedule] = useState('')
  const [replacement, setReplacement] = useState('')
  const [removal, setRemoval] = useState('')
  const [reason, setReason] = useState('')
  const [measureId, setMeasureId] = useState('')
  const [view, setView] = useState<SafetyView | null>(null)
  const [history, setHistory] = useState<Load<string[]>>({ status: 'idle' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  // Thêm nghĩa vụ an toàn tạm thời (PM)
  const [addFrom, setAddFrom] = useState('')
  const [addTo, setAddTo] = useState('')
  const [addOffFrom, setAddOffFrom] = useState('')
  const [addOffTo, setAddOffTo] = useState('')
  const [addMandatory, setAddMandatory] = useState(true)
  const [addReason, setAddReason] = useState('')
  const [addError, setAddError] = useState('')
  const addKey = useRef<{ sig: string; key: string } | null>(null)
  const seq = useRef(0)
  const guard = useSubmitGuard()

  // Đổi hạng mục/gói/dự án: xóa lựa chọn safety + Crew cũ, đọc lại nguồn; bỏ qua phản hồi muộn bằng seq token.
  const load = useCallback(async (id: string, keepForm = false) => {
    const my = ++seq.current
    if (!keepForm) { setSafetyId(''); setCrew({ status: 'idle' }); setView(null); setMeasureId('') }
    if (!id) { setSrc({ status: 'idle' }); return }
    setSrc({ status: 'loading' })
    try {
      const { data, etag } = await repairSafetyService.obligations(projectId, packageId, id)
      if (seq.current !== my) return
      setSrc({ status: 'ready', data, etag })
      // Crew phải khớp binding: Crew đang được giao của nhiệm vụ trong binding.
      if (!data.binding?.taskId) { setCrew({ status: 'error', error: 'Hạng mục chưa có binding/Crew được giao nên chưa xác định được Crew phụ trách.' }); return }
      setCrew({ status: 'loading' })
      try {
        const [task, members] = await Promise.all([fieldTaskReadService.detail(projectId, data.binding.taskId), fastTrackService.getCrews(projectId)])
        if (seq.current !== my) return
        if (!task.assignedToUserId) throw new Error('Nhiệm vụ trong binding chưa có Crew được giao.')
        setCrew({ status: 'ready', data: { id: task.assignedToUserId, name: members.find((m) => m.id === task.assignedToUserId)?.name || `Crew ${short(task.assignedToUserId)}` } })
      } catch (e) { if (seq.current === my) setCrew({ status: 'error', error: `Không xác định được Crew theo binding: ${exportError(e)}` }) }
    } catch (e) { if (seq.current === my) setSrc({ status: 'error', error: exportError(e) }) }
  }, [projectId, packageId])

  useEffect(() => { setItemId(''); setError(''); setMessage(''); setAddError(''); void load('') }, [projectId, packageId, load])
  useEffect(() => () => { seq.current++ }, [])
  // Lịch sử biện pháp của hạng mục (GET …/safety-measures): chỉ để xem/kết thúc, không dùng để chọn nghĩa vụ.
  useEffect(() => {
    setHistory({ status: 'idle' })
    if (!itemId) return
    let live = true
    setHistory({ status: 'loading' })
    safetyResolutionService.measureIds(projectId, packageId, itemId).then((ids) => { if (live) setHistory({ status: 'ready', data: ids }) }).catch((e) => { if (live) setHistory({ status: 'error', error: exportError(e) }) })
    return () => { live = false }
  }, [projectId, packageId, itemId, view?.id])

  if (!normal.length) return null
  const item = normal.find((i) => i.id === itemId)
  const obligations = src.data?.items.filter((o) => !o.resolved) ?? []
  const noValid = src.status === 'ready' && obligations.length === 0
  const lockReason = !item ? '' : src.status === 'loading' ? 'Đang đọc nghĩa vụ an toàn tạm thời của hạng mục…'
    : src.status === 'error' ? 'Không đọc được nghĩa vụ an toàn tạm thời nên khóa gửi.'
    : noValid ? 'Hạng mục chưa có nghĩa vụ an toàn tạm thời hợp lệ (cùng gói/Defect, chưa xử lý, chưa dùng, nằm trong phạm vi chính thức). Thêm nghĩa vụ bên dưới hoặc liên hệ BE.'
    : crew.status === 'error' ? crew.error! : crew.status !== 'ready' ? 'Đang xác định Crew theo binding…' : ''

  const run = async (fn: () => Promise<SafetyView>, done: string, reread = false) => {
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const v = await fn(); setView(v); setMeasureId(v.id)
      if (reread) { setSafetyId(''); await load(itemId, true) }
      setMessage(done)
    } catch (e) { setError(exportError(e)) } finally { setBusy(false); guard.release() }
  }
  const cls = 'rg-field w-full'

  const append = async () => {
    if (!item || src.status !== 'ready' || !src.data || !src.etag || !guard.acquire()) return
    setAddError(''); setError(''); setMessage('')
    const built = repairSafetyService.buildScope(src.data, { from: Number(addFrom), to: Number(addTo), offFrom: Number(addOffFrom), offTo: Number(addOffTo) })
    if (built.error || !addReason.trim()) { setAddError(built.error || 'Nhập lý do bổ sung nghĩa vụ.'); guard.release(); return }
    setBusy(true)
    try {
      const body = { scope: built.scope, mandatory: addMandatory, reason: addReason }
      const sig = JSON.stringify([body, src.etag])
      if (addKey.current?.sig !== sig) addKey.current = { sig, key: crypto.randomUUID() }
      const r = await repairSafetyService.appendObligation(projectId, packageId, item.id, body, src.etag, addKey.current.key)
      addKey.current = null
      await load(item.id, true) // đọc lại collection sau khi lưu
      setAddFrom(''); setAddTo(''); setAddOffFrom(''); setAddOffTo(''); setAddReason('')
      setMessage(`${r.status === 200 ? 'Yêu cầu đã được ghi nhận trước đó' : 'Đã thêm nghĩa vụ an toàn tạm thời'} (#${short(r.obligation.safetyObligationId)}); danh sách đã đọc lại từ BE.`)
    } catch (e: any) {
      const code = e?.response?.data?.code
      if (e?.response?.status === 409 && code !== 'idempotency_key_reused') { addKey.current = null; await load(item.id, true) }
      setAddError(exportError(e))
    } finally { setBusy(false); guard.release() }
  }

  return (
    <PanelShell as="div" icon="health_and_safety" title="Biện pháp an toàn thi công" subtitle="PM giao biện pháp cho đội hiện trường đang thi công hạng mục thông thường." className="mt-4" data-testid="repair-safety-panel">
      <div className="rg-grid">
        <Field label="Hạng mục giao biện pháp an toàn">
          <RgSelect
            hideLabel
            label="Hạng mục giao biện pháp an toàn"
            placeholder="Chọn hạng mục đang thi công"
            value={itemId}
            disabled={busy}
            onValueChange={(value) => { setItemId(value); setError(''); setMessage(''); setAddError(''); void load(value) }}
            options={[
              { value: '', label: 'Chọn hạng mục đang thi công' },
              ...normal.map((i) => ({ value: i.id, label: `${i.state} · ${short(i.id)}` })),
            ]}
          />
        </Field>
        {item && (
          <>
            <Field label="Nghĩa vụ an toàn tạm thời" hint="Chỉ liệt kê nghĩa vụ hợp lệ do máy chủ trả cho đúng hạng mục này.">
              <RgSelect
                hideLabel
                label="Nghĩa vụ an toàn tạm thời"
                placeholder={src.status === 'loading' ? 'Đang đọc…' : 'Chọn nghĩa vụ an toàn tạm thời'}
                value={safetyId}
                disabled={busy || src.status !== 'ready' || noValid}
                onValueChange={setSafetyId}
                options={[
                  { value: '', label: src.status === 'loading' ? 'Đang đọc…' : 'Chọn nghĩa vụ an toàn tạm thời' },
                  ...obligations.map((s) => ({
                    value: s.safetyObligationId,
                    label: `#${short(s.safetyObligationId)} · lý trình ${s.scope.fromMeters}–${s.scope.toMeters} m · lệch ${s.scope.offsetFromMeters}–${s.scope.offsetToMeters} m · ${s.mandatory ? 'bắt buộc' : 'không bắt buộc'}`,
                  })),
                ]}
              />
            </Field>
            <Field label="Đội hiện trường phụ trách biện pháp an toàn" hint="Đội hiện trường lấy từ nhiệm vụ đang được giao của hạng mục.">
              <RgInput hideLabel label="Đội hiện trường phụ trách biện pháp an toàn" readOnly disabled value={crew.status === 'ready' ? crew.data!.name : crew.status === 'loading' ? 'Đang xác định đội hiện trường…' : 'Chưa xác định được đội hiện trường'} />
            </Field>
            <Field label="Lịch kiểm tra an toàn"><RgTextarea hideLabel label="Lịch kiểm tra an toàn" rows={2} disabled={busy} value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="Lịch kiểm tra" /></Field>
            <Field label="Điều kiện thay thế"><RgTextarea hideLabel label="Điều kiện thay thế" rows={2} disabled={busy} value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Điều kiện thay thế biện pháp" /></Field>
            <Field label="Điều kiện gỡ bỏ"><RgTextarea hideLabel label="Điều kiện gỡ bỏ" rows={2} disabled={busy} value={removal} onChange={(e) => setRemoval(e.target.value)} placeholder="Điều kiện gỡ bỏ biện pháp" /></Field>
            <Field label="Lý do giao biện pháp an toàn"><RgTextarea hideLabel label="Lý do giao biện pháp an toàn" rows={2} maxLength={2000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do" /></Field>
          </>
        )}
      </div>
      {item && src.status === 'error' && (
        <div className="rg-alert rg-alert-error" data-testid="safety-load-error"><Icon name="error" size={16} className="mt-px" /><p role="alert" className="min-w-0 break-words">Không đọc được nghĩa vụ an toàn tạm thời: {src.error}</p><PanelButton onClick={() => { void load(item.id) }}>Thử lại</PanelButton></div>
      )}
      {item && lockReason && src.status !== 'error' && (
        <div className="rg-alert rg-alert-warn" data-testid="safety-lock"><Icon name="warning" size={16} className="mt-px" /><p className="min-w-0 break-words">{lockReason}</p></div>
      )}
      {item && src.status === 'ready' && src.data && (
        <details className="rg-subcard" open={noValid} data-testid="safety-add">
          <summary className="cursor-pointer text-xs font-semibold">Thêm nghĩa vụ an toàn tạm thời (PM)</summary>
          <p className="rg-hint">Phạm vi chính thức của hạng mục: {src.data.formalScope.fromMeters}–{src.data.formalScope.toMeters} m, lệch {src.data.formalScope.offsetFromMeters}–{src.data.formalScope.offsetToMeters} m. Tuyến/bộ đoạn lấy từ binding, không nhập tay.</p>
          <div className="rg-grid">
            <Field label="Từ lý trình (m)" span="col-span-6"><RgInput hideLabel label="An toàn từ lý trình" inputMode="decimal" disabled={busy} value={addFrom} onChange={(e) => setAddFrom(e.target.value)} /></Field>
            <Field label="Đến lý trình (m)" span="col-span-6"><RgInput hideLabel label="An toàn đến lý trình" inputMode="decimal" disabled={busy} value={addTo} onChange={(e) => setAddTo(e.target.value)} /></Field>
            <Field label="Lệch từ (m)" span="col-span-6"><RgInput hideLabel label="An toàn lệch từ" inputMode="decimal" disabled={busy} value={addOffFrom} onChange={(e) => setAddOffFrom(e.target.value)} /></Field>
            <Field label="Lệch đến (m)" span="col-span-6"><RgInput hideLabel label="An toàn lệch đến" inputMode="decimal" disabled={busy} value={addOffTo} onChange={(e) => setAddOffTo(e.target.value)} /></Field>
            <Field label="Lý do bổ sung nghĩa vụ"><RgTextarea hideLabel label="Lý do bổ sung nghĩa vụ an toàn" rows={2} maxLength={2000} disabled={busy} value={addReason} onChange={(e) => setAddReason(e.target.value)} /></Field>
          </div>
          <RgCheckbox checked={addMandatory} disabled={busy} onCheckedChange={(checked) => setAddMandatory(!!checked)} label="Bắt buộc" />
          {addError && <div className="rg-alert rg-alert-error"><Icon name="error" size={16} className="mt-px" /><p role="alert" className="min-w-0 break-words">{addError}</p></div>}
          <div className="rg-footer"><PanelButton loading={busy} disabled={busy || !addFrom || !addTo || !addOffFrom || !addOffTo || !addReason.trim()} onClick={() => { void append() }}>Thêm nghĩa vụ an toàn tạm thời</PanelButton></div>
        </details>
      )}
      {item && (
        <div className="rg-footer">
          <PanelButton variant="primary" loading={busy} disabled={busy || !!lockReason || !safetyId || crew.status !== 'ready' || !schedule.trim() || !replacement.trim() || !removal.trim() || !reason.trim()} onClick={() => {
            if (!src.data || crew.status !== 'ready' || !crew.data) return
            void run(() => repairSafetyService.create(projectId, packageId, item.id, src.data!.itemVersion!, { formalRepairObligationId: src.data!.formalObligationId, safetyObligationId: safetyId, responsibleActorId: crew.data!.id, checkSchedule: schedule, replacementCondition: replacement, removalCondition: removal, reason }), 'Đã giao biện pháp an toàn cho Crew; danh sách nghĩa vụ đã đọc lại.', true)
          }}>{busy ? 'Đang gửi…' : 'Giao biện pháp an toàn'}</PanelButton>
        </div>
      )}
      <div className="flex items-end gap-2 border-t border-brand-border pt-3">
        <div className="flex-1 space-y-1">
          <span className="rg-label block">Mã biện pháp an toàn</span>
          <RgInput hideLabel label="Mã biện pháp an toàn" disabled={busy || !itemId} value={measureId} onChange={(e) => setMeasureId(e.target.value)} placeholder="Mã biện pháp an toàn (GUID)" className="font-mono" />
        </div>
        <PanelButton className="whitespace-nowrap" disabled={busy || !itemId || !measureId.trim()} onClick={() => { void run(() => repairSafetyService.read(projectId, packageId, itemId, measureId), 'Đã đọc biện pháp an toàn.') }}>Xem biện pháp</PanelButton>
      </div>
      {itemId && history.status === 'error' && <div className="rg-alert rg-alert-error" data-testid="safety-history-error"><Icon name="error" size={16} className="mt-px" /><p role="alert" className="min-w-0 break-words">Không đọc được lịch sử biện pháp an toàn của hạng mục: {history.error}</p></div>}
      {itemId && history.status === 'ready' && (
        <div data-testid="safety-history" className="space-y-1"><span className="rg-label block">Biện pháp an toàn của hạng mục (lịch sử, chỉ đọc)</span>
          {history.data!.length === 0 ? <p className="rg-hint">Hạng mục chưa có biện pháp an toàn nào thuộc trách nhiệm của dự án này.</p> : (
            <RgSelect
              hideLabel
              label="Lịch sử biện pháp an toàn"
              placeholder="Chọn biện pháp để xem / kết thúc"
              disabled={busy}
              value={view?.id || ''}
              onValueChange={(value) => { if (value) void run(() => repairSafetyService.read(projectId, packageId, itemId, value), 'Đã đọc biện pháp an toàn.') }}
              options={[
                { value: '', label: 'Chọn biện pháp để xem / kết thúc' },
                ...history.data!.map((id) => ({ value: id, label: `Biện pháp #${short(id)}` })),
              ]}
            />)}
        </div>
      )}
      {view && (
        <div data-testid="safety-view" className="rg-subcard">
          <KV items={[
            { k: 'Biện pháp', v: `#${view.id.slice(0, 8)}`, mono: true },
            { k: 'Crew', v: view.responsibleActorId.slice(0, 8), mono: true },
            { k: 'Lắp đặt', v: view.installedAt ? new Date(view.installedAt).toLocaleString('vi-VN') : 'chưa lắp' },
            { k: 'Hạn kiểm tra đầu', v: view.firstCheckDueAt ? new Date(view.firstCheckDueAt).toLocaleString('vi-VN') : '—' },
            { k: 'Lần kiểm tra', v: view.checks?.length ?? 0 },
            { k: 'Cảnh báo', v: view.warnings?.length ?? 0 },
            { k: 'Xác nhận cảnh báo', v: view.acknowledgements?.length ?? 0 },
          ]} />
        </div>
      )}
      {view && itemId && <SafetyResolveForm key={view.id} projectId={projectId} packageId={packageId} itemId={itemId} measureId={view.id} />}
      <Feedback error={error} message={message} />
    </PanelShell>
  )
}
