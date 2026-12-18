import { businessLabel } from '../lib/businessLabel'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Pm12Session } from '../api/pm12'
import { caseReportProgressQuery } from '../api/services/caseReportQueries'
import { triageService, type CaseListSort } from '../api/services/triageService'
import { caseProblem, caseProblemCode, isCaseId } from '../api/services/verificationCaseService'
import { readOfficeProjectIds } from '../components/layout/officeProjectScope'
import { Button } from '../components/ui/Button'
import { createPmCursor, resetPmCursor } from '../components/ui/PmListControls'
import { RoleCode } from '../types/enums'
import { CaseReportProgressPanel, ReportProgress } from './(pm)/ai-review/CaseReportProgressPanel'
import { caseSortOptions } from './(pm)/ai-review/caseSortOptions'
import './(pm)/ai-review/caseWorkspace.css'

export const caseStatus: Readonly<Record<string, string>> = {
  UNASSIGNED: 'Chưa phân dự án',
  OPEN: 'Đang mở',
  AWAITING_EVIDENCE: 'Chờ bổ sung',
  CONCLUDED: 'Đã kết luận',
  LINKED: 'Đã gộp',
}
async function readCasePage(projectId: string | undefined, search: string, sort: CaseListSort, cursor: string | undefined, signal: AbortSignal, status?: string) {
  const data = await triageService.readCasePage({ projectId, search, sort, cursor, status }, signal)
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

export function ReadError({ error, onRetry, retryLabel = 'Thử lại' }: {
  error: unknown; onRetry: () => void; retryLabel?: string
}) {
  return <div role="alert" className="space-y-2">
    <p>{caseProblem(error)}</p>
    <Button size="sm" variant="outline" onClick={onRetry}>{retryLabel}</Button>
  </div>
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

export function CaseProgressDetail({ session, caseId, expectedProjectId, reportId, routingHistory }: {
  session: Pm12Session; caseId: string; expectedProjectId?: string | null; reportId?: string; routingHistory?: (projectId?: string) => React.ReactNode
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
    {routingHistory?.(projectScope)}
  </>
}

export function useCasePage(session: Pm12Session) {
  const supervisor = session[2] === RoleCode.SUPERVISOR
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
  const filter = supervisor ? params.get('status') : null
  const status = filter && Object.prototype.hasOwnProperty.call(caseStatus, filter) ? filter : undefined
  const input = params.get('q') ?? ''
  const sort = caseSortOptions.find(option => option.value === params.get('sort'))?.value ?? 'createdAtDesc'
  const [serverSearch, setServerSearch] = useState(input.trim())
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(input.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [input])
  const waitingSearch = serverSearch !== input.trim()
  const cursorKey = JSON.stringify([session, projectId, input.trim(), sort, status])
  const [cursorState, setCursor] = useState(() => createPmCursor(cursorKey))
  const cursor = resetPmCursor(cursorState, cursorKey)
  useEffect(() => setCursor(current => resetPmCursor(current, cursorKey)), [cursorKey])
  const page = useQuery({
    queryKey: ['case-publication-page', session, projectId, input.trim(), sort, cursor.cursor, status],
    queryFn: ({ signal }) => readCasePage(projectId, input.trim(), sort, cursor.cursor, signal, status),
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

  function updateListParam(name: 'q' | 'sort' | 'status', value: string) {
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

  return {
    caseId, projectId, validScope, validRowScope, reportId, expectedProjectId, listParams, state, navigate, heading,
    input, sort, status, updateListParam, waitingSearch, page, invalidCursor, cursorKey, cursor, rows, openCase,
    detailSearch, setCursor, setParams,
  }
}
