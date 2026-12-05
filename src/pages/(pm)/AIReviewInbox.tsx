// @refresh reset
// Custom hooks in .ts are not signature-instrumented; remount this boundary after edits.
import { createPortal } from 'react-dom'
import React, { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { RoleCode } from '../../types/enums'
import { Icon } from '../../components/ui/Icon'

import { ReviewHeader } from './ai-review/ReviewHeader'
import { ReviewFilterBar } from './ai-review/ReviewFilterBar'
import { ReviewCasesTable } from './ai-review/ReviewCasesTable'
import { ReviewDetailPage } from './ai-review/ReviewDetailPage'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { ReviewModals } from './ai-review/ReviewModals'
import { useAIReviewState } from './ai-review/useAIReviewState'
import { CaseReportMediaProvider } from './ai-review/useCaseReportMedia'

export type { TriageCase } from './ai-review/types'

export const AIReviewInbox: React.FC = () => (
  <CaseNavigationGuard><InboxContent /></CaseNavigationGuard>
)

function InboxContent() {
  const { user } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const state = useAIReviewState()
  const { state: navigation } = useLocation()
  const caseId = state.intake.caseId
  const listScroll = useRef(navigation?.caseInboxScroll ?? 0)
  const previousCase = useRef(caseId)
  const openedCase = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (caseId) {
      if (!previousCase.current) listScroll.current = navigation?.caseInboxScroll ?? 0
      openedCase.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    } else if (previousCase.current) {
      list.current?.focus({ preventScroll: true })
      window.scrollTo({ top: listScroll.current, behavior: 'instant' })
    }
    previousCase.current = caseId
  }, [caseId, navigation?.caseInboxScroll])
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
    setSelectedCaseId, selectedCase, activeTab, setActiveTab,
    sourceFilter, setSourceFilter, lineTypeFilter, setLineTypeFilter, projectFilter, setProjectFilter, priorityFilter, setPriorityFilter,
    searchQuery, setSearchQuery, toastMessage, setToastMessage, showToast,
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
      {/* Toast Notification */}
      {toastMessage && createPortal(
        <div role="status" className="fixed bottom-6 right-6 z-[9999] max-w-[calc(100vw-3rem)] bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <Icon name="check_circle" size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-medium break-words min-w-0">{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white cursor-pointer ml-2">
            <Icon name="close" size={16} />
          </button>
        </div>, document.body
      )}

      <div hidden={!!caseId} ref={list} tabIndex={-1} className={caseId ? undefined : 'space-y-5'}>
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
      </div>

      {caseId && <ReviewDetailPage
        key={caseId}
        pageRef={openedCase}
        onDefectRecorded={message => useToastStore.getState().show('success', message, 'amber')}
        evidenceRequest={state.evidenceRequest}
        loading={state.intake.detailLoading}
        error={state.intake.detailError}
        onRetry={state.intake.retryDetail}
        onCaseChanged={state.intake.retryDetail}
        onClose={() => setSelectedCaseId('')}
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
      />}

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
export { warmCaseInbox as warmOfficeMenu } from './ai-review/useCaseIntake'
