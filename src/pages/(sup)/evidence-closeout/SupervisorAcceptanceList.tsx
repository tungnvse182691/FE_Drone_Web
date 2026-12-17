import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, NoSearchResultsState, SelectProjectState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { pm12QueryOptions, selectPm12Session } from '../../../api/pm12'
import { useShallow } from 'zustand/react/shallow'
import { createPmCursor, PmCursorPagination, resetPmCursor, type PmCursorState } from '../../../components/ui/PmListControls'
import { RoleCode } from '../../../types/enums'
import { useAuthStore } from '../../../store/authStore'
import { beErrorText } from './acceptanceLabels'
import { control, displayCode } from '../../(pm)/repair-proposals/pmRepairControls'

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
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const canRead = session?.[2] === RoleCode.SUPERVISOR
  const requestedProject = params.get('projectId') ?? ''
  // OfficeLayout validates the header selection against the session's project catalog.
  const projectId = idPattern.test(requestedProject) ? requestedProject.toLowerCase() : ''
  const search = (params.get('search') ?? params.get('q') ?? '').slice(0, 255)
  const keyword = search.trim()
  const requestedStatus = params.get('state') ?? params.get('status') ?? ''
  const status = Object.prototype.hasOwnProperty.call(packageStates, requestedStatus) ? requestedStatus : ''
  // Dashboard links use state for the queue; the list's status filter shows every matching package.
  const waitingOnly = params.get('waitingFor') === 'SUPERVISOR' ||
    (params.has('state') && (status === 'SUBMITTED' || status === 'DISPATCHED'))
  const filtered = !!(keyword || status || waitingOnly)
  const criteria = JSON.stringify([session, projectId, keyword, status, waitingOnly])
  const cursor = resetPmCursor(location.state?.acceptanceCursor ?? createPmCursor(criteria), criteria)
  const setCursor = (next: PmCursorState) => setParams(params, { replace: true, state: { acceptanceCursor: next } })

  const list = useQuery({
    ...pm12QueryOptions(canRead && projectId ? session : null, 'SearchOperationsPackages', {
      projectId, search: keyword || undefined, state: status || undefined, cursor: cursor.cursor, limit: pageSize,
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
  // PM13 exposes waitingFor on each row, while state and search are server filters.
  const rows = list.error ? [] : (list.data?.items ?? []).filter(row => !waitingOnly || row.waitingFor === 'SUPERVISOR')
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.state) counts.set(row.state, (counts.get(row.state) ?? 0) + 1)
  }
  const closed = counts.get('CLOSED') ?? 0

  function updateFilters(patch: Partial<Record<'q' | 'search' | 'state' | 'status' | 'waitingFor', string>>) {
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
        <h1>Bản trình và nghiệm thu</h1>
        <Link className="repair-button" to={'/sup/acceptance?' + new URLSearchParams({
          source: 'legacy', ...(projectId && { projectId }),
        })}>Hồ sơ cũ</Link>
      </header>
      {!canRead ? <ErrorState title="Cần quyền Giám sát" message="Tài khoản hiện tại không có quyền xem danh sách nghiệm thu." />
        : !projectId ? <SelectProjectState description="Chọn một dự án trên thanh đầu trang để xem bản trình và nghiệm thu." />
        : <div className="repair-layout">
          <section className="repair-panel" aria-label="Các bản trình của dự án">
            <div className="repair-section-head">
              <h2>{list.isPending || list.error ? 'Bản trình' : rows.length + ' gói trên trang'}</h2>
              <div className="grid w-full gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm">Tìm mã gói, hồ sơ hoặc lỗi
                  <input className={control} type="search" value={search} maxLength={255}
                    onChange={e => updateFilters({ search: e.target.value, q: '' })} />
                </label>
                <label className="grid gap-1 text-sm">Trạng thái
                  <select className={control} value={status}
                    onChange={e => updateFilters({ status: e.target.value, state: '', waitingFor: '' })}>
                    <option value="">Tất cả</option>
                    {Object.entries(packageStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
              </div>
              {waitingOnly && <p className="repair-muted">Chờ Giám sát</p>}
            </div>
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
                    const label = displayCode(row.packageCode) ?? 'Gói sửa chữa'
                    const target = {
                      to: `/sup/${review ? 'proposals' : 'acceptance'}/${encodeURIComponent(row.packageId)}?${query}`,
                      state: {
                        acceptanceListSearch: params.toString(), acceptanceCursor: cursor,
                        repairPackage: { projectId, id: row.packageId, code: row.packageCode,
                          revision: row.revision, planRevisionId: row.planRevisionId },
                      },
                    }
                    return <tr key={row.packageId}>
                      <td className="repair-stt">{String(cursor.offset + index + 1).padStart(2, '0')}</td>
                      <th scope="row"><Link className="repair-id" {...target}>{label}</Link></th>
                      <td className="repair-meta"><span className="min-[841px]:sr-only">Phiên bản · </span>{row.round != null ? 'Vòng ' + row.round : row.revision != null ? 'Bản ' + row.revision : '—'}</td>
                      <td className="repair-status"><SupervisorPackageStatus value={row.state} label={row.waitingFor === 'SUPERVISOR'
                        ? review ? 'Chờ Giám sát' : row.state === 'DISPATCHED' ? 'Chờ xác nhận cuối' : undefined : undefined} /></td>
                      <td className="repair-meta"><span className="min-[841px]:sr-only">Loại gói · </span>{packageKind(row)}</td>
                      <td className="repair-open"><Link className="repair-button" {...target}
                        aria-label={`${review ? 'Xét bản trình' : 'Xem hồ sơ'} ${label}`}>Mở</Link></td>
                    </tr>
                  })}</tbody>
                </table>
            ) : !list.error && !list.isPending && <div className="repair-pad">{waitingOnly && (list.data?.nextCursor || cursor.previous)
              ? <p>Trang này không có gói chờ Giám sát.</p>
              : filtered
                ? <NoSearchResultsState onReset={() => updateFilters({ search: '', q: '', state: '', status: '', waitingFor: '' })} />
                : <EmptyState title="Dự án chưa có bản trình" />}</div>}
            {!list.error && !list.isPending && <div className="repair-pad"><PmCursorPagination state={cursor} nextCursor={list.data?.nextCursor}
              rowCount={rows.length} pending={list.isFetching} onChange={(_, target) => setCursor(target)} /></div>}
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

export function SupervisorPackageStatus({ value, label }: { value?: string | null; label?: string }) {
  const tone = value === 'RETURNED' ? 'warn' : value === 'APPROVED' || value === 'CLOSED' ? 'good' : 'info'
  return <span className="repair-badge" data-tone={tone}>{label ?? (value ? packageStates[value] ?? value : '—')}</span>
}
