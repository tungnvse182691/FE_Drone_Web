import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { CheckCircle2, X } from 'lucide-react'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { projectExportService, exportError } from '../../api/services/projectExportService'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { ItemApprovalStatus, RepairItemDetail } from './proposal-approval/types'
import { ApprovalDetailHeader } from './proposal-approval/ApprovalDetailHeader'
import { ApprovalStatsBar } from './proposal-approval/ApprovalStatsBar'
import { ApprovalItemsTable } from './proposal-approval/ApprovalItemsTable'
import { ApprovalModals } from './proposal-approval/ApprovalModals'
import { useProposalApprovalState } from './proposal-approval/useProposalApprovalState'

export type { ItemApprovalStatus, RepairItemDetail }

export const ProposalApprovalDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuthStore()

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const {
    loading,
    loadError,
    packageCode,
    packageName,
    routeDisplay,
    chainageDisplay,
    createdByName,
    createdAt,
    packageStatus,
    items,
    stats,
    filterTab,
    setFilterTab,
    searchTerm,
    setSearchTerm,
    currentPage,
    setCurrentPage,
    totalPages,
    filteredItems,
    displayedItems,
    viewingPhotoItem,
    setViewingPhotoItem,
    isBatchApproveConfirmOpen,
    setIsBatchApproveConfirmOpen,
    toastMessage,
    setToastMessage,
    showToast,
    handleQuickApproveItem,
    handleBatchApproveAll,
    activeProjectId,
    activePackageId,
  } = useProposalApprovalState(id)

  const handleExportPackage = async () => {
    if (!activeProjectId || !activePackageId) {
      showToast('Chưa xác định dự án/gói để xuất hồ sơ.')
      return
    }
    try {
      const created = await projectExportService.create(activeProjectId, {
        kind: 'DOSSIER',
        format: 'PDF',
        includeOriginalFiles: false,
        repairPackageIds: [activePackageId],
      })
      let job = created
      for (let i = 0; i < 60 && !['SUCCEEDED', 'FAILED'].includes(job.status); i++) {
        await new Promise((r) => setTimeout(r, 2000))
        job = await projectExportService.detail(activeProjectId, created.id)
      }
      if (job.status !== 'SUCCEEDED') {
        throw new Error(
          job.status === 'FAILED'
            ? `Máy chủ không tạo được hồ sơ (${job.errorCode || 'FAILED'}).`
            : 'Hồ sơ chưa hoàn tất sau 120 giây.',
        )
      }
      const file = await projectExportService.content(activeProjectId, created.id)
      const url = URL.createObjectURL(file.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      showToast(
        `Đã tạo và tải hồ sơ gói${job.completeness === 'PARTIAL' ? ' — chưa đầy đủ: ' + (job.missingSections || []).join(', ') : ''}.`,
      )
    } catch (e: unknown) {
      showToast(exportError(e))
    }
  }

  if (loading && items.length === 0 && !packageCode) {
    return <SkeletonLayout variant="detail" />
  }

  return (
    <div className="space-y-6 pb-20">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-40 rg-holo-card border-[#f97316]/50 px-4 py-3 flex items-center gap-3 text-xs text-[var(--rg-text)]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#f97316] shrink-0" />
          <span className="font-medium">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Đóng thông báo"
            className="text-[var(--rg-text-muted)] hover:text-[var(--rg-text)] ml-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && <ErrorState title="Không đọc được gói sửa chữa" message={loadError} />}

      <ApprovalDetailHeader
        packageCode={packageCode}
        packageName={packageName}
        routeDisplay={routeDisplay}
        chainageDisplay={chainageDisplay}
        createdByName={createdByName}
        createdAt={createdAt}
        status={packageStatus}
        basePath={basePath}
        stats={stats}
        isSupervisor={isSupervisor}
        onNavigateHome={() => navigate(`${basePath}/dashboard`)}
        onNavigateProposals={() => navigate(`${basePath}/proposals`)}
        onOpenBatchApprove={() => setIsBatchApproveConfirmOpen(true)}
        onExportPdf={() => handleExportPackage()}
        onOpenDispatch={() => navigate('/pm/repair-batches/assign')}
      />

      <ApprovalStatsBar stats={stats} />

      <ApprovalItemsTable
        items={items}
        filteredItems={filteredItems}
        displayedItems={displayedItems}
        filterTab={filterTab}
        setFilterTab={setFilterTab}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        totalPages={totalPages}
        stats={stats}
        onViewPhoto={(item) => setViewingPhotoItem(item)}
        onQuickApprove={handleQuickApproveItem}
        isSupervisor={isSupervisor}
      />

      <ApprovalModals
        packageCode={packageCode}
        stats={stats}
        onViewPhoto={(item) => setViewingPhotoItem(item)}
        isBatchApproveConfirmOpen={isBatchApproveConfirmOpen}
        onCloseBatchApproveConfirm={() => setIsBatchApproveConfirmOpen(false)}
        onBatchApproveAll={handleBatchApproveAll}
        viewingPhotoItem={viewingPhotoItem}
        onCloseViewingPhoto={() => setViewingPhotoItem(null)}
      />
    </div>
  )
}

export default ProposalApprovalDetail
