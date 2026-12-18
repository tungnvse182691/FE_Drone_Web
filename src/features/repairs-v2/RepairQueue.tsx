import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { pm12QueryOptions, type OperationsPackage, type Pm12Session } from '../../api/pm12'
import { pmRepairPackageService, repairId } from '../../api/services/pmRepairPackageService'
import { createPmCursor, PmCursorPagination, resetPmCursor, type PmCursorState } from '../../components/ui/PmListControls'
import { EmptyState, NoSearchResultsState, SelectProjectState } from '../../components/ui/StateBlocks'
import { PackageSortSelect, readPackageSort } from '../../pages/(pm)/repair-proposals/PackageListFields'
import { control, displayCode, Failure, Status, states } from '../../pages/(pm)/repair-proposals/pmRepairControls'
import { repairProgress, repairTime } from './display'

type View = 'packages' | 'approval' | 'acceptance' | 'history'
type Row = OperationsPackage & { packageId: string }
const packageStates = ['SUBMITTED', 'RETURNED', 'APPROVED', 'DISPATCHED', 'CLOSED', 'WITHDRAWN']
const kindLabels = { NORMAL: 'Có sửa theo kế hoạch', FAST_TRACK_ONLY: 'Chỉ sửa nhanh' }
const pageSize = 25
const approvalQueues = { pendingApproval: 'Chờ Giám sát', newPlans: 'Bản trình lần đầu', resubmittedPlans: 'Bản trình lại' } as const
const titles = { packages: 'Gói sửa chữa', approval: 'Duyệt kế hoạch', acceptance: 'Nghiệm thu sửa chữa', history: 'Lịch sử sửa chữa' }
const waitingLabels: Record<string, string> = {
  SUPERVISOR: 'Chờ Giám sát', PROJECT_MANAGER: 'Chờ Quản lý dự án', CREW: 'Chờ đội thi công',
}
let returnPoint: { criteria: string; cursor?: string; item: string; scroll: number } | undefined

function RowProgress({ progress }: { progress?: ReturnType<typeof repairProgress> }) {
  if (!progress) return <span className="repair-muted">—</span>
  const { accepted, total } = progress
  return <div className="repair-row-progress">
    <progress className="progress repair-meter" aria-label="Hạng mục đạt" value={accepted} max={total} />
    <span className="repair-muted">{accepted}/{total} hạng mục đạt</span>
  </div>
}

function usePackageProgress(session: Pm12Session, project: string, row?: Row) {
  const id = row?.packageId ?? ''
  const enabled = row?.kind === 'NORMAL' && (row.state === 'DISPATCHED' || row.state === 'CLOSED')
  const query = useQuery({
    queryKey: ['pm-repair-execution', ...session, project, id], enabled, retry: false,
    queryFn: ({ signal }) => pmRepairPackageService.execution(session, project, id, signal),
  })
  const current = !query.isError && query.data && query.data.planRevisionId === row?.planRevisionId && query.data.state === row?.state
    ? query.data : undefined
  return { progress: current && repairProgress(current.acceptedCount, current.total), error: query.error,
    loading: enabled && query.isPending, retry: () => void query.refetch() }
}

function PackagePreview({ project, row, to, onOpen, cursor, execution }: {
  project: string; row: Row; to: string; execution: ReturnType<typeof usePackageProgress>
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void; cursor: PmCursorState
}) {
  return <aside className="repair-stack" aria-label="Chi tiết nhanh">
    <section className="repair-panel repair-pad repair-stack">
      <h2>{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</h2>
      {row.routeName && <p>{row.routeName}</p>}
      <div><Status value={row.state} /></div>
      {row.revision != null && <p>Bản trình {row.revision}</p>}
      {row.waitingFor && waitingLabels[row.waitingFor] && <p>{waitingLabels[row.waitingFor]}</p>}
      {execution.error ? <Failure error={execution.error} retry={execution.retry} />
        : execution.loading && <p role="status">Đang tải tiến độ…</p>}
      <Link id={'repair-preview-' + row.packageId} className="repair-button repair-primary" to={to} onClick={onOpen}
        state={{ acceptanceCursor: cursor, repairCursor: cursor, repairListEntry: true }}>Mở gói sửa chữa</Link>
    </section>
    <Link className="repair-button" to={'/pm/acceptance?' + new URLSearchParams({ projectId: project })}>Nghiệm thu sửa chữa</Link>
  </aside>
}

export function RepairQueue({ session, view }: { session: Pm12Session; view: View }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const isPm = session[2] === 'PROJECT_MANAGER'
  const packages = view === 'packages'
  const approval = view === 'approval'
  const history = view === 'history'
  const requested = params.get('projectId')
  const project = repairId(requested) ? requested.toLowerCase() : ''
  const search = (params.get('search') ?? params.get('q') ?? '').slice(0, 255)
  const stateParam = params.get('state') ?? params.get('status') ?? ''
  const requestedKind = params.get('kind')
  const kind = requestedKind === 'NORMAL' || requestedKind === 'FAST_TRACK_ONLY' ? requestedKind : undefined
  const sort = readPackageSort(params.get('sort'))
  const fastTrack = view === 'acceptance' && !isPm && stateParam === 'SUBMITTED'
  const supAcceptance = view === 'acceptance' && !isPm
  const readyQueue = supAcceptance && !fastTrack
  const filter = packages && packageStates.includes(stateParam) ? stateParam : ''
  const approvalStatus = stateParam === 'SUBMITTED' || stateParam === 'RETURNED' ? stateParam : undefined
  const requestedQueue = params.get('queue')
  const revision = params.get('revision')
  const approvalQueue = requestedQueue && Object.prototype.hasOwnProperty.call(approvalQueues, requestedQueue)
    ? requestedQueue as keyof typeof approvalQueues : revision === 'new' ? 'newPlans' : revision === 'again' ? 'resubmittedPlans'
      : approvalStatus ? undefined : 'pendingApproval'
  const queue = approval ? approvalQueue : readyQueue ? 'pendingAcceptance' : undefined
  const state = approval ? (queue ? undefined : approvalStatus)
    : history ? 'CLOSED' : fastTrack ? 'SUBMITTED' : readyQueue ? undefined : packages ? filter || undefined : 'DISPATCHED'
  const queryKind = fastTrack ? 'FAST_TRACK_ONLY' : (view === 'acceptance' && isPm) || (approval && !queue) ? 'NORMAL' : kind
  const criteria = JSON.stringify([session, project, view, search.trim(), state, queryKind, queue, sort])
  const cursor = resetPmCursor(location.state?.acceptanceCursor ?? createPmCursor(criteria), criteria)
  const patch = (changes: Record<string, string>, nextCursor?: PmCursorState) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true, state: nextCursor ? { acceptanceCursor: nextCursor } : undefined })
  }
  const list = useQuery({
    ...pm12QueryOptions(project ? session : null, 'SearchOperationsPackages', {
      projectId: project, search: search.trim() || undefined, state, kind: queryKind, sort,
      queue, cursor: cursor.cursor, limit: pageSize,
    }),
    refetchOnMount: 'always',
    select: page => {
      const seen = new Set<string>()
      const items = (page.items ?? []).flatMap((row): Row[] => {
        if (row.projectId?.toLowerCase() !== project || !repairId(row.packageId)) {
          throw new Error('Danh sách chứa gói thiếu định danh hoặc sai phạm vi dự án.')
        }
        const packageId = row.packageId.toLowerCase()
        if (seen.has(packageId)) return []
        seen.add(packageId)
        return [{ ...row, packageId }]
      })
      return { ...page, items }
    },
  })
  const items = list.isError ? [] : list.data?.items ?? []
  const active = params.get('preview')
  const preview = packages ? items.find(row => row.packageId === active) : undefined
  const execution = usePackageProgress(session, project, preview)
  const clear = () => patch({ q: '', search: '', state: '', status: '', kind: '', queue: '', waitingFor: '', revision: '', sort: '', preview: '' })
  const filtered = Boolean(search.trim() || filter || kind || fastTrack || sort ||
    (approval && (approvalStatus || approvalQueue !== 'pendingApproval')))
  const title = titles[view]
  const path = isPm ? '/pm' : '/sup'

  useLayoutEffect(() => {
    if (!returnPoint || !list.isSuccess || returnPoint.criteria !== criteria || returnPoint.cursor !== cursor.cursor) return
    const focus = document.getElementById(returnPoint.item) ?? heading.current
    focus?.focus({ preventScroll: true })
    window.scrollTo(0, returnPoint.scroll)
    returnPoint = undefined
  }, [criteria, cursor.cursor, list.isSuccess])

  function rememberRow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    returnPoint = { criteria, cursor: cursor.cursor, item: event.currentTarget.id, scroll: window.scrollY }
  }

  function packageLink(id: string) {
    const next = new URLSearchParams(params)
    next.set('repairPackageId', id)
    return '?' + next.toString()
  }

  function detailLink(row: Row) {
    const id = row.packageId
    if (packages) return packageLink(id)
    const next = new URLSearchParams({ projectId: project, source: 'r4' })
    if (history) next.set('tab', 'history')
    const section = approval && row.kind !== 'FAST_TRACK_ONLY' ? 'proposals' : 'acceptance'
    return path + '/' + section + '/' + encodeURIComponent(id) + '?' + next.toString()
  }

  const retry = () => {
    if (cursor.cursor && (list.error as { response?: { status?: number } })?.response?.status === 400) patch({}, createPmCursor(criteria))
    else void list.refetch()
  }

  return <div className="repair-package repair-stack rg-repair">
    <header className="repair-heading">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {packages && project && <Link className="repair-button repair-primary" to={packageLink('new')}
        state={{ acceptanceCursor: cursor, repairListEntry: true }}>Lập kế hoạch</Link>}
    </header>
    {!project ? <SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem gói sửa chữa." /> :
      <div className={packages ? 'repair-layout package-grid' : 'repair-stack'}>
        <section className="repair-panel" aria-label={title}>
          <div className="repair-section-head">
            <div className="ux-toolbar repair-filters">
              <label className="grid gap-1">Tìm hồ sơ
                <input className={control} type="search" maxLength={255} placeholder="Mã gói, mã hồ sơ hoặc mã lỗi"
                  value={search} onChange={event => patch({ search: event.target.value, q: '', preview: '' })} />
              </label>
              {packages && <label className="grid gap-1">Trạng thái
                <select className={control} value={filter} onChange={event => patch({ state: event.target.value, status: '', preview: '' })}>
                  <option value="">Tất cả</option>
                  {packageStates.map(value => <option key={value} value={value}>{states[value]}</option>)}
                </select>
              </label>}
              {approval && <label className="grid gap-1">Hàng chờ
                <select className={control} value={approvalQueue ?? approvalStatus ?? 'pendingApproval'} onChange={event => {
                  const value = event.target.value
                  const isQueue = Object.prototype.hasOwnProperty.call(approvalQueues, value)
                  patch({ queue: isQueue && value !== 'pendingApproval' ? value : '', state: isQueue ? '' : value, status: '', revision: '', waitingFor: '' })
                }}>
                  {Object.entries(approvalQueues).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  <option value="SUBMITTED">Đã trình</option><option value="RETURNED">Đã trả lại</option>
                </select>
              </label>}
              {view === 'acceptance' && !isPm && <label className="grid gap-1">Hàng chờ
                <select className={control} value={fastTrack ? 'SUBMITTED' : ''} onChange={event => patch({
                  state: event.target.value, status: '', queue: '', waitingFor: '',
                })}>
                  <option value="">Chờ xác nhận vòng thi công</option>
                  <option value="SUBMITTED">Gói chỉ sửa nhanh đã trình</option>
                </select>
              </label>}
              {(packages || history) && <label className="grid gap-1">Loại gói
                <select className={control} value={kind ?? ''} onChange={event => patch({ kind: event.target.value, preview: '' })}>
                  <option value="">Tất cả</option>
                  {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>}
              <PackageSortSelect value={sort} onChange={value => patch({ sort: value, preview: '' })} />
              {filtered && <button className="repair-button" type="button" onClick={clear}>Xóa lọc</button>}
            </div>
          </div>
          {list.isError ? <div className="repair-pad"><Failure error={list.error} retry={retry} /></div>
            : list.isPending ? <p className="repair-pad" role="status">Đang tải gói sửa chữa…</p>
            : items.length ? <ol className={history ? 'repairs-log' : 'repair-list'}>
              {items.map((row, index) => {
                const submitted = repairTime(row.submittedAt)
                const label = displayCode(row.packageCode) ?? 'Gói sửa chữa'
                const selected = preview?.packageId === row.packageId
                return <li key={row.packageId} className="rg-list-row" data-selected={selected}>
                  <span className="pm-stt repair-stt" aria-label={'STT ' + (cursor.offset + index + 1)}>{String(cursor.offset + index + 1).padStart(2, '0')}</span>
                  <div className="repair-row-identity">
                    {packages ? <button type="button" className="repair-id" aria-pressed={selected}
                      onClick={() => patch({ preview: row.packageId }, cursor)}>{label}</button> : <strong className="repair-id">{label}</strong>}
                    {row.routeName && <p>{row.routeName}</p>}
                    {submitted && <p className="repair-muted">Đã trình <time dateTime={row.submittedAt}>{submitted}</time></p>}
                  </div>
                  <div className="repair-muted">
                    {row.round != null ? 'Vòng ' + row.round : row.revision != null ? 'Bản ' + row.revision : '—'}
                    {selected && execution.progress && <RowProgress progress={execution.progress} />}
                  </div>
                  <div><Status value={row.state} />
                    {!history && row.waitingFor && waitingLabels[row.waitingFor] && <p className="repair-muted">{waitingLabels[row.waitingFor]}</p>}
                  </div>
                  <Link id={'repair-open-' + row.packageId} className="repair-button"
                    aria-label={(history ? 'Xem hồ sơ ' : 'Mở ') + label} onClick={rememberRow} to={detailLink(row)}
                    state={{ acceptanceListPath: location.pathname, acceptanceListSearch: params.toString(), acceptanceCursor: cursor,
                      repairListEntry: packages, repairCursor: cursor,
                      repairPackage: { projectId: project, id: row.packageId, code: row.packageCode, revision: row.revision,
                        planRevisionId: row.planRevisionId, taskId: row.taskId },
                    }}>{history ? 'Xem hồ sơ' : 'Mở'}</Link>
                </li>
              })}
            </ol> : <div className="repair-pad">{list.data.nextCursor || cursor.previous
              ? <p>Trang này chưa có gói phù hợp.</p>
              : filtered ? <NoSearchResultsState onReset={clear} />
              : <EmptyState title={history ? 'Dự án chưa có gói sửa chữa đã đóng.' : packages ? 'Dự án chưa có gói sửa chữa.' : approval ? 'Dự án chưa có kế hoạch chờ duyệt.' : 'Dự án chưa có gói chờ nghiệm thu trong hàng này.'} />}</div>}
          {list.isSuccess && <div className="repair-pad"><PmCursorPagination state={cursor} rowCount={items.length}
            nextCursor={list.data.nextCursor} pending={list.isFetching} onChange={(_, next) => patch({ preview: '' }, next)} /></div>}
        </section>
        {packages && (preview
          ? <PackagePreview project={project} row={preview} to={packageLink(preview.packageId)} onOpen={rememberRow} cursor={cursor} execution={execution} />
          : <aside className="repair-panel repair-pad repair-stack"><h2>Chi tiết nhanh</h2>
            <p className="repair-muted">Chọn mã gói để xem tiến độ và trạng thái.</p>
            <Link className="repair-button" to={'/pm/acceptance?' + new URLSearchParams({ projectId: project })}>Nghiệm thu sửa chữa</Link>
          </aside>)}
      </div>}
  </div>
}
