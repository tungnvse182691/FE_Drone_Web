import React from 'react'
import { useRecordProject } from '../../components/layout/OfficeProject'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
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
  const { search } = useLocation()
  const epoch = useAuthStore((s) => s.authEpoch)
  const params = new URLSearchParams(search)
  return <ApprovalDetail key={JSON.stringify([epoch, id, params.get('projectId'), params.get('itemId')])} id={id} />
}

const ApprovalDetail = ({ id }: { id?: string }) => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const {
    loading,
    loadError,
    approvalError,
    packageCode,
    packageName,
    routeDisplay,
    chainageDisplay,
    createdByName,
    createdAt,
    packageStatus,
    packageStatusLabel,
    rawItems,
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
    pendingApproveItemId,
    setPendingApproveItemId,
    showToast,
    handleQuickApproveItem,
    executeQuickApproveItem,
    handleBatchApproveAll,
    batchResults,
    batchPendingCount,
    activeProjectId,
    activePackageId,
  } = useProposalApprovalState(id)

  useRecordProject(loading || loadError ? undefined : activeProjectId)
  const cleanCode = packageCode && packageCode.trim() !== '—' && packageCode.trim() !== '-' ? packageCode.trim() : ''
  const cleanName = packageName && packageName.trim() !== '—' && packageName.trim() !== '-' ? packageName.trim() : ''
  const proposalBreadcrumbLabel =
    cleanCode && cleanName && !cleanName.toLowerCase().includes(cleanCode.toLowerCase())
      ? `${cleanCode} · ${cleanName}`
      : cleanCode || cleanName || (!loading && loadError ? 'Không tìm thấy gói sửa chữa' : undefined)
  useRouteBreadcrumb(proposalBreadcrumbLabel ? { currentLabel: proposalBreadcrumbLabel } : null)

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

  if (!activePackageId && !loadError) {
    return <SkeletonLayout variant="detail" />
  }

  if (loadError) return <ErrorState title="Không đọc được gói sửa chữa" message={loadError} />

  return (
    <div className="space-y-6 pb-20">

      <ApprovalDetailHeader
        packageCode={packageCode}
        packageName={packageName}
        routeDisplay={routeDisplay}
        chainageDisplay={chainageDisplay}
        createdByName={createdByName}
        createdAt={createdAt}
        status={packageStatus}
        statusLabel={packageStatusLabel}
        basePath={basePath}
        stats={stats}
        isSupervisor={isSupervisor}
        onNavigateHome={() => navigate(`${basePath}/dashboard`)}
        onNavigateProposals={() => navigate(`${basePath}/proposals`)}
        onOpenBatchApprove={() => setIsBatchApproveConfirmOpen(true)}
        onExportPdf={() => handleExportPackage()}
        onOpenDispatch={() => navigate('/pm/repair-batches/assign?' + new URLSearchParams({
          projectId: activeProjectId || '',
          packageId: activePackageId || '',
        }))}
      />

      <ApprovalStatsBar stats={stats} />

      {approvalError && !pendingApproveItemId && <p role="alert" className="text-sm text-[var(--danger)]">{approvalError}</p>}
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
        batchPendingCount={batchPendingCount}
        projectId={activeProjectId}
        packageId={activePackageId}
        sourceItem={rawItems.find(item => item.id === viewingPhotoItem?.id)}
        isBatchApproveConfirmOpen={isBatchApproveConfirmOpen}
        onCloseBatchApproveConfirm={() => setIsBatchApproveConfirmOpen(false)}
        batchResults={batchResults}
        onBatchApproveAll={handleBatchApproveAll}
        pendingApproveItemId={pendingApproveItemId}
        approvalError={approvalError}
        onCloseQuickApprove={() => setPendingApproveItemId(null)}
        onConfirmQuickApprove={executeQuickApproveItem}
        viewingPhotoItem={viewingPhotoItem}
        onCloseViewingPhoto={() => setViewingPhotoItem(null)}
      />
    </div>
  )
}

export default ProposalApprovalDetail
