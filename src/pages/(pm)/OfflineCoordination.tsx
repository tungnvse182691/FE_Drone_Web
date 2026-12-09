import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { type HubProject } from '../../api/services/projectService'
import { projectCatalogQuery, projectMembersQuery } from '../../api/services/projectQueries'
import { GRANT_EFFECT_LABEL, deviceState, grantEffect, intentJournal, isUnknownOutcome, offlineCoordinationService, offlineError, type GrantEffect, type OfflineDetail, type OfflineKind, type OfflineRow } from '../../api/services/offlineCoordinationService'
import { useAuthStore } from '../../store/authStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { RoleCode } from '../../types/enums'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { PageHeader } from '../../components/ui/PageHeader'
import { PageSubView } from '../../components/ui/PageSubView'
import { RgSelect } from '../../components/ui/FormControls'
import { ConflictRecoveryBanner, ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { OfflineSupervisorActions } from './OfflineSupervisorActions'
import { OfflinePackagePrepare } from './OfflinePackagePrepare'
import { OfflineSyncResults } from './OfflineSyncResults'

const KIND_LABEL: Record<OfflineKind, string> = {
  devices: 'Thiết bị đăng ký',
  packages: 'Gói ngoại tuyến (42A lịch sử)',
  grants: 'Cấp quyền bàn giao (42A lịch sử)',
}
const PRIMARY_TABS: Array<{ key: OfflineKind | 'sync'; label: string }> = [
  { key: 'devices', label: 'Thiết bị đăng ký' },
  { key: 'sync', label: 'Tra cứu đồng bộ kỹ thuật' },
]
const LEGACY_42A_TABS: Array<{ key: OfflineKind; label: string }> = [
  { key: 'packages', label: 'Gói bàn giao 42A (lịch sử)' },
  { key: 'grants', label: 'Quyền bàn giao 42A (lịch sử)' },
]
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

/** Chỉ các trường nghiệp vụ được hiển thị; ciphertext, manifest, chữ ký, khóa công khai và hash KHÔNG render. */
const FIELDS: Record<OfflineKind, Array<[string, string, ('time' | 'id')?]>> = {
  devices: [['id', 'Mã đăng ký thiết bị', 'id'], ['actorId', 'Người dùng', 'id'], ['deviceId', 'Mã thiết bị', 'id'], ['role', 'Vai trò'], ['revision', 'Phiên bản đăng ký'], ['registeredAt', 'Đăng ký lúc', 'time'], ['revokedAt', 'Thu hồi lúc', 'time']],
  packages: [['id', 'Mã gói', 'id'], ['originalActorId', 'Người tạo gói', 'id'], ['sourceDeviceRegistrationId', 'Đăng ký thiết bị nguồn', 'id'], ['sourceBatchId', 'Lô nguồn', 'id']],
  grants: [['id', 'Mã cấp quyền', 'id'], ['packageId', 'Gói', 'id'], ['sourceActorId', 'Người nguồn', 'id'], ['sourceDeviceRegistrationId', 'Thiết bị nguồn', 'id'], ['recipientActorId', 'Người nhận', 'id'], ['recipientDeviceRegistrationId', 'Thiết bị nhận', 'id'], ['role', 'Vai trò người nhận'], ['issuedBy', 'Người cấp', 'id'], ['issuedAt', 'Cấp lúc', 'time'], ['expiresAt', 'Hết hạn lúc', 'time'], ['revokedAt', 'Thu hồi lúc', 'time']],
}
const countIn = (json: unknown, path: 'items' | 'recipients') => { try { const o = JSON.parse(String(json)) as Record<string, unknown>; const a = o[path] ?? o[path[0].toUpperCase() + path.slice(1)]; return Array.isArray(a) ? a.length : null } catch { return null } }
const effectTone = (e: GrantEffect) => (e === 'ACTIVE' ? 'ok' : e === 'MISSING' ? 'neutral' : e === 'EXPIRED' ? 'warn' : 'bad') as 'ok' | 'neutral' | 'warn' | 'bad'
const fmtField = (v: unknown, t?: 'time' | 'id', key?: string) =>
  v === undefined ? NO_DATA : v === null ? 'Chưa có' : t === 'time' ? (when(v) || NO_DATA) : key === 'role' ? roleLabel(v) : String(v)

interface Pending { reason: string; key: string; phase: 'sent' | 'received'; status?: number }
const journalKey = (actor: string, project: string, kind: string, id: string) => `rg.offline.revoke.${actor}.${project}.${kind}.${id}`

/**
 * PM-13 Điều phối ngoại tuyến (tài liệu BE 05_Web/03_PM-Screen-API-Matrix, API-114..130).
 * Web chỉ đọc + thu hồi (PM: đăng ký thiết bị của CHÍNH MÌNH; Giám sát: cấp quyền). Không có API xung đột ngoại tuyến; thao tác ký/mật mã thuộc app.
 */
export const OfflineCoordination: React.FC<{ initialSync?: boolean }> = ({ initialSync = false }) => {
  const user = useAuthStore((s) => s.user)
  const role = user?.role, actorId = user?.id || ''
  const epoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const isPM = role === RoleCode.PROJECT_MANAGER, isSup = role === RoleCode.SUPERVISOR
  const [selectedProjectId, setProjectId] = useState('')
  const [kind, setKind] = useState<OfflineKind>('devices')
  const [showSync, setShowSync] = useState(initialSync)
  const [showLegacy42A, setShowLegacy42A] = useState(false)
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

  // Ngữ cảnh của mọi lệnh bất đồng bộ: đổi phiên/tài khoản/dự án/tab → kết quả cũ bị bỏ.
  const ctx = `${epoch}|${actorId}|${projectId}|${showSync ? 'sync' : kind}`
  const ctxRef = useRef(ctx); ctxRef.current = ctx
  const openSeq = useRef(0)
  const detailAbort = useRef<AbortController | null>(null)

  const listQueryKey = ['offline-coordination', epoch, actorId, role, projectId, kind] as const
  const listQuery = useQuery({
    queryKey: listQueryKey,
    enabled: !!user?.id && !!projectId && !showSync,
    staleTime: 30_000,
    queryFn: ({ signal }) => offlineCoordinationService.list(projectId, kind, signal),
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
  const rows: OfflineRow[] | null = showSync
    ? null
    : listQuery.data ?? (listQuery.isError ? [] : null)
  const error =
    actionError ||
    (catalogQuery.isError ? `Không đọc được danh sách dự án: ${offlineError(catalogQuery.error)}` : '') ||
    (!showSync && listQuery.isError ? `Không đọc được ${KIND_LABEL[kind].toLowerCase()}: ${offlineError(listQuery.error)}` : '')

  const load = async () => {
    setError('')
    await queryClient.invalidateQueries({ queryKey: listQueryKey, exact: true })
    return listQuery.refetch()
  }

  useEffect(() => {
    setProjectId('')
  }, [epoch, actorId])

  useEffect(() => {
    setSelected(null); setPending(null); setReason(''); setRevokeAttempted(false); setListSearch(''); setMessage(''); setError('')
    return () => { detailAbort.current?.abort() }
  }, [ctx])

  const readDetail = async (id: string): Promise<OfflineDetail | null> => {
    const c = ctxRef.current, seq = ++openSeq.current
    detailAbort.current?.abort()
    const controller = new AbortController()
    detailAbort.current = controller
    const d = await offlineCoordinationService.detail(projectId, kind, id, controller.signal)
    return !controller.signal.aborted && openSeq.current === seq && ctxRef.current === c ? d : null
  }
  const open = async (id: string) => {
    const c = ctxRef.current, seq = openSeq.current + 1
    setSelected({ id, loading: true }); setReason(''); setRevokeAttempted(false); setMessage(''); setError('')
    setPending(kind === 'packages' || !actorId ? null : intentJournal.get<Pending>(journalKey(actorId, projectId, kind, id)))
    try { const detail = await readDetail(id); if (detail) setSelected({ id, loading: false, detail }) } catch (e) { if (openSeq.current === seq && ctxRef.current === c && !detailAbort.current?.signal.aborted) setSelected({ id, loading: false, error: `Không đọc được chi tiết: ${offlineError(e)}` }) }
  }

  const detail = selected?.detail?.data
  // PM chỉ thu hồi đăng ký của chính actor + đúng vai trò; Giám sát thu hồi cấp quyền. BE vẫn là nơi kiểm quyền cuối.
  const ownDevice = !!detail && kind === 'devices' && isPM && detail.actorId === actorId && detail.role === 'ProjectManager'
  const revoked = !!detail && (kind === 'devices' ? deviceState(detail) === 'REVOKED' : grantEffect(detail) === 'REVOKED')
  const canRevoke = !!detail && !revoked && ((kind === 'devices' && ownDevice) || (kind === 'grants' && isSup))

  const finishRevoked = async (id: string, text: string, c: string) => {
    const fresh = await offlineCoordinationService.detail(projectId, kind, id)
    if (ctxRef.current !== c) return
    const done = kind === 'devices' ? deviceState(fresh.data) === 'REVOKED' && fresh.data.actorId === actorId : grantEffect(fresh.data) === 'REVOKED'
    if (!done) throw new Error('Đọc lại chưa thấy tài nguyên này bị thu hồi.')
    intentJournal.clear(journalKey(actorId, projectId, kind, id)); setPending(null)
    setSelected({ id, loading: false, detail: fresh }); setMessage(text); void load()
  }
  const send = async (replay: boolean) => {
    if (!selected || !actorId || kind === 'packages' || !guard.acquire()) return
    const c = ctxRef.current, id = selected.id, k = kind
    const jk = journalKey(actorId, projectId, k, id)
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
      const out = await offlineCoordinationService.revoke(projectId, k, id, intent.reason, intent.key)
      intent = { ...intent, phase: 'received', status: out.status }; intentJournal.set(jk, intent)
      if (ctxRef.current !== c) return
      setPending(intent)
      if (out.data.id !== id) throw new Error('Phản hồi thu hồi không khớp tài nguyên đã chọn.')
      await finishRevoked(id, k === 'devices' ? 'Đã thu hồi thiết bị.' : 'Đã thu hồi quyền bàn giao.', c)
    } catch (e: any) {
      if (ctxRef.current !== c) return
      const code = e?.response?.data?.code
      if (intent.phase === 'received') { setPending(intent); setError(offlineError(e)) }
      else if (isUnknownOutcome(e)) { setPending(intent); setError('Chưa nhận được phản hồi. Vui lòng đối soát yêu cầu.') }
      else if (replay) { setPending(intent); setError(offlineError(e)) }
      else {
        intentJournal.clear(jk); setPending(null); setError(offlineError(e))
        if (code === 'offline_key_revoked' || code === 'handover_grant_revoked') { void load(); try { const d = await readDetail(id); if (d) setSelected({ id, loading: false, detail: d }) } catch { /* giữ lỗi hiện tại */ } }
      }
    } finally { setBusy(false); guard.release() }
  }
  const reconcile = async () => {
    if (!selected || !actorId || kind === 'packages' || !pending || !guard.acquire()) return
    const c = ctxRef.current, id = selected.id
    setBusy(true); setError(''); setMessage('')
    try { await finishRevoked(id, `Đã đối soát: ${KIND_LABEL[kind].toLowerCase()} ${short(id)} đã bị thu hồi (đọc lại từ máy chủ).`, c) }
    catch (e: any) { if (ctxRef.current === c) setError(offlineError(e)) }
    finally { setBusy(false); guard.release() }
  }

  const scalars = detail ? FIELDS[kind].map(([k, label, t]) => ({ k: label, v: fmtField(detail[k], t, k), mono: t !== 'time' && k !== 'role' })) : []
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
      [r.id, r.deviceId, r.packageId, r.sourceBatchId, r.sourceDeviceRegistrationId, r.role, roleLabel(r.role)]
        .some((v) => typeof v === 'string' && v.toLowerCase().includes(q)),
    )
  }, [rows, listSearch])
  const extra: Array<{ k: string; v: React.ReactNode; mono?: boolean }> = []
  if (detail && kind === 'grants') {
    const e = grantEffect(detail), n = countIn(detail.scopeJson, 'items')
    extra.push({ k: 'Hiệu lực hiển thị', v: <Pill tone={effectTone(e)}>{GRANT_EFFECT_LABEL[e]}</Pill> }, { k: 'Số mục trong phạm vi', v: n === null ? NO_DATA : n })
  }
  if (detail && kind === 'devices') extra.push({ k: 'Trạng thái đăng ký', v: ({ REVOKED: 'Đã thu hồi', NOT_REVOKED: 'Chưa thu hồi', MISSING: 'Thiếu thông tin' } as const)[deviceState(detail)] })
  if (detail && kind === 'packages') { const n = countIn(detail.signedManifestJson, 'items'), r = countIn(detail.cipherPackageJson, 'recipients'); extra.push({ k: 'Số mục trong manifest đã ký', v: n === null ? NO_DATA : n }, { k: 'Số người nhận được mã hóa', v: r === null ? NO_DATA : r }) }

  return (
    <div className="space-y-4" data-testid="offline-coordination">
      <PageHeader
        title="Điều phối ngoại tuyến"
        subtitle="Đọc nguồn ngoại tuyến theo dự án và quyền hiện tại"
        actions={
          !showSync ? (
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => { void load() }}>
              Tải lại
            </ArcButton>
          ) : undefined
        }
      />

      <div
        data-testid="offline-controls-bar"
        className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
        </div>

        <div
          role="tablist"
          aria-label="Phân mục điều phối ngoại tuyến"
          data-testid="offline-tabs-bar"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {PRIMARY_TABS.map(({ key: k, label }) => {
              const active = k === (showSync ? 'sync' : kind)
              return (
                <ArcButton
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => {
                    setShowSync(k === 'sync')
                    if (k !== 'sync') setKind(k)
                  }}
                >
                  {label}
                </ArcButton>
              )
            })}
            {showLegacy42A && LEGACY_42A_TABS.map(({ key: k, label }) => {
              const active = !showSync && kind === k
              return (
                <ArcButton
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => {
                    setShowSync(false)
                    setKind(k)
                  }}
                >
                  {label}
                </ArcButton>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !showLegacy42A
              setShowLegacy42A(next)
              if (!next && (kind === 'packages' || kind === 'grants')) {
                setKind('devices')
              }
            }}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--foreground)] underline cursor-pointer"
          >
            {showLegacy42A ? 'Ẩn dữ liệu bàn giao 42A (lịch sử)' : 'Xem dữ liệu bàn giao 42A (lịch sử)'}
          </button>
        </div>
      </div>

      <div className="rg-holo-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="space-y-1 min-w-0">
          <p className="font-semibold text-[var(--foreground)]">
            Hồ sơ thi công &amp; Nghiệm thu ngoại tuyến (Normal Offline · Fast Track FULL_SIGNED / MIXED)
          </p>
          <p className="text-[var(--text-secondary)]">
            Mobile đã ngừng giao diện bàn giao ngoại tuyến 42A từ 28/11/2026. Để thẩm định và nghiệm thu bản nộp ngoại tuyến của tổ đội (START/FINISH đã ký, đối soát thời gian), mở trực tiếp màn Nghiệm thu hoặc Gói sửa chữa.
          </p>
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

      {selected && !showSync ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Điều phối ngoại tuyến', onClick: () => setSelected(null) },
            { label: `${KIND_LABEL[kind]} ${short(selected.id)}` }
          ]}
          title={`Chi tiết ${KIND_LABEL[kind].toLowerCase()} ${short(selected.id)}`}
          subtitle="Chỉ hiển thị các trường nghiệp vụ; payload mật mã, manifest, chữ ký và khóa không hiển thị."
          backLabel="Quay lại danh sách ngoại tuyến"
          onBack={() => setSelected(null)}
          actions={
            detail ? (
              <CopyButton value={selected.id} label="Sao chép" />
            ) : undefined
          }
        >
          <PanelShell
            icon="info"
            title={`Hồ sơ ${KIND_LABEL[kind].toLowerCase()} ${short(selected.id)}`}
            subtitle="Trạng thái hiển thị không thay quyết định của máy chủ."
          >
            {selected.loading && <SkeletonLayout variant="detail" />}
            {selected.error && (
              <ErrorState
                title="Không tải được chi tiết hồ sơ ngoại tuyến"
                message={selected.error}
                onRetry={() => { void open(selected.id) }}
              />
            )}
            {detail && (
              <div className="space-y-4">
                {!!extra.length && <KV items={extra} />}
                <details className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--accent-ink)]">
                    Thông tin đối chiếu
                  </summary>
                  <div className="mt-2">
                    <KV items={scalars} />
                  </div>
                </details>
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
                      {kind === 'devices' ? 'Thu hồi thiết bị' : 'Thu hồi cấp quyền'}
                    </ArcButton>
                  </div>
                )}
                {!canRevoke && !revoked && kind !== 'packages' && (
                  <p className="rg-hint" data-testid="revoke-hint">
                    {kind === 'devices'
                      ? isPM
                        ? 'Chỉ chủ đăng ký thiết bị (chính tài khoản PM đã đăng ký) mới thu hồi được; bạn xem được danh sách nhưng không có quyền thu hồi thiết bị này.'
                        : 'Thu hồi đăng ký thiết bị do chính chủ (PM/Crew) thực hiện.'
                      : 'Thu hồi cấp quyền do Giám sát thực hiện.'}
                  </p>
                )}
              </div>
            )}
          </PanelShell>
        </PageSubView>
      ) : (
        <PanelShell icon="sync_alt" title={showSync ? 'Trạng thái đồng bộ ngoại tuyến' : `Danh sách ${KIND_LABEL[kind].toLowerCase()}`}>
          <Feedback error={error} message={message} />
          {projects === null && <SkeletonLayout variant="table" />}
          {projects && projects.length === 0 && !error && <Empty icon="folder_off">Chưa có dự án trong phạm vi của bạn.</Empty>}
          {showSync && projectId && <OfflineSyncResults key={ctx} projectId={projectId} isPM={isPM} />}
          {!showSync && rows === null && projectId && <SkeletonLayout variant="table" />}
          {!showSync && rows && rows.length === 0 && !error && (
            <Empty icon="sync_disabled">
              {kind === 'grants' ? 'Chưa có quyền bàn giao ở dự án này.' : `Chưa có ${KIND_LABEL[kind].toLowerCase()} ở dự án này.`}
            </Empty>
          )}
          {!showSync && rows && rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  data-testid="offline-list-search"
                  aria-label="Tìm theo mã hồ sơ ngoại tuyến"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Tìm theo mã rút gọn, UUID đầy đủ, mã thiết bị hoặc gói..."
                  className="rg-field h-9 w-full sm:max-w-sm text-xs"
                />
                <span className="text-xs text-[var(--text-muted)]">
                  Hiển thị {filteredRows?.length ?? 0} / {rows.length} bản ghi
                </span>
              </div>
              {filteredRows && filteredRows.length === 0 ? (
                <Empty icon="search_off">Không tìm thấy bản ghi khớp từ khóa.</Empty>
              ) : (
                <ul className="space-y-2.5">
                  {(filteredRows ?? rows).map((r, idx) => {
                    const eff = grantEffect(r)
                    const dev = deviceState(r)
                    return (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3.5"
                      >
                        <span className="font-mono text-xs opacity-60 w-7">{idx + 1}.</span>
                        <span className="font-mono text-xs font-semibold text-[var(--accent-ink)]" title={r.id}>{short(r.id)}</span>
                        {kind === 'devices' && (
                          <span className="text-xs text-[var(--text-secondary)]">
                            <strong className="text-[var(--foreground)]">{actorDisplay(r.actorId)}</strong> · {roleLabel(r.role)} · Thiết bị {short(r.deviceId)} · đăng ký {when(r.registeredAt) || '—'}
                            {r.actorId === actorId ? ' · của bạn' : ''}
                          </span>
                        )}
                        {kind === 'packages' && (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Nguồn: thiết bị {short(r.sourceDeviceRegistrationId)} · lô {short(r.sourceBatchId)}
                          </span>
                        )}
                        {kind === 'grants' && (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Gói {short(r.packageId)} · cấp {when(r.issuedAt) || '—'} · hết hạn {when(r.expiresAt) || '—'}
                          </span>
                        )}
                        {kind === 'grants' && (
                          <Pill tone={effectTone(eff)}>
                            {eff === 'REVOKED' ? `Đã thu hồi ${when(r.revokedAt)}` : GRANT_EFFECT_LABEL[eff]}
                          </Pill>
                        )}
                        {kind === 'devices' && (
                          <Pill tone={dev === 'REVOKED' ? 'bad' : dev === 'NOT_REVOKED' ? 'ok' : 'neutral'}>
                            {dev === 'REVOKED' ? `Đã thu hồi ${when(r.revokedAt)}` : dev === 'NOT_REVOKED' ? 'Chưa thu hồi' : 'Thiếu thông tin'}
                          </Pill>
                        )}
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
      {isSup && projectId && !showSync && kind === 'packages' && (
        <OfflinePackagePrepare key={ctx} projectId={projectId} onPrepared={() => { if (ctxRef.current === ctx) void load() }} />
      )}
      {isSup && projectId && !showSync && kind === 'grants' && (
        <OfflineSupervisorActions key={ctx} projectId={projectId} onChanged={() => { if (ctxRef.current === ctx) void load() }} />
      )}
    </div>
  )
}
export default OfflineCoordination
