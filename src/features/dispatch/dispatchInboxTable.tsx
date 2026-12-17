import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { MapPin } from 'lucide-react'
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
  const columns: ColumnDef<InboxRow>[] = [
    {
      accessorKey: 'reportCode',
      header: 'Phản ánh',
      cell: ({ row: { original: report, id } }) => (
        <Link {...getLinkProps(report)} className="rg-v2-row" data-testid="dispatch-row"
          data-case-id={report.caseId} data-report-id={report.reportId} aria-current={activeKey === id ? 'true' : undefined}>
          <span className="rg-v2-row-marker" aria-hidden="true"><MapPin size={17} /></span>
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
