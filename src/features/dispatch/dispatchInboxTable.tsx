import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Link, type LinkProps } from 'react-router-dom'
import { DataTable } from '@/components/v2/DataTable'
import { reportKey, type InboxRow } from './dispatchInbox'

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

function getRowId(row: InboxRow) {
  return reportKey(row.caseId, row.reportId)
}

export function DispatchInboxTable({ rows, sort, activeKey, getLinkProps }: {
  rows: InboxRow[]
  sort?: string
  activeKey?: string
  getLinkProps: (row: InboxRow) => LinkProps
}) {
  const sorting: SortingState = sort ? [{
    id: sort.replace(/(?:Asc|Desc)$/, ''),
    desc: sort.endsWith('Desc'),
  }] : []
  const columns: ColumnDef<InboxRow>[] = activeKey === undefined ? [
    {
      id: 'stt', header: 'STT', cell: ({ row }) => <span className="rg-v2-full-stt">{row.index + 1}</span>,
    },
    {
      id: 'code', header: 'Mã hồ sơ', cell: ({ row: { original: report } }) => <span className="rg-v2-full-code">{report.caseCode || '—'}</span>,
    },
    {
      accessorKey: 'reportCode', header: 'Mã phản ánh', cell: ({ row: { original: report } }) => <span title={report.reportCode ?? undefined}>{report.reportCode || '—'}</span>,
    },
    {
      accessorKey: 'queuedAt', header: 'Vào hàng chờ', cell: ({ row: { original: report } }) => {
        const queuedAt = report.queuedAt ? Date.parse(report.queuedAt) : NaN
        return Number.isFinite(queuedAt) ? <time dateTime={report.queuedAt}>{dateFormat.format(queuedAt)} · {timeFormat.format(queuedAt)}</time> : <span>—</span>
      },
    },
    {
      id: 'state', header: 'Trạng thái', cell: () => <span className="rg-v2-status-pill">Chưa điều phối</span>,
    },
    {
      id: 'open', header: 'Chi tiết', cell: ({ row: { original: report } }) => <Link {...getLinkProps(report)} className="rg-v2-open-button" data-testid="dispatch-row">Mở {report.reportCode || 'phản ánh'}</Link>,
    },
  ] : [
    {
      accessorKey: 'reportCode',
      header: 'Phản ánh',
      cell: ({ row: { original: report, id, index } }) => (
        <Link {...getLinkProps(report)} className="rg-v2-row sg-list-row" data-testid="dispatch-row"
          data-case-id={report.caseId} data-report-id={report.reportId} aria-current={activeKey === id ? 'true' : undefined}>
          <span className="pm-stt" aria-hidden="true">{index + 1}</span>
          <span className="rg-v2-row-title" title={report.reportCode ?? undefined}>{report.reportCode || 'Phản ánh'}</span>
          <span className="rg-v2-row-meta">
            {report.caseCode && <span title={report.caseCode}><span className="sr-only">Hồ sơ </span>{report.caseCode}</span>}
            {typeof report.reportCount === 'number' && <span>{report.reportCount} phản ánh</span>}
          </span>
        </Link>
      ),
    },
    {
      accessorKey: 'queuedAt',
      header: 'Vào hàng chờ',
      cell: ({ row: { original: report } }) => {
        const queuedAt = report.queuedAt ? Date.parse(report.queuedAt) : NaN
        return (
          <span className="rg-v2-row-trailing">
            {Number.isFinite(queuedAt) && <time dateTime={report.queuedAt}>
              <span>{timeFormat.format(queuedAt)}</span>
              <span>{dateFormat.format(queuedAt)}</span>
            </time>}
          </span>
        )
      },
    },
  ]

  return <DataTable data={rows} columns={columns} getRowId={getRowId} sorting={sorting} label="Phản ánh chờ điều phối" />
}
