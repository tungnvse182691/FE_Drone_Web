import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { repairWorkflowService, type RepairItem, type RepairPackage } from '@/api/services/repairWorkflowService'
import { unifiedError } from '@/api/services/unifiedFieldService'
import { Button } from '@/components/arc/button/button'
import { RgTextarea } from '@/components/ui/BasicFormControls'
import { AppDialog } from '@/components/ui/OverlayKit'
import { useAuthStore } from '@/store/authStore'
import { useToastStore } from '@/store/toastStore'
import { RoleCode } from '@/types/enums'
import { useCaseNavigationState } from '../../(pm)/ai-review/CaseNavigationGuard'

type Profile = { pkg: RepairPackage; item: RepairItem }
type Target = Profile & { label: string }

export function batchApprovalTargets(projectId: string, rows: { point: { defectId: string }; items: Profile[] }[]): Target[] {
  return rows.flatMap(({ point, items }, index) => {
    const pending = items.filter(({ item }) => item.mode === 'Normal' && item.state === 'AwaitingApproval')
    if (pending.length !== 1) return []
    const { pkg, item } = pending[0]
    if (pkg.projectId !== projectId || item.projectId !== projectId || pkg.defectId !== point.defectId ||
      item.defectId !== point.defectId || !item.version) return []
    return [{ pkg, item, label: 'Điểm ' + (index + 1) }]
  })
}

export function NormalBatchApprovalDialog({ projectId, targets, close, onChange }: {
  projectId: string; targets: Target[]; close: () => void; onChange: () => void
}) {
  const [snapshot] = useState(() => targets.map(target => {
    try {
      const held = repairWorkflowService.pending(projectId, target.pkg.id, target.item.id, 'approve')
      return { ...target, blocked: held ? 'Mở hồ sơ để đối chiếu lần duyệt trước.' : '' }
    } catch (error) { return { ...target, blocked: unifiedError(error) } }
  }))
  const [selected, setSelected] = useState(() => snapshot.filter(t => !t.blocked).map(t => t.item.id))
  const [reason, setReason] = useState('')
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({})
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const remaining = snapshot.filter(t => !t.blocked && !results[t.item.id]?.ok)
  const queue = remaining.filter(t => selected.includes(t.item.id))
  const done = Object.values(results).filter(r => r.ok).length
  useCaseNavigationState(!!reason && !!queue.length, busy)

  async function approve() {
    if (running.current || !reason.trim() || !queue.length) return
    const { authEpoch, user } = useAuthStore.getState()
    const active = () => {
      const state = useAuthStore.getState()
      return mounted.current && state.authEpoch === authEpoch && state.user?.id === user?.id && state.user?.role === RoleCode.SUPERVISOR
    }
    running.current = true
    setBusy(true)
    let count = 0
    try {
      for (const { pkg, item } of queue) {
        if (!active()) return
        try {
          await repairWorkflowService.decide(projectId, pkg.id, item.id, 'approve', reason.trim(), item)
          if (!active()) return
          count++
          setResults(old => ({ ...old, [item.id]: { ok: true, message: 'Đã duyệt' } }))
        } catch (error) {
          if (!active()) return
          const message = unifiedError(error)
          setResults(old => ({ ...old, [item.id]: { ok: false, message } }))
          break
        }
      }
      if (active()) {
        const toast = useToastStore.getState()
        if (count === queue.length) toast.success('Đã duyệt ' + count + ' hạng mục NORMAL.')
        else toast.warning('Đã xác nhận ' + count + '/' + queue.length + ' hạng mục trong lần này. Kiểm tra điểm gặp lỗi trước khi tiếp tục.')
        onChange()
      }
    } finally {
      running.current = false
      if (mounted.current) setBusy(false)
    }
  }

  return <AppDialog open title="Duyệt lô NORMAL" size="lg" preventClose={busy} onOpenChange={open => { if (!open && !running.current) close() }}
    description="Kiểm tra phương án từng điểm. Nếu có lỗi, hệ thống dừng và giữ các điểm đã duyệt.">
    <div className="space-y-4 text-sm">
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" disabled={busy || !remaining.length} checked={!!remaining.length && remaining.length === queue.length}
          onChange={e => setSelected(e.target.checked ? remaining.map(t => t.item.id) : [])} />
        Chọn tất cả điểm còn chờ ({queue.length}/{remaining.length})
      </label>
      <ol className="max-h-[40vh] overflow-y-auto divide-y divide-[var(--border)]">
        {snapshot.map(({ pkg, item, label, blocked }) => {
          const result = results[item.id]
          return <li key={item.id} className="space-y-1 py-3 break-words">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" disabled={busy || !!blocked || result?.ok} checked={!!result?.ok || selected.includes(item.id)}
                  onChange={e => setSelected(e.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
                {label}
              </label>
              <Link className="rg-link" target={blocked || result && !result.ok ? '_self' : '_blank'} rel="noopener" to={'/sup/proposals/' + encodeURIComponent(pkg.id) + '?' + new URLSearchParams({ projectId })}>Mở hồ sơ</Link>
            </div>
            <p>{item.repairPlan || 'Chưa có mô tả phương án'}</p>
            {item.checklistVersion && <p>Phiên bản bảng kiểm: {item.checklistVersion}</p>}
            {blocked || (result ? <p role={result.ok ? 'status' : 'alert'} className={result.ok ? '' : 'text-[var(--danger)]'}>
              {result.ok ? result.message : 'Chưa xác nhận kết quả. ' + result.message}</p> : selected.includes(item.id) ? 'Chưa duyệt' : 'Bỏ qua')}
          </li>
        })}
      </ol>
      <RgTextarea label="Lý do phê duyệt chung *" rows={2} value={reason} disabled={busy || !!Object.keys(results).length || !remaining.length}
        onChange={e => setReason(e.target.value)} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span role="status" className="mr-auto">Đã duyệt {done}/{snapshot.length} điểm</span>
        <Button variant="secondary" disabled={busy} onClick={close}>Đóng</Button>
        {!!remaining.length && <Button variant="primary" loading={busy} disabled={busy || !queue.length || !reason.trim()} onClick={approve}>
          {Object.keys(results).length ? 'Tiếp tục duyệt' : 'Xác nhận duyệt'} ({queue.length})
        </Button>}
      </div>
    </div>
  </AppDialog>
}
