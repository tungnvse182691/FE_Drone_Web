import { ChevronDown, Radio, RefreshCw, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { type QueryFunctionContext, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../api/pm12'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { offlineCoordinationService, offlineResultReason, type OfflineRow } from '../../api/services/offlineCoordinationService'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { OfflineRetentionEvaluations } from './OfflineRetentionEvaluations'
import { OfflinePackagePrepare } from './OfflinePackagePrepare'
import './officeSupport.css'

const lookups = {
  packages: 'Gói đồng bộ', devices: 'Thiết bị', grants: 'Quyền bàn giao',
  snapshots: 'Bản chụp nhiệm vụ', batches: 'Lô đồng bộ', origins: 'Lệnh gốc', artifacts: 'Tệp ngoại tuyến',
}
type Kind = keyof typeof lookups
const packageFields = { id: 'Mã gói', sourceBatchId: 'Lô nguồn', originalActorId: 'Người tạo', sourceDeviceRegistrationId: 'Đăng ký thiết bị nguồn' }
const resultFields = { originId: 'Mã lệnh', kind: 'Loại', state: 'Trạng thái', code: 'Mã kết quả', effectId: 'Mã kết quả xử lý' }
const fields: Record<Kind, Record<string, string>> = {
  packages: packageFields,
  devices: { id: 'Mã đăng ký', deviceId: 'Mã thiết bị', actorId: 'Người dùng', role: 'Vai trò', revision: 'Phiên bản', registeredAt: 'Đăng ký lúc', revokedAt: 'Thu hồi lúc' },
  grants: { id: 'Mã quyền', packageId: 'Mã gói', recipientActorId: 'Người nhận', recipientDeviceRegistrationId: 'Thiết bị nhận', issuedBy: 'Người cấp', issuedAt: 'Cấp lúc', expiresAt: 'Hết hạn lúc', revokedAt: 'Thu hồi lúc' },
  snapshots: { id: 'Mã bản chụp', taskId: 'Nhiệm vụ', assignmentId: 'Phân công', downloadedAt: 'Tải xuống lúc' },
  batches: { batchId: 'Mã lô' },
  origins: resultFields,
  artifacts: { id: 'Mã tệp', parentPackageId: 'Mã gói', taskId: 'Nhiệm vụ', captureOriginId: 'Lệnh ghi nhận', chunkIndex: 'Chỉ số phần', chunkLength: 'Dung lượng (byte)' },
}

function display(value: unknown, key = '') {
  if (typeof value === 'number') return String(value)
  if (typeof value !== 'string' || !value) return '—'
  if (key.endsWith('At') && Number.isFinite(Date.parse(value))) {
    return new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  }
  return key === 'code' ? offlineResultReason(value) || value : value
}

function Facts({ data, labels }: { data: Record<string, unknown>; labels: Record<string, string> }) {
  return <dl className="offline-facts">{Object.entries(labels).map(([key, label]) =>
    <div key={key}><dt>{label}</dt><dd>{display(data[key], key)}</dd></div>)}</dl>
}

function Lookup({ projectId, initialKind, initialId = '' }: { projectId: string; initialKind: Kind; initialId?: string }) {
  const [kind, setKind] = useState(initialKind)
  const [input, setInput] = useState(initialId)
  const [id, setId] = useState(initialId)
  const detail = useQuery({
    queryKey: ['offline-detail', useAuthStore(s => s.authEpoch), useAuthStore(s => s.user?.id), projectId, kind, id],
    enabled: !!id, gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const { data } = await offlineCoordinationService.detail(projectId, kind, id, signal)
      const identity = kind === 'origins' ? data.originId : kind === 'batches' ? data.batchId : data.id
      if (identity !== id) throw new Error('Mã hồ sơ không khớp.')
      return data
    },
  })
  return <>
    <form className="offline-bar" onSubmit={event => {
      event.preventDefault()
      const next = input.trim().toLowerCase()
      if (next === id) void detail.refetch()
      else setId(next)
    }}>
      <select aria-label="Loại hồ sơ" value={kind} onChange={event => { setKind(event.target.value as Kind); setId(''); setInput('') }}>
        {Object.entries(lookups).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <input aria-label="Mã hồ sơ" placeholder="Nhập mã hồ sơ" value={input} required
        pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
        title="Nhập mã UUID đầy đủ" onChange={event => { setInput(event.target.value); setId('') }} />
      <button className="offline-button" disabled={detail.isFetching}><Search size={16} />Tra cứu</button>
    </form>
    {id && detail.isFetching && <p role="status">Đang tra cứu…</p>}
    {detail.isError ? <p role="alert">Không đọc được hồ sơ. Kiểm tra mã và quyền truy cập rồi thử lại.</p> :
      detail.data && <>
        <Facts data={detail.data} labels={fields[kind]} />
        {kind === 'batches' && Array.isArray(detail.data.items) && detail.data.items.map((item, index) =>
          item && typeof item === 'object' && <Facts key={index} data={item} labels={resultFields} />)}
      </>}
  </>
}

function PackageList({ projectId, supervisor, onOpen }: { projectId: string; supervisor: boolean; onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [sort, setSort] = useState<'' | 'newest' | 'oldest'>('')
  const [revision, reload] = useState(0)
  const options = pm12InfiniteQueryOptions(selectPm12Session(useAuthStore.getState()), 'ReadProjectsOfflinePackages',
    { projectId, search, sort: sort || undefined })
  const packages = useInfiniteQuery({
    enabled: options.enabled === true,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryKey: [...options.queryKey, revision] as const,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) => options.queryFn!({ ...context, queryKey: options.queryKey }),
    gcTime: 0,
    select: data => {
      const rows = new Map<string, OfflineRow>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách gói sai cấu trúc.')
        for (const row of page.items) {
          if (!row.id || row.projectId !== projectId) throw new Error('Gói sai mã hoặc dự án.')
          if (!rows.has(row.id)) rows.set(row.id, { ...row, id: row.id })
        }
      }
      const next = data.pages.at(-1)?.nextCursor
      return { rows: [...rows.values()], repeatedCursor: !!next && data.pageParams.includes(next) }
    },
  })
  const rows = packages.data?.rows ?? []
  return <>
    <section className="office-support-panel">
      <div className="offline-bar">
        <h2>Gói đồng bộ</h2>
        <form onSubmit={event => { event.preventDefault(); setSearch(draft.trim()); reload(n => n + 1) }}>
          <input type="search" aria-label="Tìm gói ngoại tuyến" placeholder="Tìm gói ngoại tuyến" value={draft}
            maxLength={255} onChange={event => { setDraft(event.target.value); if (!event.target.value) setSearch('') }} />
          <button className="offline-button" aria-label="Tìm kiếm"><Search size={16} /></button>
        </form>
        <select aria-label="Sắp xếp gói ngoại tuyến" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="">Thứ tự mặc định</option><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option>
        </select>
        <button className="offline-button" disabled={packages.isFetching} onClick={() => reload(n => n + 1)}><RefreshCw size={15} />Tải lại</button>
      </div>
      {packages.isPending ? <p role="status">Đang tải gói đồng bộ…</p> :
        packages.isError ? <p role="alert">Không đọc được danh sách gói. Vui lòng tải lại.</p> :
        !rows.length ? <p role="status">{search ? 'Không có gói ngoại tuyến phù hợp.' : 'Chưa có gói ngoại tuyến ở dự án này.'}</p> :
        supervisor ? <table aria-label="Gói đồng bộ">
          <thead><tr><th>STT</th><th>Mã gói</th><th>Lô nguồn</th><th>Người tạo</th><th>Đăng ký thiết bị nguồn</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={row.id}>
            <td>{index + 1}</td><td><button className="offline-link" onClick={() => onOpen(row.id)}>{row.id}</button></td>
            <td>{display(row.sourceBatchId)}</td><td>{display(row.originalActorId)}</td><td>{display(row.sourceDeviceRegistrationId)}</td>
          </tr>)}</tbody>
        </table> : rows.map((row, index) => <details key={row.id} className="offline-entry" open={index === 0}>
          <summary><span className="pm-stt">{index + 1}</span><span className="offline-radio"><Radio size={18} /></span>
            <span><strong>Gói {row.id}</strong><small>Lô nguồn · {display(row.sourceBatchId)}</small></span>
            <ChevronDown size={16} /></summary>
          <Facts data={row} labels={{ originalActorId: 'Người tạo', sourceDeviceRegistrationId: 'Đăng ký thiết bị nguồn' }} />
        </details>)}
      {packages.data?.repeatedCursor ? <p role="alert">Trang gói bị lặp. Hãy tải lại.</p> :
        packages.hasNextPage && !packages.isError && <div className="offline-bar"><button className="offline-button"
          disabled={packages.isFetching} onClick={() => void packages.fetchNextPage({ cancelRefetch: false })}>Tải thêm gói</button></div>}
    </section>
    {supervisor && <OfflinePackagePrepare projectId={projectId} onPrepared={() => reload(n => n + 1)} />}
  </>
}

export function OfflineCoordination({ initialSync = false }: { initialSync?: boolean }) {
  const user = useAuthStore(s => s.user)
  const epoch = useAuthStore(s => s.authEpoch)
  const supervisor = user?.role === RoleCode.SUPERVISOR
  const allowed = supervisor || user?.role === RoleCode.PROJECT_MANAGER
  const [params, setParams] = useSearchParams()
  const selected = params.get('projectId')?.toLowerCase()
  const catalog = useQuery({ ...projectCatalogQuery(epoch, user?.id, user?.role), enabled: allowed && !!user?.id })
  const projects = catalog.data ?? []
  const project = selected && selected !== 'all' ? projects.find(p => p.id.toLowerCase() === selected) : undefined
  const tab = params.get('tab') ?? (initialSync ? 'sync' : 'packages')
  const lookup = supervisor && ['sync', 'conflict-center', 'conflicts', 'devices', 'grants'].includes(tab)
  const active = lookup ? 'sync' : tab === 'retention' ? tab : 'packages'
  const [selection, setSelection] = useState<{ scope: string; id: string }>()
  const scope = [epoch, user?.id, user?.role, project?.id].join('|')
  function changeTab(next: string, id?: string) {
    setSelection(id ? { scope, id } : undefined)
    const query = new URLSearchParams(params)
    query.set('tab', next)
    setParams(query)
  }
  return <div className="office-support offline-page" data-testid="offline-coordination">
    <header>
      <h1>Đồng bộ ngoại tuyến</h1>
      {!project && <select aria-label="Dự án" value="" disabled={!projects.length}
        onChange={event => { setSelection(undefined); const query = new URLSearchParams(params); query.set('projectId', event.target.value); setParams(query) }}>
        <option value="">Chọn dự án</option>
        {projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
      </select>}
    </header>
    {!allowed ? <p role="alert">Bạn không có quyền truy cập.</p> :
      catalog.isPending ? <p role="status">Đang tải dự án…</p> :
      catalog.isError ? <p role="alert">Không tải được dự án. <button className="offline-button" onClick={() => void catalog.refetch()}>Tải lại</button></p> :
      !project ? <p role="status">{projects.length ? selected && selected !== 'all' ? 'Dự án ngoài phạm vi tài khoản.' : 'Chọn dự án để xem gói đồng bộ.' : 'Chưa có dự án trong phạm vi tài khoản.'}</p> :
      <>
        <nav aria-label="Dữ liệu ngoại tuyến">
          <button className="offline-button" aria-pressed={active === 'packages'} onClick={() => changeTab('packages')}>Gói đồng bộ</button>
          {supervisor && <button className="offline-button" aria-pressed={lookup} onClick={() => changeTab('sync')}>Tra cứu hồ sơ</button>}
          <button className="offline-button" aria-pressed={active === 'retention'} onClick={() => changeTab('retention')}>Đánh giá lưu trữ</button>
        </nav>
        {lookup ? <section className="office-support-panel">
          <Lookup key={scope + tab + selection?.id} projectId={project.id}
            initialKind={tab === 'devices' || tab === 'grants' ? tab : 'packages'}
            initialId={selection?.scope === scope ? selection.id : undefined} />
        </section> : active === 'retention' ?
          <OfflineRetentionEvaluations key={scope} projectId={project.id} session={selectPm12Session(useAuthStore.getState())} /> :
          <PackageList key={scope} projectId={project.id} supervisor={supervisor} onOpen={id => changeTab('sync', id)} />}
      </>}
  </div>
}
export default OfflineCoordination
