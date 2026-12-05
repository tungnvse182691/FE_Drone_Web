import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

import { PolicySection } from './fast-track/PolicySection'
import { DispatchSection } from './fast-track/DispatchSection'
import { FastTrackModals } from './fast-track/FastTrackModals'
import { FastTrackHeader } from './fast-track/FastTrackHeader'
import { RoadCoverageConfirmModal } from './fast-track/RoadCoverageConfirmModal'
import { useFastTrackState } from './fast-track/useFastTrackState'
import { fastTrackDefectsQuery } from './fast-track/useFastTrackDispatch'
import { fastTrackPolicyQuery, roadCoverageQuery } from './fast-track/useFastTrackPolicy'
import { projectCatalogOptions } from '../../api/services/projectCatalog'
import { warmOfficeQuery } from '../../api/officeWarmup'

export async function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  const actor = [authEpoch, user?.id, user?.role] as const
  const { items } = await warmOfficeQuery(projectCatalogOptions(...actor), signal)
  const projectId = items[0]?.projectId
  if (!projectId) return
  const [, , policy] = await Promise.all([
    warmOfficeQuery(fastTrackDefectsQuery(...actor, projectId), signal),
    warmOfficeQuery(roadCoverageQuery(...actor, projectId), signal),
    warmOfficeQuery(fastTrackPolicyQuery(...actor, projectId), signal),
  ])
  if (policy.warning) throw new Error(policy.warning)
}

export const FastTrackDispatch: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const {
    projectError, policyError, policyReadStatus, dispatchError, dispatchLoading,
    projects,
    selectedProjectId,
    handleProjectChange,
    showToast,
    // Policy states
    policyEditor, handleReadHistory,
    ruleSelection, setRuleSelection,
    currentPolicy,
    policyHistory,
    auditLogs,
    roadCoverage, selectCoverageScope, adoptCoverage,
    isRoadCoverageModalOpen,
    setIsRoadCoverageModalOpen,
    handleConfirmRoadCoverage,
    formVersionName,
    setFormVersionName,
    formMaxArea,
    setFormMaxArea,
    formMaxDepth,
    setFormMaxDepth,
    formPolicyNote,
    setFormPolicyNote,
    isPolicyModalOpen,
    setIsPolicyModalOpen,
    isAuditModalOpen,
    setIsAuditModalOpen,
    handleApplyPolicy,
    handleActivateDraft,
    // Dispatch states
    crewTeams,
    selectedDefectIds,
    crewFilter,
    setCrewFilter,
    statusFilter,
    setStatusFilter,
    isDispatchModalOpen,
    setIsDispatchModalOpen,
    selectedDispatchCrew,
    setSelectedDispatchCrew,
    dispatchNotes,
    setDispatchNotes,
    detailDefect,
    setDetailDefect,
    filteredDefects,
    selectedItems,
    dispatchPolicies,
    openDispatch,
    openTask,
    handleExecuteDispatch,
    coverageError,
    isSubmittingCoverage
  } = useFastTrackState(isSupervisor)

  return (
    <div className="space-y-6">
      {/* 1. BREADCRUMB & HEADER SECTION */}
      <FastTrackHeader
        basePath={basePath}
        isSupervisor={isSupervisor}
        onNavigateDashboard={() => navigate(`${basePath}/dashboard`)}
        onOpenPolicyModal={() => setIsPolicyModalOpen(true)}
        onScrollToDispatch={() => {
          const el = document.getElementById('dispatch-table-section')
          el?.scrollIntoView({ behavior: 'smooth' })
        }}
      />

      {(projectError || policyError || coverageError || dispatchError) && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">{[projectError,policyError,coverageError,dispatchError].filter(Boolean).join(' · ')}</p>}
      {/* 2. SECTION A: QUY CHUẨN CHÍNH SÁCH XỬ LÝ NHANH ÁP DỤNG & ĐỘ PHỦ TUYẾN (API-175, API-176) */}
      <PolicySection
        key={`${authEpoch}:${selectedProjectId}`}
        projectId={selectedProjectId}
        onSelectCoverageScope={selectCoverageScope}
        onReadPolicy={handleReadHistory}
        currentPolicy={currentPolicy}
        policyReadStatus={policyReadStatus}
        policyHistory={policyHistory}
        auditLogs={auditLogs}
        isSupervisor={isSupervisor}
        roadCoverage={roadCoverage}
        onOpenRoadCoverageModal={() => setIsRoadCoverageModalOpen(true)}
        onActivateDraft={handleActivateDraft}
        onOpenPolicyModal={() => setIsPolicyModalOpen(true)}
      />

      {/* 3. SECTION B: ĐIỀU PHỐI & THEO DÕI KHIẾM KHUYẾT THỰC TẾ TRONG CSDL */}
      <DispatchSection
        loading={dispatchLoading}
        readError={projectError || dispatchError}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onProjectChange={handleProjectChange}
        crews={crewTeams}
        filteredDefects={filteredDefects}
        crewFilter={crewFilter}
        statusFilter={statusFilter}
        dispatchPolicies={dispatchPolicies}
        policyError={policyError}
        setCrewFilter={setCrewFilter}
        setStatusFilter={setStatusFilter}
        setDetailDefect={setDetailDefect}
        onOpenPolicy={() => setIsPolicyModalOpen(true)}
        onOpenDispatch={openDispatch}
        onOpenTask={row => {
          void openTask(row, (projectId, taskId) => navigate(`${basePath}/field-tasks?${new URLSearchParams({projectId, highlightCode: taskId})}`))
        }}
        isSupervisor={isSupervisor}
      />

      {/* MODALS */}
      <FastTrackModals
        policyEditor={policyEditor}
        roadCoverage={roadCoverage}
        ruleSelection={ruleSelection}
        setRuleSelection={setRuleSelection}
        key={selectedProjectId}
        projectId={selectedProjectId}
        actionError={policyError || dispatchError}
        isPolicyModalOpen={isPolicyModalOpen}
        setIsPolicyModalOpen={setIsPolicyModalOpen}
        currentPolicy={currentPolicy}
        formVersionName={formVersionName}
        setFormVersionName={setFormVersionName}
        formMaxArea={formMaxArea}
        setFormMaxArea={setFormMaxArea}
        formMaxDepth={formMaxDepth}
        setFormMaxDepth={setFormMaxDepth}
        formPolicyNote={formPolicyNote}
        setFormPolicyNote={setFormPolicyNote}
        handleApplyPolicy={handleApplyPolicy}
        isAuditModalOpen={isAuditModalOpen}
        setIsAuditModalOpen={setIsAuditModalOpen}
        auditLogs={auditLogs}
        detailDefect={detailDefect}
        setDetailDefect={setDetailDefect}
        isDispatchModalOpen={isDispatchModalOpen}
        setIsDispatchModalOpen={setIsDispatchModalOpen}
        selectedDefectIds={selectedDefectIds}
        selectedItems={selectedItems}
        selectedDispatchCrew={selectedDispatchCrew}
        setSelectedDispatchCrew={setSelectedDispatchCrew}
        crewTeams={crewTeams}
        dispatchNotes={dispatchNotes}
        setDispatchNotes={setDispatchNotes}
        handleExecuteDispatch={handleExecuteDispatch}
        showToast={showToast}
      />

      {/* Modal Phê duyệt độ phủ tuyến đường bảo hành (API-176 - SUP-08) */}
      {roadCoverage && (
        <RoadCoverageConfirmModal
          key={`coverage:${selectedProjectId}`}
          isOpen={isRoadCoverageModalOpen}
          onClose={() => setIsRoadCoverageModalOpen(false)}
          roadCoverage={roadCoverage}
          onConfirm={handleConfirmRoadCoverage}
          onCoverageRead={adoptCoverage}
          errorMessage={coverageError}
          isSubmitting={isSubmittingCoverage}
        />
      )}
    </div>
  )
}
