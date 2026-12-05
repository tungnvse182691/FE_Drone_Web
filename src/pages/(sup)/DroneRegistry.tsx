import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { infiniteQueryOptions, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { warmOfficeInfiniteQuery } from '../../api/officeWarmup'
import { droneError, droneErrorCode, droneEtagError, droneRegistryService, droneStatusLabels, logDroneError } from '../../api/services/droneRegistryService'
import type { DroneFields, DroneRegistryRow, DroneStatus } from '../../api/services/droneRegistryService'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { useAuthStore } from '../../store/authStore'

const statuses = Object.entries(droneStatusLabels)
const statusTone = { ACTIVE: 'ok', MAINTENANCE: 'warn', RETIRED: 'neutral' } as const

type DroneFormValues = DroneFields & { serialNo: string }
type Selection = { mode: 'create' | 'pending' } | { mode: 'view' | 'edit'; id: string; read: number }

function DroneForm({ drone, busy, onSave }: {
  drone?: DroneRegistryRow
  busy: boolean
  onSave: (values: DroneFormValues) => void
}) {
  const [values, setValues] = useState<DroneFormValues>(() => ({
    serialNo: drone?.serialNo ?? '',
    model: drone?.model ?? '',
    checklistVersion: drone?.checklistVersion ?? '',
    status: drone?.status ?? 'ACTIVE',
    reason: '',
  }))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(values)
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="rg-label">Serial</span>
          <input className="rg-field w-full" required readOnly={!!drone} value={values.serialNo}
            onChange={e => setValues({ ...values, serialNo: e.target.value })} />
        </label>
        <label>
          <span className="rg-label">Model</span>
          <input className="rg-field w-full" value={values.model} onChange={e => setValues({ ...values, model: e.target.value })} />
        </label>
        <label>
          <span className="rg-label">Trạng thái</span>
          <select className="rg-field w-full" value={values.status}
            onChange={e => setValues({ ...values, status: e.target.value as DroneStatus })}>
            {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        <label>
          <span className="rg-label">Phiên bản checklist</span>
          <input className="rg-field w-full" value={values.checklistVersion}
            onChange={e => setValues({ ...values, checklistVersion: e.target.value })} />
        </label>
        <label className="sm:col-span-2">
          <span className="rg-label">Lý do</span>
          <textarea className="rg-field w-full" required rows={3} value={values.reason}
            onChange={e => setValues({ ...values, reason: e.target.value })} />
        </label>
        <div className="flex justify-end sm:col-span-2">
          <PanelButton type="submit" variant="primary" loading={busy}>{drone ? 'Lưu thay đổi' : 'Đăng ký'}</PanelButton>
        </div>
      </fieldset>
    </form>
  )
}

export function DroneRegistry() {
  const actorId = useAuthStore(s => s.user?.id)
  const epoch = useAuthStore(s => s.authEpoch)
  const [filter, setFilter] = useState<DroneStatus | ''>('')
  const role = useAuthStore(s => s.user?.role)
  const queryClient = useQueryClient()
  const listKey = ['drone-registry', actorId, epoch, role] as const
  const [selection, setSelection] = useState<Selection | null>(null)
  const [editRead, setEditRead] = useState<{ selection: Selection; data?: Awaited<ReturnType<typeof droneRegistryService.detail>>; error?: unknown }>()
  const [feedback, setFeedback] = useState({ error: '', message: '' })
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  const mutation = useMutation({
    mutationFn: (save: typeof droneRegistryService.resume) => save(),
    networkMode: 'always',
    retry: false,
  })
  const busy = mutation.isPending
  const pending = droneRegistryService.pending()
  const list = useInfiniteQuery(droneListQuery(listKey, filter))
  const rows = list.data?.pages.flatMap(page => page.items) ?? []

  const selectedDrone = selection && 'id' in selection ? selection : null
  const detailOptions = (id: string | undefined) => ({
    queryKey: ['drone-registry-detail', actorId, epoch, role, id] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => droneRegistryService.detail(id!, signal),
  })
  const view = useQuery({
    ...detailOptions(selectedDrone?.id),
    enabled: selectedDrone?.mode === 'view',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
  useEffect(() => {
    if (selectedDrone?.mode !== 'edit') return
    let current = true
    const active = () => current && useAuthStore.getState().authEpoch === epoch
    queryClient.fetchQuery({ ...detailOptions(selectedDrone.id), staleTime: 0 }).then(
      data => { if (active()) setEditRead({ selection: selectedDrone, data }) },
      error => { if (active()) setEditRead({ selection: selectedDrone, error }) },
    )
    return () => { current = false }
  }, [selectedDrone, actorId, epoch, role, queryClient])
  const edit = editRead?.selection === selectedDrone ? editRead : undefined
  const detail = selectedDrone?.mode === 'edit'
    ? { data: edit?.data, error: edit?.error, isError: !!edit?.error, isPending: !edit }
    : view
  const isOpen = !!selection
  useEffect(() => {
    if (isOpen && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [isOpen])
  useEffect(() => {
    if (list.error) logDroneError('Load list', list.error)
  }, [list.error])
  useEffect(() => {
    if (detail.error) logDroneError('Load detail', detail.error)
  }, [detail.error])
  useEffect(() => {
    if (detail.data && !detail.data.etag) console.warn('[Drone registry] Detail response has no matching strong ETag.')
  }, [detail.data])

  function open(next: Selection) {
    setFeedback({ error: '', message: '' })
    setSelection(next)
  }

  function readAgain(id: string, mode: 'view' | 'edit') {
    if (mode === 'view') { void view.refetch(); return }
    setSelection(previous => ({ mode, id, read: previous && 'read' in previous ? previous.read + 1 : 0 }))
  }

  async function save(action: typeof droneRegistryService.resume, editId?: string) {
    if (busy) return
    const active = () => {
      const { authEpoch, user, isAuthenticated } = useAuthStore.getState()
      return isAuthenticated && authEpoch === epoch && user?.id === actorId && user?.role === role
    }
    setFeedback({ error: '', message: '' })
    try {
      const result = await mutation.mutateAsync(action)
      if (!active()) return
      setSelection(null)
      const { queryKey } = detailOptions(result.detail.drone.id)
      await queryClient.cancelQueries({ queryKey, exact: true })
      if (!active()) return
      queryClient.setQueryData(queryKey, result.detail)
      void queryClient.cancelQueries({ queryKey: listKey })
      void queryClient.invalidateQueries({ queryKey: listKey })
      if (!result.strongWriteEtag || !result.detail.etag) {
        console.warn('[Drone registry] Save response or readback has no matching strong ETag.', {
          write: result.strongWriteEtag,
          readback: !!result.detail.etag,
        })
      }
      setFeedback(result.detail.etag
        ? { error: '', message: 'Đã lưu thiết bị.' }
        : { error: 'Đã lưu thiết bị. Vui lòng đọc lại chi tiết trước khi chỉnh sửa.', message: '' })
    } catch (error) {
      if (!active()) return
      logDroneError('Save or reconcile', error)
      const held = droneRegistryService.pending()
      if (held) setSelection({ mode: 'pending' })
      const conflict = !held && editId && droneErrorCode(error) === 'concurrency_conflict'
      const changedId = held?.receipt?.id ?? (conflict ? editId : undefined)
      if (changedId) {
        const { queryKey } = detailOptions(changedId)
        await queryClient.cancelQueries({ queryKey, exact: true })
        if (!active()) return
        void queryClient.invalidateQueries({ queryKey, exact: true, refetchType: 'none' })
        void queryClient.cancelQueries({ queryKey: listKey })
        void queryClient.invalidateQueries({ queryKey: listKey })
        if (conflict) readAgain(changedId, 'edit')
      }
      const message = held?.receipt
        ? 'Đã lưu thiết bị. Vui lòng thử đọc lại thông tin.'
        : droneError(error, held ? 'Chưa xác định được kết quả lưu. Vui lòng đối chiếu yêu cầu.' : undefined)
      setFeedback({ error: message, message: '' })
    }
  }

  const close = () => setSelection(null)
  const title = selection?.mode === 'create' ? 'Đăng ký Drone' : selection?.mode === 'edit' ? 'Chỉnh sửa Drone'
    : selection?.mode === 'pending' ? 'Yêu cầu Drone đang chờ' : 'Chi tiết Drone'
  const drone = detail.data?.drone
  const pendingSerial = pending?.method === 'PATCH' ? rows.find(row => row.id === pending.id)?.serialNo
    : pending?.body.serialNo

  return (
    <div className="space-y-4">
      <PanelShell title="Quản lý thiết bị Drone" icon="flight"
        actions={<PanelButton variant="primary" onClick={() => open({ mode: 'create' })} disabled={busy || !!pending}>Đăng ký Drone</PanelButton>}>
        {!isOpen && <Feedback {...feedback} />}
        {pending && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-border p-3">
            <p className="text-sm">{pending.receipt ? 'Đã nhận biên nhận. Cần đọc lại thông tin Drone.' : 'Có yêu cầu Drone chưa xác định kết quả.'}</p>
            <PanelButton disabled={busy} onClick={() => open({ mode: 'pending' })}>Đối chiếu yêu cầu</PanelButton>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label>
            <span className="rg-label">Trạng thái</span>
            <select className="rg-field" value={filter} onChange={e => {
              setFilter(e.target.value as DroneStatus | '')
            }}>
              <option value="">Tất cả</option>
              {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <PanelButton disabled={list.isFetching} onClick={() => void list.refetch()}>Tải lại danh sách</PanelButton>
        </div>
        {list.isPending && <Loading>Đang tải danh sách Drone…</Loading>}
        {list.isError && <Feedback error="Không thể tải danh sách thiết bị. Vui lòng thử lại." />}
        {list.isSuccess && !rows.length && <Empty>Chưa có thiết bị Drone.</Empty>}
        {!!rows.length && (
          <div className="overflow-x-auto rounded-lg border border-brand-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-brand-navy">
                <tr>{['Serial', 'Model', 'Trạng thái', 'Phiên bản checklist', 'Thao tác'].map(label => (
                  <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(row => (
                  <tr key={row.id}>
                    <th scope="row" className="px-4 py-3 font-medium break-all">{row.serialNo}</th>
                    <td className="px-4 py-3 break-words">{row.model ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><Pill tone={statusTone[row.status]}>{droneStatusLabels[row.status]}</Pill></td>
                    <td className="px-4 py-3 break-all">{row.checklistVersion ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <PanelButton onClick={() => open({ mode: 'view', id: row.id, read: 0 })}>Xem</PanelButton>
                        <PanelButton disabled={busy || !!pending} onClick={() => open({ mode: 'edit', id: row.id, read: 0 })}>Chỉnh sửa</PanelButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.hasNextPage && (
          <PanelButton disabled={list.isFetching} loading={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}>{list.isFetchNextPageError ? 'Thử tải tiếp' : 'Tải thêm'}</PanelButton>
        )}
      </PanelShell>
      {selection && (
        <dialog ref={dialog} aria-labelledby={titleId} onClose={close} onCancel={event => { if (busy) event.preventDefault() }}
          className="m-auto max-h-[90dvh] w-[min(36rem,92vw)] space-y-4 overflow-auto rounded-xl border border-brand-border bg-white p-5 text-sm text-brand-dark backdrop:bg-slate-950/60 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 id={titleId} className="text-base font-semibold">{title}</h3>
            <PanelButton disabled={busy} onClick={() => dialog.current?.close()}>Đóng</PanelButton>
          </div>
          <Feedback {...feedback} />
          {selection.mode === 'create' && <DroneForm busy={busy} onSave={values => save(() => droneRegistryService.create(values))} />}
          {selectedDrone && (
            <>
              {detail.isPending && <Loading>Đang tải chi tiết Drone…</Loading>}
              {detail.isError && <Feedback error={droneError(detail.error, 'Không thể tải chi tiết thiết bị. Vui lòng thử lại.')} />}
              {detail.data && !detail.data.etag && <Feedback error={droneEtagError} />}
              {(detail.isError || (detail.data && !detail.data.etag)) && (
                <PanelButton onClick={() => readAgain(selectedDrone.id, selectedDrone.mode)}>Đọc lại chi tiết</PanelButton>
              )}
              {drone && (selectedDrone.mode === 'view' || !detail.data?.etag) && <KV items={[
                { k: 'Serial', v: drone.serialNo },
                { k: 'Model', v: drone.model ?? '—' },
                { k: 'Trạng thái', v: droneStatusLabels[drone.status] },
                { k: 'Phiên bản checklist', v: drone.checklistVersion ?? '—' },
              ]} />}
              {selectedDrone.mode === 'edit' && detail.data?.etag && (
                <DroneForm key={selectedDrone.read} drone={detail.data.drone} busy={busy} onSave={values => {
                  const snapshot = detail.data
                  if (snapshot) save(() => droneRegistryService.update(snapshot, values), selectedDrone.id)
                }} />
              )}
            </>
          )}
          {selection.mode === 'pending' && pending && (
            <>
              <KV items={[
                { k: 'Thao tác', v: pending.method === 'POST' ? 'Đăng ký Drone' : 'Cập nhật Drone' },
                { k: pendingSerial ? 'Serial' : 'Mã thiết bị', v: pendingSerial ?? (pending.method === 'PATCH' ? pending.id : null) },
                ...(pending.body.model !== undefined ? [{ k: 'Model', v: pending.body.model ?? 'Xóa giá trị' }] : []),
                ...(pending.body.checklistVersion !== undefined ? [{ k: 'Phiên bản checklist', v: pending.body.checklistVersion ?? 'Xóa giá trị' }] : []),
                ...(pending.body.status ? [{ k: 'Trạng thái', v: droneStatusLabels[pending.body.status] }] : []),
                { k: 'Lý do', v: pending.body.reason },
              ]} />
              <PanelButton variant="primary" disabled={busy} loading={busy}
                onClick={() => save(droneRegistryService.resume, pending.method === 'PATCH' ? pending.id : undefined)}>
                {pending.receipt ? 'Đọc lại Drone' : 'Tiếp tục yêu cầu'}
              </PanelButton>
            </>
          )}
        </dialog>
      )}
    </div>
  )
}
const droneListQuery = (key: readonly unknown[], filter: DroneStatus | '') => infiniteQueryOptions({
  queryKey: [...key, filter],
  initialPageParam: undefined as string | undefined,
  queryFn: ({ pageParam, signal }) => droneRegistryService.list(filter || undefined, pageParam, signal),
  getNextPageParam: page => page.nextCursor ?? undefined,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: false,
})

export function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  return warmOfficeInfiniteQuery(droneListQuery(['drone-registry', user?.id, authEpoch, user?.role], ''), signal)
}
