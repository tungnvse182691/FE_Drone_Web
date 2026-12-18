import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session, type Pm12Session } from '../../api/pm12'
import { routingMapService } from '../../api/services/routingMapService'
import { isCaseId } from '../../api/services/verificationCaseService'
import { createPmCursor, PmCursorPagination, resetPmCursor } from '../../components/ui/PmListControls'
import { businessLabel } from '../../lib/businessLabel'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { caseSortOptions } from '../(pm)/ai-review/caseSortOptions'
import { CaseProgressDetail, caseStatus, ReadError, useCasePage } from '../caseProgress'
import './supervisorHistory.css'

const decisionLabel = {
  NEEDS_LOCATION_EVIDENCE: 'Cần bổ sung vị trí',
  OUTSIDE_COMPANY_SCOPE: 'Ngoài phạm vi công ty',
}
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})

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
        : decisions.data.length ? <ol className="cases-events">
          {decisions.data.map(decision => <li key={decision.decisionId} className="break-words">
            <p className="font-semibold">{decisionLabel[decision.outcome] ?? decision.outcome}</p>
            {Number.isFinite(Date.parse(decision.decidedAt)) &&
              <time dateTime={decision.decidedAt}>{dateTime.format(new Date(decision.decidedAt))}</time>}
            <p>Phản ánh {businessLabel(decision.reportId, decision, 'reportId')}</p>
            <p>{decision.reason}</p>
          </li>)}
        </ol> : <p>Chưa có quyết định điều phối trong lịch sử hồ sơ.</p>}
  </section>
}


export default function SupervisorHistory() {
  const session = useAuthStore(useShallow(selectPm12Session))
  return session?.[2] === RoleCode.SUPERVISOR ? <History session={session} /> : null
}

function History({ session }: { session: Pm12Session }) {
  const title = 'Lịch sử phản ánh'
  const {
    caseId, projectId, validScope, validRowScope, reportId, expectedProjectId, listParams, state, navigate, heading,
    input, sort, status, updateListParam, waitingSearch, page, invalidCursor, cursorKey, cursor, rows, openCase,
    detailSearch, setCursor, setParams,
  } = useCasePage(session)
  const filtered = !!(input.trim() || status)
  function clear() {
    listParams.delete('q')
    listParams.delete('status')
    setParams(listParams, { replace: true })
  }

  return <section className="case-workspace case-stack sup-history" aria-labelledby="history-title">
    {caseId !== null && <Link className="btn justify-self-start" to={{ search: listParams.toString() }}
      replace onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !state?.fromCaseList) return
        event.preventDefault()
        navigate(-1)
      }}>← {title}</Link>}
    <h1 id="history-title" ref={heading} tabIndex={-1} className="case-workspace-title">{title}</h1>
    {caseId !== null && (validScope && validRowScope && isCaseId(caseId) && (reportId === null || isCaseId(reportId))
      ? <CaseProgressDetail key={caseId} session={session} caseId={caseId.toLowerCase()} expectedProjectId={expectedProjectId}
        reportId={reportId?.toLowerCase()}
        routingHistory={scope => <RoutingHistory session={session} caseId={caseId.toLowerCase()} projectId={scope} />} />
      : <p role="alert">Kiểm tra lại mã hồ sơ, phản ánh và dự án.</p>)}
    <div hidden={caseId !== null}>
      <nav aria-label="Xử lý hư hỏng">
        <Link to="/sup/ai-inbox">Điều phối</Link>
        <span aria-current="page">{title}</span>
      </nav>
      <section className="case-panel case-list">
        <header><h2>Hồ sơ phản ánh</h2>
          {!waitingSearch && page.isSuccess && <small>{rows.length} hồ sơ trên trang</small>}
        </header>
        <div className="cases-filters">
          <label>Mã hồ sơ<input type="search" placeholder="Tìm mã hồ sơ…" value={input} onChange={e => updateListParam('q', e.target.value)} /></label>
          <label>Trạng thái<select value={status ?? ''} onChange={e => updateListParam('status', e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(caseStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Sắp xếp<select value={sort} onChange={e => updateListParam('sort', e.target.value)}>
            {caseSortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select></label>
          {filtered && <button type="button" className="btn" onClick={clear}>Xóa lọc</button>}
        </div>
        {validScope && !projectId && <p className="scope-hint">Chọn dự án ở đầu trang để xem hồ sơ của dự án đó.</p>}
        {!validScope ? <p className="case-list-message" role="alert">Chọn một dự án để xem hồ sơ.</p>
          : waitingSearch || page.isPending ? <p role="status" className="case-list-message">Đang tải hồ sơ…</p>
          : page.isError ? <div className="case-list-message">
            <ReadError error={page.error} retryLabel={invalidCursor ? 'Về trang đầu' : undefined}
              onRetry={() => invalidCursor ? setCursor(createPmCursor(cursorKey)) : void page.refetch()} />
          </div> : <>
            {rows.length ? <div className="cases-table">
              <table aria-label="Danh sách hồ sơ">
                <thead><tr><th>STT</th><th>Mã hồ sơ</th><th>Số phản ánh</th><th>Trạng thái</th><th>Chi tiết</th></tr></thead>
                <tbody>{rows.map((item, index) => <tr key={item.id}>
                  <td>{cursor.offset + index + 1}</td><th scope="row">{item.caseCode || 'Hồ sơ'}</th>
                  <td>{item.reportIds?.length ?? '—'}</td>
                  <td><span className="case-state" data-state={item.status}>{caseStatus[item.status ?? '']}</span>
                    {item.projectId == null && item.status !== 'UNASSIGNED' && <small className="block">Chưa phân dự án</small>}
                  </td>
                  <td><Link id={'history-case-' + item.id} className="btn" onClick={openCase}
                    to={{ search: detailSearch(item.id, item.projectId) }} state={{ fromCaseList: true }}>
                    Mở {item.caseCode || 'hồ sơ'}</Link></td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="case-list-message" role="status">{filtered ? 'Không tìm thấy hồ sơ phù hợp.' : 'Chưa có hồ sơ trên trang này.'}</p>}
            <div className="case-list-pagination">
              <PmCursorPagination state={cursor} rowCount={rows.length} nextCursor={page.data?.nextCursor}
                pending={page.isFetching} label="Phân trang hồ sơ" onChange={(source, target) =>
                  setCursor(current => {
                    const active = resetPmCursor(current, cursorKey)
                    return active.queryKey === source.queryKey && active.cursor === source.cursor ? target : current
                  })} />
            </div>
          </>}
      </section>
    </div>
  </section>
}
