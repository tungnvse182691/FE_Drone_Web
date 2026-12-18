import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, NoSearchResultsState, SelectProjectState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { pm12QueryOptions, selectPm12Session } from '../../../api/pm12'
import { useShallow } from 'zustand/react/shallow'
import { createPmCursor, PmCursorPagination, resetPmCursor, type PmCursorState } from '../../../components/ui/PmListControls'
import { RoleCode } from '../../../types/enums'
import { useAuthStore } from '../../../store/authStore'
import { beErrorText } from './acceptanceLabels'
import { PackageListScope, PackageSortSelect, readPackageSort } from '../../(pm)/repair-proposals/PackageListFields'
import { control, displayCode } from '../../(pm)/repair-proposals/pmRepairControls'

export const packageStates: Record<string, string> = {
  SUBMITTED: 'Đã trình', RETURNED: 'Đã trả lại', APPROVED: 'Đã duyệt',
  DISPATCHED: 'Đang theo dõi thi công', CLOSED: 'Đã đóng', WITHDRAWN: 'Đã rút',
}

const idPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const pageSize = 25
const acceptanceStates = ['SUBMITTED', 'APPROVED', 'DISPATCHED']
const packageKinds = { NORMAL: 'Có sửa thường', FAST_TRACK_ONLY: 'Chỉ Fast Track' }
const waitingLabels: Record<string, string> = {
  SUPERVISOR: 'Chờ xác nhận cuối', PROJECT_MANAGER: 'Chờ PM xử lý', CREW: 'Chờ đội thi công',
}
let listReturn: { entry: string; criteria: string; cursor?: string; id: string; scroll: number } | undefined

export function packageKind(row: { kind?: string | null }, fastTrackCount = 0) {
  if (row.kind === 'FAST_TRACK_ONLY') return 'Chỉ Fast Track'
  if (row.kind === 'NORMAL') return fastTrackCount ? 'Hỗn hợp' : 'Có sửa thường'
  return '—'
}

export function SupervisorAcceptanceList({ history = false }: { history?: boolean }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const canRead = session?.[2] === RoleCode.SUPERVISOR
  const requestedProject = params.get('projectId') ?? ''
  // OfficeLayout validates the header selection against the session's project catalog.
  const projectId = idPattern.test(requestedProject) ? requestedProject.toLowerCase() : ''
  const search = (params.get('search') ?? params.get('q') ?? '').slice(0, 255)
  const keyword = search.trim()
  const requestedStatus = params.get('state') ?? params.get('status') ?? ''
  const status = history ? 'CLOSED' : acceptanceStates.includes(requestedStatus) ? requestedStatus : ''
  const requestedKind = params.get('kind')
  const kind = requestedKind === 'NORMAL' || requestedKind === 'FAST_TRACK_ONLY' ? requestedKind : undefined
  // Preserve existing links that use state=DISPATCHED to open the Supervisor queue.
  const queue = !history && (params.get('queue') === 'pendingAcceptance' ||
    (status === 'DISPATCHED' && params.has('state')) ||
    (status !== 'SUBMITTED' && params.get('waitingFor') === 'SUPERVISOR')) ? 'pendingAcceptance' : undefined
  const waitingOnly = !history && status === 'SUBMITTED' &&
    (params.get('waitingFor') === 'SUPERVISOR' || params.has('state'))
  const sort = readPackageSort(params.get('sort'))
  const filtered = !!(keyword || kind || (!history && status) || waitingOnly || queue)
  const title = history ? 'Lịch sử sửa chữa' : 'Nghiệm thu'
  const criteria = JSON.stringify([session, projectId, history, keyword, kind, queue ?? status, waitingOnly, sort])
  const cursor = resetPmCursor(location.state?.acceptanceCursor ?? createPmCursor(criteria), criteria)
  const setCursor = (next: PmCursorState) => setParams(params, { replace: true, state: { acceptanceCursor: next } })

  const heading = useRef<HTMLHeadingElement>(null)
  const list = useQuery({
    ...pm12QueryOptions(canRead && projectId ? session : null, 'SearchOperationsPackages', {
      projectId, search: keyword || undefined, queue, sort,
      kind: kind ?? (!queue && status === 'SUBMITTED' ? 'FAST_TRACK_ONLY'
        : !queue && (status === 'APPROVED' || status === 'DISPATCHED') ? 'NORMAL' : undefined),
      state: queue ? undefined : status || undefined, cursor: cursor.cursor, limit: pageSize,
    }),
    refetchOnMount: 'always',
    select: page => {
      const seen = new Set<string>()
      const items = (page.items ?? []).flatMap(row => {
        if (!row.packageId || !idPattern.test(row.packageId) || row.projectId?.toLowerCase() !== projectId) {
          throw new Error('Danh sách chứa gói thiếu định danh hoặc sai phạm vi dự án.')
        }
        if (seen.has(row.packageId)) return []
        seen.add(row.packageId)
        return [{ ...row, packageId: row.packageId }]
      })
      return { ...page, items }
    },
  })
  // Search accepts one state per request. The combined acceptance view filters each returned page.
  const items = list.error ? [] : list.data?.items ?? []
  const rows = queue || history ? items : items.filter(row => {
    if (waitingOnly && row.waitingFor !== 'SUPERVISOR') return false
    return row.state === 'SUBMITTED' ? row.kind === 'FAST_TRACK_ONLY'
      : row.kind === 'NORMAL' && (row.state === 'APPROVED' || row.state === 'DISPATCHED')
  })
  useLayoutEffect(() => {
    if (!canRead || !projectId || !listReturn || list.isPending) return
    const target = listReturn
    listReturn = undefined
    if (target.criteria !== criteria || target.cursor !== cursor.cursor ||
        (target.entry !== location.key && location.state?.acceptanceCursor?.queryKey !== criteria)) return
    const trigger = document.getElementById(target.id)
    const focus = trigger ?? heading.current
    focus?.focus({ preventScroll: true })
    window.scrollTo(0, target.scroll)
    if (focus?.closest('.repair-table')) focus.scrollIntoView({ block: 'nearest' })
  }, [canRead, projectId, criteria, cursor.cursor, location.key, location.state, list.isPending])

  function rememberRow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    listReturn = {
      entry: location.key, criteria, cursor: cursor.cursor,
      id: event.currentTarget.id, scroll: window.scrollY,
    }
  }

  function updateFilters(patch: Partial<Record<'q' | 'search' | 'kind' | 'state' | 'status' | 'waitingFor' | 'queue' | 'sort', string>>) {
    setParams(current => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace: true })
  }

  function retry() {
    const response = (list.error as { response?: { status?: number } } | null)?.response
    if (response?.status === 400 && cursor.cursor) setCursor(createPmCursor(criteria))
    else void list.refetch()
  }

  return (
    <div className="repair-package repair-stack">
      <header className="repair-heading">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {!history && <Link className="repair-button" to={'/sup/acceptance?' + new URLSearchParams({
          source: 'legacy', ...(projectId && { projectId }),
        })}>Hồ sơ cũ</Link>}
      </header>
      {!canRead ? <ErrorState title="Cần quyền Giám sát" message="Tài khoản hiện tại không có quyền xem gói sửa chữa." />
        : !projectId ? <SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem gói sửa chữa." />
        : <section className="repair-panel" aria-label={title}>
            <div className="repair-section-head">
              <h2>{list.isPending || list.error ? 'Gói sửa chữa' : rows.length + ' gói trên trang'}</h2>
              <div className="ux-toolbar repair-filters">
                <label className="grid gap-1 text-sm">Tìm mã gói, hồ sơ hoặc lỗi
                  <input className={control} type="search" value={search} maxLength={255}
                    onChange={e => updateFilters({ search: e.target.value, q: '' })} />
                </label>
                {history ? <label className="grid gap-1 text-sm">Loại gói
                  <select className={control} value={kind ?? ''} onChange={e => updateFilters({ kind: e.target.value })}>
                    <option value="">Tất cả</option>
                    {Object.entries(packageKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label> : <label className="grid gap-1 text-sm">Trạng thái
                  <select className={control} value={queue ?? status} onChange={event => {
                    const value = event.target.value
                    updateFilters({ status: value === 'pendingAcceptance' ? '' : value,
                      queue: value === 'pendingAcceptance' ? value : '', state: '', waitingFor: '' })
                  }}>
                    <option value="">Tất cả</option>
                    <option value="SUBMITTED">Fast Track đã trình</option>
                    <option value="pendingAcceptance">Chờ Giám sát nghiệm thu</option>
                    {acceptanceStates.slice(1).map(key => <option key={key} value={key}>{packageStates[key]}</option>)}
                  </select>
                </label>}
                <PackageSortSelect value={sort} onChange={value => updateFilters({ sort: value })} />
              </div>
              {waitingOnly && <p className="repair-muted">Chờ Giám sát</p>}
            </div>
            {list.isPending && <div className="repair-pad"><SkeletonLayout variant="table" /></div>}
            {list.error && <div className="repair-pad"><ErrorState title="Không tải được danh sách gói sửa chữa" message={beErrorText(list.error)} onRetry={retry} /></div>}
            {rows.length > 0 ? (
                <table className="repair-table repairs-table" aria-label={title}>
                  <thead><tr>
                    <th scope="col" className="repair-stt pm-stt-col">STT</th><th scope="col" className="repair-record">Gói sửa chữa</th>
                    <th scope="col">Phiên bản</th><th scope="col" className="repair-status">Trạng thái</th>
                    <th scope="col">Tuyến và loại gói</th><th scope="col">Mở</th>
                  </tr></thead>
                  <tbody>{rows.map((row, index) => {
                    const query = new URLSearchParams({ projectId, source: 'r4' })
                    if (history) query.set('tab', 'history')
                    const label = displayCode(row.packageCode) ?? 'Gói sửa chữa'
                    const target = {
                      to: `/sup/acceptance/${encodeURIComponent(row.packageId)}?${query}`,
                      state: {
                        acceptanceListPath: location.pathname, acceptanceListSearch: params.toString(), acceptanceCursor: cursor,
                        repairPackage: { projectId, id: row.packageId, code: row.packageCode,
                          revision: row.revision, planRevisionId: row.planRevisionId },
                      },
                    }
                    return <tr key={row.packageId}>
                      <td className="repair-stt pm-stt-col">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                      <th scope="row"><Link id={'acceptance-code-' + row.packageId} className="repair-id" {...target}
                        onClick={rememberRow}>{label}</Link></th>
                      <td className="repair-meta"><span className="min-[841px]:sr-only">Phiên bản · </span>{row.round != null ? 'Vòng ' + row.round : row.revision != null ? 'Bản ' + row.revision : '—'}</td>
                      <td className="repair-status"><SupervisorPackageStatus value={row.state}
                        label={!history && row.waitingFor ? waitingLabels[row.waitingFor] : undefined} /></td>
                      <td className="repair-meta"><PackageListScope projectId={projectId} row={row} /></td>
                      <td className="repair-open"><Link id={'acceptance-open-' + row.packageId} className="repair-button" {...target}
                        onClick={rememberRow} aria-label={`Xem hồ sơ ${label}`}>Mở</Link></td>
                    </tr>
                  })}</tbody>
                </table>
            ) : !list.error && !list.isPending && <div className="repair-pad">{(list.data?.nextCursor || cursor.previous)
              ? <p>{waitingOnly ? 'Trang này không có gói chờ Giám sát.' : 'Trang này không có gói phù hợp.'}</p>
              : filtered
                ? <NoSearchResultsState onReset={() => updateFilters({ search: '', q: '', kind: '', state: '', status: '', waitingFor: '', queue: '' })} />
                : <EmptyState title={history ? 'Dự án chưa có gói đã đóng' : 'Dự án chưa có gói nghiệm thu'} />}</div>}
            {!list.error && !list.isPending && <div className="repair-pad"><PmCursorPagination state={cursor} nextCursor={list.data?.nextCursor}
              rowCount={rows.length} pending={list.isFetching} onChange={(_, target) => setCursor(target)} /></div>}
          </section>}
    </div>
  )
}

export function SupervisorPackageStatus({ value, label }: { value?: string | null; label?: string }) {
  const tone = value === 'RETURNED' ? 'warn' : value === 'APPROVED' || value === 'CLOSED' ? 'good' : 'info'
  return <span className="repair-badge" data-tone={tone}>{label ?? (value ? packageStates[value] ?? value : '—')}</span>
}
