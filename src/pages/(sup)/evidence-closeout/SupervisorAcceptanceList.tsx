import { useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../../components/arc/button/button'
import { EmptyState, ErrorState, NoSearchResultsState, SelectProjectState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { pm12QueryOptions, selectPm12Session } from '../../../api/pm12'
import { useShallow } from 'zustand/react/shallow'
import { createPmCursor, PmCursorPagination, resetPmCursor } from '../../../components/ui/PmListControls'
import { RoleCode } from '../../../types/enums'
import { submissionKey, supervisorPackageService } from '../../../api/services/supervisorPackageService'
import { useAuthStore } from '../../../store/authStore'
import { beErrorText } from './acceptanceLabels'
import '../../(pm)/repair-proposals/repairPackageLayout.css'

export const packageStates: Record<string, string> = {
  SUBMITTED: 'Đã trình', RETURNED: 'Đã trả lại', APPROVED: 'Đã duyệt',
  DISPATCHED: 'Đang theo dõi thi công', CLOSED: 'Đã đóng', WITHDRAWN: 'Đã rút',
}

const idPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const pageSize = 25

export function packageKind(row: { kind?: string | null }, fastTrackCount = 0) {
  if (row.kind === 'FAST_TRACK_ONLY') return 'Chỉ Fast Track'
  if (row.kind === 'NORMAL') return fastTrackCount ? 'Hỗn hợp' : 'Có sửa thường'
  return '—'
}

export function SupervisorAcceptanceList() {
  const session = useAuthStore(useShallow(selectPm12Session))
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const scope = `${session?.[0]}:${session?.[1]}`
  const canRead = session?.[2] === RoleCode.SUPERVISOR
  const requestedProject = params.get('projectId') ?? ''
  // OfficeLayout validates the header selection against the session's project catalog.
  const projectId = idPattern.test(requestedProject) ? requestedProject.toLowerCase() : ''
  const search = params.get('q')?.slice(0, 255) ?? ''
  const keyword = search.trim()
  const requestedStatus = params.get('status') ?? ''
  const status = Object.prototype.hasOwnProperty.call(packageStates, requestedStatus) ? requestedStatus : ''
  const filtered = !!(keyword || status)
  const criteria = JSON.stringify([session, projectId, keyword, status])
  const [stored, setCursor] = useState(() => createPmCursor(criteria))
  const activeCriteria = useRef(criteria)
  const cursor = activeCriteria.current === criteria ? resetPmCursor(stored, criteria) : createPmCursor(criteria)
  activeCriteria.current = criteria

  const submissionsKey = submissionKey(scope, projectId)
  const submissions = useInfiniteQuery({
    queryKey: submissionsKey,
    enabled: canRead && !!projectId && !filtered,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => supervisorPackageService.list(projectId, pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    retry: false,
  })
  const results = useQuery({
    ...pm12QueryOptions(canRead && projectId && filtered ? session : null, 'SearchOperationsPackages', {
      projectId, search: keyword || undefined, state: status || undefined, cursor: cursor.cursor, limit: pageSize,
    }),
    // W27 and W31 invalidate the W24 cache. Re-read the search page on return from detail.
    refetchOnMount: 'always',
    select: page => {
      const items = (page.items ?? []).map(row => {
        if (!row.packageId || !idPattern.test(row.packageId) || row.projectId?.toLowerCase() !== projectId) {
          throw new Error('Danh sách chứa gói thiếu mã hoặc sai phạm vi dự án.')
        }
        return { ...row, packageId: row.packageId }
      })
      return { ...page, items }
    },
  })
  const rows = filtered ? results.data?.items ?? [] : submissions.data?.pages.flatMap(page => page.items) ?? []
  const list = filtered ? results : submissions
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.state) counts.set(row.state, (counts.get(row.state) ?? 0) + 1)
  }
  const closed = counts.get('CLOSED') ?? 0

  function updateFilters(patch: Partial<Record<'q' | 'status', string>>) {
    setCursor(createPmCursor(''))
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
    if (filtered) {
      if (response?.status === 400 && cursor.cursor) setCursor(createPmCursor(criteria))
      else void results.refetch()
    } else if (response?.status === 400) {
      void queryClient.resetQueries({ queryKey: submissionsKey, exact: true })
    } else if (submissions.isFetchNextPageError) {
      void submissions.fetchNextPage()
    } else {
      void submissions.refetch()
    }
  }

  return (
    <div className="repair-package repair-stack">
      <header className="repair-heading">
        <h1>Bản trình và nghiệm thu</h1>
        <Link className="repair-button" to={'/sup/acceptance?' + new URLSearchParams({
          source: 'legacy', ...(projectId && { projectId }),
        })}>Hồ sơ cũ</Link>
      </header>
      {!canRead ? <ErrorState title="Cần quyền Giám sát" message="Tài khoản hiện tại không có quyền xem danh sách nghiệm thu." />
        : !projectId ? <SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem bản trình và nghiệm thu." />
        : <div className="repair-layout">
          <section className="repair-panel" aria-label="Các bản trình của dự án">
            <div className="repair-section-head"><h2>{list.isPending || list.error ? 'Bản trình' : rows.length + ' gói đã tải'}</h2>
            <div className="grid w-full gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Tìm mã gói, vụ việc hoặc lỗi
            <input className="rounded-lg border bg-[var(--rg-surface)] p-2" type="search" value={search} maxLength={255}
              onChange={e => updateFilters({ q: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">Trạng thái
            <select className="rounded-lg border bg-[var(--rg-surface)] p-2" value={status}
              onChange={e => updateFilters({ status: e.target.value })}>
              <option value="">Tất cả</option>
              {Object.entries(packageStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
            </div></div>
            {list.isPending && <div className="repair-pad"><SkeletonLayout variant="table" /></div>}
            {list.error && <div className="repair-pad"><ErrorState title="Không tải được bản trình" message={beErrorText(list.error)} onRetry={retry} /></div>}
            {rows.length > 0 ? (
                <table className="repair-table" aria-label="Bản trình và nghiệm thu">
                  <thead><tr>
                    <th scope="col" className="repair-stt">STT</th><th scope="col" className="repair-record">Gói sửa chữa</th>
                    <th scope="col">Phiên bản</th><th scope="col" className="repair-status">Trạng thái</th>
                    <th scope="col">Loại gói</th><th scope="col">Mở</th>
                  </tr></thead>
                  <tbody>{rows.map((row, index) => {
                    const review = row.kind === 'NORMAL' && row.state === 'SUBMITTED'
                    const query = new URLSearchParams({ projectId, source: 'r4' })
                    const target = { to: `/sup/${review ? 'proposals' : 'acceptance'}/${encodeURIComponent(row.packageId)}?${query}`, state: { acceptanceListSearch: params.toString() } }
                    return <tr key={row.packageId}>
                      <td className="repair-stt">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                      <th scope="row"><Link className="repair-id" {...target}>{row.packageId}</Link></th>
                      <td className="repair-meta"><span className="break-all">{row.planRevisionId ?? '—'}</span></td>
                      <td className="repair-status"><SupervisorPackageStatus value={row.state} /></td>
                      <td className="repair-meta">{packageKind(row)}</td>
                      <td className="repair-open"><Link className="repair-button" {...target}
                        aria-label={`${review ? 'Xét bản trình' : 'Xem hồ sơ'} ${row.packageId}`}>Mở</Link></td>
                    </tr>
                  })}</tbody>
                </table>
            ) : !list.error && !list.isPending && <div className="repair-pad">{filtered
              ? <NoSearchResultsState onReset={() => updateFilters({ q: '', status: '' })} />
              : <EmptyState title="Dự án chưa có bản trình" />}</div>}
            {filtered && !list.error && !list.isPending && <div className="repair-pad"><PmCursorPagination state={cursor} nextCursor={results.data?.nextCursor}
              rowCount={rows.length} pending={results.isFetching} onChange={(_, target) => setCursor(target)} /></div>}
            {!filtered && submissions.hasNextPage && <div className="repair-pad"><Button variant="secondary" disabled={submissions.isFetching}
              onClick={() => void submissions.fetchNextPage()}>
              {submissions.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm bản trình'}
            </Button></div>}
          </section>
          {!list.isPending && !list.error && <aside className="repair-panel repair-pad repair-stack">
            <h2>Tiến độ nghiệm thu</h2>
            <div className="repair-between"><span>Đã nghiệm thu trong các gói đã tải</span><strong>{closed}/{rows.length}</strong></div>
            <progress className="repair-meter" value={closed} max={Math.max(1, rows.length)} aria-label="Đã nghiệm thu trong các gói đã tải" />
            {[...counts].map(([value, count]) => <div className="repair-between" key={value}>
              <SupervisorPackageStatus value={value} /><strong>{count}</strong>
            </div>)}
          </aside>}
        </div>}
    </div>
  )
}

export function SupervisorPackageStatus({ value }: { value?: string | null }) {
  const tone = value === 'RETURNED' ? 'warn' : value === 'APPROVED' || value === 'CLOSED' ? 'good' : 'info'
  return <span className="repair-badge" data-tone={tone}>{value ? packageStates[value] ?? value : '—'}</span>
}
