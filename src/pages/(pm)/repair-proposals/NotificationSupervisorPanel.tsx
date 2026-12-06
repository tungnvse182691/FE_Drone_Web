import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { notificationSupervisorService, type NotificationScope, type NotificationSupervisor } from '../../../api/services/notificationSupervisorService'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { Feedback, Field, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { useToastStore } from '../../../store/toastStore'
import { useFastTrackPeople } from '../fast-track/useFastTrackPeople'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'

function readError(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 404) return 'Chưa xác minh được chỉ định cho hạng mục này.'
  if (status === 403) return 'Bạn không có quyền xem chỉ định này.'
  return 'Không tải được chỉ định. Vui lòng thử lại.'
}

function AssignmentEditor({ projectId, packageId, itemId }: NotificationScope) {
  const [current, setCurrent] = useState<NotificationSupervisor | null>(null)
  const [supervisorId, setSupervisorId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const show = useToastStore(state => state.show)
  const people = useFastTrackPeople(current ? [projectId] : [], { projectOnly: true })
  const scope = { projectId, packageId, itemId }

  let pending: ReturnType<typeof notificationSupervisorService.pending> = null
  let journalError = ''
  try {
    pending = notificationSupervisorService.pending(scope)
  } catch {
    journalError = 'Chưa xác minh được yêu cầu đã lưu.'
  }
  useCaseNavigationState(!pending && Boolean(supervisorId.trim()), busy)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setCurrent(null)
    setError('')
    notificationSupervisorService.read({ projectId, packageId, itemId }, controller.signal)
      .then(value => { if (!controller.signal.aborted) setCurrent(value) })
      .catch(error => { if (!controller.signal.aborted) setError(readError(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [projectId, packageId, itemId, reload])

  const run = async (intent?: { current: NotificationSupervisor; supervisorId?: string }) => {
    setBusy(true)
    setError('')
    try {
      const result = await notificationSupervisorService.run(scope, intent)
      setCurrent(result)
      setSupervisorId('')
      show('success', result.revokedAt ? 'Đã thu hồi chỉ định.' : 'Đã xác nhận chỉ định.', 'amber')
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined
      setError(status === 409 || status === 412
        ? 'Chỉ định đã thay đổi hoặc yêu cầu bị xung đột. Yêu cầu đang chờ được giữ để đối soát.'
        : status === 403 ? 'Bạn không có quyền thực hiện yêu cầu này.'
        : 'Chưa xác nhận được kết quả. Kiểm tra lại mã Giám sát hoặc đối soát yêu cầu đang chờ.')
    } finally {
      setBusy(false)
    }
  }

  const ready = !busy && !loading && !pending && !journalError && !!current
  return <>
    {loading && <p role="status">Đang tải chỉ định…</p>}
    {current && (current.revokedAt ? <p>Chỉ định đã được thu hồi.</p> :
      <p className="rg-subcard">Đang chỉ định <strong>{people.name(projectId, current.supervisorId) || 'Chưa có thông tin tên Giám sát'}</strong> từ {new Date(current.assignedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>)}
    {pending && <p role="status">{pending.receipt ? 'Đã nhận kết quả, đang chờ đối soát.' : 'Có yêu cầu đang chờ xác nhận kết quả.'}</p>}
    <Field label="Mã Giám sát nhận thông báo">
      <input aria-label="Mã Giám sát nhận thông báo" disabled={busy || !!pending || !!journalError}
        value={supervisorId} onChange={event => setSupervisorId(event.target.value)} placeholder="Nhập mã Giám sát" className="rg-field w-full" />
    </Field>
    <div className="rg-footer">
      {!current && !loading && <PanelButton disabled={busy} onClick={() => setReload(value => value + 1)}>Tải lại chỉ định</PanelButton>}
      {current && !current.revokedAt && <PanelButton variant="danger" disabled={!ready}
        onClick={() => void run({ current })}>Thu hồi chỉ định</PanelButton>}
      <PanelButton variant="primary" disabled={!ready || !supervisorId.trim()} loading={busy && !pending}
        onClick={() => { if (current) void run({ current, supervisorId }) }}>
        {current && !current.revokedAt ? 'Thay Giám sát' : 'Chỉ định Giám sát'}
      </PanelButton>
      {pending && <PanelButton disabled={busy} loading={busy} onClick={() => void run()}>
        {pending.receipt ? 'Đọc lại kết quả' : 'Đối soát yêu cầu đang chờ'}
      </PanelButton>}
    </div>
    <Feedback error={journalError || error} />
  </>
}

export function NotificationSupervisorPanel({ projectId, packageId, items }: {
  projectId: string; packageId: string; items: RepairItem[]
}) {
  const [itemId, setItemId] = useState('')
  const fastTrack = items.map((item, index) => ({ item, number: index + 1 })).filter(row => row.item.mode === 'FastTrack')
  const selected = fastTrack.find(row => row.item.id === itemId)

  if (!fastTrack.length) return null
  return <PanelShell as="div" icon="supervisor_account" title="Giám sát nhận thông báo (hạng mục xử lý nhanh)" className="mt-4" data-testid="notification-supervisor-panel">
    <Field label="Hạng mục xử lý nhanh">
      <select aria-label="Hạng mục xử lý nhanh" value={selected?.item.id || ''} onChange={event => setItemId(event.target.value)} className="rg-field w-full">
        <option value="">Chọn hạng mục</option>
        {fastTrack.map(({ item, number }) => <option key={item.id} value={item.id}>Hạng mục {number} · Xử lý nhanh</option>)}
      </select>
    </Field>
    {selected && <AssignmentEditor key={selected.item.id} projectId={projectId} packageId={packageId} itemId={selected.item.id} />}
  </PanelShell>
}
