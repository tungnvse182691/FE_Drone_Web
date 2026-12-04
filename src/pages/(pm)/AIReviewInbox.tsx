// @refresh reset
// Custom hooks in .ts are not signature-instrumented; remount this boundary after edits.
import React from 'react'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { RoleCode } from '../../types/enums'

import { ReviewHeader } from './ai-review/ReviewHeader'
import { ReviewFilterBar } from './ai-review/ReviewFilterBar'
import { ReviewCasesTable } from './ai-review/ReviewCasesTable'
import { ReviewDetailModal } from './ai-review/ReviewDetailModal'
import { ReviewModals } from './ai-review/ReviewModals'
import { useAIReviewState } from './ai-review/useAIReviewState'
import { CaseReportMediaProvider } from './ai-review/useCaseReportMedia'

export type { TriageCase } from './ai-review/types'

export const AIReviewInbox: React.FC = () => {
  const { user } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const state = useAIReviewState()
  const activeProjects = state.projects
  const {
    cases, viewSourceMode, handleSetViewSourceMode, expandedMasterIds, handleToggleExpandMaster,
    collapseMergedRows, setCollapseMergedRows, selectedReportIds, setSelectedReportIds,
    isLinkReportsModalOpen, setIsLinkReportsModalOpen, linkMasterCaseId, setLinkMasterCaseId,
    linkAuditNotes, setLinkAuditNotes, isTriageProjectModalOpen, setIsTriageProjectModalOpen,
    targetTriageCase, selectedProjectId, setSelectedProjectId, isNoDefectModalOpen, setIsNoDefectModalOpen,
    noDefectReason, setNoDefectReason, isPublishModalOpen, setIsPublishModalOpen, publishPublicNote,
    setPublishPublicNote, isRequestSurveyModalOpen, setIsRequestSurveyModalOpen, surveyMode, setSurveyMode,
    surveyReason, setSurveyReason, surveyAssignedCrew, setSurveyAssignedCrew, surveySlaHours, setSurveySlaHours,
    setSelectedCaseId, isDetailModalOpen, setIsDetailModalOpen, selectedCase, activeTab, setActiveTab,
    sourceFilter, setSourceFilter, lineTypeFilter, setLineTypeFilter, projectFilter, setProjectFilter, priorityFilter, setPriorityFilter,
    searchQuery, setSearchQuery, showToast,
    isMergeModalOpen, setIsMergeModalOpen,
    isPhotoZoomModalOpen, setIsPhotoZoomModalOpen,
    currentSeverity, setCurrentSeverity, currentUrgency, setCurrentUrgency, currentArea, setCurrentArea,
    currentDepth, setCurrentDepth, currentNotes, setCurrentNotes, filteredCases, pendingCount,
    criticalCount, mergedCount, surveyCount, citizenCount, unassignedCitizenCount, droneAICount, handleSelectCase, handleToggleClusterItem, handleVerifyDefect,
    handleOpenRequestSurveyModal, handleConfirmRequestSurvey, handleNavigateFastTrack,
    handleToggleSelectReport, handleSelectAllReports, handleOpenLinkReportsModal,
    handleConfirmLinkReports, handleUnlinkReport, handleOpenTriageProject, handleConfirmTriageProject,
    handleOpenNoDefectModal, handleConfirmNoDefect, handleConclusionOutOfScope,
    handleResetConclusion, handleOpenPublishModal, handleConfirmPublishResult,
    handleExecuteMerge
  } = state

  return (
    <CaseReportMediaProvider caseId={state.intake.selected?.id || ''} caseVersion={state.intake.selected?.version}>
    <div className="space-y-5">
      {/* 1. Header & Quick Actions */}
      <ReviewHeader
        basePath={basePath}
        isSupervisor={isSupervisor}
        cases={cases}
        pendingCount={pendingCount}
        selectedCase={selectedCase}
        onNavigateFastTrack={handleNavigateFastTrack}
        showToast={showToast}
      />

      <div className="min-w-0 space-y-4">
        <section aria-label="Bộ lọc hồ sơ" className="min-w-0">
          <ReviewFilterBar
            cases={cases}
            projectsList={activeProjects}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            pendingCount={pendingCount}
            mergedCount={mergedCount}
            surveyCount={surveyCount}
            criticalCount={criticalCount}
            setSourceFilter={setSourceFilter}
            lineTypeFilter={lineTypeFilter}
            setLineTypeFilter={setLineTypeFilter}
            projectFilter={projectFilter}
            setProjectFilter={setProjectFilter}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            setSearchQuery={setSearchQuery}
            showToast={showToast}
          />
        </section>
        <section aria-label="Danh sách hồ sơ tiếp nhận" className="min-w-0">
          {state.isLoading && <p role="status" className="text-sm text-slate-500">Đang tải hồ sơ...</p>}
          {state.loadError && <div role="alert" className="text-sm text-rose-700">{state.loadError} <button type="button" onClick={state.retryLoad} className="underline">Thử lại</button></div>}

          {/* 3. Master list and selected source summary */}
          {(!state.isLoading && !state.loadError || cases.length > 0) && <div className="w-full">
            <ReviewCasesTable
              viewSourceMode={viewSourceMode}
              cases={cases}
              filteredCases={filteredCases}
              selectedCase={selectedCase}
              isSupervisor={isSupervisor}
              onSelectCase={handleSelectCase}
              selectedReportIds={selectedReportIds}
              onToggleSelectReport={handleToggleSelectReport}
              onSelectAllReports={handleSelectAllReports}
              collapseMergedRows={collapseMergedRows}
              setCollapseMergedRows={setCollapseMergedRows}
              expandedMasterIds={expandedMasterIds}
              onToggleExpandMaster={handleToggleExpandMaster}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              sourceFilter={sourceFilter}
              setSourceFilter={setSourceFilter}
              onOpenTriageProject={handleOpenTriageProject}
              onOpenLinkReportsModal={handleOpenLinkReportsModal}
              onUnlinkReport={handleUnlinkReport}
              onOpenMergeModal={(c) => {
                handleSelectCase(c)
                setIsMergeModalOpen(true)
              }}
              onClearSelectedReports={() => setSelectedReportIds([])}
            />
          </div>}
        </section>
      </div>

      {/* 4. MODAL HỒ SƠ THẨM ĐỊNH */}
      <ReviewDetailModal
        onDefectRecorded={message => useToastStore.getState().show('success', message, 'amber')}
        isOpen={isDetailModalOpen}
        evidenceRequest={state.evidenceRequest}
        loading={state.intake.detailLoading}
        error={state.intake.detailError}
        onRetry={state.intake.retryDetail}
        onCaseChanged={state.intake.retryDetail}
        onClose={() => setIsDetailModalOpen(false)}
        selectedCase={selectedCase}
        isSupervisor={isSupervisor}
        setSelectedCaseId={setSelectedCaseId}
        cases={cases}
        currentSeverity={currentSeverity}
        setCurrentSeverity={setCurrentSeverity}
        currentUrgency={currentUrgency}
        setCurrentUrgency={setCurrentUrgency}
        currentArea={currentArea}
        setCurrentArea={setCurrentArea}
        currentDepth={currentDepth}
        setCurrentDepth={setCurrentDepth}
        currentNotes={currentNotes}
        setCurrentNotes={setCurrentNotes}
        onVerifyDefect={handleVerifyDefect}
        onOpenNoDefectModal={handleOpenNoDefectModal}
        onConclusionOutOfScope={handleConclusionOutOfScope}
        onResetConclusion={handleResetConclusion}
        onOpenRequestSurveyModal={handleOpenRequestSurveyModal}
        onOpenPublishModal={handleOpenPublishModal}
        onNavigateFastTrack={handleNavigateFastTrack}
        onUnlinkReport={handleUnlinkReport}
        onOpenTriageProject={handleOpenTriageProject}
        onOpenPhotoZoomModal={() => setIsPhotoZoomModalOpen(true)}
        onOpenMergeModal={(c) => {
          handleSelectCase(c)
          setIsMergeModalOpen(true)
        }}
        onToggleClusterItem={handleToggleClusterItem}
      />

      {/* 5. MODALS HUB */}
      <ReviewModals
        selectedCase={selectedCase}
        targetTriageCase={targetTriageCase}
        cases={cases}
        selectedReportIds={selectedReportIds}
        projects={activeProjects}
        isMergeModalOpen={isMergeModalOpen}
        setIsMergeModalOpen={setIsMergeModalOpen}
        onExecuteMerge={handleExecuteMerge}
        isPhotoZoomModalOpen={isPhotoZoomModalOpen}
        setIsPhotoZoomModalOpen={setIsPhotoZoomModalOpen}
        isLinkReportsModalOpen={isLinkReportsModalOpen}
        setIsLinkReportsModalOpen={setIsLinkReportsModalOpen}
        linkMasterCaseId={linkMasterCaseId}
        setLinkMasterCaseId={setLinkMasterCaseId}
        linkAuditNotes={linkAuditNotes}
        setLinkAuditNotes={setLinkAuditNotes}
        onConfirmLinkReports={handleConfirmLinkReports}
        isTriageProjectModalOpen={isTriageProjectModalOpen}
        setIsTriageProjectModalOpen={setIsTriageProjectModalOpen}
        selectedProjectId={selectedProjectId}
        setSelectedProjectId={setSelectedProjectId}
        onConfirmTriageProject={handleConfirmTriageProject}
        triagePending={state.intake}
        isNoDefectModalOpen={isNoDefectModalOpen}
        setIsNoDefectModalOpen={setIsNoDefectModalOpen}
        noDefectReason={noDefectReason}
        setNoDefectReason={setNoDefectReason}
        onConfirmNoDefect={handleConfirmNoDefect}
        onReviewNoDefect={state.handleReviewNoDefect}
        isPublishModalOpen={isPublishModalOpen}
        setIsPublishModalOpen={setIsPublishModalOpen}
        publishPublicNote={publishPublicNote}
        setPublishPublicNote={setPublishPublicNote}
        onConfirmPublishResult={handleConfirmPublishResult}
        isRequestSurveyModalOpen={isRequestSurveyModalOpen}
        setIsRequestSurveyModalOpen={setIsRequestSurveyModalOpen}
        surveyMode={surveyMode}
        setSurveyMode={setSurveyMode}
        surveyReason={surveyReason}
        setSurveyReason={setSurveyReason}
        surveyAssignedCrew={surveyAssignedCrew}
        setSurveyAssignedCrew={setSurveyAssignedCrew}
        surveySlaHours={surveySlaHours}
        setSurveySlaHours={setSurveySlaHours}
        onConfirmRequestSurvey={handleConfirmRequestSurvey}
      />
    </div>
    </CaseReportMediaProvider>
  )
}

export default AIReviewInbox
