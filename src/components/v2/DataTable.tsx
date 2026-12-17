import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table'

export function DataTable<T>({ data, columns, getRowId, sorting, label }: {
  data: T[]
  columns: ColumnDef<T>[]
  getRowId: (row: T) => string
  sorting: SortingState
  label: string
}) {
  // For cursor queues, data contains the pages already fetched in server order.
  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting },
    manualSorting: true,
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <table className="rg-v2-data-table" aria-label={label}>
      <thead>
        {table.getHeaderGroups().map(group => (
          <tr key={group.id}>
            {group.headers.map(header => {
              const direction = header.column.getIsSorted()
              return (
                <th key={header.id} scope="col" colSpan={header.colSpan}
                  aria-sort={direction ? direction === 'asc' ? 'ascending' : 'descending' : undefined}>
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              )
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map(row => (
          <tr key={row.id}>
            {row.getVisibleCells().map(cell => (
              <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
