import { businessLabel } from '../../lib/businessLabel'
﻿import '../records.css'
import { DataTable } from '../../components/v2/DataTable'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session, type Pm12Session } from '../../api/pm12'
import { caseReportProgressQuery } from '../../api/services/caseReportQueries'
import { routingMapService } from '../../api/services/routingMapService'
import { triageService, type CaseListSort } from '../../api/services/triageService'
import { caseProblem, caseProblemCode, isCaseId } from '../../api/services/verificationCaseService'
import { readOfficeProjectIds } from '../../components/layout/officeProjectScope'
import { Button } from '../../components/ui/Button'
import { createPmCursor, PmCursorPagination, PmListToolbar, resetPmCursor } from '../../components/ui/PmListControls'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { CaseReportProgressPanel, ReportProgress } from './ai-review/CaseReportProgressPanel'
import { caseSortOptions } from './ai-review/caseSortOptions'
import './ai-review/caseWorkspace.css'

const caseStatus: Readonly<Record<string, string>> = {
  UNASSIGNED: 'Chưa phân dự án',
  OPEN: 'Đang mở',
  AWAITING_EVIDENCE: 'Chờ bổ sung',
  CONCLUDED: 'Đã kết luận',
  LINKED: 'Đã gộp',
}
const decisionLabel = {
  NEEDS_LOCATION_EVIDENCE: 'Cần bổ sung vị trí',
  OUTSIDE_COMPANY_SCOPE: 'Ngoài phạm vi công ty',
}
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})

async function readCasePage(projectId: string | undefined, search: string, sort: CaseListSort, cursor: string | undefined, signal: AbortSignal) {
  const data = await triageService.readCasePage({ projectId, search, sort, cursor }, signal)
  if (!Array.isArray(data?.items) || data.nextCursor != null && (typeof data.nextCursor !== 'string' || !data.nextCursor)) {
    throw new Error('Danh sách hồ sơ trả về không hợp lệ.')
  }
  if (data.items.some(item => typeof item?.id !== 'string' || !isCaseId(item.id) ||
    !Object.prototype.hasOwnProperty.call(caseStatus, item.status ?? '') ||
    (item.projectId != null && (typeof item.projectId !== 'string' || !isCaseId(item.projectId))) ||
    (projectId !== undefined && item.projectId?.toLowerCase() !== projectId)) ||
    new Set(data.items.map(item => item.id.toLowerCase())).size !== data.items.length) {
    throw new Error('Danh sách có hồ sơ trùng, không hợp lệ hoặc ngoài phạm vi dự án.')
  }
  return { items: data.items, nextCursor: data.nextCursor }
}

function ReadError({ error, onRetry, retryLabel = 'Thử lại' }: {
  error: unknown; onRetry: () => void; retryLabel?: string
}) {
  return <div role="alert" className="space-y-2">
    <p>{caseProblem(error)}</p>
    <Button size="sm" variant="outline" onClick={onRetry}>{retryLabel}</Button>
  </div>
}

function RoutingHistory({ session, caseId, projectId }: {
  session: Pm12Session; caseId: string; projectId?: string
}) {
  const decisions = useQuery({
    queryKey: ['case-routing-history', session, projectId, caseId],
    queryFn: ({ signal }) => routingMapService.readDecisions(caseId, signal),
    staleTime: 0,
    retry: false,
  })
  return <section className="case-panel space-y-3" aria-labelledby="routing-history-title">
    <h2 id="routing-history-title" className="font-semibold">Quyết định điều phối</h2>
    {decisions.isPending ? <p role="status">Đang tải quyết định điều phối…</p>
      : decisions.isError ? <ReadError error={decisions.error} onRetry={() => void decisions.refetch()} />
        : decisions.data.length ? <ol className="space-y-2">
          {decisions.data.map(decision => <li key={decision.decisionId} className="case-report break-words">
            <p className="font-semibold">{decisionLabel[decision.outcome] ?? decision.outcome}</p>
            {Number.isFinite(Date.parse(decision.decidedAt)) &&
              <time dateTime={decision.decidedAt}>{dateTime.format(new Date(decision.decidedAt))}</time>}
            <p>Phản ánh {businessLabel(decision.reportId, decision, 'reportId')}</p>
            <p>{decision.reason}</p>
          </li>)}
        </ol> : <p>Chưa có quyết định điều phối trong lịch sử hồ sơ.</p>}
  </section>
}

function SelectedReportProgress({ session, caseId, projectId, reportId, allReportsSearch }: {
  session: Pm12Session; caseId: string; projectId?: string; reportId: string; allReportsSearch: string
}) {
  const { state } = useLocation()
  const report = useQuery({ ...caseReportProgressQuery(session, caseId, projectId, reportId), retry: false })
  const selected = report.data?.items.find(item => item.reportId.toLowerCase() === reportId)
  return <section className="case-panel space-y-3" aria-labelledby="selected-report-progress">
    <h2 id="selected-report-progress" className="font-semibold">Tiến độ công bố theo phản ánh</h2>
    <Link className="rg-row-title" to={{ search: allReportsSearch }} state={state} replace>Xem mọi phản ánh của hồ sơ</Link>
    {report.isPending ? <p role="status">Đang tải phản ánh…</p>
      : report.isError ? <ReadError error={report.error} onRetry={() => void report.refetch()} />
        : selected ? <div className="case-report">
          <p className="break-words">Phản ánh {selected.reportCode || businessLabel(selected.reportId, selected, 'reportId')}</p>
          <ReportProgress progress={selected.progress} />
        </div> : <p>Phản ánh không còn trong hồ sơ này.</p>}
  </section>
}

function CaseProgressDetail({ session, caseId, expectedProjectId, reportId }: {
  session: Pm12Session; caseId: string; expectedProjectId?: string | null; reportId?: string
}) {
  const [params] = useSearchParams()
  const allReports = new URLSearchParams(params)
  allReports.delete('reportId')
  const detail = useQuery({
    queryKey: ['case-publication-detail', session, expectedProjectId, caseId],
    queryFn: async ({ signal }) => {
      const item = await triageService.getCaseById(caseId, signal)
      if (!item || typeof item.project_id !== 'string' || (item.project_id !== '' && !isCaseId(item.project_id))) {
        throw new Error('Chi tiết hồ sơ trả về không hợp lệ.')
      }
      const projectId = item.project_id ? item.project_id.toLowerCase() : null
      if (expectedProjectId !== undefined && projectId !== expectedProjectId) {
        throw new Error('Dự án của hồ sơ không khớp với phạm vi đã mở. Quay lại danh sách để mở lại hồ sơ.')
      }
      return { item, projectId }
    },
    staleTime: 0,
    retry: false,
  })
  if (detail.isPending) return <p role="status">Đang tải hồ sơ…</p>
  if (detail.isError) return <ReadError error={detail.error} onRetry={() => void detail.refetch()} />

  const { item, projectId } = detail.data
  const projectScope = projectId ?? undefined
  return <>
    <section className="case-panel space-y-2">
      <h2 className="break-words font-semibold">Hồ sơ {item.code}</h2>
      <p>Trạng thái hồ sơ · {caseStatus[item.case_status ?? '']}</p>
      {projectId === null && item.case_status !== 'UNASSIGNED' && <p>Chưa phân dự án</p>}
    </section>
    <CaseReportProgressPanel session={session} caseId={caseId} projectScope={projectScope}
      selectedReportId={reportId} reportSearch={id => {
        const next = new URLSearchParams(allReports)
        next.set('reportId', id)
        return next.toString()
      }} />
    {reportId && <SelectedReportProgress session={session} caseId={caseId} projectId={projectScope}
      reportId={reportId} allReportsSearch={allReports.toString()} />}
    {session[2] === RoleCode.SUPERVISOR && <RoutingHistory session={session} caseId={caseId} projectId={projectScope} />}
  </>
}

export function PublicationProgress() {
  const session = useAuthStore(useShallow(selectPm12Session))
  if (session?.[2] !== RoleCode.PROJECT_MANAGER && session?.[2] !== RoleCode.SUPERVISOR) return null
  return <PublicationWorkspace session={session} />
}

function PublicationWorkspace({ session }: { session: Pm12Session }) {
  const supervisor = session[2] === RoleCode.SUPERVISOR
  const title = supervisor ? 'Lịch sử phản ánh' : 'Công bố tiến độ'
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const projectIds = readOfficeProjectIds(pathname, search)
  const projectId = projectIds[0]?.toLowerCase()
  const validScope = projectIds.length === 1 ? isCaseId(projectId) : supervisor && projectIds.length === 0
  const caseId = params.get('caseId')
  // A row can have its own project without changing the history list's filter.
  const rowProjects = params.getAll('caseProjectId')
  const rowProject = rowProjects[0]?.toLowerCase()
  const validRowScope = rowProjects.length === 0 || (supervisor && projectId === undefined &&
    rowProjects.length === 1 && (rowProject === 'unassigned' || isCaseId(rowProject)))
  const expectedProjectId = rowProject === 'unassigned' ? null : rowProject ?? projectId
  const reportId = params.get('reportId')
  const input = params.get('q') ?? ''
  const sort = caseSortOptions.find(option => option.value === params.get('sort'))?.value ?? 'createdAtDesc'
  const [serverSearch, setServerSearch] = useState(input.trim())
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(input.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [input])
  const waitingSearch = serverSearch !== input.trim()
  const cursorKey = JSON.stringify([session, projectId, input.trim(), sort])
  const [cursorState, setCursor] = useState(() => createPmCursor(cursorKey))
  const cursor = resetPmCursor(cursorState, cursorKey)
  useEffect(() => setCursor(current => resetPmCursor(current, cursorKey)), [cursorKey])
  const page = useQuery({
    queryKey: ['case-publication-page', session, projectId, input.trim(), sort, cursor.cursor],
    queryFn: ({ signal }) => readCasePage(projectId, input.trim(), sort, cursor.cursor, signal),
    enabled: validScope && !waitingSearch && caseId === null,
    staleTime: 0,
    retry: false,
  })
  const rows = page.data?.items ?? []
  const invalidCursor = !!cursor.cursor && ['invalid_cursor', 'validation_error'].includes(caseProblemCode(page.error) ?? '')
  const listParams = new URLSearchParams(params)
  listParams.delete('caseId')
  listParams.delete('caseProjectId')
  listParams.delete('reportId')

  const heading = useRef<HTMLHeadingElement>(null)
  const lastLink = useRef('')
  const listScroll = useRef(0)
  const wasDetail = useRef(false)
  useLayoutEffect(() => {
    if (caseId !== null || wasDetail.current) {
      const target = caseId === null ? document.getElementById(lastLink.current) ?? heading.current : heading.current
      target?.focus({ preventScroll: true })
      window.scrollTo(0, caseId !== null ? 0 : listScroll.current)
    }
    wasDetail.current = caseId !== null
  }, [caseId])

  function updateListParam(name: 'q' | 'sort', value: string) {
    setCursor(createPmCursor(cursorKey))
    if (value) listParams.set(name, value)
    else listParams.delete(name)
    setParams(listParams, { replace: true })
  }

  function openCase(event: MouseEvent<HTMLAnchorElement>) {
    lastLink.current = event.currentTarget.id
    listScroll.current = window.scrollY
  }

  function detailSearch(id: string, rowProjectId?: string | null) {
    const next = new URLSearchParams(listParams)
    next.set('caseId', id)
    if (supervisor && projectId === undefined) next.set('caseProjectId', rowProjectId ?? 'unassigned')
    return next.toString()
  }

  return <section className="case-workspace case-stack rg-publication" aria-labelledby="publication-title">
    {caseId !== null && <Link className="rg-btn justify-self-start" to={{ search: listParams.toString() }}
      replace onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !state?.fromCaseList) return
        event.preventDefault()
        navigate(-1)
      }}>← {title}</Link>}
    <h1 id="publication-title" ref={heading} tabIndex={-1} className="case-workspace-title">{title}</h1>
    {caseId !== null && (validScope && validRowScope && isCaseId(caseId) && (reportId === null || isCaseId(reportId))
      ? <CaseProgressDetail key={caseId} session={session} caseId={caseId.toLowerCase()} expectedProjectId={expectedProjectId}
        reportId={reportId?.toLowerCase()} />
      : <p role="alert">Kiểm tra lại mã hồ sơ, phản ánh và dự án.</p>)}
    <div hidden={caseId !== null}>
      {validScope || supervisor ? <div className="case-panel case-list">
        <div className="case-list-tools">
          <PmListToolbar search={{ label: 'Tìm mã hồ sơ', placeholder: 'Mã 5 ký tự hoặc UUID', value: input, onValueChange: value => updateListParam('q', value) }}
            sort={{ value: sort, options: caseSortOptions, onValueChange: value => updateListParam('sort', value) }} />
        </div>
        {supervisor && validScope && projectId === undefined && <p className="case-list-message">
          Máy chủ có thể chỉ trả hồ sơ chưa phân dự án. Chọn dự án ở đầu trang để xem hồ sơ của dự án đó.
        </p>}
        {!validScope ? <p className="case-list-message" role="alert">Chọn một dự án để xem hồ sơ.</p>
          : waitingSearch || page.isPending ? <p className="case-list-message" role="status">Đang tải hồ sơ…</p>
            : page.isError ? <div className="case-list-message">
              <ReadError error={page.error} retryLabel={invalidCursor ? 'Về trang đầu' : undefined}
                onRetry={() => invalidCursor ? setCursor(createPmCursor(cursorKey)) : void page.refetch()} />
            </div> : <>
              {rows.length ? <div className="rg-history-scroll" role="region" aria-label="Danh sách hồ sơ" tabIndex={0}>
                <DataTable label="Danh sách hồ sơ" data={rows} getRowId={item => item.id}
                  sorting={sort.startsWith('caseCode') ? [{ id: 'caseCode', desc: sort.endsWith('Desc') }] : []}
                  columns={[
                    { id: 'index', header: 'STT', cell: ({ row }) => cursor.offset + row.index + 1 },
                    { accessorKey: 'caseCode', header: 'Hồ sơ', cell: ({ row: { original: item } }) =>
                      <Link id={'publication-case-' + item.id} className="rg-row-title break-all"
                        to={{ search: detailSearch(item.id, item.projectId) }} state={{ fromCaseList: true }}
                        onClick={openCase}>{item.caseCode || 'Hồ sơ'}</Link> },
                    { id: 'status', header: 'Trạng thái hồ sơ', cell: ({ row: { original: item } }) => <>
                      <span className="case-state" data-state={item.status}>{caseStatus[item.status ?? '']}</span>
                      {item.projectId == null && item.status !== 'UNASSIGNED' && <small className="block">Chưa phân dự án</small>}
                    </> },
                  ]} />
              </div> : <p className="case-list-message">Không có hồ sơ phù hợp trên trang này.</p>}
              <div className="case-list-pagination">
                <PmCursorPagination state={cursor} rowCount={rows.length} nextCursor={page.data?.nextCursor}
                  pending={page.isFetching} label="Phân trang hồ sơ" onChange={(source, target) =>
                    setCursor(current => {
                      const active = resetPmCursor(current, cursorKey)
                      return active.queryKey === source.queryKey && active.cursor === source.cursor ? target : current
                    })} />
              </div>
            </>}
      </div> : <p>Chọn dự án trong bộ chọn ở đầu trang để xem tiến độ công bố.</p>}
    </div>
  </section>
}
