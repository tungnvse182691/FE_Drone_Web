import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { pm12QueryOptions, selectPm12Session, type RoutingOperationsItem, type VerificationOperationsItem } from '../../../api/pm12'
import { caseProblem, caseProblemCode, isCaseId } from '../../../api/services/verificationCaseService'
import { readOfficeProjectIds } from '../../../components/layout/officeProjectScope'
import { Button } from '../../../components/ui/Button'
import { RgInput, RgSelect } from '../../../components/ui/FormControls'
import { createPmCursor, PmCursorPagination, PmListToolbar, resetPmCursor } from '../../../components/ui/PmListControls'
import { RoleCode } from '../../../types/enums'
import { useAuthStore } from '../../../store/authStore'
import { RoutingCaseDetail, VerificationCaseDetail } from './OperationsCaseDetail'
import { CaseReportProgressPanel } from './CaseReportProgressPanel'
import { ReporterPhoto } from './ReporterPhoto'
import { inboxSortOptions } from './caseSortOptions'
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

const readinessOptions = [
  { value: '', label: 'Tất cả điểm' }, { value: 'false', label: 'Chờ xác minh' }, { value: 'true', label: 'Sẵn sàng' },
]

type Row = RoutingOperationsItem & VerificationOperationsItem
const caseStatus: Record<string, string> = {
  OPEN: 'Đang mở', AWAITING_EVIDENCE: 'Chờ bổ sung', CONCLUDED: 'Đã kết luận',
  LINKED: 'Đã gộp', AWAITING_ROUTING: 'Chờ định tuyến',
}
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
function queueDate(value?: string) {
  const date = value ? Date.parse(value) : NaN
  return Number.isFinite(date) ? dateFormat.format(date) : '—'
}

function dayStart(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    ? `${value}T00:00:00+07:00` : undefined
}

function Code({ value, title }: { value?: string | null; title: string }) {
  return <span className="block break-all text-xs">{value?.trim() ? `${title} ${value}` : title}</span>
}

const advancedFields = ['routeFilter', 'from', 'to', 'history', 'status'] as const
type AdvancedFilters = Partial<Record<(typeof advancedFields)[number], string>>

function VerificationFilters({ params, apply }: { params: URLSearchParams; apply: (filters: AdvancedFilters) => void }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<AdvancedFilters>({})
  const labels = { routeFilter: 'Mã tuyến', from: 'Từ ngày', to: 'Trước ngày', history: 'Phạm vi', status: 'Trạng thái' }
  const chips = advancedFields.flatMap(name => {
    const value = params.get(name)
    if (!value) return []
    const options = name === 'history' ? historyOptions : name === 'status' ? statusOptions : []
    const display = options.find(option => option.value === value)?.label ?? value
    return [<span key={name}>{labels[name]} · {display}</span>]
  })
  const count = chips.length
  const edit = (name: keyof AdvancedFilters, value: string) => setDraft(current => ({ ...current, [name]: value }))
  return <Dialog open={open} onOpenChange={next => {
    if (next) setDraft(Object.fromEntries(advancedFields.map(name => [name, params.get(name) ?? ''])))
    setOpen(next)
  }}>
    <DialogTrigger asChild><button className="btn" type="button">Bộ lọc{count ? ` (${count})` : ''}</button></DialogTrigger>
    {count > 0 && <div className="ux-chips">{chips}</div>}
    <DialogContent className="case-dialog ux-filter" title="Lọc hàng chờ xác minh">
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault()
        apply(draft)
        setOpen(false)
      }}>
        <label className="grid gap-1 text-sm">Mã tuyến (UUID)
          <RgInput value={draft.routeFilter ?? ''} maxLength={36} onChange={event => edit('routeFilter', event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Từ ngày
          <RgInput type="date" value={draft.from ?? ''} onChange={event => edit('from', event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Trước ngày
          <RgInput type="date" value={draft.to ?? ''} onChange={event => edit('to', event.target.value)} />
        </label>
        <RgSelect label="Phạm vi bản ghi" value={draft.history || 'ACTIVE'} options={historyOptions}
          onValueChange={value => edit('history', value === 'ACTIVE' ? '' : value)} />
        <RgSelect label="Trạng thái hồ sơ" value={draft.status || 'ALL'} options={statusOptions}
          onValueChange={value => edit('status', value === 'ALL' ? '' : value)} />
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn" type="button" onClick={() => setDraft({})}>Xóa bộ lọc</button>
          <DialogClose asChild><button className="btn" type="button">Hủy</button></DialogClose>
          <button className="btn btn-primary" type="submit">Áp dụng</button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

export function OperationsCaseInbox({ workspaceLinks }: { workspaceLinks?: ReactNode }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const supervisor = session?.[2] === RoleCode.SUPERVISOR
  const pm = session?.[2] === RoleCode.PROJECT_MANAGER
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState('')
  const projectIds = readOfficeProjectIds(location.pathname, location.search)
  const projectId = pm && projectIds.length === 1 ? projectIds[0].toLowerCase() : ''
  const caseId = params.get('caseId')
  const reportId = params.get('reportId')
  const pointId = params.get('pointId')
  const listHeading = useRef<HTMLHeadingElement>(null)
  const listScroll = useRef(0)
  const openedLink = useRef('')
  const listSection = useRef<HTMLElement>(null)
  const previousCase = useRef(caseId)
  useLayoutEffect(() => {
    if (!caseId && previousCase.current) {
      const link = Array.from(listSection.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])
        .find(item => item.getAttribute('href') === openedLink.current)
      const focusTarget = link && link.getClientRects().length ? link : listHeading.current
      focusTarget?.focus({ preventScroll: true })
      window.scrollTo(0, listScroll.current)
    }
    previousCase.current = caseId
  }, [caseId])
  const history = historyOptions.find(option => option.value === params.get('history'))?.value ?? 'ACTIVE'
  const readyFilter = readinessOptions.find(option => option.value === params.get('ready'))?.value ?? ''
  const ready = readyFilter === '' ? undefined : readyFilter === 'true'
  const sort = inboxSortOptions.find(option => option.value === params.get('sort'))?.value ?? 'queuedAtAsc'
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
  const routingFilters = { search: serverSearch, limit: PAGE_SIZE, sort }
  const verificationFilters = {
    ...routingFilters, projectId, history, ready, status: status === 'ALL' ? undefined : status, routeId, from, to,
  }
  const key = JSON.stringify([session, operation, supervisor ? routingFilters : verificationFilters, search.trim()])
  const [cursorState, setCursor] = useState(() => createPmCursor(key))
  const cursor = resetPmCursor(cursorState, key)
  useEffect(() => setCursor(current => resetPmCursor(current, key)), [key])
  const routing = useQuery({
    ...pm12QueryOptions(supervisor && !waitingSearch ? session : null, 'searchRoutingInbox', {
      ...routingFilters, cursor: cursor.cursor,
    }), staleTime: 0, refetchOnWindowFocus: true,
  })
  const verification = useQuery({
    ...pm12QueryOptions(pm && !invalidCriteria && !waitingSearch ? session : null, 'searchProjectVerificationInbox', {
      ...verificationFilters, cursor: cursor.cursor,
    }), staleTime: 0, refetchOnWindowFocus: true,
  })
  const queue = supervisor ? routing : verification
  const rows: Row[] = queue.data?.items ?? []
  const invalidRow = rows.some(row => !isCaseId(row.caseId) || !isCaseId(row.reportId) ||
    (supervisor ? row.state !== 'AWAITING_ROUTING' : row.projectId !== projectId || !isCaseId(row.pointId) ||
      (ready !== undefined && row.ready !== ready)))
  const pendingPoints = pm ? rows.filter(row => !row.isHistorical && row.ready === false) : []
  const distinctCaseCount = verification.data?.distinctCaseCount
  const listUrl = new URLSearchParams(params)
  for (const name of ['caseId', 'reportId', 'pointId', 'record', 'historicalRecord']) listUrl.delete(name)
  const updating = waitingSearch || queue.isFetching && !queue.data
  const showPriority = pendingPoints.length > 0 && !queue.isError && !invalidRow && !invalidCriteria && !updating
  const invalidCursor = caseProblemCode(queue.error) === 'invalid_cursor'
  const listTitle = supervisor ? 'Định tuyến phản ánh' : 'Xác minh phản ánh'
  const changeFilters = (filters: Record<string, string>, clearAdvanced = false) => {
    const next = new URLSearchParams(listUrl)
    if (clearAdvanced) advancedFields.forEach(name => next.delete(name))
    for (const [name, value] of Object.entries(filters)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    if (next.toString() === listUrl.toString()) return
    setNotice('')
    setCursor(createPmCursor(key))
    setParams(next, { replace: true })
  }
  const changeFilter = (name: string, value: string) => changeFilters({ [name]: value })

  async function refreshInbox(message?: string) {
    setCursor(createPmCursor(key))
    await queryClient.cancelQueries({ queryKey: ['pm12', ...(session ?? []), operation] })
    await queryClient.invalidateQueries({
      queryKey: ['pm12', ...(session ?? []), operation], refetchType: 'none',
    })
    if (supervisor) {
      await queryClient.fetchQuery(pm12QueryOptions(session, 'searchRoutingInbox', routingFilters))
    } else {
      await queryClient.fetchQuery(pm12QueryOptions(session, 'searchProjectVerificationInbox', verificationFilters))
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

  function rememberListScroll(event: MouseEvent<HTMLAnchorElement>) {
    listScroll.current = window.scrollY
    openedLink.current = event.currentTarget.getAttribute('href') ?? ''
  }

  if (!session || !supervisor && !pm) return null
  if (caseId) {
    const back = { pathname: location.pathname, search: listUrl.toString() }
    const invalidPoint = (reportId !== null && !isCaseId(reportId)) ||
      (pointId !== null && (!isCaseId(pointId) || !reportId))
    return (
      <section className="case-workspace case-stack">
        <Link className="case-back" to={back} replace onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !location.state?.fromOperationsInbox) return
          event.preventDefault()
          navigate(-1)
        }}>← {supervisor ? 'Về hàng chờ định tuyến' : listTitle}</Link>
        {!isCaseId(caseId) || (supervisor ? !isCaseId(reportId) : !isCaseId(projectId) || invalidPoint) ?
          <p role="alert">Kiểm tra lại hồ sơ, phản ánh, điểm xác minh và dự án.</p> :
          supervisor && reportId ? <RoutingCaseDetail key={caseId} session={session} caseId={caseId}
          reportId={reportId} onRefreshInbox={refreshInbox} reportPicker={
            <CaseReportProgressPanel session={session} caseId={caseId} title="Phản ánh trong hồ sơ"
              selectedReportId={reportId} reportSearch={id => {
                const next = new URLSearchParams(params)
                next.set('reportId', id)
                return next.toString()
              }} />
          } /> :
            <VerificationCaseDetail key={JSON.stringify([projectId, caseId, reportId, pointId, params.get('historicalRecord')])} session={session} projectId={projectId}
              caseId={caseId} pointId={pointId} reportId={reportId} historical={params.get('historicalRecord') === '1'} onRefreshInbox={refreshInbox} />}
      </section>
    )
  }

  return (
    <section className="case-workspace case-stack" ref={listSection} aria-labelledby="operations-inbox-title">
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
          <div className="case-list-tools ux-toolbar">
            <PmListToolbar search={{ value: search, onValueChange: value => changeFilter('q', value),
              label: 'Tìm mã hồ sơ hoặc phản ánh', placeholder: 'Mã đầy đủ hoặc UUID' }}
              sort={{ value: sort, options: inboxSortOptions, onValueChange: value => changeFilter('sort', value) }} />
            {pm && <div className="case-segment" role="group" aria-label="Mức sẵn sàng của điểm">
              {readinessOptions.map(option => <button key={option.value} type="button" aria-pressed={readyFilter === option.value}
                onClick={() => changeFilter('ready', option.value)}>{option.label}</button>)}
            </div>}
            {pm && <VerificationFilters params={params} apply={filters => changeFilters(filters, true)} />}
          </div>
          {invalidCriteria ? <p className="case-list-message" role="alert">Kiểm tra mã tuyến và khoảng ngày.</p> : updating ? <p className="case-list-message" role="status">Đang tải hàng chờ…</p>
            : queue.isError || invalidRow ? <div role="alert" className="case-list-message space-y-2">
              <p>{invalidRow ? 'Máy chủ trả mục ngoài phạm vi hoặc thiếu mã hồ sơ.' : caseProblem(queue.error)}</p>
              <Button size="sm" variant="outline" onClick={() => {
                if (invalidCursor && cursor.cursor) setCursor(createPmCursor(key))
                else void queue.refetch()
              }}>{invalidCursor ? 'Về trang đầu' : 'Thử lại'}</Button>
            </div> : <>
              {pm && typeof distinctCaseCount === 'number' && Number.isInteger(distinctCaseCount) && distinctCaseCount >= 0 &&
                <p className="case-list-count" role="status">{distinctCaseCount} hồ sơ theo bộ lọc</p>}
              {!rows.length && <p className="case-list-message">{queue.data?.nextCursor ? 'Trang này chưa có mục. Chuyển trang để xem tiếp.' : 'Không có mục phù hợp trong hàng chờ.'}</p>}
              {!!rows.length && <table className={supervisor ? 'case-list-table routing-list-table' : 'case-list-table verification-list-table'}>
                <caption className="sr-only">{listTitle}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-10 py-2">STT</th>
                    <th scope="col">Hồ sơ và phản ánh</th>
                    {supervisor && <th scope="col" className="case-queued case-date-column">Vào hàng chờ</th>}
                    <th scope="col" className="case-state-column">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => <tr key={`${row.caseId}:${row.reportId}:${row.pointId ?? ''}:${!!row.isHistorical}`}>
                    <td className="case-list-stt pm-stt">{cursor.offset + index + 1}</td>
                    <td>
                      <Link to={rowUrl(row, false)} state={{ fromOperationsInbox: true }} onClick={rememberListScroll}
                        className={supervisor ? 'case-routing-link' : 'case-record-link'}>
                        <Code value={row.caseCode} title="Hồ sơ" />
                        {supervisor && <Code value={row.reportCode} title="Phản ánh" />}
                      </Link>
                      {pm && <Link to={rowUrl(row)} state={{ fromOperationsInbox: true }} onClick={rememberListScroll}
                        className="rg-row-title block">
                        <Code value={row.reportCode} title="Phản ánh" />
                        <span className="text-xs">Mở điểm xác minh</span>
                      </Link>}
                      {!queue.isFetching && isCaseId(row.caseId) && isCaseId(row.reportId) && (supervisor && isCaseId(row.photoFileId)
                        ? <ReporterPhoto key={`${row.version}:${row.photoFileId}`} session={session}
                          scope={{ kind: 'routing', caseId: row.caseId, reportId: row.reportId, fileId: row.photoFileId }} />
                        : pm && !row.isHistorical && isCaseId(row.photoEvidenceId)
                          ? <ReporterPhoto key={`${row.version}:${row.photoEvidenceId}`} session={session}
                            scope={{ kind: 'verification', projectId, caseId: row.caseId, reportId: row.reportId, evidenceId: row.photoEvidenceId }} />
                          : <small className="case-workspace-meta">Chưa có ảnh phản ánh</small>)}
                    </td>
                    {supervisor && <td className="case-queued">{queueDate(row.queuedAt)}</td>}
                    <td>
                      <span className="case-state" data-state={row.isHistorical ? undefined : row.state ?? row.status}>
                        {row.isHistorical ? 'Lịch sử' : caseStatus[row.state ?? row.status ?? ''] ?? row.status ?? '—'}
                      </span>
                      {pm && !row.isHistorical && typeof row.ready === 'boolean' &&
                        <small className="block">{row.ready ? 'Sẵn sàng' : 'Chờ xác minh'}</small>}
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
              {pendingPoints.map((point, index) => <li className="work-row" key={`${point.caseId}:${point.reportId}:${point.pointId}`}>
                <span className="case-list-stt pm-stt">{index + 1}</span>
                <Link to={rowUrl(point)} state={{ fromOperationsInbox: true }} onClick={rememberListScroll} className="rg-row-title block py-2">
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
