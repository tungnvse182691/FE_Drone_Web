import React from 'react'
import { ProposalWorkPackage } from './types'
import { ProposalFilterBar } from './ProposalFilterBar'
import { ProposalTableRow } from './ProposalTableRow'
import { TablePagination } from '../../../components/ui/DataTable'
import { EmptyState, ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'

export interface ProposalTableProps {
  onReadPackage?: (pkg: ProposalWorkPackage) => void
  loading: boolean
  hasList: boolean
  readError: string
  onRetry: () => void
  searchTerm: string
  onSearchChange: (val: string) => void
  activeFilterTab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT'
  onTabChange: (tab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT') => void
  stats?: {
    total: number
    draft: number
    submitted: number
    decided: number
    dispatched: number
  }
  packages: ProposalWorkPackage[]
  paginatedPackages: ProposalWorkPackage[]
  filteredPackages: ProposalWorkPackage[]
  currentPage: number
  totalPages: number
  pageSize: number
  onSetPage: (page: number) => void
  basePath: string
  isSupervisor: boolean
  isPM: boolean
  onSubmitDraft: (id: string, code: string) => void
  onDeleteDraft: (id: string, code: string) => void
  onQuickApprove: (id: string, code: string) => void
  showToast: (msg: string) => void
  advRoute: string
  onRouteFilterChange: (route: string) => void
  advScale: string
  onScaleFilterChange: (scale: string) => void
  advContractor: string
  onContractorFilterChange: (contractor: string) => void
  onResetFilters: () => void
  projects?: any[]
}

export const ProposalTable: React.FC<ProposalTableProps> = ({
  searchTerm,
  onReadPackage,
  loading,
  hasList,
  readError,
  onRetry,
  onSearchChange,
  activeFilterTab,
  onTabChange,
  stats,
  paginatedPackages,
  filteredPackages,
  currentPage,
  totalPages,
  pageSize,
  onSetPage,
  basePath,
  isSupervisor,
  isPM,
  onSubmitDraft,
  onDeleteDraft,
  onQuickApprove,
  showToast,
  advRoute,
  onRouteFilterChange,
  advScale,
  onScaleFilterChange,
  advContractor,
  onContractorFilterChange,
  onResetFilters,
  projects = [],
}) => {
  return (
    <div className="rg-holo-card p-5 space-y-4">
      <ProposalFilterBar
        searchTerm={searchTerm}
        onSearchChange={onSearchChange}
        activeFilterTab={activeFilterTab}
        onTabChange={onTabChange}
        stats={hasList ? stats : undefined}
        onSetPage={onSetPage}
        advRoute={advRoute}
        onRouteFilterChange={onRouteFilterChange}
        advScale={advScale}
        onScaleFilterChange={onScaleFilterChange}
        advContractor={advContractor}
        onContractorFilterChange={onContractorFilterChange}
        onResetFilters={onResetFilters}
        projects={projects}
      />

      {readError && (
        <ErrorState
          title="Không tải được danh sách gói sửa chữa"
          message={readError}
          onRetry={onRetry}
        />
      )}

      {loading ? (
        <SkeletonLayout variant="table" />
      ) : (
        hasList && (
          <>
            {paginatedPackages.length === 0 ? (
              <EmptyState
                embedded
                title="Không có gói sửa chữa phù hợp"
                description="Thử thay đổi bộ lọc trạng thái, dự án hoặc từ khóa tìm kiếm."
              />
            ) : (
              <div className="overflow-x-auto w-full rounded-xl border border-[var(--rg-border)]">
                <table className="rg-table min-w-[720px] text-left">
                  <thead>
                    <tr>
                      <th className="w-14 text-center">STT</th>
                      <th>Gói sửa chữa</th>
                      <th>Khiếm khuyết</th>
                      <th>Lượt thi công</th>
                      <th>Người lập / Ngày trình</th>
                      <th>Trạng thái</th>
                      <th title="Số hạng mục đã có quyết định phê duyệt; không phải tiến độ thi công">Phê duyệt</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedPackages.map((pkg, idx) => (
                      <ProposalTableRow
                        key={pkg.id}
                        index={(currentPage - 1) * pageSize + idx + 1}
                        pkg={pkg}
                        onReadPackage={onReadPackage}
                        basePath={basePath}
                        isSupervisor={isSupervisor}
                        isPM={isPM}
                        onSubmitDraft={onSubmitDraft}
                        onDeleteDraft={onDeleteDraft}
                        onQuickApprove={onQuickApprove}
                        showToast={showToast}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filteredPackages.length > 0 && (
              <TablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredPackages.length}
                onPageChange={onSetPage}
                unitLabel="gói đề xuất"
              />
            )}
          </>
        )
      )}
    </div>
  )
}

export default ProposalTable
