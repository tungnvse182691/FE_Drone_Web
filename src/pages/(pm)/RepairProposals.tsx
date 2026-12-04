import React, { useEffect, useId, useState } from 'react'
import { PanelButton, PanelShell } from '../../components/ui/PanelKit'
import { useAuthStore } from '../../store/authStore'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { ProposalHeader } from './repair-proposals/ProposalHeader'
import { ProposalStats } from './repair-proposals/ProposalStats'
import { ProposalTable } from './repair-proposals/ProposalTable'
import { ProposalModals } from './repair-proposals/ProposalModals'
import { ObligationTransferPanel } from './repair-proposals/ObligationTransferPanel'
import { ResponsibilityItemPanel } from './repair-proposals/ResponsibilityItemPanel'
import type { ProjectChoice } from './repair-proposals/ProjectSelect'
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

const transferTabs = [
  { id: 'transfer', label: 'Chuyển giao nghĩa vụ', Panel: ObligationTransferPanel },
  { id: 'received', label: 'Hồ sơ nhận chuyển', Panel: ResponsibilityItemPanel },
] as const

function RepairTransferSection({ projects, initialProjectId }: { projects: ProjectChoice[]; initialProjectId?: string }) {
  const sectionId = useId()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<(typeof transferTabs)[number]['id']>('transfer')
  const [tabProjects, setTabProjects] = useState<Partial<Record<typeof tab, ProjectChoice[]>>>({})

  // Keep visited panels mounted so switching tabs preserves form input and pending transfers.
  useEffect(() => {
    if (open) setTabProjects(previous => previous[tab] === projects ? previous : { ...previous, [tab]: projects })
  }, [open, projects, tab])

  return <PanelShell icon="swap_horiz" title="Chuyển giao nghĩa vụ sửa chữa"
    className={open ? '' : '[&>.rg-panel-head]:border-b-0 [&>.rg-panel-head]:pb-0'}
    actions={<PanelButton aria-expanded={open} aria-controls={sectionId} onClick={() => setOpen(current => !current)}>
      {open ? 'Thu gọn' : 'Mở rộng'}
    </PanelButton>}>
    <div id={sectionId} hidden={!open}>
      <div role="tablist" aria-label="Chuyển giao nghĩa vụ sửa chữa" className="mb-3 flex flex-wrap gap-x-5 border-b border-brand-border"
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const next = event.key === 'Home' ? 'transfer' : event.key === 'End' ? 'received' : tab === 'transfer' ? 'received' : 'transfer'
          setTab(next)
          event.currentTarget.querySelector<HTMLButtonElement>(`[data-transfer-tab="${next}"]`)?.focus()
        }}>
        {transferTabs.map(({ id, label }) => <button key={id} type="button" role="tab" id={`${sectionId}-${id}-tab`}
          data-transfer-tab={id} aria-controls={`${sectionId}-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
          onClick={() => setTab(id)} className={`border-b-2 px-1 py-2 text-sm font-semibold ${tab === id ? 'border-brand-gold text-brand-dark' : 'border-transparent text-slate-600'}`}>
          {label}
        </button>)}
      </div>
      {transferTabs.map(({ id, Panel }) => <div key={id} id={`${sectionId}-${id}`} role="tabpanel"
        aria-labelledby={`${sectionId}-${id}-tab`} hidden={tab !== id}>
        {tabProjects[id] && <Panel projects={tabProjects[id]} initialProjectId={initialProjectId} />}
      </div>)}
    </div>
  </PanelShell>
}

export const RepairProposals: React.FC = () => {
  const authEpoch = useAuthStore(state => state.authEpoch)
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
    setAdvRoute,
    advScale,
    setAdvScale,
    advContractor,
    setAdvContractor,
    selectedPackageForDetail,
    setSelectedPackageForDetail,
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
    apiError,loading,createApi,
  } = useRepairProposalsState()

  return (
    <div className="space-y-6">
      {/* 1. WORKSPACE HEADER & BREADCRUMB */}
      <ProposalHeader
        basePath={basePath}
        totalPackagesCount={packages.length}
        isPM={isPM}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        projectName={currentProject?.name}
        projectCode={currentProject?.code}
      />

      {apiError && <ErrorState title="Không tải được gói đề xuất" message={apiError} />}
      {loading && packages.length === 0 ? (
        <SkeletonLayout variant="table" />
      ) : (
        <>
          <ProposalStats
            stats={stats}
            activeFilterTab={activeFilterTab}
            onTabChange={handleTabChange}
          />

      {/* 3. PACKAGES TABLE & ACTION HUB */}
      <ProposalTable
        onReadPackage={setSelectedPackageForDetail}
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
        advRoute={advRoute}
        onRouteFilterChange={setAdvRoute}
        advScale={advScale}
        onScaleFilterChange={setAdvScale}
        advContractor={advContractor}
        onContractorFilterChange={setAdvContractor}
        projects={projects}
        onResetFilters={() => {
          setAdvRoute('ALL')
          setAdvScale('ALL')
          setAdvContractor('ALL')
          setCurrentPage(1)
          showToast('Đã đặt lại tất cả bộ lọc.')
        }}
      />
        </>
      )}

      {(isPM || isSupervisor) && <RepairTransferSection key={`${authEpoch}:${advRoute}`}
        projects={projects} initialProjectId={advRoute === 'ALL' ? undefined : advRoute} />}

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
        selectedPackageForDetail={selectedPackageForDetail}
        setSelectedPackageForDetail={setSelectedPackageForDetail}
        isSupervisor={isSupervisor}
        isPM={isPM}
        handleQuickApprove={handleQuickApprove}
        handleSubmitDraftPackage={handleSubmitDraftPackage}
      />
    </div>
  )
}
