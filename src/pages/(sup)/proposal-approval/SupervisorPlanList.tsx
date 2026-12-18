import { useLayoutEffect, useRef, type FormEvent, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12QueryOptions, selectPm12Session } from '../../../api/pm12'
import type { OperationsPackage } from '../../../api/pm12/dto'
import { projectCatalogOptions } from '../../../api/services/projectCatalog'
import { createPmCursor, PmCursorPagination, resetPmCursor, type PmCursorState } from '../../../components/ui/PmListControls'
import { EmptyState, ErrorState, NoSearchResultsState, PermissionDeniedState, SelectProjectState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { PM_SEARCH_MAX_LENGTH } from '../../../utils/pmValidation'
import { PackageListScope, PackageSortSelect, readPackageSort } from '../../(pm)/repair-proposals/PackageListFields'
import { control, displayCode } from '../../(pm)/repair-proposals/pmRepairControls'
import { beErrorText } from '../evidence-closeout/acceptanceLabels'
import './supervisorPlanList.css'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const pageSize = 25
const planQueues = {
  pendingApproval: 'Chờ Giám sát',
  newPlans: 'Bản trình lần đầu',
  resubmittedPlans: 'Bản trình lại',
} as const
type PlanQueue = keyof typeof planQueues
let listReturn: { entry: string; criteria: string; cursor?: string; row: string; scroll: number } | undefined

function PlanStatus({ state, waitingFor, kind }: Pick<OperationsPackage, 'state' | 'waitingFor' | 'kind'>) {
  const returned = state === 'RETURNED'
  const waitingForSupervisor = waitingFor === 'SUPERVISOR'
  return <>
    <span className="repair-badge" data-tone={returned || waitingForSupervisor ? 'warn' : 'info'}>
      {returned ? 'Đã trả để chỉnh sửa' : waitingForSupervisor ? (kind === 'FAST_TRACK_ONLY' ? 'Chờ xác nhận cuối' : 'Chờ duyệt') : 'Đã trình'}
    </span>
    {returned && waitingForSupervisor && <small className="repair-muted block">Chờ Giám sát</small>}
    {waitingFor === 'PROJECT_MANAGER' && <small className="repair-muted block">Chờ PM xử lý</small>}
  </>
}

export function SupervisorPlanList() {
  const session = useAuthStore(useShallow(selectPm12Session))
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const canRead = session?.[2] === RoleCode.SUPERVISOR
  const requestedProject = params.get('projectId') ?? ''
  const projectId = uuid.test(requestedProject) ? requestedProject.toLowerCase() : ''
  const search = (params.get('q') ?? params.get('search') ?? '').trim().slice(0, PM_SEARCH_MAX_LENGTH)
  const requestedStatus = params.get('status') ?? params.get('state')
  const status = requestedStatus === 'SUBMITTED' || requestedStatus === 'RETURNED' ? requestedStatus : undefined
  const revision = params.get('revision')
  const waitingOnly = params.get('waitingFor') === RoleCode.SUPERVISOR
  const requestedQueue = params.get('queue')
  const queue = requestedQueue && Object.prototype.hasOwnProperty.call(planQueues, requestedQueue) ? requestedQueue as PlanQueue
    : revision === 'new' ? 'newPlans' : revision === 'again' ? 'resubmittedPlans'
    : waitingOnly ? 'pendingApproval' : undefined
  const sort = readPackageSort(params.get('sort'))
  const criteria = JSON.stringify([session, projectId, search, queue ?? status, sort])

  // W26's list return passes the same cursor slot used by the acceptance list.
  const cursor = resetPmCursor(location.state?.acceptanceCursor ?? createPmCursor(criteria), criteria)
  const setCursor = (next: PmCursorState) => setParams(params, { replace: true, state: { acceptanceCursor: next } })
  const catalog = useQuery({
    ...projectCatalogOptions(session?.[0] ?? -1, session?.[1], session?.[2]),
    enabled: canRead && !!projectId,
  })
  const projectName = catalog.data?.items.find(item => item.projectId.toLowerCase() === projectId)?.name
  const list = useQuery({
    ...pm12QueryOptions(canRead && projectId ? session : null, 'SearchOperationsPackages', {
      projectId, kind: queue ? undefined : 'NORMAL', state: queue ? undefined : status, queue, sort,
      search: search || undefined, cursor: cursor.cursor, limit: pageSize,
    }),
    refetchOnMount: 'always',
    select: page => {
      const seen = new Set<string>()
      const items = (page.items ?? []).flatMap(row => {
        if (!row.packageId || !uuid.test(row.packageId) || row.projectId?.toLowerCase() !== projectId) {
          throw new Error('Danh sách chứa gói thiếu định danh hoặc sai phạm vi dự án.')
        }
        const id = row.packageId.toLowerCase()
        if (seen.has(id)) return []
        seen.add(id)
        return [{ ...row, packageId: id }]
      })
      return { ...page, items }
    },
  })
  const items = list.isError ? [] : list.data?.items ?? []
  // Outside a Supervisor queue, the combined view covers both stages of NORMAL approval.
  const rows = queue ? items : items.filter(row => row.state === 'SUBMITTED' || row.state === 'RETURNED')

  useLayoutEffect(() => {
    if (!listReturn || list.isPending || !canRead || !projectId) return
    const target = listReturn
    listReturn = undefined
    if (target.criteria !== criteria || target.cursor !== cursor.cursor ||
        (target.entry !== location.key && location.state?.acceptanceCursor?.queryKey !== criteria)) return
    const focus = document.getElementById(target.row) ?? heading.current
    focus?.focus({ preventScroll: true })
    window.scrollTo(0, target.scroll)
    if (focus?.closest('.repair-table')) focus.scrollIntoView({ block: 'nearest' })
  }, [canRead, criteria, cursor.cursor, list.isPending, location.key, location.state, projectId])

  function rememberRow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    listReturn = { entry: location.key, criteria, cursor: cursor.cursor, row: event.currentTarget.id, scroll: window.scrollY }
  }

  function applyFilters(nextSearch?: string, nextStatus?: string) {
    const next = new URLSearchParams(params)
    for (const field of ['search', 'q', 'status', 'state', 'waitingFor', 'revision', 'queue']) next.delete(field)
    if (nextSearch) next.set('q', nextSearch)
    if (nextStatus) next.set(Object.prototype.hasOwnProperty.call(planQueues, nextStatus) ? 'queue' : 'status', nextStatus)
    setParams(next, { replace: true })
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    applyFilters(String(form.get('q') ?? '').trim(), String(form.get('status') ?? ''))
  }

  function retry() {
    const response = (list.error as { response?: { status?: number } } | null)?.response
    if (response?.status === 400 && cursor.cursor) setCursor(createPmCursor(criteria))
    else void list.refetch()
  }

  return (
    <div className="repair-package repair-stack supervisor-plan-list">
      <header className="repair-heading">
        <h1 ref={heading} tabIndex={-1}>Duyệt kế hoạch</h1>
        {canRead && <Link className="repair-button" to={'/sup/proposals?' + new URLSearchParams({
          legacy: '1', ...(projectId && { projectId }),
        })}>Hồ sơ cũ</Link>}
      </header>
      {!canRead ? <PermissionDeniedState />
        : !projectId ? <SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem gói sửa chữa." />
        : <section className="repair-panel" aria-label="Gói sửa chữa">
            <div className="repair-section-head">
              <h2>{list.isPending || list.isError ? 'Gói sửa chữa' : rows.length + ' gói trên trang'}</h2>
              <form className="ux-toolbar repair-filters" key={criteria} onSubmit={submitFilters} onReset={() => applyFilters()}>
                <label className="grid gap-1">Tìm hồ sơ
                  <input className={control} name="q" type="search" defaultValue={search} maxLength={PM_SEARCH_MAX_LENGTH}
                    placeholder="Mã gói hoặc mã lỗi" />
                </label>
                <label className="grid gap-1">Trạng thái
                  <select className={control} name="status" defaultValue={queue ?? status ?? ''}>
                    <option value="">Tất cả</option>
                    <option value="SUBMITTED">Đã trình</option>
                    <option value="RETURNED">Đã trả để chỉnh sửa</option>
                    {Object.entries(planQueues).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <button className="repair-button" type="submit">Lọc</button>
                <button className="repair-button" type="reset">Xóa lọc</button>
              </form>
              <PackageSortSelect value={sort} onChange={value => {
                const next = new URLSearchParams(params)
                if (value) next.set('sort', value)
                else next.delete('sort')
                setParams(next, { replace: true })
              }} />
            </div>
            {list.isPending && <div className="repair-pad"><SkeletonLayout variant="table" /></div>}
            {list.isError && <div className="repair-pad"><ErrorState title="Không tải được danh sách duyệt kế hoạch"
              message={beErrorText(list.error)} onRetry={retry} /></div>}
            {rows.length > 0 && <table className="repair-table repairs-table" aria-label="Gói sửa chữa">
              <thead><tr>
                <th scope="col" className="repair-stt pm-stt-col">STT</th>
                <th scope="col" className="repair-record">Gói sửa chữa</th>
                <th scope="col" className="plan-scope">Dự án và tuyến</th>
                <th scope="col" className="repair-status">Trạng thái</th>
                <th scope="col"><span className="sr-only">Mở</span></th>
              </tr></thead>
              <tbody>{rows.map((row, index) => {
                const label = displayCode(row.packageCode) ?? 'Gói sửa chữa'
                const detailQuery = new URLSearchParams({ projectId, source: 'r4' })
                const section = row.kind === 'FAST_TRACK_ONLY' ? 'acceptance' : 'proposals'
                return <tr key={row.packageId}>
                  <td className="repair-stt pm-stt-col">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                  <th scope="row"><span className="repair-id">{label}</span>
                    {row.revision != null && <small className="repair-muted block">Bản {row.revision}</small>}
                  </th>
                  <td className="repair-meta">
                    <strong>{projectName ?? 'Dự án đã chọn'}</strong>
                    <PackageListScope projectId={projectId} row={row} />
                  </td>
                  <td className="repair-status"><PlanStatus state={row.state} waitingFor={row.waitingFor} kind={row.kind} /></td>
                  <td className="repair-open"><Link id={'plan-open-' + row.packageId} className="repair-button"
                    onClick={rememberRow} aria-label={`Mở hồ sơ ${label}`}
                    to={`/sup/${section}/${encodeURIComponent(row.packageId)}?${detailQuery}`}
                    state={{
                      acceptanceListPath: '/sup/proposals',
                      acceptanceListSearch: params.toString(), acceptanceCursor: cursor,
                      repairPackage: { id: row.packageId, projectId, code: row.packageCode,
                        revision: row.revision, planRevisionId: row.planRevisionId },
                    }}>Mở</Link></td>
                </tr>
              })}</tbody>
            </table>}
            {list.isSuccess && !rows.length && <div className="repair-pad">
              {list.data.nextCursor || cursor.previous ? <p>Trang này không có gói phù hợp.</p>
                : search || status || queue ? <NoSearchResultsState onReset={() => applyFilters()} />
                : <EmptyState title="Dự án chưa có gói duyệt kế hoạch" />}
            </div>}
            {list.isSuccess && <div className="repair-pad"><PmCursorPagination state={cursor} nextCursor={list.data.nextCursor}
              rowCount={rows.length} pending={list.isFetching} onChange={(_, target) => setCursor(target)} /></div>}
          </section>}
    </div>
  )
}
