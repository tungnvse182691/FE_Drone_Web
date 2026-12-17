import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import type { Pm12Session } from '../../../api/pm12'
import { caseReportProgressQuery } from '../../../api/services/caseReportQueries'
import type { CaseReportProgress, CaseReportSort } from '../../../api/services/caseReportService'
import { caseProblem, caseProblemCode } from '../../../api/services/verificationCaseService'
import { Button } from '../../../components/ui/Button'
import { createPmCursor, PmCursorPagination, PmListToolbar, resetPmCursor } from '../../../components/ui/PmListControls'

import { reportSortOptions } from './caseSortOptions'

const statusLabel = {
  PROCESSING: 'Đang xử lý',
  ACCEPTED: 'Đã tiếp nhận',
  REJECTED: 'Bị từ chối',
  REPAIRED: 'Đã sửa xong',
}

export function ReportProgress({ progress }: { progress?: CaseReportProgress | null }) {
  return <div className="text-xs text-[var(--text-secondary)]">
    {progress && <p>{statusLabel[progress.publicStatus] ?? 'Chưa xác định trạng thái'}</p>}
    <p>{progress && progress.total > 0
      ? `${progress.completed} / ${progress.total} hạng mục đã sửa${progress.complete ? ' · Hoàn tất' : ''}`
      : 'Chưa có tiến độ công bố'}</p>
  </div>
}

export function CaseReportProgressPanel({ session, caseId, projectScope, title = 'Tiến độ công bố theo phản ánh',
  selectedReportId, reportSearch }: {
  session: Pm12Session; caseId: string; projectScope?: string; title?: string
  selectedReportId?: string; reportSearch?: (reportId: string) => string
}) {
  const { state } = useLocation()
  const [search, setSearch] = useState('')
  const [serverSearch, setServerSearch] = useState('')
  const [sort, setSort] = useState<CaseReportSort>('receivedAtDesc')
  const key = JSON.stringify([session, caseId, projectScope, search.trim(), sort])
  const [cursorState, setCursor] = useState(() => createPmCursor(key))
  const cursor = resetPmCursor(cursorState, key)
  useEffect(() => setCursor(current => resetPmCursor(current, key)), [key])
  const waitingSearch = serverSearch !== search.trim()
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])
  const page = useQuery({
    ...caseReportProgressQuery(session, caseId, projectScope, search.trim(), cursor.cursor, sort),
    enabled: !waitingSearch,
  })
  const rows = page.data?.items ?? []
  const invalidCursor = caseProblemCode(page.error) === 'invalid_cursor'
  return <section className="case-panel space-y-3" aria-label={title}>
    <h2 className="font-semibold">{title}</h2>
    <PmListToolbar search={{
      label: 'Tìm mã phản ánh',
      placeholder: 'Mã 5 ký tự hoặc UUID',
      value: search,
      onValueChange: setSearch,
    }} sort={{ value: sort, options: reportSortOptions, onValueChange: value => {
      const selected = reportSortOptions.find(option => option.value === value)
      if (selected) setSort(selected.value)
    } }}>
      <Button size="sm" variant="outline" disabled={waitingSearch || page.isFetching}
        onClick={() => {
          if (cursor.cursor) setCursor(createPmCursor(key))
          else void page.refetch()
        }}>Tải lại</Button>
    </PmListToolbar>
    {waitingSearch || page.isPending ? <p role="status">Đang tải phản ánh…</p>
      : page.isError ? <div role="alert" className="space-y-2">
        <p>{caseProblem(page.error)}</p>
        <Button size="sm" variant="outline" onClick={() => {
          if (invalidCursor && cursor.cursor) setCursor(createPmCursor(key))
          else void page.refetch()
        }}>{invalidCursor && cursor.cursor ? 'Về trang đầu' : 'Thử lại'}</Button>
      </div> : <>
        {rows.length ? <div className="case-report-picker overflow-x-auto">
          <table className="case-list-table">
            <caption className="sr-only">{title}</caption>
            <thead><tr>
              <th scope="col" className="case-list-stt">STT</th>
              <th scope="col">Mã phản ánh</th>
              <th scope="col">Nội dung</th>
              <th scope="col">Tiến độ</th>
              {reportSearch && <th scope="col">Chi tiết</th>}
            </tr></thead>
            <tbody>{rows.map((row, index) => {
              const isSelected = row.reportId.toLowerCase() === selectedReportId?.toLowerCase()
              const name = row.reportCode?.trim() || 'Phản ánh'
              return <tr key={row.reportId}>
                <td className="case-list-stt">{cursor.offset + index + 1}</td>
                <th scope="row">{name}</th>
                <td>{row.description?.trim() || '—'}</td>
                <td><ReportProgress progress={row.progress} /></td>
                {reportSearch && <td>
                  <Link className="rg-row-title break-words" aria-current={isSelected ? 'true' : undefined}
                    to={{ search: reportSearch(row.reportId) }} state={state} replace
                    onClick={event => { if (isSelected) event.preventDefault() }}>
                    {isSelected ? 'Đang xem' : `Xem ${name}`}
                  </Link>
                </td>}
              </tr>
            })}</tbody>
          </table>
        </div> : <p>Không có phản ánh phù hợp trên trang này.</p>}
        <PmCursorPagination state={cursor} rowCount={rows.length} nextCursor={page.data?.nextCursor}
          label="Phân trang phản ánh" pending={page.isFetching}
          onChange={(source, target) => setCursor(current => current === source ? target : current)} />
      </>}
  </section>
}
