// @refresh reset
// Custom hooks in .ts are not signature-instrumented; remount this boundary after edits.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRecordProject } from '../../components/layout/OfficeProject'
import { scrollMainTo } from '../../utils/mainScroll'
import { Navigate, useLocation } from 'react-router-dom'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { RoleCode } from '../../types/enums'

import { ReportSuggestionQueue } from './ai-review/ReportSuggestionQueue'
import { ReviewHeader } from './ai-review/ReviewHeader'
import { ReviewFilterBar } from './ai-review/ReviewFilterBar'
import { ReviewCasesTable } from './ai-review/ReviewCasesTable'
import { ReviewDetailPage } from './ai-review/ReviewDetailPage'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { ReviewModals } from './ai-review/ReviewModals'
import './ai-review/inbox-icons.css'
import { useAIReviewState } from './ai-review/useAIReviewState'
import { CaseReportMediaProvider } from './ai-review/useCaseReportMedia'

export type { TriageCase } from './ai-review/types'

export const AIReviewInbox: React.FC = () => {
  const location = useLocation()
  const role = useAuthStore(state => state.user?.role)
  const current = new URLSearchParams(location.search)
  if (role === RoleCode.PROJECT_MANAGER && current.get('tab') === 'field-observations') {
    const search = new URLSearchParams({ tab: 'pending' })
    const projectId = current.get('projectId')
    const observationId = current.get('observationId')
    if (projectId && projectId !== 'ALL' && projectId !== 'UNASSIGNED') search.set('projectId', projectId)
    if (observationId) search.set('observationId', observationId)
    return <Navigate replace to={'/pm/defect-stock?' + search} state={location.state} />
  }
  return <CaseNavigationGuard><InboxContent /></CaseNavigationGuard>
}

function InboxContent() {
  const user = useAuthStore((s) => s.user)
  const epoch = useAuthStore(s => s.authEpoch)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const state = useAIReviewState()
  const { state: navigation } = useLocation()
  const caseId = state.intake.caseId
  const [isRequestSurveyModalOpen, setIsRequestSurveyModalOpen] = useState(false)
  const listScroll = useRef((navigation as { caseInboxScroll?: number } | null)?.caseInboxScroll ?? 0)
  const previousCase = useRef(caseId)
  const openedCase = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const savedScroll = (navigation as { caseInboxScroll?: number } | null)?.caseInboxScroll ?? 0
    if (caseId) {
      if (!previousCase.current) listScroll.current = savedScroll
      openedCase.current?.focus({ preventScroll: true })
      scrollMainTo(0, 'instant')
    } else if (previousCase.current) {
      list.current?.focus({ preventScroll: true })
      scrollMainTo(listScroll.current, 'instant')
    }
    previousCase.current = caseId
  }, [caseId, (navigation as { caseInboxScroll?: number } | null)?.caseInboxScroll])

  const activeProjects = state.projects
  const {
    cases, viewSourceMode, handleSetViewSourceMode, expandedMasterIds, handleToggleExpandMaster,
    collapseMergedRows, setCollapseMergedRows, selectedReportIds, setSelectedReportIds,
    isLinkReportsModalOpen, setIsLinkReportsModalOpen, linkMasterCaseId, setLinkMasterCaseId,
    linkAuditNotes, setLinkAuditNotes, isTriageProjectModalOpen, setIsTriageProjectModalOpen,
    targetTriageCase, selectedProjectId, setSelectedProjectId, isNoDefectModalOpen, setIsNoDefectModalOpen,
    noDefectReason, setNoDefectReason, isPublishModalOpen, setIsPublishModalOpen, publishPublicNote,
    setPublishPublicNote,
    setSelectedCaseId, selectedCase, activeTab, setActiveTab,
    sourceFilter, setSourceFilter, lineTypeFilter, setLineTypeFilter, priorityFilter, setPriorityFilter,
    searchQuery, setSearchQuery, showToast,
    isMergeModalOpen, setIsMergeModalOpen,
    isPhotoZoomModalOpen, setIsPhotoZoomModalOpen,
    currentSeverity, setCurrentSeverity, currentUrgency, setCurrentUrgency, currentArea, setCurrentArea,
    currentDepth, setCurrentDepth, currentNotes, setCurrentNotes, filteredCases, pendingCount,
    criticalCount, mergedCount, surveyCount, handleSelectCase, handleToggleClusterItem,
    handleNavigateFastTrack,
    handleToggleSelectReport, handleSelectAllReports, handleOpenLinkReportsModal,
    handleConfirmLinkReports, handleUnlinkReport, handleOpenTriageProject, handleConfirmTriageProject,
    handleOpenNoDefectModal, handleConfirmNoDefect, handleConclusionOutOfScope,
    handleResetConclusion, handleOpenPublishModal, handleConfirmPublishResult,
  } = state

  const exitCaseDetail = useCallback(() => {
    setSelectedCaseId('')
  }, [setSelectedCaseId])

  useRecordProject(caseId && selectedCase?.id === caseId ? selectedCase.project_id : undefined)
  const inboxTrail = useMemo(() => {
    if (caseId) {
      const caseLabel =
        selectedCase?.id === caseId && selectedCase.code
          ? selectedCase.code
          : state.intake.detailError
            ? 'Không tìm thấy hồ sơ'
            : 'Chi tiết hồ sơ tiếp nhận'
      return { trailExtension: [{ label: caseLabel }], onExitTrailExtension: exitCaseDetail }
    }
    return null
  }, [caseId, selectedCase?.id, selectedCase?.code, state.intake.detailError, exitCaseDetail])

  useRouteBreadcrumb(inboxTrail)

  useEffect(() => {
    setIsLinkReportsModalOpen(false)
    setIsTriageProjectModalOpen(false)
    setIsNoDefectModalOpen(false)
    setIsPublishModalOpen(false)
    setIsRequestSurveyModalOpen(false)
    setIsMergeModalOpen(false)
    setIsPhotoZoomModalOpen(false)
  }, [caseId])

  return (
    <CaseReportMediaProvider caseId={state.intake.selected?.id || ''} caseVersion={state.intake.selected?.version}>
      <div className="inbox-workspace space-y-5">
        <div hidden={!!caseId} ref={list} tabIndex={-1} className={caseId ? undefined : 'space-y-5 focus:outline-none'}>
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
            {!caseId && user?.role === RoleCode.PROJECT_MANAGER && !['ALL', 'UNASSIGNED'].includes(state.intake.projectFilter) && (
              <ReportSuggestionQueue key={epoch + ':' + user.id + ':' + state.intake.projectFilter}
                projectId={state.intake.projectFilter} onLinked={() => {
                  setSelectedReportIds([])
                  state.intake.retry()
                  showToast('Đã liên kết các phản ánh được chọn vào hồ sơ chính.')
                }} />
            )}
            <section aria-label="Bộ lọc hồ sơ" className="min-w-0">
              <ReviewFilterBar
                totalCount={cases.length}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                pendingCount={pendingCount}
                mergedCount={mergedCount}
                surveyCount={surveyCount}
                criticalCount={criticalCount}
                setSourceFilter={setSourceFilter}
                lineTypeFilter={lineTypeFilter}
                setLineTypeFilter={setLineTypeFilter}
                priorityFilter={priorityFilter}
                setPriorityFilter={setPriorityFilter}
                setSearchQuery={setSearchQuery}
                showToast={showToast}
              />
            </section>

            <section aria-label="Danh sách hồ sơ tiếp nhận" className="min-w-0 space-y-3">
              {state.isLoading && (
                <div role="status" className="rg-holo-card p-5 space-y-3">
                  <ArcSkeleton lines={3} label="Đang tải hồ sơ tiếp nhận" />
                  <p className="text-xs text-[var(--text-secondary)]">Đang tải hồ sơ...</p>
                </div>
              )}
              {state.loadError && (
                <ArcAlert tone="danger" title="Không tải được danh sách hồ sơ">
                  <div className="space-y-2">
                    <p>{state.loadError}</p>
                    <ArcButton type="button" variant="secondary" size="sm" onClick={state.retryLoad}>
                      Thử lại
                    </ArcButton>
                  </div>
                </ArcAlert>
              )}

              {(!state.isLoading && !state.loadError || cases.length > 0) && (
                <div className="w-full">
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
                </div>
              )}
            </section>
          </div>
        </div>

        {caseId && (
          <ReviewDetailPage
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
            onOpenNoDefectModal={handleOpenNoDefectModal}
            onConclusionOutOfScope={handleConclusionOutOfScope}
            onResetConclusion={handleResetConclusion}
            onOpenRequestSurveyModal={() => setIsRequestSurveyModalOpen(true)}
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
        )}

        <ReviewModals
          selectedCase={selectedCase}
          targetTriageCase={targetTriageCase}
          cases={cases}
          selectedReportIds={selectedReportIds}
          projects={activeProjects}
          isMergeModalOpen={isMergeModalOpen}
          setIsMergeModalOpen={setIsMergeModalOpen}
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
          surveyReason={currentNotes}
          setSurveyReason={setCurrentNotes}
          evidenceRequest={state.evidenceRequest}
        />
      </div>
    </CaseReportMediaProvider>
  )
}

export default AIReviewInbox
