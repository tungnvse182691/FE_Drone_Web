import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Pm12Session } from '../../../api/pm12'
import { caseReportProgressQuery } from '../../../api/services/caseReportQueries'
import type { CaseReportProgress } from '../../../api/services/caseReportService'
import { caseProblem, caseProblemCode } from '../../../api/services/verificationCaseService'
import { Button } from '../../../components/ui/Button'
import { createPmCursor, PmCursorPagination, PmListToolbar } from '../../../components/ui/PmListControls'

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

export function CaseReportProgressPanel({ session, caseId, projectScope }: {
  session: Pm12Session; caseId: string; projectScope?: string
}) {
  const [search, setSearch] = useState('')
  const [serverSearch, setServerSearch] = useState('')
  const [cursor, setCursor] = useState(() => createPmCursor(''))
  const waitingSearch = serverSearch !== search.trim()
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])
  const page = useQuery({
    ...caseReportProgressQuery(session, caseId, projectScope, serverSearch, cursor.cursor),
    enabled: !waitingSearch,
  })
  const rows = page.data?.items ?? []
  const invalidCursor = caseProblemCode(page.error) === 'invalid_cursor'
  return <section className="case-panel space-y-3" aria-label="Tiến độ công bố theo phản ánh">
    <h2 className="font-semibold">Tiến độ công bố theo phản ánh</h2>
    <PmListToolbar search={{
      label: 'Tìm mã phản ánh',
      placeholder: 'Mã 5 ký tự hoặc UUID',
      value: search,
      onValueChange: value => {
        if (value.trim() !== search.trim()) setCursor(createPmCursor(value.trim()))
        setSearch(value)
      },
    }}>
      <Button size="sm" variant="outline" disabled={waitingSearch || page.isFetching}
        onClick={() => {
          if (cursor.cursor) setCursor(createPmCursor(serverSearch))
          else void page.refetch()
        }}>Tải lại</Button>
    </PmListToolbar>
    {waitingSearch || page.isPending ? <p role="status">Đang tải phản ánh…</p>
      : page.isError ? <div role="alert" className="space-y-2">
        <p>{caseProblem(page.error)}</p>
        <Button size="sm" variant="outline" onClick={() => {
          if (invalidCursor && cursor.cursor) setCursor(createPmCursor(serverSearch))
          else void page.refetch()
        }}>{invalidCursor && cursor.cursor ? 'Về trang đầu' : 'Thử lại'}</Button>
      </div> : <>
        {rows.length ? <ul className="space-y-2">
          {rows.map(row => <li key={row.reportId} className="case-report">
            <p className="break-words font-mono text-xs">
              {row.reportCode?.trim() ? `Phản ánh ${row.reportCode}` : 'Phản ánh'}
            </p>
            <ReportProgress progress={row.progress} />
          </li>)}
        </ul> : <p>Không có phản ánh phù hợp trên trang này.</p>}
        <PmCursorPagination state={cursor} rowCount={rows.length} nextCursor={page.data?.nextCursor}
          label="Phân trang phản ánh" pending={page.isFetching}
          onChange={(source, target) => setCursor(current => current === source ? target : current)} />
      </>}
  </section>
}
