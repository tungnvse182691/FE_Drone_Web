import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { scrollMainTo } from '../../utils/mainScroll'
import { ArrowLeft } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { useAuthStore } from '../../store/authStore'
import { NormalDispatchGroups, NormalDispatchDetail } from './repair-proposals/NormalDispatchGroups'
import { ProposalHeader } from './repair-proposals/ProposalHeader'
import { ProposalTable } from './repair-proposals/ProposalTable'
import { ProposalModals } from './repair-proposals/ProposalModals'
import { ProposalDetailModal } from './repair-proposals/ProposalDetailModal'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { useRepairProposalsState } from './repair-proposals/useRepairProposalsState'
import type {
  ProposalWorkPackage,
  UnassignedDefectItem,
  RouteSegmentOption,
  RouteOption,
} from './repair-proposals/types'

export type {
  ProposalWorkPackage,
  UnassignedDefectItem,
  RouteSegmentOption,
  RouteOption,
}

export const RepairProposals: React.FC = () => (
  <CaseNavigationGuard recordParameter="repairPackageId"><RepairProposalsContent /></CaseNavigationGuard>
)

function RepairProposalsContent() {
  const [params] = useSearchParams()
  const groupId = params.get('normalGroupId')
  const projectId = params.get('projectId') ?? ''
  if (groupId) return <NormalDispatchDetail key={projectId + ':' + groupId} projectId={projectId} groupId={groupId} />
  return <RepairProposalsList />
}

function RepairProposalsList() {
  const authEpoch = useAuthStore(state => state.authEpoch)
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const detailHeading = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listScroll = useRef(0)
  const {
    isSupervisor,
    isPM,
    basePath,
    packages,
    searchTerm,
    setSearchTerm,
    activeFilterTab,
    handleTabChange,
    isPDFPreviewModalOpen,
    setIsPDFPreviewModalOpen,
    currentPage,
    setCurrentPage,
    pageSize,
    totalPages,
    advRoute,
    advScale,
    setAdvScale,
    advContractor,
    setAdvContractor,
    packageId,
    selectedPackage,
    openPackage,
    showToast,
    isCreateModalOpen,
    setIsCreateModalOpen,
    formRouteId,
    formSegmentId,
    formPackageName,
    setFormPackageName,
    formContractor,
    setFormContractor,
    formDurationDays,
    setFormDurationDays,
    formTechnicalMethod,
    setFormTechnicalMethod,
    currentRoute,
    currentRouteSegments,
    currentSegment,
    unassignedDefects,
    handleRouteChange,
    handleSegmentChange,
    modalCalculations,
    handleToggleDefect,
    handleUpdateDefectSolution,
    handleSaveDraft,
    handleSubmitDraftPackage,
    handleDeleteDraft,
    handleQuickApprove,
    stats,
    filteredPackages,
    paginatedPackages,
    projects,
    currentProject,
    availableRoutes,
    projectMembers,
    apiError, loading, searchLoading, hasList, reloadPackages, createApi,
  } = useRepairProposalsState()
  const detailOpen = Boolean(packageId)
  const wasDetailOpen = useRef(detailOpen)
  useLayoutEffect(() => {
    if (detailOpen) {
      listScroll.current = location.state?.proposalListScroll ?? 0
      detailHeading.current?.focus({ preventScroll: true })
      scrollMainTo(0, 'instant')
    } else if (wasDetailOpen.current) {
      list.current?.focus({ preventScroll: true })
      scrollMainTo(listScroll.current, 'instant')
    }
    wasDetailOpen.current = detailOpen
  }, [detailOpen, location.state, packageId])
  const closePackage = useCallback(() => {
    if (location.state?.proposalListEntry === true) {
      navigate(-1)
      return
    }
    const next = new URLSearchParams(params)
    next.delete('repairPackageId')
    setParams(next, { replace: true })
  }, [location.state, navigate, params, setParams])

  const detailTrail = useMemo(() => {
    if (!detailOpen) return undefined
    const label = selectedPackage
      ? selectedPackage.view.code &&
        selectedPackage.view.title &&
        !selectedPackage.view.title.toLowerCase().includes(selectedPackage.view.code.toLowerCase())
        ? `${selectedPackage.view.code} · ${selectedPackage.view.title}`
        : selectedPackage.view.code || selectedPackage.view.title || 'Chi tiết gói sửa chữa'
      : loading
        ? 'Chi tiết gói sửa chữa'
        : 'Không tìm thấy gói sửa chữa'
    return [{ label }]
  }, [detailOpen, selectedPackage, loading])

  useRouteBreadcrumb(
    detailTrail
      ? { trailExtension: detailTrail, onExitTrailExtension: closePackage }
      : null,
  )

  return (
    <>
    <div ref={list} tabIndex={-1} hidden={detailOpen} className="min-w-0 space-y-5">
      {/* 1. WORKSPACE HEADER & BREADCRUMB */}
      <ProposalHeader
        basePath={basePath}
        totalPackagesCount={loading || apiError ? undefined : packages.length}
        isPM={isPM}
        onOpenBatchApproval={isSupervisor ? () => navigate('/sup/field-tasks?' + new URLSearchParams({ projectId: advRoute, tab: 'GROUPS' })) : undefined}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        projectName={currentProject?.name}
        projectCode={currentProject?.code}
      />

      {/* 2. PACKAGES TABLE & COMPACT STATUS BAR */}
      <ProposalTable
        loading={loading || searchLoading}
        hasList={hasList}
        readError={apiError}
        onRetry={reloadPackages}
        onReadPackage={openPackage}
        searchTerm={searchTerm}
        onSearchChange={(val) => {
          setSearchTerm(val)
          setCurrentPage(1)
        }}
        activeFilterTab={activeFilterTab}
        onTabChange={handleTabChange}
        stats={stats}
        packages={packages}
        paginatedPackages={paginatedPackages}
        filteredPackages={filteredPackages}
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        onSetPage={setCurrentPage}
        basePath={basePath}
        isSupervisor={isSupervisor}
        isPM={isPM}
        onSubmitDraft={handleSubmitDraftPackage}
        onDeleteDraft={handleDeleteDraft}
        onQuickApprove={handleQuickApprove}
        showToast={showToast}
        advScale={advScale}
        onScaleFilterChange={setAdvScale}
        advContractor={advContractor}
        onContractorFilterChange={setAdvContractor}
        onResetFilters={() => {
          setAdvScale('ALL')
          setAdvContractor('ALL')
          setCurrentPage(1)
          showToast('Đã đặt lại tất cả bộ lọc.')
        }}
      />

      {(isPM || isSupervisor) && <NormalDispatchGroups key={`normal:${authEpoch}:${advRoute}`} projects={projects} initialProjectId={advRoute === 'ALL' ? undefined : advRoute} />}


      {/* 4. MODALS HUB */}
      <ProposalModals
        createApi={createApi}
        isCreateModalOpen={isCreateModalOpen}
        setIsCreateModalOpen={setIsCreateModalOpen}
        formPackageName={formPackageName}
        setFormPackageName={setFormPackageName}
        formRouteId={formRouteId}
        handleRouteChange={handleRouteChange}
        availableRoutes={availableRoutes}
        formSegmentId={formSegmentId}
        handleSegmentChange={handleSegmentChange}
        currentRouteSegments={currentRouteSegments}
        currentSegment={currentSegment}
        currentRoute={currentRoute}
        formContractor={formContractor}
        setFormContractor={setFormContractor}
        formDurationDays={formDurationDays}
        setFormDurationDays={setFormDurationDays}
        formTechnicalMethod={formTechnicalMethod}
        setFormTechnicalMethod={setFormTechnicalMethod}
        unassignedDefects={unassignedDefects}
        handleToggleDefect={handleToggleDefect}
        handleUpdateDefectSolution={handleUpdateDefectSolution}
        modalCalculations={modalCalculations}
        handleSaveDraft={handleSaveDraft}
        projectMembers={projectMembers}
        isPDFPreviewModalOpen={isPDFPreviewModalOpen}
        setIsPDFPreviewModalOpen={setIsPDFPreviewModalOpen}
        packages={packages}
        showToast={showToast}
      />
    </div>
    {detailOpen && <div ref={detailHeading} tabIndex={-1} className="min-w-0 space-y-4">
      <div className="md:hidden">
        <ArcButton type="button" variant="secondary" size="sm" onClick={closePackage}>
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Gói sửa chữa</span>
        </ArcButton>
      </div>
      {selectedPackage ? (
        <ProposalDetailModal key={`${authEpoch}:${selectedPackage.view.route_id}:${selectedPackage.view.id}`}
          selectedPackageForDetail={selectedPackage.view} initialItems={selectedPackage.items} isSupervisor={isSupervisor} isPM={isPM} />
      ) : loading ? (
        <SkeletonLayout variant="detail" />
      ) : (
        <ErrorState
          title="Không tìm thấy gói sửa chữa"
          message={apiError || 'Không tìm thấy gói sửa chữa trong phạm vi được phép đọc.'}
          onRetry={apiError ? reloadPackages : undefined}
        />
      )}
    </div>}
    </>
  )
}
