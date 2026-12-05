import React, { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { GRANT_EFFECT_LABEL, deviceState, grantEffect, intentJournal, isUnknownOutcome, offlineCoordinationService, offlineError, type GrantEffect, type OfflineDetail, type OfflineKind } from '../../api/services/offlineCoordinationService'
import { useAuthStore } from '../../store/authStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { RoleCode } from '../../types/enums'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { OfflineSupervisorActions } from './OfflineSupervisorActions'
import { OfflinePackagePrepare } from './OfflinePackagePrepare'
import { OfflineSyncResults } from './OfflineSyncResults'

const KIND_LABEL: Record<OfflineKind, string> = { devices: 'Thiết bị', packages: 'Gói ngoại tuyến', grants: 'Cấp quyền bàn giao' }
const TABS = { ...KIND_LABEL, sync: 'Trạng thái đồng bộ' }
const when = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleString('vi-VN') : '')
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
const fmtField = (v: unknown, t?: 'time' | 'id') => (v === undefined ? NO_DATA : v === null ? 'Chưa có' : t === 'time' ? (when(v) || NO_DATA) : String(v))

interface Pending { reason: string; key: string; phase: 'sent' | 'received' }
const journalKey = (actor: string, project: string, kind: string, id: string) => `rg.offline.revoke.${actor}.${project}.${kind}.${id}`

const offlineListQuery = (epoch: number, actorId: string, projectId: string, kind: OfflineKind) => ({
  queryKey: ['offline-resources', epoch, actorId, projectId, kind] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => offlineCoordinationService.list(projectId, kind, signal),
})

export async function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  const catalog = projectCatalogQuery(authEpoch, user?.id, user?.role)
  const projects = catalog.select!(await warmOfficeQuery(catalog, signal))
  if (user && projects[0]) await warmOfficeQuery(offlineListQuery(authEpoch, user.id, projects[0].id, 'devices'), signal)
}

export const OfflineCoordination: React.FC<{ initialSync?: boolean }> = ({ initialSync = false }) => {
  const user = useAuthStore((s) => s.user)
  const role = user?.role, actorId = user?.id || ''
  const epoch = useAuthStore((s) => s.authEpoch)
  const isPM = role === RoleCode.PROJECT_MANAGER, isSup = role === RoleCode.SUPERVISOR
  const catalog = useQuery(projectCatalogQuery(epoch, actorId, role))
  const projects = catalog.data ?? (catalog.isError ? [] : null)
  const [projectSelection, setProjectId] = useState('')
  const projectId = projects?.find(project => project.id === projectSelection)?.id ?? projects?.[0]?.id ?? ''
  const [kind, setKind] = useState<OfflineKind>('devices')
  const [showSync, setShowSync] = useState(initialSync)
  const list = useQuery({ ...offlineListQuery(epoch, actorId, projectId, kind), enabled: !!projectId && !showSync })
  const rows = list.data ?? (list.isError ? [] : null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState<{ id: string; detail?: OfflineDetail; loading: boolean; error?: string } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  // Ngữ cảnh của mọi lệnh bất đồng bộ: đổi phiên/tài khoản/dự án/tab → kết quả cũ bị bỏ.
  const ctx = `${epoch}|${actorId}|${projectId}|${showSync ? 'sync' : kind}`
  const ctxRef = useRef(ctx); ctxRef.current = ctx
  const openSeq = useRef(0)
  const detailAbort = useRef<AbortController | null>(null)

  useEffect(() => {
    setProjectId('')
  }, [epoch, actorId])

  const load = list.refetch
  const readError = catalog.isError ? `Không đọc được danh sách dự án: ${offlineError(catalog.error)}`
    : list.isError ? `Không đọc được ${KIND_LABEL[kind].toLowerCase()}: ${offlineError(list.error)}` : ''
  useEffect(() => {
    setSelected(null); setPending(null); setReason(''); setMessage(''); setError('')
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
    setSelected({ id, loading: true }); setReason(''); setMessage(''); setError('')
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
    if (!intent) { if (!reason.trim()) { guard.release(); return } intent = { reason: reason.trim(), key: crypto.randomUUID(), phase: 'sent' }; intentJournal.set(jk, intent) } else if (!replay) { guard.release(); return }
    setBusy(true); setError(''); setMessage('')
    try {
      const out = await offlineCoordinationService.revoke(projectId, k, id, intent.reason, intent.key)
      intent = { ...intent, phase: 'received' }; intentJournal.set(jk, intent)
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
    catch (e) { if (ctxRef.current === c) setError(offlineError(e)) }
    finally { setBusy(false); guard.release() }
  }

  const scalars = detail ? FIELDS[kind].map(([k, label, t]) => ({ k: label, v: fmtField(detail[k], t), mono: t !== 'time' })) : []
  const extra: Array<{ k: string; v: React.ReactNode; mono?: boolean }> = []
  if (detail && kind === 'grants') {
    const e = grantEffect(detail), n = countIn(detail.scopeJson, 'items')
    extra.push({ k: 'Hiệu lực hiển thị', v: <Pill tone={effectTone(e)}>{GRANT_EFFECT_LABEL[e]}</Pill> }, { k: 'Số mục trong phạm vi', v: n === null ? NO_DATA : n })
  }
  if (detail && kind === 'devices') extra.push({ k: 'Trạng thái đăng ký', v: ({ REVOKED: 'Đã thu hồi', NOT_REVOKED: 'Chưa thu hồi', MISSING: 'Thiếu thông tin' } as const)[deviceState(detail)] })
  if (detail && kind === 'packages') { const n = countIn(detail.signedManifestJson, 'items'), r = countIn(detail.cipherPackageJson, 'recipients'); extra.push({ k: 'Số mục trong manifest đã ký', v: n === null ? NO_DATA : n }, { k: 'Số người nhận được mã hóa', v: r === null ? NO_DATA : r }) }

  return (
    <div className="space-y-4" data-testid="offline-coordination">
      <div className={`grid min-w-0 items-start gap-4 ${selected && !showSync ? 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
      <div className="min-w-0">
      <PanelShell icon="sync_alt" title="Điều phối ngoại tuyến">
        <div className="flex flex-wrap items-end gap-2">
          <select aria-label="Dự án" className="rg-field !w-auto max-w-full" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={!projects?.length}>
            {(projects || []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
          {(Object.keys(TABS) as (OfflineKind | 'sync')[]).map(k => <PanelButton key={k} variant={k === (showSync ? 'sync' : kind) ? 'primary' : 'secondary'} onClick={() => {
            setShowSync(k === 'sync')
            if (k !== 'sync') setKind(k)
          }}>{TABS[k]}</PanelButton>)}
          {!showSync && <PanelButton onClick={() => {
            if (catalog.isError) void catalog.refetch()
            if (projectId) void load()
          }}>Tải lại</PanelButton>}
        </div>
        <Feedback error={error || readError} message={message} />
        {projects === null && <Loading>Đang đọc dự án…</Loading>}
        {catalog.isSuccess && projects?.length === 0 && !error && <Empty icon="folder_off">Chưa có dự án trong phạm vi của bạn.</Empty>}
        {showSync && projectId && <OfflineSyncResults key={ctx} projectId={projectId} isPM={isPM} />}
        {!showSync && rows === null && projectId && <Loading>Đang đọc {KIND_LABEL[kind].toLowerCase()}…</Loading>}
        {!showSync && rows && rows.length === 0 && !error && <Empty icon="sync_disabled">{kind === 'grants' ? 'Chưa có quyền bàn giao ở dự án này.' : `Chưa có ${KIND_LABEL[kind].toLowerCase()} ở dự án này.`}</Empty>}
        {!showSync && rows && rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((r) => {
              const eff = grantEffect(r), dev = deviceState(r)
              return (
                <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-3 ${selected?.id === r.id ? 'border-[#E9A77E] bg-[#FFF3E9]' : 'border-brand-border bg-white'}`}>
                  <span className="font-mono text-xs font-semibold">{short(r.id)}</span>
                  {kind === 'devices' && <span className="text-xs text-slate-600">Thiết bị {short(r.deviceId)}{r.actorId === actorId ? ' · của bạn' : ''}</span>}
                  {kind === 'grants' && <span className="text-xs text-slate-600">Gói {short(r.packageId)} · cấp {when(r.issuedAt) || '—'} · hết hạn {when(r.expiresAt) || '—'}</span>}
                  {kind === 'grants' && <Pill tone={effectTone(eff)}>{eff === 'REVOKED' ? `Đã thu hồi ${when(r.revokedAt)}` : GRANT_EFFECT_LABEL[eff]}</Pill>}
                  {kind === 'devices' && <Pill tone={dev === 'REVOKED' ? 'bad' : dev === 'NOT_REVOKED' ? 'ok' : 'neutral'}>{dev === 'REVOKED' ? `Đã thu hồi ${when(r.revokedAt)}` : dev === 'NOT_REVOKED' ? 'Chưa thu hồi' : 'Thiếu thông tin'}</Pill>}
                  <PanelButton className="ml-auto" disabled={busy} onClick={() => { void open(r.id) }}>Chi tiết</PanelButton>
                </li>
              )
            })}
          </ul>
        )}
      </PanelShell>
      </div>
      {selected && !showSync && (
        <aside aria-label="Chi tiết ngoại tuyến" className="min-w-0">
        <PanelShell icon="info" title={`Chi tiết ${KIND_LABEL[kind].toLowerCase()} ${short(selected.id)}`}>
          {selected.loading && <Loading>Đang đọc chi tiết…</Loading>}
          {selected.error && <div className="rg-alert rg-alert-error"><p role="alert" className="min-w-0 break-words">{selected.error}</p><PanelButton onClick={() => { void open(selected.id) }}>Thử lại</PanelButton></div>}
          {detail && (
            <div className="space-y-3">
              {!!extra.length && <KV items={extra} />}
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-brand-navy">Thông tin đối chiếu</summary>
                <KV items={scalars} />
              </details>
              {pending && (
                <div className="rg-alert rg-alert-warn" data-testid="revoke-pending">
                  <p className="min-w-0 break-words">Lệnh thu hồi đang chờ đối soát. Lý do đã gửi “{pending.reason}”.</p>
                  <PanelButton loading={busy} disabled={busy} onClick={() => { void reconcile() }}>Đối soát (đọc lại)</PanelButton>
                  {pending.phase === 'sent' && <PanelButton variant="danger" disabled={busy} onClick={() => { void send(true) }}>Gửi lại đúng yêu cầu</PanelButton>}
                </div>
              )}
              {canRevoke && !pending && (
                <div className="rg-subcard space-y-2">
                  <input aria-label="Lý do thu hồi" className="rg-field" placeholder="Lý do thu hồi" maxLength={1000} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
                  <PanelButton variant="danger" loading={busy} disabled={busy || !reason.trim()} onClick={() => { void send(false) }}>{kind === 'devices' ? 'Thu hồi thiết bị' : 'Thu hồi cấp quyền'}</PanelButton>
                </div>
              )}
              {!canRevoke && !revoked && kind !== 'packages' && <p className="rg-hint" data-testid="revoke-hint">{kind === 'devices' ? (isPM ? 'Chỉ chủ đăng ký thiết bị (chính tài khoản PM đã đăng ký) mới thu hồi được; bạn xem được danh sách nhưng không có quyền thu hồi thiết bị này.' : 'Thu hồi đăng ký thiết bị do chính chủ (PM/Crew) thực hiện.') : 'Thu hồi cấp quyền do Giám sát thực hiện.'}</p>}
            </div>
          )}
        </PanelShell>
        </aside>
      )}
      </div>
      {isSup && projectId && !showSync && kind === 'packages' && <OfflinePackagePrepare key={ctx} projectId={projectId} onPrepared={() => { if (ctxRef.current === ctx) void load() }} />}
      {isSup && projectId && !showSync && kind === 'grants' && <OfflineSupervisorActions key={ctx} projectId={projectId} onChanged={() => { if (ctxRef.current === ctx) void load() }} />}
    </div>
  )
}
export default OfflineCoordination
