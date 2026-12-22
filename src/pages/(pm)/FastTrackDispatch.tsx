import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

import { FieldRepairPoints } from './field-tasks/FieldRepairPoints'
import { PolicySection } from './fast-track/PolicySection'
import { DispatchSection } from './fast-track/DispatchSection'
import { FastTrackModals } from './fast-track/FastTrackModals'
import { FastTrackHeader } from './fast-track/FastTrackHeader'
import { RoadCoverageConfirmModal } from './fast-track/RoadCoverageConfirmModal'
import { useFastTrackState } from './fast-track/useFastTrackState'

import { PolicySets } from './field-tasks/PolicySets'
export const FastTrackDispatch: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const {
    view, params, projectLoading,
    projectError, policyError, policyReadStatus, dispatchError, dispatchLoading,
    selectedProjectId,
    showToast,
    // Policy states
    policyEditor, handleReadHistory, loadPolicyData,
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

  const views = [
    ['points', 'Điểm sửa hiện trường'],
    ['policy', 'Chính sách & độ phủ'],
    ['legacy', 'Hồ sơ Fast Track cũ'],
  ] as const
  const viewLink = (nextView: typeof view) => {
    const next = new URLSearchParams(params)
    for (const key of ['pointId', 'defectId', 'itemId', 'open', 'view']) next.delete(key)
    if (nextView !== 'points') next.set('view', nextView)
    return { search: next.toString() }
  }
  const errors = [projectError, view !== 'points' && policyError, view === 'policy' && coverageError, view === 'legacy' && dispatchError].filter(Boolean)

  return (
    <div className="space-y-6">
      {/* 1. BREADCRUMB & HEADER SECTION */}
      <FastTrackHeader />
      <nav aria-label="Mục điều phối nhanh" className="rg-holo-card flex flex-wrap gap-2 p-3">
        {views.map(([id, label]) => <Link key={id} to={viewLink(id)} aria-current={view === id ? 'page' : undefined}
          className={`rg-btn ${view === id ? 'rg-btn-primary' : ''}`}>
          {label}
        </Link>)}
      </nav>
      {!!errors.length && <p role="alert" className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-sm text-[var(--danger)]">{errors.join(' · ')}</p>}
      {view === 'points' && (selectedProjectId
        ? <FieldRepairPoints key={authEpoch + ':' + selectedProjectId} projectId={selectedProjectId} />
        : projectLoading ? <p role="status">Đang tải dự án…</p>
        : !projectError && <p>Chọn dự án để xem điểm sửa hiện trường.</p>)}
      {/* 2. SECTION A: QUY CHUẨN CHÍNH SÁCH XỬ LÝ NHANH ÁP DỤNG & ĐỘ PHỦ TUYẾN (API-175, API-176) */}
      {view === 'policy' && selectedProjectId && <PolicySets onPublished={() => void loadPolicyData()} project={selectedProjectId} key={authEpoch + ':' + selectedProjectId} />}
      {view === 'policy' && <PolicySection
        key={`policy:${authEpoch}:${selectedProjectId}`}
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
      />}

      {/* 3. SECTION B: ĐIỀU PHỐI & THEO DÕI KHIẾM KHUYẾT THỰC TẾ TRONG CSDL */}
      {view === 'legacy' && <DispatchSection
        loading={dispatchLoading}
        readError={projectError || dispatchError}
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
      />}

      {/* MODALS */}
      {view !== 'points' && <FastTrackModals
        policyEditor={policyEditor}
        roadCoverage={roadCoverage}
        ruleSelection={ruleSelection}
        setRuleSelection={setRuleSelection}
        key={`modals:${authEpoch}:${selectedProjectId}`}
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
        detailDefect={view === 'legacy' ? detailDefect : null}
        setDetailDefect={setDetailDefect}
        isDispatchModalOpen={view === 'legacy' && isDispatchModalOpen}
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
      />}

      {/* Modal Phê duyệt độ phủ tuyến đường bảo hành (API-176 - SUP-08) */}
      {view === 'policy' && roadCoverage && (
        <RoadCoverageConfirmModal
          key={`coverage:${authEpoch}:${selectedProjectId}`}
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
