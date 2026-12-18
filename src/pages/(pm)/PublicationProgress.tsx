import '../(sup)/risk-analytics/officeReporting.css'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session, type Pm12Session } from '../../api/pm12'
import { isCaseId } from '../../api/services/verificationCaseService'
import { createPmCursor, PmCursorPagination, PmListToolbar, resetPmCursor } from '../../components/ui/PmListControls'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { caseSortOptions } from './ai-review/caseSortOptions'
import { CaseProgressDetail, caseStatus, ReadError, useCasePage } from '../caseProgress'

export function PublicationProgress() {
  const session = useAuthStore(useShallow(selectPm12Session))
  if (session?.[2] !== RoleCode.PROJECT_MANAGER) return null
  return <PublicationWorkspace session={session} />
}

function PublicationWorkspace({ session }: { session: Pm12Session }) {
  const title = 'Công bố tiến độ'
  const {
    caseId, validScope, validRowScope, reportId, expectedProjectId, listParams, state, navigate, heading,
    input, sort, updateListParam, waitingSearch, page, invalidCursor, cursorKey, cursor, rows, openCase,
    detailSearch, setCursor,
  } = useCasePage(session)
  return <section className="case-workspace case-stack rg-publication" aria-labelledby="publication-title">
    {caseId !== null && <Link className="btn justify-self-start" to={{ search: listParams.toString() }}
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
    <div className="publication-grid" hidden={caseId !== null}>
      {validScope ? <div className="case-panel case-list">
        <header className="office-reporting-section-head"><h2>Hồ sơ công bố</h2></header>
        <div className="case-list-tools ux-toolbar">
          <PmListToolbar search={{ label: 'Tìm mã hồ sơ', placeholder: 'Mã 5 ký tự hoặc UUID', value: input, onValueChange: value => updateListParam('q', value) }}
            sort={{ value: sort, options: caseSortOptions, onValueChange: value => updateListParam('sort', value) }} />
        </div>
        {waitingSearch || page.isPending ? <p className="case-list-message" role="status">Đang tải hồ sơ…</p>
            : page.isError ? <div className="case-list-message">
              <ReadError error={page.error} retryLabel={invalidCursor ? 'Về trang đầu' : undefined}
                onRetry={() => invalidCursor ? setCursor(createPmCursor(cursorKey)) : void page.refetch()} />
            </div> : <>
              {rows.length ? <>
                <div aria-hidden="true" className="rg-list-row publication-columns office-column-label">
                  <span>STT</span><span>Hồ sơ</span><span>Trạng thái hồ sơ</span><span />
                </div>
                <ol start={cursor.offset + 1} aria-label="Danh sách hồ sơ">
                  {rows.map((item, index) => <li key={item.id}>
                    <Link id={'publication-case-' + item.id} className="rg-list-row publication-columns publication-row"
                      to={{ search: detailSearch(item.id, item.projectId) }} state={{ fromCaseList: true }} onClick={openCase}>
                      <span className="pm-stt" aria-hidden="true">{cursor.offset + index + 1}</span>
                      <strong>{item.caseCode || 'Hồ sơ'}</strong>
                      <span>
                        <span className="case-state" data-state={item.status}>{caseStatus[item.status ?? '']}</span>
                        {item.projectId == null && item.status !== 'UNASSIGNED' && <small className="block">Chưa phân dự án</small>}
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </li>)}
                </ol>
              </> : <p className="case-list-message" role="status">{input.trim()
                ? 'Không có hồ sơ khớp với mã tìm kiếm.'
                : cursor.cursor || page.data?.nextCursor ? 'Trang này chưa có hồ sơ.' : 'Chưa có hồ sơ công bố trong phạm vi này.'}</p>}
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
