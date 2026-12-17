import './field-tasks/crewScreens.css'
import React from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

import { PolicySection } from './fast-track/PolicySection'
import { DispatchSection } from './fast-track/DispatchSection'
import { FastTrackModals } from './fast-track/FastTrackModals'
import { FastTrackHeader } from './fast-track/FastTrackHeader'
import { RoadCoverageConfirmModal } from './fast-track/RoadCoverageConfirmModal'
import { useFastTrackState } from './fast-track/useFastTrackState'

import { CrewListPosition } from './field-tasks/CrewListPosition'
import { CrewResults } from './fast-track/CrewResults'

export const FastTrackDispatch: React.FC = () => {
  const [params] = useSearchParams()
  const role = useAuthStore(state => state.user?.role)
  const legacyLink = params.get('view') === 'policy' || params.has('defectId') || params.has('itemId') || params.has('open')
  const authEpoch = useAuthStore(state => state.authEpoch)
  if (!legacyLink && (role === RoleCode.PROJECT_MANAGER || role === RoleCode.SUPERVISOR)) {
    const supervisor = role === RoleCode.SUPERVISOR
    const detail = params.has('resultId') && (params.has('resultTaskId') || params.has('taskId'))
    return <CrewListPosition detail={detail} key={[authEpoch, role, params.get('projectId')].join(':')}>
      <CrewResults readOnly={supervisor} basePath={supervisor ? '/sup' : '/pm'} />
    </CrewListPosition>
  }
  return <LegacyFastTrackDispatch />
}

const LegacyFastTrackDispatch: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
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
