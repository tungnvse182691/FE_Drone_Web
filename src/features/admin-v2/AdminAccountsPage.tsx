import { useShallow } from 'zustand/react/shallow'
import { useRef, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useSearchParams } from 'react-router-dom'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { accountRow, personnelMessage, personnelSnapshot } from '../../api/services/personnelScreen'
import { getRoleLabel, mapBackendRoleToRoleCode, personnelService, type UpdateUserPayload } from '../../api/services/personnelService'
import { RgInput, RgPasswordField, RgTextarea } from '../../components/ui/FormControls'
import { Empty, Feedback, Loading, PanelButton, Pill } from '../../components/ui/PanelKit'
import { ControlDialog } from '../../pages/(sup)/system-control/ControlDialog'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import type { SystemUserAccount } from '../../types/domain'
import { pendingAccountAdmin, saveAccountAdmin, type AccountChange } from './accountAdmin'
import { adminDate } from './adminPresentation'
import './admin.css'

const roles = ['SUPERVISOR', 'PM', 'OPERATOR', 'CREW', 'REPORTER'] as const
const roleLabel = (role: string) => getRoleLabel(mapBackendRoleToRoleCode(role))
const statusLabels = { ACTIVE: 'Đang hoạt động', SUSPENDED: 'Đã đình chỉ', PENDING: 'Chờ kích hoạt' }
const statusLabel = (status: string) => statusLabels[status === 'INVITED' ? 'PENDING' : status as keyof typeof statusLabels] ?? 'Chưa xác định'

export function AdminAccountsPage() {
  const actor = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  if (actor?.role !== RoleCode.SUPERVISOR) return <Navigate to="/pm/dashboard" replace />
  return <AccountsWorkspace key={`${epoch}:${actor.id}`} actorId={actor.id} epoch={epoch} />
}

function AccountsWorkspace({ actorId, epoch }: { actorId: string; epoch: number }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const client = useQueryClient()
  const [params] = useSearchParams()
  const scope = params.get('projectId')
  const projectId = scope && scope.toLowerCase() !== 'all' ? scope : undefined
  const [draft, setDraft] = useState({ search: '', role: '', status: '' })
  const [filters, setFilters] = useState(draft)
  const [selection, setSelection] = useState<SystemUserAccount | null>(null)
  const [invite, setInvite] = useState(false)
  const [feedback, setFeedback] = useState('')
  const results = useInfiniteQuery({
    ...pm12InfiniteQueryOptions(session, 'ReadUsers', {
      search: filters.search.trim() || undefined,
      role: filters.role || undefined,
      status: filters.status || undefined,
      projectId,
      sort: projectId ? undefined : 'name',
      limit: 20,
    }),
    gcTime: 0,
    select: data => {
      const accounts = new Map<string, SystemUserAccount>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách tài khoản sai cấu trúc.')
        for (const dto of page.items) {
          const account = accountRow({ ...dto, userId: dto.userId ?? '' })
          accounts.set(account.id, account)
        }
      }
      return [...accounts.values()]
    },
  })

  const onChanged = (message: string) => {
    if (useAuthStore.getState().authEpoch !== epoch) return
    setFeedback(message)
    void client.resetQueries({ queryKey: ['pm12', ...session!, 'ReadUsers', 'infinite'] })
  }
  const pending = pendingAccountAdmin()
  const readFailed = results.isError && !results.isFetchNextPageError

  return <div className="lane-admin">
    <header className="lane-page-head">
      <h1>Tài khoản</h1>
      <PanelButton variant="primary" aria-haspopup="dialog" onClick={() => { setFeedback(''); setInvite(true) }}>Mời nhân sự</PanelButton>
    </header>
    {feedback && <Feedback message={feedback} />}
    {pending && <div className="lane-actions">
      <span>Có yêu cầu quản trị tài khoản đang chờ đối chiếu.</span>
      <PanelButton aria-haspopup="dialog" onClick={() => setSelection({
        id: pending.id, full_name: 'Tài khoản đang đối chiếu',
      } as SystemUserAccount)}>Đối chiếu yêu cầu</PanelButton>
    </div>}
    <section className="lane-panel" aria-labelledby="lane-accounts-title">
      <header className="lane-section-head"><h2 id="lane-accounts-title">Danh sách tài khoản</h2></header>
      <form className="sup-admin-filter" onSubmit={event => { event.preventDefault(); setFilters(draft) }}>
        <label>Tìm kiếm<input type="search" placeholder="Tên hoặc email" maxLength={255} value={draft.search}
          onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
        <label>Vai trò<select value={draft.role} onChange={event => setDraft({ ...draft, role: event.target.value })}>
          <option value="">Tất cả</option>
          {roles.map(role => <option key={role} value={role}>{roleLabel(role)}</option>)}
        </select></label>
        <label>Trạng thái<select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}>
          <option value="">Tất cả</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <PanelButton type="submit">Lọc</PanelButton>
        <PanelButton disabled={!draft.search && !draft.role && !draft.status && !filters.search && !filters.role && !filters.status}
          onClick={() => {
            const empty = { search: '', role: '', status: '' }
            setDraft(empty)
            setFilters(empty)
          }}>Xóa lọc</PanelButton>
      </form>
      {results.isPending && <Loading>Đang tải danh sách tài khoản…</Loading>}
      {results.isError && <div className="lane-pad">
        <Feedback error={personnelMessage(results.error)} />
        <PanelButton onClick={() => results.isFetchNextPageError ? void results.fetchNextPage() : void results.refetch()}>Tải lại</PanelButton>
      </div>}
      {!readFailed && !!results.data?.length && <div className="lane-table-wrap">
        <table className="lane-table">
          <thead><tr>{['STT', 'Tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{results.data.map((row, index) => <tr key={row.id}>
            <td className="pm-stt">{index + 1}</td>
            <th scope="row">{row.full_name}<small>{row.email}</small></th>
            <td>{row.role_label}</td>
            <td><Pill tone={row.status === 'ACTIVE' ? 'ok' : row.status === 'SUSPENDED' ? 'bad' : 'neutral'}>{statusLabel(row.status)}</Pill></td>
            <td><PanelButton aria-haspopup="dialog" onClick={() => { setFeedback(''); setSelection(row) }}>Xem tài khoản</PanelButton></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {results.isSuccess && !results.data.length && <Empty>
        {filters.search.trim() || filters.role || filters.status || projectId ? 'Không có tài khoản phù hợp.' : 'Chưa có tài khoản.'}
      </Empty>}
      {results.hasNextPage && !results.isError && <div className="lane-pad">
        <PanelButton disabled={results.isFetching} loading={results.isFetchingNextPage} onClick={() => void results.fetchNextPage()}>Tải thêm</PanelButton>
      </div>}
    </section>
    {selection && <AccountDialog key={selection.id} account={selection} onClose={() => setSelection(null)} onChanged={onChanged} />}
    {invite && <InviteDialog actorId={actorId} epoch={epoch} projectId={projectId} onClose={() => setInvite(false)} onChanged={onChanged} />}
  </div>
}

function AccountDialog({ account, onClose, onChanged }: {
  account: Pick<SystemUserAccount, 'id' | 'full_name'>
  onClose: () => void
  onChanged: (message: string) => void
}) {
  const [action, setAction] = useState<AccountChange['kind']>()
  const [review, setReview] = useState<AccountChange>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gate = useRef(false)
  const currentActorId = useAuthStore(state => state.user?.id)
  const epoch = useAuthStore(state => state.authEpoch)
  const detail = useQuery({
    queryKey: ['account-admin-detail', epoch, account.id],
    queryFn: () => personnelSnapshot(account.id), gcTime: 0, retry: false,
    refetchOnWindowFocus: false,
  })
  const snapshot = detail.data
  const holds = pendingAccountAdmin()
  const pending = holds?.id === account.id ? holds : undefined
  const row = snapshot?.account
  const title = row?.full_name || account.full_name

  async function save(change?: AccountChange) {
    if (!snapshot || gate.current) return
    gate.current = true
    setBusy(true)
    setError('')
    try {
      await saveAccountAdmin(snapshot, change)
      if (useAuthStore.getState().authEpoch !== epoch) return
      onChanged('Đã xác nhận thao tác quản trị tài khoản.')
      onClose()
    } catch (error) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      const retained = pendingAccountAdmin()
      setError(retained?.accepted ? 'Máy chủ đã nhận yêu cầu. Hãy đọc lại để đối chiếu.' :
        retained ? 'Chưa xác nhận được kết quả. Hãy đối chiếu đúng yêu cầu đang chờ.' : personnelMessage(error))
      setReview(undefined)
      if (!retained) {
        setAction(undefined)
        void detail.refetch()
      }
    } finally {
      gate.current = false
      setBusy(false)
    }
  }

  return <ControlDialog open title={title} busy={busy} onClose={onClose} wide>
    {detail.isPending && <Loading>Đang đọc hồ sơ tài khoản…</Loading>}
    {detail.isError && <div className="lane-actions">
      <Feedback error={personnelMessage(detail.error)} />
      <PanelButton onClick={() => void detail.refetch()}>Đọc lại hồ sơ</PanelButton>
    </div>}
    {row && <dl className="sup-admin-facts">
      <div><dt>Email</dt><dd>{row.email || 'Chưa có'}</dd></div>
      <div><dt>Số điện thoại</dt><dd>{row.phone || 'Chưa có'}</dd></div>
      <div><dt>Vai trò</dt><dd>{row.role_label}</dd></div>
      <div><dt>Trạng thái</dt><dd>{statusLabel(row.status)}</dd></div>
    </dl>}
    {error && <Feedback error={error} />}
    {snapshot && pending && <PanelButton disabled={busy} loading={busy} onClick={() => void save()}>
      {pending.accepted ? 'Đọc lại kết quả' : 'Đối chiếu yêu cầu'}
    </PanelButton>}
    {detail.isSuccess && !detail.isFetching && row && !holds && !action && <div className="lane-actions mt-4">
      {row.id !== currentActorId && <PanelButton onClick={() => { setError(''); setAction('account') }}>Đổi vai trò hoặc trạng thái</PanelButton>}
      <PanelButton onClick={() => { setError(''); setAction('phone') }}>Cập nhật số điện thoại</PanelButton>
      {row.status === 'ACTIVE' && row.id !== currentActorId && <PanelButton onClick={() => { setError(''); setAction('password') }}>Đặt lại mật khẩu</PanelButton>}
    </div>}
    {action && snapshot && !holds && <AccountForm key={action} action={action} snapshot={snapshot}
      hidden={!!review} onCancel={() => setAction(undefined)} onReview={setReview} />}
    {review && !holds && <div className="lane-review">
      <h3>Xác nhận thao tác</h3>
      <p>{review.kind === 'account' ? roleLabel(review.payload.role) + ' · ' + statusLabel(review.payload.status)
        : review.kind === 'phone' ? 'Số điện thoại mới · ' + review.phone : 'Đặt lại mật khẩu cho ' + title}</p>
      {review.kind !== 'phone' && <p>Lý do · {review.kind === 'account' ? review.payload.reason : review.reason}</p>}
      <div className="lane-actions">
        <PanelButton disabled={busy} onClick={() => setReview(undefined)}>Quay lại</PanelButton>
        <PanelButton variant="primary" disabled={busy} loading={busy} onClick={() => void save(review)}>Xác nhận</PanelButton>
      </div>
    </div>}
  </ControlDialog>
}

function AccountForm({ action, snapshot, hidden, onCancel, onReview }: {
  action: AccountChange['kind']; snapshot: Awaited<ReturnType<typeof personnelSnapshot>>; hidden: boolean
  onCancel: () => void; onReview: (value: AccountChange) => void
}) {
  const [phone, setPhone] = useState(snapshot.account.phone ?? '')
  const [password, setPassword] = useState('')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState(snapshot.account.status)
  const [role, setRole] = useState(snapshot.wireRole || '')
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const cleanReason = reason.trim()
    if (action !== 'phone' && !cleanReason) return setError('Nhập lý do cho thao tác này.')
    if (action === 'account') {
      if (status !== 'ACTIVE' && status !== 'SUSPENDED') return setError('Chọn trạng thái tài khoản.')
      if (status === snapshot.account.status && role === snapshot.wireRole) return setError('Chọn vai trò hoặc trạng thái khác.')
      onReview({ kind: 'account', payload: { status, role: role as UpdateUserPayload['role'], reason: cleanReason } })
    } else if (action === 'phone') {
      const value = phone.trim()
      if (!/^\+?[0-9]{7,15}$/.test(value)) return setError('Nhập 7–15 chữ số, có thể bắt đầu bằng +.')
      if (value === (snapshot.account.phone ?? '')) return setError('Nhập số điện thoại mới.')
      onReview({ kind: 'phone', phone: value })
    } else {
      if (password.length < 8) return setError('Nhập mật khẩu tạm có ít nhất 8 ký tự.')
      onReview({ kind: 'password', password, reason: cleanReason })
    }
    setError('')
  }

  return <form className="lane-form" hidden={hidden} onSubmit={submit}>
    {action === 'account' && <>
      <label>Vai trò<select value={role} required onChange={event => setRole(event.target.value)}>
        {roles.map(value => <option key={value} value={value}>{roleLabel(value)}</option>)}
      </select></label>
      <label>Trạng thái<select value={status === 'ACTIVE' || status === 'SUSPENDED' ? status : ''} required
        onChange={event => setStatus(event.target.value as typeof status)}>
        <option value="" disabled>Chọn trạng thái</option>
        <option value="ACTIVE">{statusLabels.ACTIVE}</option><option value="SUSPENDED">{statusLabels.SUSPENDED}</option>
      </select></label>
    </>}
    {action === 'phone' && <RgInput label="Số điện thoại" type="tel" required value={phone} maxLength={16} onValueChange={setPhone} />}
    {action === 'password' && <RgPasswordField label="Mật khẩu tạm" required value={password} onValueChange={setPassword} />}
    {action !== 'phone' && <RgTextarea label="Lý do" rows={3} required value={reason} maxLength={1000} onValueChange={setReason} />}
    {error && <Feedback error={error} />}
    <div className="lane-actions">
      <PanelButton onClick={onCancel}>Hủy</PanelButton>
      <PanelButton type="submit" variant="primary">Xem lại thay đổi</PanelButton>
    </div>
  </form>
}

function InviteDialog({ actorId, epoch, projectId, onClose, onChanged }: {
  actorId: string; epoch: number; projectId?: string; onClose: () => void; onChanged: (message: string) => void
}) {
  const projects = useQuery(projectCatalogQuery(epoch, actorId, RoleCode.SUPERVISOR))
  const [ids, setIds] = useState(projectId ? [projectId] : [])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(RoleCode.PROJECT_MANAGER)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState(false)
  const gate = useRef(false)
  const selected = projects.data?.filter(project => ids.includes(project.id)) ?? []

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (gate.current || !projects.isSuccess || selected.length !== ids.length) return
    if (!review) { setReview(true); return }
    gate.current = true
    setBusy(true)
    setError('')
    try {
      const receipt = await personnelService.createInvitation({ email, role, projectIds: ids })
      if (useAuthStore.getState().authEpoch !== epoch) return
      onChanged('Đã phát hành lời mời. Hết hạn lúc ' + adminDate(receipt.expiresAt, true) + '.')
      onClose()
    } catch (error) {
      if (useAuthStore.getState().authEpoch === epoch) setError(personnelMessage(error))
    } finally {
      gate.current = false
      setBusy(false)
    }
  }

  return <ControlDialog open title="Mời nhân sự" busy={busy} onClose={onClose} wide>
    {projects.isPending && <Loading>Đang tải dự án…</Loading>}
    {projects.isError && <div className="lane-actions">
      <Feedback error="Không tải được phạm vi dự án." />
      <PanelButton onClick={() => void projects.refetch()}>Tải lại</PanelButton>
    </div>}
    {projects.isSuccess && <form className="lane-form" onSubmit={submit}>
      <fieldset className="lane-invite-fields" hidden={review} disabled={busy}>
        <RgInput label="Email người nhận" type="email" required value={email} onValueChange={setEmail} />
        <label>Vai trò<select value={role} onChange={event => setRole(event.target.value as RoleCode)}>
          {[RoleCode.PROJECT_MANAGER, RoleCode.DRONE_OPERATOR, RoleCode.REPAIR_CREW].map(value =>
            <option key={value} value={value}>{getRoleLabel(value)}</option>)}
        </select></label>
        {!!projects.data.length && <fieldset className="lane-checklist">
          <legend>Dự án mời tham gia</legend>
          {projects.data.map(project => <label key={project.id}>
            <input type="checkbox" checked={ids.includes(project.id)} onChange={event => {
              setIds(event.target.checked ? [...ids, project.id] : ids.filter(id => id !== project.id))
            }} /> {project.name}
          </label>)}
        </fieldset>}
      </fieldset>
      {selected.length !== ids.length && <Feedback error="Dự án đã chọn nằm ngoài phạm vi quản trị." />}
      {review && <dl className="sup-admin-facts">
        <div><dt>Email</dt><dd>{email.trim()}</dd></div><div><dt>Vai trò</dt><dd>{getRoleLabel(role)}</dd></div>
        <div className="lane-wide"><dt>Dự án</dt><dd>{selected.map(project => project.name).join(', ') || 'Chưa chọn'}</dd></div>
      </dl>}
      {error && <Feedback error={error} />}
      <div className="lane-actions">
        {review && <PanelButton disabled={busy} onClick={() => { setReview(false); setError('') }}>Quay lại</PanelButton>}
        <PanelButton type="submit" variant="primary" loading={busy} disabled={busy || selected.length !== ids.length}>
          {review ? 'Gửi lời mời' : 'Xem lại lời mời'}
        </PanelButton>
      </div>
    </form>}
  </ControlDialog>
}
