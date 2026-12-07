import React, { useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { SortableTh, TablePagination } from '../../../components/ui/DataTable'
import { EmptyState } from '../../../components/ui/StateBlocks'
import { ExportRecord } from './types'
import { ExportRecordRow } from './ExportRecordRow'
import { LegalAuditStrip } from './LegalAuditStrip'

interface RiskExportsTableProps {
  processedRecords: ExportRecord[]
  exportRecords: ExportRecord[]
  sortField: 'as_of_timestamp' | 'code' | 'scope_display' | 'file_size_mb' | 'status'
  sortAsc: boolean
  handleToggleSort: (field: any) => void
  handleRefresh: () => void
  isRefreshing: boolean
  handleDownloadFile: (fileName: string) => void
  setSelectedRecordForDetail: (record: ExportRecord) => void
  setIsPreviewModalOpen: (open: boolean) => void
  handleRetryRecord: (id: string) => void
  handleDeleteRecord: (id: string, code: string) => void
}

export const RiskExportsTable: React.FC<RiskExportsTableProps> = ({
  processedRecords,
  exportRecords,
  sortField,
  sortAsc,
  handleToggleSort,
  handleRefresh,
  isRefreshing,
  handleDownloadFile,
  setSelectedRecordForDetail,
  setIsPreviewModalOpen: _setIsPreviewModalOpen,
  handleRetryRecord,
  handleDeleteRecord
}) => {
  const [page, setPage] = useState(1)
  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(processedRecords.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRecords = processedRecords.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      {/* EXPORTS TABLE CARD */}
      <div className="rg-holo-card rounded-xl overflow-hidden flex flex-col">
        {/* Table Header & Controls */}
        <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-sansation text-lg font-bold">
                Danh mục hồ sơ giải trình đã kết xuất
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-400 text-xs font-semibold border border-orange-500/30">
                {processedRecords.length} / {exportRecords.length} gói
              </span>
            </div>
            <p className="text-xs opacity-75">
              Hồ sơ hoàn công, biên bản đối chứng nghiệm thu và gói bằng chứng số
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            <ArcButton
              onClick={handleRefresh}
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
            >
              <span className={`material-symbols-outlined text-[15px] ${isRefreshing ? 'animate-spin text-orange-400' : ''}`}>
                refresh
              </span>
              <span>Làm mới danh sách</span>
            </ArcButton>
          </div>
        </div>

        {/* Data Table */}
        <div className="rg-table-wrap overflow-x-auto w-full">
          <table className="rg-table w-full text-left text-xs">
            <thead>
              <tr>
                <th className="w-12 text-center">STT</th>
                <SortableTh
                  label="Mã hồ sơ"
                  active={sortField === 'code'}
                  direction={sortAsc ? 'asc' : 'desc'}
                  onSort={() => handleToggleSort('code')}
                />
                <th>Loại chứng từ</th>
                <SortableTh
                  label="Lý trình đoạn tuyến"
                  active={sortField === 'scope_display'}
                  direction={sortAsc ? 'asc' : 'desc'}
                  onSort={() => handleToggleSort('scope_display')}
                />
                <SortableTh
                  label="Thời gian chốt"
                  active={sortField === 'as_of_timestamp'}
                  direction={sortAsc ? 'asc' : 'desc'}
                  onSort={() => handleToggleSort('as_of_timestamp')}
                />
                <SortableTh
                  label="Dung lượng & Định dạng"
                  active={sortField === 'file_size_mb'}
                  direction={sortAsc ? 'asc' : 'desc'}
                  onSort={() => handleToggleSort('file_size_mb')}
                />
                <SortableTh
                  label="Trạng thái"
                  active={sortField === 'status'}
                  direction={sortAsc ? 'asc' : 'desc'}
                  onSort={() => handleToggleSort('status')}
                />
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {processedRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6">
                    <EmptyState
                      title="Không tìm thấy hồ sơ phù hợp với bộ lọc hiện tại"
                      description='Hãy thử đổi dự án, điều chỉnh kỳ báo cáo hoặc nhấn "Đặt lại".'
                      icon="folder_open"
                    />
                  </td>
                </tr>
              ) : (
                pageRecords.map((record, i) => (
                  <ExportRecordRow
                    key={record.id}
                    index={(safePage - 1) * pageSize + i}
                    record={record}
                    onDownloadFile={handleDownloadFile}
                    onSelectDetail={setSelectedRecordForDetail}
                    onRetry={handleRetryRecord}
                    onDelete={handleDeleteRecord}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer */}
        <TablePagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={processedRecords.length}
          onPageChange={setPage}
          unitLabel="gói"
        />
      </div>

      {/* LEGAL & SECURITY AUDIT STRIP */}
      <LegalAuditStrip />
    </div>
  )
}
