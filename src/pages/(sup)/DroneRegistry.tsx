import { ControlFilterDialog } from './system-control/ControlFilterDialog'
import { useEffect, useLayoutEffect, useRef, useState, type SetStateAction } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { droneError, droneErrorCode, droneEtagError, droneRegistryService, droneStatusLabels, logDroneError } from '../../api/services/droneRegistryService'
import type { DroneFields, DroneRegistryRow, DroneRegistrySort, DroneStatus } from '../../api/services/droneRegistryService'
import { Empty, Feedback, KV, Loading, PanelButton, Pill } from '../../components/ui/PanelKit'
import { BackgroundRefreshPill, ConflictRecoveryBanner } from '../../components/ui/StateBlocks'
import { AppDialog } from '../../components/ui/OverlayKit'
import { RgInput, RgSearchField, RgSelect, RgTextarea, StickyFormFooter } from '../../components/ui/FormControls'
import { useAuthStore } from '../../store/authStore'
import '../(pm)/projects/officeProjects.css'
import './droneRegistry.css'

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
      <p className="drone-form-intro">
        {drone
          ? 'Cập nhật thông tin thiết bị theo phiên bản vừa đọc từ máy chủ.'
          : 'Đăng ký thiết bị vào danh mục dùng chung của công ty.'}
      </p>
      <fieldset disabled={busy} className="grid gap-4 grid-cols-2">
        <RgInput
          label="Serial"
          required
          readOnly={!!drone}
          maxLength={120}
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
          maxLength={50}
          value={values.checklistVersion}
          onValueChange={checklistVersion => setValues({ ...values, checklistVersion })}
        />
        <div className="col-span-2">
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
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<DroneRegistrySort | ''>('')
  const location = useLocation()
  const navigate = useNavigate()
  const popup = location.state?.dronePopup as Selection | undefined
  const [localSelection, setLocalSelection] = useState<{ key: string; value: Selection | null }>()
  const selection = popup && (localSelection?.key === location.key ? localSelection.value : popup)
  const popupKey = useRef(location.key)
  useLayoutEffect(() => { popupKey.current = location.key }, [location.key])
  const setSelection = (next: SetStateAction<Selection | null>) => {
    if (!popup || popupKey.current !== location.key) return
    if (next === null) {
      setLocalSelection({ key: location.key, value: null })
      navigate(-1)
      return
    }
    setLocalSelection(current => {
      const previous = current?.key === location.key ? current.value : popup
      return { key: location.key, value: typeof next === 'function' ? next(previous) : next }
    })
  }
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
    queryKey: [...listKey, filter, search.trim(), sort],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => droneRegistryService.list(filter || undefined, pageParam, signal, {
      search, sort: sort || undefined,
    }),
    getNextPageParam: page => page.nextCursor ?? undefined,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
  const listDenied = isAxiosError(list.error) && [401, 403].includes(list.error.response?.status ?? 0)
  const listFailed = list.isError && (!list.isFetchNextPageError || listDenied)
  const rows = listFailed ? [] : [...new Map(list.data?.pages.flatMap(page => page.items.map(row => [row.id, row]))).values()]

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
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (isOpen || !trigger.current) return
    const returnTo = trigger.current
    const frame = requestAnimationFrame(() => {
      if (returnTo.isConnected && !returnTo.disabled) returnTo.focus()
      else document.getElementById('drone-registry-heading')?.focus()
      trigger.current = null
    })
    return () => cancelAnimationFrame(frame)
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

  function open(next: Selection, button?: HTMLButtonElement) {
    if (busy) return
    trigger.current = button ?? null
    setFeedback({ error: '', message: '' })
    setLocalSelection(undefined)
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
      state: { ...location.state, dronePopup: next },
    })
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
      void queryClient.resetQueries({ queryKey: listKey })
      void queryClient.invalidateQueries({ queryKey: listKey, type: 'inactive', refetchType: 'none' })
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
        void queryClient.resetQueries({ queryKey: listKey })
        void queryClient.invalidateQueries({ queryKey: listKey, type: 'inactive', refetchType: 'none' })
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
    <div className="office-projects-ui drone-registry">
      <header className="page-head drone-registry-page-head">
        <div>
          <p className="drone-registry-kicker">Quản trị và tra cứu</p>
          <h1>Quản lý thiết bị Drone</h1>
          <p className="drone-registry-subtitle">Danh mục thiết bị toàn công ty</p>
        </div>
        <PanelButton variant="primary" aria-haspopup="dialog" onClick={event => open({ mode: 'create' }, event.currentTarget)} disabled={busy || !!pending}>Đăng ký Drone</PanelButton>
      </header>
      <section className="office-panel" aria-labelledby="drone-registry-heading">
        <div className="office-filter office-catalog-tools space-y-3">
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
              onReload={() => {
                const button = document.activeElement
                if (button instanceof HTMLButtonElement) open({ mode: 'pending' }, button)
                else open({ mode: 'pending' })
              }}
            />
          )}
          <div className="ux-toolbar drone-registry-tools">
            <div className="drone-registry-section-title">
              <h2 id="drone-registry-heading" tabIndex={-1}>Danh sách thiết bị</h2>
              <span>{rows.length ? `${rows.length} thiết bị đã tải` : 'Thiết bị đã đăng ký'}</span>
            </div>
            <div className="drone-registry-toolbar-actions flex flex-wrap items-end gap-2">
              <ControlFilterDialog<{ search: string; status: DroneStatus | ''; sort: DroneRegistrySort | '' }> id="drones" title="Bộ lọc thiết bị Drone"
                value={{ search, status: filter, sort }} defaults={{ search: '', status: '', sort: '' }}
                onApply={({ search, status, sort }) => {
                  setSearch(search)
                  setFilter(status)
                  setSort(sort)
                }}>
                {(draft, setDraft) => <>
                  <RgSearchField label="Tìm thiết bị Drone" placeholder="Tìm theo số sê-ri" maxLength={255}
                    value={draft.search} onValueChange={search => setDraft({ ...draft, search })} />
                  <RgSelect
                    label="Trạng thái thiết bị"
                    value={draft.status}
                    onValueChange={status => setDraft({ ...draft, status: status as DroneStatus | '' })}
                    options={[
                      { value: '', label: 'Mọi trạng thái thiết bị' },
                      ...statuses.map(([code, label]) => ({ value: code, label })),
                    ]}
                  />
                  <RgSelect label="Sắp xếp thiết bị" value={draft.sort} onValueChange={sort => setDraft({ ...draft, sort: sort as DroneRegistrySort | '' })}
                    options={[
                      { value: '', label: 'Thứ tự mặc định' },
                      { value: 'serialNoAsc', label: 'Số sê-ri A–Z' },
                      { value: 'serialNoDesc', label: 'Số sê-ri Z–A' },
                      { value: 'modelAsc', label: 'Model A–Z' },
                      { value: 'modelDesc', label: 'Model Z–A' },
                    ]} />
                </>}
              </ControlFilterDialog>
              <PanelButton disabled={!filter && !search && !sort} onClick={() => {
                setFilter(''); setSearch(''); setSort('')
              }}>Đặt lại</PanelButton>
              <PanelButton disabled={list.isFetching} onClick={() => void queryClient.resetQueries({ queryKey: listKey })}>Tải lại danh sách</PanelButton>
            </div>
            {list.isFetching && !list.isPending && !list.isFetchingNextPage && (
              <BackgroundRefreshPill label="Đang đồng bộ danh sách Drone..." />
            )}
          </div>
          {(search || filter || sort) && <div className="ux-chips drone-registry-filters" aria-live="polite">
            {search && <span>Số sê-ri · {search}</span>}
            {filter && <span>{droneStatusLabels[filter]}</span>}
            {sort && <span>{{ serialNoAsc: 'Số sê-ri A–Z', serialNoDesc: 'Số sê-ri Z–A', modelAsc: 'Model A–Z', modelDesc: 'Model Z–A' }[sort]}</span>}
          </div>}
          {list.isPending && <Loading>Đang tải danh sách Drone…</Loading>}
          {list.isError && <Feedback error={listDenied ? 'Bạn không có quyền đọc danh sách thiết bị.' : listFailed
            ? 'Không thể tải danh sách thiết bị. Vui lòng thử lại.' : 'Không thể tải thêm thiết bị. Vui lòng thử lại.'} />}
          {list.isSuccess && !rows.length && <div className="drone-registry-empty"><Empty>{filter || search.trim() ? 'Không có thiết bị phù hợp.' : 'Chưa có thiết bị Drone.'}</Empty></div>}
        </div>
        {!!rows.length && (
          <div className="office-scroll-table" role="region" aria-labelledby="drone-registry-heading" tabIndex={0}>
            <table className="min-w-[560px]">
              <thead className="office-column-label">
                <tr>{['STT', 'Serial', 'Model', 'Trạng thái', 'Phiên bản checklist', 'Thao tác'].map(label => (
                  <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {rows.map((row, index) => (
                  <tr className="sg-list-row" key={row.id}>
                    <td className="office-stt pm-stt">{index + 1}</td>
                    <th scope="row" className="px-4 py-3 font-medium tabular-nums">{row.serialNo}</th>
                    <td className="px-4 py-3 break-words">{row.model ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><Pill tone={statusTone[row.status]}>{droneStatusLabels[row.status]}</Pill></td>
                    <td className="px-4 py-3 break-all">{row.checklistVersion ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <PanelButton aria-haspopup="dialog" onClick={event => open({ mode: 'view', id: row.id, read: 0 }, event.currentTarget)}>Xem</PanelButton>
                        <PanelButton disabled={busy || !!pending} aria-haspopup="dialog" onClick={event => open({ mode: 'edit', id: row.id, read: 0 }, event.currentTarget)}>Chỉnh sửa</PanelButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!listFailed && list.hasNextPage && (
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
