import { ChevronDown } from 'lucide-react'
import './officeSupport.css'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type QueryFunctionContext, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { RgSearchField } from '../../components/ui/FormControls'
import { OfflineRetentionEvaluations } from './OfflineRetentionEvaluations'
import { type HubProject } from '../../api/services/projectService'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { GRANT_EFFECT_LABEL, deviceState, grantEffect, intentJournal, isUnknownOutcome, offlineCoordinationService, offlineError, type GrantEffect, type OfflineDetail, type OfflineKind, type OfflineRow } from '../../api/services/offlineCoordinationService'
import { useAuthStore } from '../../store/authStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { RoleCode } from '../../types/enums'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, Pill } from '../../components/ui/PanelKit'
import { PageHeader } from '../../components/ui/PageHeader'
import { PageSubView } from '../../components/ui/PageSubView'
import { ConflictRecoveryBanner, ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { OfflineSupervisorActions } from './OfflineSupervisorActions'
import { OfflinePackagePrepare } from './OfflinePackagePrepare'
import { OfflineSyncResults } from './OfflineSyncResults'

const KIND_LABEL: Record<OfflineKind, string> = { devices: 'Thiết bị', packages: 'Gói ngoại tuyến', grants: 'Cấp quyền bàn giao' }
const TABS = { packages: KIND_LABEL.packages, devices: KIND_LABEL.devices, grants: KIND_LABEL.grants, sync: 'Trạng thái đồng bộ', retention: 'Đánh giá lưu trữ' }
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
const fmtField = (v: unknown, t?: 'time' | 'id') => (v === undefined ? NO_DATA : v === null ? 'Chưa có' : t === 'time' ? (when(v) || NO_DATA) : String(v))

interface Pending { reason: string; key: string; phase: 'sent' | 'received'; status?: number }
interface OfflineVisit { ctx: string; id: string; scrollY: number }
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
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const selectedProjectId = params.get('projectId')?.toLowerCase()
  const tab = params.get('tab')
  const kind: OfflineKind = tab === 'devices' || tab === 'grants' ? tab : 'packages'
  const showSync = tab === 'sync' || tab === 'conflicts' || tab === 'conflict-center' || (tab === null && initialSync)
  const showRetention = tab === 'retention'
  const activeTab = showSync ? 'sync' : showRetention ? 'retention' : kind
  const [packageSearch, setPackageSearch] = useState('')
  const [packageSort, setPackageSort] = useState<'' | 'newest' | 'oldest'>('')
  const [packageRevision, setPackageRevision] = useState(0)
  const [actionError, setError] = useState('')
  const [message, setMessage] = useState('')
  const [detailState, setSelected] = useState<{ id: string; detail?: OfflineDetail; loading: boolean; error?: string } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  const catalogQuery = useQuery({
    ...projectCatalogQuery(epoch, user?.id, role),
    enabled: !!user?.id,
  })
  const projects: HubProject[] | null = catalogQuery.isError ? [] : catalogQuery.data ?? null
  const projectId = useMemo(() => {
    if (!projects?.length) return ''
    if (selectedProjectId && selectedProjectId !== 'all') {
      return projects.find((p) => p.id.toLowerCase() === selectedProjectId)?.id ?? ''
    }
    return projects[0].id
  }, [projects, selectedProjectId])

  // Ngữ cảnh của mọi lệnh bất đồng bộ: đổi phiên/tài khoản/dự án/tab → kết quả cũ bị bỏ.
  const ctx = `${epoch}|${actorId}|${role}|${projectId}|${activeTab}`
  const visit = location.state?.offlineVisit as OfflineVisit | undefined
  const activeVisit = visit?.ctx === ctx ? visit : undefined
  const selected = activeVisit
    ? (detailState?.id === activeVisit.id ? detailState : { id: activeVisit.id, loading: true })
    : null
  const ctxRef = useRef(ctx); ctxRef.current = ctx
  const openSeq = useRef(0)
  const returnToRow = useRef<{ id: string; scrollY: number } | null>(null)
  const detailPanel = useRef<HTMLDivElement>(null)
  const detailAbort = useRef<AbortController | null>(null)

  const listQueryKey = ['offline-coordination', epoch, actorId, role, projectId, kind] as const
  const listQuery = useQuery({
    queryKey: listQueryKey,
    enabled: (isPM || isSup) && !!projectId && !showSync && !showRetention && kind !== 'packages',
    staleTime: 30_000,
    queryFn: ({ signal }) => offlineCoordinationService.list(projectId, kind, signal),
  })
  const session = selectPm12Session(useAuthStore.getState())
  const packageOptions = pm12InfiniteQueryOptions(
    (isPM || isSup) && !showSync && !showRetention && kind === 'packages' ? session : null,
    'ReadProjectsOfflinePackages', { projectId, search: packageSearch, sort: packageSort || undefined },
  )
  const packages = useInfiniteQuery({
    queryKey: [...packageOptions.queryKey, packageRevision] as const,
    enabled: packageOptions.enabled === true,
    retry: packageOptions.retry,
    initialPageParam: packageOptions.initialPageParam,
    getNextPageParam: packageOptions.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      packageOptions.queryFn!({ ...context, queryKey: packageOptions.queryKey }),
    gcTime: 0,
    select: data => {
      const rows = new Map<string, OfflineRow>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách gói ngoại tuyến sai cấu trúc.')
        for (const row of page.items) {
          if (!row.id || row.projectId !== projectId) throw new Error('Gói ngoại tuyến sai ID hoặc dự án.')
          if (!rows.has(row.id)) rows.set(row.id, { ...row, id: row.id })
        }
      }
      const next = data.pages.at(-1)?.nextCursor
      return { rows: [...rows.values()], repeatedCursor: !!next && data.pageParams.includes(next) }
    },
  })
  const source = kind === 'packages' ? packages : listQuery
  const rows = source.isError ? [] : kind === 'packages' ? packages.data?.rows ?? null : listQuery.data ?? null
  const scopeError = !!selectedProjectId && selectedProjectId !== 'all' && projects !== null && !catalogQuery.isError && !projectId
  const error =
    actionError ||
    (scopeError ? 'Dự án không còn trong phạm vi tài khoản.' : '') ||
    (catalogQuery.isError ? `Không đọc được danh sách dự án: ${offlineError(catalogQuery.error)}` : '') ||
    (!showSync && !showRetention && source.isError ? `Không đọc được ${KIND_LABEL[kind].toLowerCase()}: ${offlineError(source.error)}` : '')

  const load = async () => {
    setError('')
    if (kind === 'packages') { setPackageRevision(n => n + 1); return }
    await queryClient.invalidateQueries({ queryKey: listQueryKey, exact: true })
    return listQuery.refetch()
  }

  useEffect(() => {
    returnToRow.current = null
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
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    if (!activeVisit) return
    void openRef.current(activeVisit.id)
    return () => {
      detailAbort.current?.abort()
      openSeq.current += 1
      setSelected(null)
      setPending(null)
      setReason('')
      setMessage('')
      setError('')
    }
  }, [activeVisit])

  useEffect(() => {
    if (activeVisit) {
      returnToRow.current = activeVisit
      detailPanel.current?.focus({ preventScroll: true })
      return
    }
    if (!returnToRow.current) return
    const { id, scrollY } = returnToRow.current
    returnToRow.current = null
    const summary = document.getElementById('offline-summary-' + id)
    if (summary?.parentElement instanceof HTMLDetailsElement) summary.parentElement.open = true
    const trigger = document.getElementById('offline-open-' + id) ?? summary
    trigger?.focus({ preventScroll: true })
    window.scrollTo(0, scrollY)
  }, [activeVisit])

  const closeDetail = useCallback(() => navigate(-1), [navigate])

  const detail = selected?.detail?.data
  // PM chỉ thu hồi đăng ký của chính actor + đúng vai trò; Giám sát thu hồi cấp quyền. BE vẫn là nơi kiểm quyền cuối.
  const ownDevice = !!detail && kind === 'devices' && isPM && detail.actorId === actorId && detail.role === 'ProjectManager'
  const revoked = !!detail && (kind === 'devices' ? deviceState(detail) === 'REVOKED' : grantEffect(detail) === 'REVOKED')
  const canRevoke = !!detail && !revoked && ((kind === 'devices' && ownDevice) || (kind === 'grants' && isSup))

  const finishRevoked = async (id: string, text: string, c: string, seq: number) => {
    const fresh = await offlineCoordinationService.detail(projectId, kind, id)
    if (ctxRef.current !== c) return
    const done = kind === 'devices' ? deviceState(fresh.data) === 'REVOKED' && fresh.data.actorId === actorId : grantEffect(fresh.data) === 'REVOKED'
    if (!done) throw new Error('Đọc lại chưa thấy tài nguyên này bị thu hồi.')
    intentJournal.clear(journalKey(actorId, projectId, kind, id)); void load()
    if (openSeq.current !== seq) return
    setPending(null); setSelected({ id, loading: false, detail: fresh }); setMessage(text)
  }
  const send = async (replay: boolean) => {
    if (!selected || !actorId || kind === 'packages' || !guard.acquire()) return
    const c = ctxRef.current, id = selected.id, k = kind, seq = openSeq.current
    const jk = journalKey(actorId, projectId, k, id)
    let intent = intentJournal.get<Pending>(jk)
    if (!intent) { if (!reason.trim()) { guard.release(); return } intent = { reason: reason.trim(), key: crypto.randomUUID(), phase: 'sent' }; intentJournal.set(jk, intent) } else if (!replay) { guard.release(); return }
    setBusy(true); setError(''); setMessage('')
    try {
      const out = await offlineCoordinationService.revoke(projectId, k, id, intent.reason, intent.key)
      intent = { ...intent, phase: 'received', status: out.status }; intentJournal.set(jk, intent)
      if (ctxRef.current !== c) return
      if (openSeq.current === seq) setPending(intent)
      if (out.data.id !== id) throw new Error('Phản hồi thu hồi không khớp tài nguyên đã chọn.')
      await finishRevoked(id, k === 'devices' ? 'Đã thu hồi thiết bị.' : 'Đã thu hồi quyền bàn giao.', c, seq)
    } catch (e: any) {
      if (ctxRef.current !== c || openSeq.current !== seq) return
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
    const c = ctxRef.current, id = selected.id, seq = openSeq.current
    setBusy(true); setError(''); setMessage('')
    try { await finishRevoked(id, `Đã đối soát: ${KIND_LABEL[kind].toLowerCase()} ${short(id)} đã bị thu hồi (đọc lại từ máy chủ).`, c, seq) }
    catch (e: any) { if (ctxRef.current === c && openSeq.current === seq) setError(offlineError(e)) }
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
    <div className="office-support" data-testid="offline-coordination">
      {!selected && <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: isSup ? '/sup/dashboard' : '/pm/dashboard' },
          { label: 'Điều phối ngoại tuyến' }
        ]}
        title="Điều phối ngoại tuyến"
        subtitle={projects?.find(project => project.id === projectId)?.name}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Dự án"
              className="rg-input max-w-full sm:!w-auto"
              value={projectId}
              onChange={(event) => {
                const next = new URLSearchParams(params)
                next.set('projectId', event.target.value)
                next.set('tab', activeTab)
                setPackageSearch('')
                setPackageRevision(n => n + 1)
                setParams(next)
              }}
              disabled={!projects?.length}
            >
              {!projectId && <option value="">{selectedProjectId && selectedProjectId !== 'all' ? 'Dự án ngoài phạm vi' : 'Chọn dự án'}</option>}
              {(projects || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            <nav className="inline-flex items-center gap-1.5 flex-wrap" aria-label="Dữ liệu ngoại tuyến">
              {(Object.keys(TABS) as (OfflineKind | 'sync' | 'retention')[]).map((k) => (
                <ArcButton
                  key={k}
                  type="button"
                  size="sm"
                  variant={k === activeTab ? 'primary' : 'secondary'}
                  aria-pressed={k === activeTab}
                  onClick={() => {
                    const next = new URLSearchParams(params)
                    next.set('tab', k)
                    if (k !== activeTab) setParams(next)
                  }}
                >
                  {TABS[k]}
                </ArcButton>
              ))}
            </nav>
            {!showSync && !showRetention && (
              <ArcButton type="button" variant="secondary" size="sm" disabled={!projectId || source.isFetching} onClick={() => { void load() }}>
                Tải lại
              </ArcButton>
            )}
          </div>
        }
      />}

      {showRetention ? (projectId && (isPM || isSup) ?
        <OfflineRetentionEvaluations key={ctx} projectId={projectId} session={session} /> :
        <PanelShell icon="folder" title="Đánh giá lưu trữ"><Feedback error={error} />{projects === null ? <Loading /> : !error && <Empty>Chưa có dự án trong phạm vi tài khoản.</Empty>}</PanelShell>
      ) : selected && !showSync ? (
        <PageSubView
          breadcrumbs={[
            { label: 'Điều phối ngoại tuyến', onClick: closeDetail },
            { label: `${KIND_LABEL[kind]} ${short(selected.id)}` }
          ]}
          title={`Chi tiết ${KIND_LABEL[kind].toLowerCase()} ${short(selected.id)}`}
          subtitle="Chỉ hiển thị các trường nghiệp vụ; payload mật mã, manifest, chữ ký và khóa không hiển thị."
          backLabel="Quay lại danh sách ngoại tuyến"
          onBack={closeDetail}
          actions={
            detail ? (
              <CopyButton value={selected.id} label="Sao chép" />
            ) : undefined
          }
        >
          <div ref={detailPanel} tabIndex={-1}>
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
                  <div className="rg-subcard space-y-3">
                    <input
                      aria-label="Lý do thu hồi"
                      className="rg-input w-full"
                      placeholder="Lý do thu hồi"
                      maxLength={1000}
                      value={reason}
                      disabled={busy}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <ArcButton
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={busy}
                      disabled={busy || !reason.trim()}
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
          </div>
        </PageSubView>
      ) : (
        <PanelShell icon="sync_alt" title={showSync ? 'Trạng thái đồng bộ ngoại tuyến' : `Danh sách ${KIND_LABEL[kind].toLowerCase()}`}>
          <Feedback error={error} message={message} />
          {projects === null && <SkeletonLayout variant="table" />}
          {projects && projects.length === 0 && !error && <Empty icon="folder_off">Chưa có dự án trong phạm vi của bạn.</Empty>}
          {showSync && projectId && <>
            <p className="text-sm text-[var(--text-secondary)]">
              {isPM
                ? 'Tra cứu một lô hoặc lệnh theo mã để xem kết quả và lý do xung đột.'
                : 'Tra cứu tệp ngoại tuyến theo mã trong dự án đã chọn.'}
            </p>
            <OfflineSyncResults key={ctx} projectId={projectId} isPM={isPM} />
          </>}
          {!showSync && kind === 'packages' && projectId && <div className="office-support-tools">
            <RgSearchField label="Tìm gói ngoại tuyến" placeholder="ID gói, lô hoặc người tạo"
              value={packageSearch} maxLength={255}
              onValueChange={value => { setPackageSearch(value); setPackageRevision(n => n + 1) }} />
            <select className="rg-input max-w-full sm:!w-auto" value={packageSort}
              aria-label="Sắp xếp gói ngoại tuyến"
              onChange={event => setPackageSort(event.target.value as typeof packageSort)}>
              <option value="">Thứ tự mặc định</option>
              <option value="newest">Đăng ký mới nhất</option>
              <option value="oldest">Đăng ký cũ nhất</option>
            </select>
          </div>}
          {!showSync && rows === null && projectId && <SkeletonLayout variant="table" />}
          {!showSync && rows && rows.length === 0 && !error && (
            <Empty icon="sync_disabled">
              {kind === 'packages' && packageSearch.trim() ? 'Không có gói ngoại tuyến phù hợp.' : kind === 'grants' ? 'Chưa có quyền bàn giao ở dự án này.' : `Chưa có ${KIND_LABEL[kind].toLowerCase()} ở dự án này.`}
            </Empty>
          )}
          {!showSync && rows && rows.length > 0 && (
            <div className="office-support-panel">
              <div className="office-support-row office-support-columns" aria-hidden="true">
                <span>STT</span><span>{KIND_LABEL[kind]}</span><span>Trạng thái</span>
              </div>
              <ul>
                {rows.map((r, idx) => {
                  const eff = grantEffect(r)
                  const dev = deviceState(r)
                  return (
                    <li key={r.id} className="office-archive-entry">
                      <details open={idx === 0}>
                        <summary id={'offline-summary-' + r.id} className="office-support-row">
                          <span className="office-support-number" aria-label={`STT ${idx + 1}`}>{idx + 1}</span>
                          <span>
                            <strong className="office-support-code">{kind === 'packages' ? `ID ${r.id}` : r.id}</strong>
                            {kind === 'devices' && (
                              <span className="office-support-meta">
                                Thiết bị {short(r.deviceId)} · vai trò {String(r.role || '—')} · rev {String(r.revision ?? '—')}
                                {r.actorId === actorId ? ' · của bạn' : ''}
                              </span>
                            )}
                            {kind === 'packages' && (
                              <span className="office-support-meta">
                                Nguồn: thiết bị {short(r.sourceDeviceRegistrationId)} · lô {short(r.sourceBatchId)}
                              </span>
                            )}
                            {kind === 'grants' && (
                              <span className="office-support-meta">
                                Gói {short(r.packageId)} · cấp {when(r.issuedAt) || '—'} · hết hạn {when(r.expiresAt) || '—'}
                              </span>
                            )}
                          </span>
                          <span className="office-support-actions">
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
                            <ChevronDown size={16} className="office-archive-chevron" aria-hidden="true" />
                          </span>
                        </summary>
                        <div>
                          <span>{KIND_LABEL[kind]} {short(r.id)}</span>
                          <ArcButton id={'offline-open-' + r.id} type="button" variant="secondary" size="sm" disabled={busy} onClick={() => {
                            const offlineVisit: OfflineVisit = { ctx, id: r.id, scrollY: window.scrollY }
                            navigate({ pathname: location.pathname, search: location.search }, { state: { offlineVisit } })
                          }}>
                            Mở chi tiết
                          </ArcButton>
                        </div>
                      </details>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {!showSync && kind === 'packages' && packages.data?.repeatedCursor && <Feedback error="Máy chủ trả lại trang gói ngoại tuyến đã đọc. Hãy tải lại." />}
          {!showSync && kind === 'packages' && packages.hasNextPage && !packages.data?.repeatedCursor && !packages.isError && (
            <PanelButton disabled={packages.isFetching} onClick={() => { void packages.fetchNextPage({ cancelRefetch: false }) }}>Tải thêm gói</PanelButton>
          )}
        </PanelShell>
      )}
      {isSup && projectId && !showSync && !showRetention && kind === 'packages' && (
        <div hidden={!!selected}>
          <OfflinePackagePrepare key={ctx} projectId={projectId} onPrepared={() => { if (ctxRef.current === ctx) void load() }} />
        </div>
      )}
      {isSup && projectId && !showSync && !showRetention && kind === 'grants' && (
        <div hidden={!!selected}>
          <OfflineSupervisorActions key={ctx} projectId={projectId} onChanged={() => { if (ctxRef.current === ctx) void load() }} />
        </div>
      )}
    </div>
  )
}
export default OfflineCoordination
