import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12QueryOptions, selectPm12Session, type RoutingOperationsItem, type VerificationOperationsItem } from '../../../api/pm12'
import { caseProblem, caseProblemCode, isCaseId } from '../../../api/services/verificationCaseService'
import { readOfficeProjectIds } from '../../../components/layout/officeProjectScope'
import { Button } from '../../../components/ui/Button'
import { RgInput, RgSelect } from '../../../components/ui/FormControls'
import { createPmCursor, PmCursorPagination, PmListToolbar, resetPmCursor } from '../../../components/ui/PmListControls'
import { RoleCode } from '../../../types/enums'
import { useAuthStore } from '../../../store/authStore'
import { RoutingCaseDetail, VerificationCaseDetail, CaseLocation } from './OperationsCaseDetail'
import './caseWorkspace.css'

const PAGE_SIZE = 20
const statusOptions = [
  { value: 'ALL', label: 'Mọi trạng thái' }, { value: 'OPEN', label: 'Đang mở' },
  { value: 'AWAITING_EVIDENCE', label: 'Chờ bổ sung' }, { value: 'CONCLUDED', label: 'Đã kết luận' },
  { value: 'LINKED', label: 'Đã gộp' },
]
const historyOptions = [
  { value: 'ACTIVE', label: 'Hiện hành' } as const, { value: 'HISTORICAL', label: 'Lịch sử' } as const,
  { value: 'ALL', label: 'Hiện hành và lịch sử' } as const,
]

type Row = RoutingOperationsItem & VerificationOperationsItem
const caseStatus: Record<string, string> = {
  OPEN: 'Đang mở', AWAITING_EVIDENCE: 'Chờ bổ sung', CONCLUDED: 'Đã kết luận',
  LINKED: 'Đã gộp', AWAITING_ROUTING: 'Chờ định tuyến',
}
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
function queueDate(value?: string) {
  const date = value ? Date.parse(value) : NaN
  return Number.isFinite(date) ? dateFormat.format(date) : '—'
}

function dayStart(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    ? `${value}T00:00:00+07:00` : undefined
}

function Code({ value, title }: { value?: string | null; title: string }) {
  return <span className="block break-all font-mono text-xs">{value?.trim() ? `${title} ${value}` : title}</span>
}

function PointProgress({ points }: { points: Row[] }) {
  const ready = points.filter(point => point.ready).length
  return <div className="case-point-progress">
    <strong>{ready} / {points.length}</strong>
    <small>điểm trên trang sẵn sàng</small>
    <span className="case-point-meter" aria-hidden="true">
      {points.map(point => <i key={`${point.reportId}:${point.pointId}`} data-ready={point.ready || undefined} />)}
    </span>
  </div>
}

export function OperationsCaseInbox({ workspaceLinks }: { workspaceLinks?: ReactNode }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const supervisor = session?.[2] === RoleCode.SUPERVISOR
  const pm = session?.[2] === RoleCode.PROJECT_MANAGER
  const location = useLocation()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState('')
  const projectId = readOfficeProjectIds(location.pathname, location.search)[0]?.toLowerCase() ?? ''
  const caseId = params.get('caseId')
  const reportId = params.get('reportId')
  const pointId = params.get('pointId')
  const listHeading = useRef<HTMLHeadingElement>(null)
  const listScroll = useRef(0)
  const previousCase = useRef(caseId)
  useLayoutEffect(() => {
    if (!caseId && previousCase.current) {
      listHeading.current?.focus({ preventScroll: true })
      window.scrollTo(0, listScroll.current)
    }
    previousCase.current = caseId
  }, [caseId])
  const history = historyOptions.find(option => option.value === params.get('history'))?.value ?? 'ACTIVE'
  const status = statusOptions.find(option => option.value === params.get('status'))?.value ?? 'ALL'
  const route = params.get('routeFilter')
  const routeId = isCaseId(route) ? route : undefined
  const from = dayStart(params.get('from'))
  const to = dayStart(params.get('to'))
  const invalidCriteria = !supervisor && (!!route && !routeId || !!from && !!to && from >= to)
  const search = params.get('q') ?? ''
  const [serverSearch, setServerSearch] = useState(search.trim())
  useEffect(() => {
    const timeout = window.setTimeout(() => setServerSearch(search.trim()), 250)
    return () => window.clearTimeout(timeout)
  }, [search])
  const waitingSearch = serverSearch !== search.trim()
  const operation = supervisor ? 'searchRoutingInbox' : 'searchProjectVerificationInbox'
  const key = JSON.stringify([session, operation, projectId, serverSearch, history, status, routeId, from, to])
  const [cursorState, setCursor] = useState(() => createPmCursor(key))
  const cursor = resetPmCursor(cursorState, key)
  const routing = useQuery({
    ...pm12QueryOptions(supervisor && !waitingSearch ? session : null, 'searchRoutingInbox', {
      search: serverSearch, limit: PAGE_SIZE, cursor: cursor.cursor,
    }),
  })
  const verification = useQuery({
    ...pm12QueryOptions(pm && !invalidCriteria && !waitingSearch ? session : null, 'searchProjectVerificationInbox', {
      projectId, search: serverSearch, history, status: status === 'ALL' ? undefined : status,
      routeId, from, to, limit: PAGE_SIZE, cursor: cursor.cursor,
    }),
  })
  const queue = supervisor ? routing : verification
  const rows: Row[] = queue.data?.items ?? []
  const invalidRow = rows.some(row => !isCaseId(row.caseId) || !isCaseId(row.reportId) ||
    (supervisor ? row.state !== 'AWAITING_ROUTING' : row.projectId !== projectId || !isCaseId(row.pointId)))
  const pendingPoints = pm ? rows.filter(row => !row.isHistorical && row.ready === false) : []
  const groupedRows = new Map<string, Row[]>()
  rows.forEach(row => {
    const groupKey = supervisor ? `${row.caseId}:${row.reportId}` : `${row.caseId}:${!!row.isHistorical}`
    const group = groupedRows.get(groupKey)
    if (group) group.push(row)
    else groupedRows.set(groupKey, [row])
  })
  const listUrl = new URLSearchParams(params)
  for (const name of ['caseId', 'reportId', 'pointId', 'record', 'historicalRecord']) listUrl.delete(name)
  const updating = waitingSearch || queue.isFetching && !queue.data
  const showPriority = pendingPoints.length > 0 && !queue.isError && !invalidRow && !invalidCriteria && !updating
  const invalidCursor = caseProblemCode(queue.error) === 'invalid_cursor'
  const listTitle = supervisor ? 'Định tuyến phản ánh' : 'Xác minh phản ánh'
  const changeFilter = (name: string, value: string) => {
    setNotice('')
    setCursor(createPmCursor(key))
    const next = new URLSearchParams(listUrl)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  async function refreshInbox(message?: string) {
    setCursor(createPmCursor(key))
    await queryClient.cancelQueries({ queryKey: ['pm12', ...(session ?? []), operation] })
    await queryClient.invalidateQueries({
      queryKey: ['pm12', ...(session ?? []), operation], refetchType: 'none',
    })
    if (supervisor) {
      await queryClient.fetchQuery(pm12QueryOptions(session, 'searchRoutingInbox', { search: serverSearch, limit: PAGE_SIZE }))
    } else {
      await queryClient.fetchQuery(pm12QueryOptions(session, 'searchProjectVerificationInbox', {
        projectId, search: serverSearch, history, status: status === 'ALL' ? undefined : status,
        routeId, from, to, limit: PAGE_SIZE,
      }))
    }
    if (message) setNotice(message)
  }

  function rowUrl(row: Row, includePoint = true) {
    const next = new URLSearchParams(listUrl)
    next.set('record', 'operations')
    if (row.caseId) next.set('caseId', row.caseId)
    if (row.reportId && (supervisor || includePoint)) next.set('reportId', row.reportId)
    if (row.pointId && includePoint) next.set('pointId', row.pointId)
    if (row.isHistorical) next.set('historicalRecord', '1')
    return '?' + next.toString()
  }

  function rememberListScroll() {
    listScroll.current = window.scrollY
  }

  if (!session || !supervisor && !pm) return null
  if (caseId) {
    const back = { pathname: location.pathname, search: listUrl.toString() }
    const invalidPoint = (reportId !== null && !isCaseId(reportId)) ||
      (pointId !== null && (!isCaseId(pointId) || !reportId))
    return (
      <section className="case-workspace space-y-4">
        <Link className="rg-row-title inline-block" to={back} replace>← {listTitle}</Link>
        {!isCaseId(caseId) || (supervisor ? !isCaseId(reportId) : !isCaseId(projectId) || invalidPoint) ?
          <p role="alert">Kiểm tra lại hồ sơ, phản ánh, điểm xác minh và dự án.</p> :
          supervisor && reportId ?
            <RoutingCaseDetail key={`${caseId}:${reportId}`} session={session} caseId={caseId} reportId={reportId} onRefreshInbox={refreshInbox} /> :
            <VerificationCaseDetail key={JSON.stringify([projectId, caseId, reportId, pointId, params.get('historicalRecord')])} session={session} projectId={projectId}
              caseId={caseId} pointId={pointId} reportId={reportId} historical={params.get('historicalRecord') === '1'} onRefreshInbox={refreshInbox} />}
      </section>
    )
  }

  return (
    <section className="case-workspace space-y-[18px]" aria-labelledby="operations-inbox-title">
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 id="operations-inbox-title" ref={listHeading} tabIndex={-1} className="case-workspace-title">{listTitle}</h1>
          {supervisor && <p className="case-workspace-meta mt-1">Hàng chờ chưa định tuyến của công ty</p>}
        </div>
        {workspaceLinks}
      </header>
      {notice && <p role="status">{notice}</p>}
      {pm && !isCaseId(projectId) ? <p>Chọn dự án trong bộ chọn ở đầu trang để xem hàng chờ.</p> :
        <div className={showPriority ? 'case-split' : undefined}>
        <div className="case-panel case-list">
          <div className="case-list-tools space-y-3">
            <PmListToolbar search={{ value: search, onValueChange: value => changeFilter('q', value),
              label: 'Tìm mã hồ sơ hoặc phản ánh', placeholder: 'Mã 5 ký tự hoặc toàn bộ / một phần UUID' }}>
              {pm && <>
                <RgSelect label="Trạng thái" value={status} options={statusOptions} onValueChange={v => changeFilter('status', v)} />
                <RgSelect label="Phạm vi" value={history} options={historyOptions} onValueChange={v => changeFilter('history', v)} />
              </>}
            </PmListToolbar>
            {pm && <details open={route || from || to ? true : undefined}>
              <summary className="cursor-pointer">Lọc theo tuyến và thời gian</summary>
              <div className="mt-2 flex flex-wrap items-end gap-2.5">
                <label className="grid gap-1 text-sm">Mã tuyến (UUID)
                  <RgInput value={route ?? ''} maxLength={36} onChange={event => changeFilter('routeFilter', event.target.value)} />
                </label>
                <label className="grid gap-1 text-sm">Từ ngày
                  <RgInput type="date" value={params.get('from') ?? ''} onChange={event => changeFilter('from', event.target.value)} />
                </label>
                <label className="grid gap-1 text-sm">Trước ngày
                  <RgInput type="date" value={params.get('to') ?? ''} onChange={event => changeFilter('to', event.target.value)} />
                </label>
              </div>
            </details>}
          </div>
          {invalidCriteria ? <p className="case-list-message" role="alert">Kiểm tra mã tuyến và khoảng ngày.</p> : updating ? <p className="case-list-message" role="status">Đang tải hàng chờ…</p>
            : queue.isError || invalidRow ? <div role="alert" className="case-list-message space-y-2">
              <p>{invalidRow ? 'Máy chủ trả mục ngoài phạm vi hoặc thiếu mã hồ sơ.' : caseProblem(queue.error)}</p>
              <Button size="sm" variant="outline" onClick={() => {
                if (invalidCursor && cursor.cursor) setCursor(createPmCursor(key))
                else void queue.refetch()
              }}>{invalidCursor ? 'Về trang đầu' : 'Thử lại'}</Button>
            </div> : <>
              {!rows.length && <p className="case-list-message">{queue.data?.nextCursor ? 'Trang này chưa có mục. Chuyển trang để xem tiếp.' : 'Không có mục phù hợp trong hàng chờ.'}</p>}
              {!!rows.length && <table className="case-list-table">
                <caption className="sr-only">{listTitle}, cũ trước</caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-10 py-2">STT</th>
                    <th scope="col">{supervisor ? 'Hồ sơ và báo cáo' : 'Hồ sơ'}</th>
                    {pm && <th scope="col" className="case-list-wide case-list-progress">Tiến độ</th>}
                    <th scope="col" className="hidden w-36 py-2 lg:table-cell">Vào hàng chờ</th>
                    <th scope="col" className="w-24 py-2 sm:w-40">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(groupedRows, ([groupKey, [row, ...otherPoints]], index) => <tr key={groupKey}>
                    <td className="case-list-stt">{(supervisor ? cursor.offset : 0) + index + 1}</td>
                    <td>
                      <Link to={rowUrl(row, false)} onClick={rememberListScroll} className="rg-row-title inline-block text-[var(--accent-ink)]">
                        <Code value={row.caseCode} title="Hồ sơ" />
                        {supervisor && <Code value={row.reportCode} title="Phản ánh" />}
                      </Link>
                      {pm && <details className="mt-1">
                        <summary className="cursor-pointer">{1 + otherPoints.length} điểm trên trang</summary>
                        <ul className="space-y-2 pt-1">
                          {[row, ...otherPoints].map(point => <li key={`${point.reportId}:${point.pointId}`}>
                            <Link to={rowUrl(point)} onClick={rememberListScroll} className="rg-row-title block">
                              <Code value={point.reportCode} title="Phản ánh" />
                              <Code value={point.pointId} title="Điểm" />
                            </Link>
                          </li>)}
                        </ul>
                      </details>}
                      <span className="block text-xs text-[var(--text-secondary)] lg:hidden">{queueDate(row.queuedAt)}</span>
                    </td>
                    {pm && <td className="case-list-wide case-list-progress">
                      {!row.isHistorical && <PointProgress points={[row, ...otherPoints]} />}
                    </td>}
                    <td className="hidden py-3 lg:table-cell">{queueDate(row.queuedAt)}</td>
                    <td>
                      <span className="case-state" data-state={row.isHistorical ? undefined : row.state ?? row.status}>
                        {row.isHistorical ? 'Lịch sử' : caseStatus[row.state ?? row.status ?? ''] ?? row.status ?? '—'}
                      </span>
                      {pm && !row.isHistorical && <div className="case-list-narrow mt-1">
                        <PointProgress points={[row, ...otherPoints]} />
                      </div>}
                      {supervisor && <CaseLocation point={row.point} />}
                    </td>
                  </tr>)}
                </tbody>
              </table>}
              <div className="case-list-pagination"><PmCursorPagination state={cursor} rowCount={rows.length} nextCursor={queue.data?.nextCursor}
                pending={queue.isFetching} onChange={(source, target) => setCursor(previous =>
                  resetPmCursor(previous, key).queryKey === source.queryKey &&
                  resetPmCursor(previous, key).cursor === source.cursor ? target : previous)} /></div>
            </>}
        </div>
        {showPriority &&
          <aside className="case-panel space-y-2" aria-labelledby="case-priority-heading">
            <h2 id="case-priority-heading">Điểm cần xử lý</h2>
            <p className="case-workspace-meta">{pendingPoints.length} điểm trên trang</p>
            <ol className="case-priority-list">
              {pendingPoints.map((point, index) => <li key={`${point.caseId}:${point.reportId}:${point.pointId}`}>
                <span className="case-list-stt">{index + 1}</span>
                <Link to={rowUrl(point)} onClick={rememberListScroll} className="rg-row-title block py-2">
                  <Code value={point.reportCode} title="Phản ánh" />
                  <Code value={point.pointId} title="Điểm" />
                  <Code value={point.caseCode} title="Hồ sơ" />
                </Link>
              </li>)}
            </ol>
          </aside>}
        </div>}
    </section>
  )
}
