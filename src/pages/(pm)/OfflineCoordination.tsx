import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { type HubProject } from '../../api/services/projectService'
import { projectCatalogQuery, projectMembersQuery } from '../../api/services/projectQueries'
import { deviceState, intentJournal, isUnknownOutcome, offlineCoordinationService, offlineError, type OfflineDetail, type OfflineRow } from '../../api/services/offlineCoordinationService'
import { useAuthStore } from '../../store/authStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { RoleCode } from '../../types/enums'
import { Empty, Feedback, KV, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { PageHeader } from '../../components/ui/PageHeader'
import { PageSubView } from '../../components/ui/PageSubView'
import { RgSelect } from '../../components/ui/FormControls'
import { ConflictRecoveryBanner, ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'

const ROLE_LABEL: Record<string, string> = {
  ProjectManager: 'Chỉ huy trưởng (PM)',
  PROJECT_MANAGER: 'Chỉ huy trưởng (PM)',
  Supervisor: 'Giám sát',
  SUPERVISOR: 'Giám sát',
  Crew: 'Tổ đội hiện trường',
  CREW: 'Tổ đội hiện trường',
  Operator: 'Phi công Drone',
  OPERATOR: 'Phi công Drone',
}
const roleLabel = (v: unknown) => (typeof v === 'string' && v.trim() ? ROLE_LABEL[v.trim()] || v.trim() : '—')
const when = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '')
const short = (v: unknown) => (typeof v === 'string' ? v.slice(0, 8) : '—')
const NO_DATA = 'Chưa có dữ liệu'

/** Chỉ các trường nghiệp vụ được hiển thị; khóa công khai, chữ ký và payload mật mã không hiển thị. */
const DEVICE_FIELDS: Array<[string, string, ('time' | 'id')?]> = [
  ['id', 'Mã đăng ký thiết bị', 'id'],
  ['actorId', 'Người sử dụng', 'id'],
  ['deviceId', 'Mã thiết bị', 'id'],
  ['role', 'Vai trò'],
  ['revision', 'Phiên bản đăng ký'],
  ['registeredAt', 'Đăng ký lúc', 'time'],
  ['revokedAt', 'Thu hồi lúc', 'time'],
]

interface Pending { reason: string; key: string; phase: 'sent' | 'received'; status?: number }
const journalKey = (actor: string, project: string, id: string) => `rg.offline.revoke.${actor}.${project}.devices.${id}`

/**
 * Điều phối ngoại tuyến (PM & Supervisor).
 * Hiển thị danh sách thiết bị đã đăng ký theo dự án, điều hướng trực tiếp sang Nghiệm thu / Gói sửa chữa
 * và cho phép thu hồi đăng ký thiết bị khi đúng chủ sở hữu theo phân quyền Backend.
 */
export const OfflineCoordination: React.FC<{ initialSync?: boolean }> = () => {
  const user = useAuthStore((s) => s.user)
  const role = user?.role, actorId = user?.id || ''
  const epoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const isPM = role === RoleCode.PROJECT_MANAGER, isSup = role === RoleCode.SUPERVISOR
  const [selectedProjectId, setProjectId] = useState('')
  const [actionError, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState<{ id: string; detail?: OfflineDetail; loading: boolean; error?: string } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState('')
  const [revokeAttempted, setRevokeAttempted] = useState(false)
  const [listSearch, setListSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const revokeInputRef = useRef<HTMLInputElement>(null)
  const guard = useSubmitGuard()

  const catalogQuery = useQuery({
    ...projectCatalogQuery(epoch, user?.id, role),
    enabled: !!user?.id,
  })
  const projects: HubProject[] | null = catalogQuery.data ?? (catalogQuery.isError ? [] : null)
  const projectId = useMemo(() => {
    if (!projects?.length) return ''
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) return selectedProjectId
    return projects[0].id
  }, [projects, selectedProjectId])

  const ctx = `${epoch}|${actorId}|${projectId}`
  const ctxRef = useRef(ctx); ctxRef.current = ctx
  const openSeq = useRef(0)
  const detailAbort = useRef<AbortController | null>(null)

  const listQueryKey = ['offline-coordination', epoch, actorId, role, projectId, 'devices'] as const
  const listQuery = useQuery({
    queryKey: listQueryKey,
    enabled: !!user?.id && !!projectId,
    staleTime: 30_000,
    queryFn: ({ signal }) => offlineCoordinationService.list(projectId, 'devices', signal),
  })
  const membersQuery = useQuery({
    ...projectMembersQuery([epoch, user?.id, role], projectId, false),
    enabled: !!user?.id && !!projectId,
    staleTime: 60_000,
    retry: false,
  })
  const actorNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of membersQuery.data ?? []) {
      const uid = String(m.userId || '').toLowerCase()
      if (uid && m.displayName) map.set(uid, m.displayName)
    }
    return map
  }, [membersQuery.data])
  const actorDisplay = (uid: unknown) => {
    if (typeof uid !== 'string' || !uid.trim()) return '—'
    const name = actorNames.get(uid.toLowerCase())
    return name ? name : `Tài khoản ${uid.slice(0, 8)}`
  }
  const basePath = isSup ? '/sup' : '/pm'
  const rows: OfflineRow[] | null = listQuery.data ?? (listQuery.isError ? [] : null)
  const error =
    actionError ||
    (catalogQuery.isError ? `Không đọc được danh sách dự án: ${offlineError(catalogQuery.error)}` : '') ||
    (listQuery.isError ? `Không đọc được danh sách thiết bị đăng ký: ${offlineError(listQuery.error)}` : '')

  const load = async () => {
    setError('')
    await queryClient.invalidateQueries({ queryKey: listQueryKey, exact: true })
    return listQuery.refetch()
  }

  useEffect(() => { setProjectId('') }, [epoch, actorId])
  useEffect(() => {
    setSelected(null); setPending(null); setReason(''); setRevokeAttempted(false); setListSearch(''); setMessage(''); setError('')
    return () => { detailAbort.current?.abort() }
  }, [ctx])

  const readDetail = async (id: string): Promise<OfflineDetail | null> => {
    const c = ctxRef.current, seq = ++openSeq.current
    detailAbort.current?.abort()
    const controller = new AbortController()
    detailAbort.current = controller
    const d = await offlineCoordinationService.detail(projectId, 'devices', id, controller.signal)
    if (controller.signal.aborted || ctxRef.current !== c || openSeq.current !== seq) return null
    if (d.data.id !== id) throw new Error('Chi tiết thiết bị trả về không khớp mã đã chọn.')
    return d
  }

  const open = async (id: string) => {
    const c = ctxRef.current
    setSelected({ id, loading: true }); setError(''); setMessage(''); setReason(''); setRevokeAttempted(false)
    setPending(actorId ? intentJournal.get<Pending>(journalKey(actorId, projectId, id)) : null)
    try {
      const detail = await readDetail(id)
      if (detail) setSelected({ id, loading: false, detail })
    } catch (e: any) {
      if (e?.name !== 'CanceledError' && e?.code !== 'ERR_CANCELED' && ctxRef.current === c) {
        setSelected({ id, loading: false, error: offlineError(e) })
      }
    }
  }

  const detail = selected?.detail?.data
  const revoked = !!detail && deviceState(detail) === 'REVOKED'
  const canRevoke = !!detail && !revoked && isPM && detail.actorId === actorId

  const finishRevoked = async (id: string, okText: string, c: string) => {
    const fresh = await readDetail(id)
    if (!fresh || ctxRef.current !== c) return
    setSelected({ id, loading: false, detail: fresh })
    if (deviceState(fresh.data) !== 'REVOKED') {
      throw new Error('Máy chủ chưa ghi nhận trạng thái đã thu hồi cho thiết bị này.')
    }
    intentJournal.clear(journalKey(actorId, projectId, id))
    setPending(null); setReason(''); setMessage(okText)
    void load()
  }

  const send = async (replay: boolean) => {
    if (!selected || !actorId || !guard.acquire()) return
    const c = ctxRef.current, id = selected.id
    const jk = journalKey(actorId, projectId, id)
    let intent = intentJournal.get<Pending>(jk)
    if (!intent) {
      setRevokeAttempted(true)
      if (!reason.trim() || reason.trim().length > 1000) {
        guard.release()
        revokeInputRef.current?.focus()
        return
      }
      intent = { reason: reason.trim(), key: crypto.randomUUID(), phase: 'sent' }
      intentJournal.set(jk, intent)
    } else if (!replay) { guard.release(); return }
    setBusy(true); setError(''); setMessage('')
    try {
      const out = await offlineCoordinationService.revoke(projectId, 'devices', id, intent.reason, intent.key)
      intent = { ...intent, phase: 'received', status: out.status }; intentJournal.set(jk, intent)
      if (ctxRef.current !== c) return
      setPending(intent)
      if (out.data.id !== id) throw new Error('Phản hồi thu hồi không khớp thiết bị đã chọn.')
      await finishRevoked(id, 'Đã thu hồi đăng ký thiết bị.', c)
    } catch (e: any) {
      if (ctxRef.current !== c) return
      const code = e?.response?.data?.code
      if (intent.phase === 'received') { setPending(intent); setError(offlineError(e)) }
      else if (isUnknownOutcome(e)) { setPending(intent); setError('Chưa nhận được phản hồi. Vui lòng đối soát yêu cầu.') }
      else if (replay) { setPending(intent); setError(offlineError(e)) }
      else {
        intentJournal.clear(jk); setPending(null); setError(offlineError(e))
        if (code === 'offline_key_revoked') { void load(); try { const d = await readDetail(id); if (d) setSelected({ id, loading: false, detail: d }) } catch { /* giữ lỗi hiện tại */ } }
      }
    } finally { setBusy(false); guard.release() }
  }

  const reconcile = async () => {
    if (!selected || !actorId || !pending || !guard.acquire()) return
    const c = ctxRef.current, id = selected.id
    setBusy(true); setError(''); setMessage('')
    try { await finishRevoked(id, `Đã đối soát: thiết bị ${short(id)} đã được thu hồi (đọc lại từ máy chủ).`, c) }
    catch (e: any) { if (ctxRef.current === c) setError(offlineError(e)) }
    finally { setBusy(false); guard.release() }
  }

  const scalars = detail
    ? DEVICE_FIELDS.map(([k, label, t]) => ({
        k: label,
        v: detail[k] === undefined
          ? NO_DATA
          : detail[k] === null
            ? 'Chưa có'
            : t === 'time'
              ? (when(detail[k]) || NO_DATA)
              : k === 'role'
                ? roleLabel(detail[k])
                : k === 'actorId'
                  ? actorDisplay(detail[k])
                  : String(detail[k]),
        mono: t === 'id' && k !== 'actorId',
      }))
    : []

  const revokeReasonError = revokeAttempted && !reason.trim()
    ? 'Vui lòng nhập lý do thu hồi (bắt buộc).'
    : reason.trim().length > 1000
      ? 'Lý do thu hồi tối đa 1.000 ký tự.'
      : ''

  const filteredRows = useMemo(() => {
    if (!rows) return null
    const q = listSearch.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) =>
      [r.id, r.deviceId, actorDisplay(r.actorId), r.role, roleLabel(r.role)]
        .some((v) => typeof v === 'string' && v.toLowerCase().includes(q)),
    )
  }, [rows, listSearch, actorNames])

  const extra: Array<{ k: string; v: React.ReactNode; mono?: boolean }> = detail
    ? [{
        k: 'Trạng thái đăng ký',
        v: ({ REVOKED: 'Đã thu hồi', NOT_REVOKED: 'Đang đăng ký (chưa thu hồi)', MISSING: 'Thiếu thông tin' } as const)[deviceState(detail)],
      }]
    : []

  return (
    <div className="space-y-4" data-testid="offline-coordination">
      <PageHeader
        title="Điều phối ngoại tuyến"
        subtitle="Quản lý thiết bị hiện trường đã đăng ký theo dự án và điều hướng nhanh sang hồ sơ sửa chữa, nghiệm thu"
        actions={
          <ArcButton type="button" variant="secondary" size="sm" onClick={() => { void load() }}>
            Tải lại
          </ArcButton>
        }
      />

      <div
        data-testid="offline-controls-bar"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <span className="text-xs font-semibold text-[var(--text-secondary)] shrink-0">Dự án</span>
          <div className="min-w-0 w-full sm:max-w-md">
            <RgSelect
              hideLabel
              label="Dự án"
              placeholder={projects === null ? 'Đang tải dự án…' : 'Chọn dự án'}
              value={projectId}
              onValueChange={setProjectId}
              disabled={!projects?.length}
              options={(projects || []).map((p) => ({
                value: p.id,
                label: `${p.code} · ${p.name}`,
              }))}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to={`${basePath}/acceptance${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`}>
            <ArcButton type="button" variant="primary" size="sm">Mở màn Nghiệm thu</ArcButton>
          </Link>
          <Link to={`${basePath}/proposals${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`}>
            <ArcButton type="button" variant="secondary" size="sm">Mở Gói sửa chữa</ArcButton>
          </Link>
        </div>
      </div>

      {selected ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Điều phối ngoại tuyến', onClick: () => setSelected(null) },
            { label: `Thiết bị ${short(selected.id)}` },
          ]}
          title={`Chi tiết thiết bị đăng ký ${short(selected.id)}`}
          subtitle="Trạng thái đăng ký chỉ phản ánh việc cấp/thu hồi khóa thiết bị, không phản ánh trạng thái kết nối mạng hiện tại."
          backLabel="Quay lại danh sách thiết bị"
          onBack={() => setSelected(null)}
          actions={detail ? <CopyButton value={selected.id} label="Sao chép mã" /> : undefined}
        >
          <PanelShell
            icon="devices"
            title={`Hồ sơ thiết bị ${short(selected.id)}`}
            subtitle="Dữ liệu đọc trực tiếp từ máy chủ theo phạm vi dự án."
          >
            {selected.loading && <SkeletonLayout variant="detail" />}
            {selected.error && (
              <ErrorState
                title="Không tải được chi tiết thiết bị"
                message={selected.error}
                onRetry={() => { void open(selected.id) }}
              />
            )}
            {detail && (
              <div className="space-y-4">
                {!!extra.length && <KV items={extra} />}
                <KV items={scalars} />
                {pending && (
                  <div data-testid="revoke-pending">
                    <ConflictRecoveryBanner
                      title="Lệnh thu hồi chưa xác nhận kết quả"
                      message={`Lý do đã gửi: “${pending.reason}” (${
                        pending.phase === 'received'
                          ? `máy chủ đã nhận, HTTP ${pending.status}`
                          : 'chưa nhận được phản hồi'
                      }). Khóa yêu cầu được giữ nguyên.`}
                      onReload={() => { void reconcile() }}
                      reloadLabel="Đối soát (đọc lại)"
                      reloading={busy}
                      secondaryAction={
                        pending.phase === 'sent' ? (
                          <PanelButton variant="danger" disabled={busy} onClick={() => { void send(true) }}>
                            Gửi lại đúng yêu cầu
                          </PanelButton>
                        ) : undefined
                      }
                    />
                  </div>
                )}
                {canRevoke && !pending && (
                  <div className="rg-subcard space-y-2.5">
                    <div className="space-y-1">
                      <input
                        ref={revokeInputRef}
                        aria-label="Lý do thu hồi"
                        aria-invalid={Boolean(revokeReasonError)}
                        aria-describedby={revokeReasonError ? 'offline-revoke-reason-err' : undefined}
                        className="rg-input w-full"
                        placeholder="Nhập lý do thu hồi (bắt buộc, tối đa 1.000 ký tự)"
                        maxLength={1000}
                        value={reason}
                        disabled={busy}
                        onChange={(e) => setReason(e.target.value)}
                      />
                      {revokeReasonError && (
                        <p id="offline-revoke-reason-err" role="alert" data-testid="offline-revoke-reason-err" className="text-xs font-medium text-[var(--danger)]">
                          {revokeReasonError}
                        </p>
                      )}
                    </div>
                    <ArcButton
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={busy}
                      disabled={busy}
                      onClick={() => { void send(false) }}
                    >
                      Thu hồi đăng ký thiết bị
                    </ArcButton>
                  </div>
                )}
                {!canRevoke && !revoked && (
                  <p className="rg-hint" data-testid="revoke-hint">
                    {isPM
                      ? 'Chỉ chính tài khoản đã đăng ký thiết bị này mới có quyền thu hồi.'
                      : 'Thao tác thu hồi đăng ký thiết bị do chính tài khoản đăng ký thực hiện.'}
                  </p>
                )}
              </div>
            )}
          </PanelShell>
        </PageSubView>
      ) : (
        <PanelShell
          icon="devices"
          title="Danh sách thiết bị đã đăng ký"
          subtitle="Trạng thái đăng ký chỉ cho biết thiết bị đã được cấp phép ký ngoại tuyến hay đã thu hồi, không cho biết thiết bị đang bật mạng hay ngoại tuyến."
        >
          <Feedback error={error} message={message} />
          {projects === null && <SkeletonLayout variant="table" />}
          {projects && projects.length === 0 && !error && <Empty icon="folder_off">Chưa có dự án trong phạm vi của bạn.</Empty>}
          {rows === null && projectId && <SkeletonLayout variant="table" />}
          {rows && rows.length === 0 && !error && (
            <Empty icon="sync_disabled">Chưa có thiết bị hiện trường nào được đăng ký cho dự án này.</Empty>
          )}
          {rows && rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  data-testid="offline-list-search"
                  aria-label="Tìm theo tên người sử dụng, vai trò hoặc mã thiết bị"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Tìm theo tên người dùng, vai trò hoặc mã thiết bị..."
                  className="rg-field h-9 w-full sm:max-w-sm text-xs"
                />
                <span className="text-xs text-[var(--text-muted)]">
                  Hiển thị {filteredRows?.length ?? 0} / {rows.length} thiết bị
                </span>
              </div>
              {filteredRows && filteredRows.length === 0 ? (
                <Empty icon="search_off">Không tìm thấy thiết bị khớp từ khóa.</Empty>
              ) : (
                <ul className="space-y-2.5">
                  {(filteredRows ?? rows).map((r, idx) => {
                    const dev = deviceState(r)
                    return (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3.5"
                      >
                        <span className="font-mono text-xs opacity-60 w-7">{idx + 1}.</span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          <strong className="text-[var(--foreground)]">{actorDisplay(r.actorId)}</strong> · {roleLabel(r.role)} · Thiết bị <span className="font-mono">{short(r.deviceId)}</span> · đăng ký {when(r.registeredAt) || '—'}
                          {r.actorId === actorId ? ' · của bạn' : ''}
                        </span>
                        <Pill tone={dev === 'REVOKED' ? 'bad' : dev === 'NOT_REVOKED' ? 'ok' : 'neutral'}>
                          {dev === 'REVOKED' ? `Đã thu hồi ${when(r.revokedAt)}` : dev === 'NOT_REVOKED' ? 'Đang đăng ký' : 'Thiếu thông tin'}
                        </Pill>
                        <ArcButton type="button" variant="secondary" size="sm" className="ml-auto" onClick={() => { void open(r.id) }}>
                          Chi tiết
                        </ArcButton>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </PanelShell>
      )}
    </div>
  )
}
export default OfflineCoordination
