import React from 'react'
import { EmptyState } from '../../../components/ui/StateBlocks'
import { TablePagination } from '../../../components/ui/DataTable'
import { RepairItemDetail } from './types'
import { ItemsFilterBar } from './ItemsFilterBar'
import { ItemsTableRow } from './ItemsTableRow'

export interface ApprovalItemsTableProps {
  items: RepairItemDetail[]
  filteredItems: RepairItemDetail[]
  displayedItems: RepairItemDetail[]
  filterTab: 'ALL' | 'PENDING' | 'APPROVED' | 'REQUEST_EVIDENCE' | 'REJECTED'
  setFilterTab: (tab: 'ALL' | 'PENDING' | 'APPROVED' | 'REQUEST_EVIDENCE' | 'REJECTED') => void
  searchTerm: string
  setSearchTerm: (term: string) => void
  currentPage: number
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>
  totalPages: number
  stats: {
    total: number
    approved: number
    evidence: number
    reconsider: number
    rejected: number
    pending: number
    percent: number
    approvedArea: number
    totalProposedArea: number
  }
  onViewPhoto: (item: RepairItemDetail) => void
  onQuickApprove: (itemId: string) => void
  isSupervisor?: boolean
}

export const ApprovalItemsTable: React.FC<ApprovalItemsTableProps> = ({
  filteredItems,
  displayedItems,
  filterTab,
  setFilterTab,
  searchTerm,
  setSearchTerm,
  currentPage,
  setCurrentPage,
  totalPages,
  stats,
  onViewPhoto,
  onQuickApprove,
  isSupervisor = true,
}) => {
  const pageSize = Math.max(1, Math.ceil(filteredItems.length / Math.max(1, totalPages)) || 5)

  return (
    <section className="rg-holo-card p-5 space-y-4">
      <ItemsFilterBar
        isSupervisor={isSupervisor}
        filterTab={filterTab}
        setFilterTab={setFilterTab}
        setCurrentPage={setCurrentPage}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        stats={stats}
        displayedCount={displayedItems.length}
        filteredCount={filteredItems.length}
      />

      {displayedItems.length === 0 ? (
        <EmptyState
          title="Không có hạng mục nào phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái khác."
        />
      ) : (
        <div className="w-full rounded-xl border border-[var(--rg-border)] overflow-x-auto">
          <table className="rg-table text-left">
            <thead>
              <tr>
                <th className="w-14 text-center">STT</th>
                <th>Mã &amp; hư hỏng</th>
                <th>Vị trí &amp; lý trình</th>
                <th>Hư hại &amp; đo đạc</th>
                <th>Phương án kỹ thuật</th>
                <th className="text-right">Khối lượng</th>
                <th className="text-center">Trạng thái</th>
                <th className="text-center">{isSupervisor ? 'Thao tác' : 'Thẩm định'}</th>
                <th>{isSupervisor ? 'Đội thi công' : 'Phân công'}</th>
              </tr>
            </thead>
            <tbody>
              {displayedItems.map((item, idx) => (
                <ItemsTableRow
                  key={item.id}
                  index={(currentPage - 1) * pageSize + idx + 1}
                  item={item}
                  isSupervisor={isSupervisor}
                  onViewPhoto={onViewPhoto}
                  onQuickApprove={onQuickApprove}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredItems.length}
        onPageChange={(p) => setCurrentPage(p)}
        unitLabel="hạng mục"
      />
    </section>
  )
}
export default ApprovalItemsTable
