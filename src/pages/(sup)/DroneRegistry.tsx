import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { droneError, droneErrorCode, droneEtagError, droneRegistryService, droneStatusLabels, logDroneError } from '../../api/services/droneRegistryService'
import type { DroneFields, DroneRegistryRow, DroneStatus } from '../../api/services/droneRegistryService'
import { Empty, Feedback, KV, Loading, PanelButton, Pill } from '../../components/ui/PanelKit'
import { BackgroundRefreshPill, ConflictRecoveryBanner } from '../../components/ui/StateBlocks'
import { AppDialog } from '../../components/ui/OverlayKit'
import { RgInput, RgSelect, RgTextarea, StickyFormFooter } from '../../components/ui/FormControls'
import { useAuthStore } from '../../store/authStore'
import '../(pm)/projects/officeProjects.css'

const statuses = Object.entries(droneStatusLabels)
const statusTone = { ACTIVE: 'ok', MAINTENANCE: 'warn', RETIRED: 'neutral' } as const

type DroneFormValues = DroneFields & { serialNo: string }
type Selection = { mode: 'create' | 'pending' } | { mode: 'view' | 'edit'; id: string; read: number }

function DroneForm({ drone, busy, onCancel, onSave }: {
  drone?: DroneRegistryRow
  busy: boolean
  onCancel: () => void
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
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <RgInput
          label="Serial"
          required
          readOnly={!!drone}
          value={values.serialNo}
          onValueChange={serialNo => setValues({ ...values, serialNo })}
        />
        <RgInput
          label="Model"
          value={values.model}
          onValueChange={model => setValues({ ...values, model })}
        />
        <RgSelect
          label="Trạng thái"
          value={values.status}
          disabled={busy}
          onValueChange={status => setValues({ ...values, status: status as DroneStatus })}
          options={statuses.map(([code, label]) => ({ value: code, label }))}
        />
        <RgInput
          label="Phiên bản checklist"
          value={values.checklistVersion}
          onValueChange={checklistVersion => setValues({ ...values, checklistVersion })}
        />
        <div className="sm:col-span-2">
          <RgTextarea
            label="Lý do"
            required
            rows={3}
            value={values.reason}
            onValueChange={reason => setValues({ ...values, reason })}
          />
        </div>
      </fieldset>
      <StickyFormFooter>
        <PanelButton type="button" disabled={busy} onClick={onCancel}>Hủy</PanelButton>
        <PanelButton type="submit" variant="primary" loading={busy}>
          {drone ? 'Lưu thay đổi' : 'Đăng ký'}
        </PanelButton>
      </StickyFormFooter>
    </form>
  )
}

export function DroneRegistry() {
  const actorId = useAuthStore(s => s.user?.id)
  const epoch = useAuthStore(s => s.authEpoch)
  const role = useAuthStore(s => s.user?.role)
  const queryClient = useQueryClient()
  const listKey = ['drone-registry', actorId, epoch, role] as const
  const [filter, setFilter] = useState<DroneStatus | ''>('')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [editRead, setEditRead] = useState<{ selection: Selection; data?: Awaited<ReturnType<typeof droneRegistryService.detail>>; error?: unknown }>()
  const [feedback, setFeedback] = useState({ error: '', message: '' })

  const mutation = useMutation({
    mutationFn: (save: typeof droneRegistryService.resume) => save(),
    networkMode: 'always',
    retry: false,
  })
  const busy = mutation.isPending
  const pending = droneRegistryService.pending()
  const list = useInfiniteQuery({
    queryKey: [...listKey, filter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => droneRegistryService.list(filter || undefined, pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
  const rows = [...new Map(list.data?.pages.flatMap(page => page.items.map(row => [row.id, row]))).values()]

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
    <div className="office-projects-ui">
      <header className="page-head">
        <h1>Quản lý thiết bị Drone</h1>
        <PanelButton variant="primary" onClick={() => open({ mode: 'create' })} disabled={busy || !!pending}>Đăng ký Drone</PanelButton>
      </header>
      <section className="office-panel" aria-labelledby="drone-registry-heading">
        <div className="section-head"><h2 id="drone-registry-heading">Danh sách thiết bị</h2></div>
        <div className="office-filter space-y-3">
          {!isOpen && <Feedback {...feedback} />}
          {pending && (
            <ConflictRecoveryBanner
              title="Cần đối soát yêu cầu đăng ký/cập nhật Drone"
              message={
                pending.receipt
                  ? 'Đã nhận biên nhận từ máy chủ. Cần đọc lại thông tin Drone để đồng bộ.'
                  : 'Có yêu cầu Drone chưa xác định kết quả cuối cùng từ máy chủ.'
              }
              reloadLabel="Đối chiếu yêu cầu"
              reloading={busy}
              onReload={() => open({ mode: 'pending' })}
            />
          )}
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-56 max-w-full">
                <RgSelect
                  label="Trạng thái thiết bị"
                  value={filter}
                  onValueChange={next => {
                    setFilter(next as DroneStatus | '')
                  }}
                  options={[
                    { value: '', label: 'Mọi trạng thái thiết bị' },
                    ...statuses.map(([code, label]) => ({ value: code, label })),
                  ]}
                />
              </div>
              <PanelButton disabled={!filter} onClick={() => setFilter('')}>Đặt lại</PanelButton>
              <PanelButton disabled={list.isFetching} onClick={() => void list.refetch()}>Tải lại danh sách</PanelButton>
            </div>
            {list.isFetching && !list.isPending && !list.isFetchingNextPage && (
              <BackgroundRefreshPill label="Đang đồng bộ danh sách Drone..." />
            )}
          </div>
          {list.isPending && <Loading>Đang tải danh sách Drone…</Loading>}
          {list.isError && <Feedback error={list.isFetchNextPageError ? 'Không thể tải thêm thiết bị. Vui lòng thử lại.' : 'Không thể tải danh sách thiết bị. Vui lòng thử lại.'} />}
          {list.isSuccess && !rows.length && <Empty>{filter ? 'Không có thiết bị phù hợp với trạng thái đã chọn.' : 'Chưa có thiết bị Drone.'}</Empty>}
        </div>
        {!!rows.length && (
          <div className="office-scroll-table" role="region" aria-label="Danh sách thiết bị Drone" tabIndex={0}>
            <table className="min-w-[560px]">
              <thead className="office-column-label">
                <tr>{['STT', 'Serial', 'Model', 'Trạng thái', 'Phiên bản checklist', 'Thao tác'].map(label => (
                  <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((row, index) => (
                  <tr key={row.id}>
                    <td className="office-stt font-mono">{index + 1}</td>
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
          <div className="p-3">
            <PanelButton disabled={list.isFetching} loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}>{list.isFetchNextPageError ? 'Thử tải tiếp' : 'Tải thêm'}</PanelButton>
          </div>
        )}
      </section>
      <AppDialog
        open={!!selection}
        onOpenChange={(next) => { if (!next && !busy) close() }}
        preventClose={busy}
        title={title}
        size="md"
      >
        {selection && (
          <div className="space-y-4 text-sm">
            <Feedback {...feedback} />
            {selection.mode === 'create' && <DroneForm busy={busy} onCancel={close} onSave={values => save(() => droneRegistryService.create(values))} />}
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
                  <DroneForm key={selectedDrone.read} drone={detail.data.drone} busy={busy} onCancel={close} onSave={values => {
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
          </div>
        )}
      </AppDialog>
    </div>
  )
}
