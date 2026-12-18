// @refresh reset
// Custom hooks in .ts are not signature-instrumented; remount this boundary after edits.
import React, { useEffect, useLayoutEffect, useRef, Suspense, lazy } from 'react'
import { Map as MapIcon } from 'lucide-react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { FieldObservationsTab } from './ai-review/FieldObservationsTab'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { RoleCode } from '../../types/enums'

import { ReviewHeader } from './ai-review/ReviewHeader'
import { ReviewFilterBar } from './ai-review/ReviewFilterBar'
import { ReviewCasesTable } from './ai-review/ReviewCasesTable'
import { ReviewDetailPage } from './ai-review/ReviewDetailPage'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { ReviewModals } from './ai-review/ReviewModals'
import { useAIReviewState } from './ai-review/useAIReviewState'
import { CaseReportMediaProvider } from './ai-review/useCaseReportMedia'

import { OperationsCaseInbox } from './ai-review/OperationsCaseInbox'
import { flightSession } from '../../api/services/pm12FlightService'
import { useShallow } from 'zustand/react/shallow'

const FlightCandidateWorkspace = lazy(() =>
  import('./drone-review/FlightCandidateWorkspace').then(module => ({ default: module.FlightCandidateWorkspace })))

export type { TriageCase } from './ai-review/types'

export const AIReviewInbox: React.FC = () => (
  <CaseNavigationGuard><InboxEntry /></CaseNavigationGuard>
)

function InboxEntry() {
  const user = useAuthStore(state => state.user)
  const session = useAuthStore(useShallow(flightSession))
  const [params] = useSearchParams()
  const { caseId: pathCaseId } = useParams()
  const isPm = user?.role === RoleCode.PROJECT_MANAGER
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  if (!isPm && !isSupervisor) return null

  const tab = params.get('tab')
  if ((isSupervisor && (tab === 'history' || pathCaseId)) || (isPm && tab === 'case-publication')) {
    const next = new URLSearchParams(params)
    for (const key of ['tab', 'pointId', 'record', 'historicalRecord']) next.delete(key)
    if (pathCaseId) next.set('caseId', pathCaseId)
    return <Navigate to={{ pathname: isSupervisor ? '/sup/history' : '/pm/publication', search: next.toString() }} replace />
  }
  const queueParams = new URLSearchParams(params)
  for (const key of ['tab', 'caseId', 'reportId', 'pointId', 'record', 'historicalRecord']) queueParams.delete(key)

  if (isSupervisor && tab === 'ai-candidates') {
    return <Navigate to={{ pathname: '/sup/cases', search: queueParams.toString() }} replace />
  }
  if (isPm && tab === 'ai-candidates' && !params.has('caseId')) {
    return <section className="case-workspace space-y-4">
      <Link className="rg-row-title inline-block" to={{ search: queueParams.toString() }}>
        ← Xác minh phản ánh
      </Link>
      {session ? <Suspense fallback={<p role="status">Đang mở thẩm định AI…</p>}>
        <FlightCandidateWorkspace key={JSON.stringify(session)} session={session} />
      </Suspense> : <p role="alert">Phiên hiện tại chưa thể đọc ứng viên AI.</p>}
    </section>
  }

  const legacyDetail = params.has('caseId') && !params.has('record') &&
    (isSupervisor ? !params.has('reportId') : !params.has('projectId'))
  if (legacyDetail || tab === 'legacy-cases' || isPm && tab === 'field-observations') {
    return <InboxContent />
  }

  const field = new URLSearchParams(queueParams)
  field.set('tab', 'field-observations')
  const ai = new URLSearchParams(queueParams)
  ai.set('tab', 'ai-candidates')
  const history = new URLSearchParams()
  for (const projectId of params.getAll('projectId')) history.append('projectId', projectId)
  return <OperationsCaseInbox workspaceLinks={
    <nav className="flex flex-wrap items-center gap-2" aria-label="Hàng chờ nghiệp vụ">
      {isPm ? <>
        {history.getAll('projectId').length === 1 && <Link className="btn" to={{ pathname: '/pm/map', search: history.toString() }}>
          <MapIcon size={16} aria-hidden="true" /> Xem bản đồ
        </Link>}
        <Link className="btn" to={{ search: ai.toString() }}>Thẩm định AI</Link>
        <Link className="btn" to={{ search: field.toString() }}>Lỗi phát sinh hiện trường</Link>
      </> : <Link className="btn" to={{ pathname: '/sup/history', search: history.toString() }}>Lịch sử phản ánh</Link>}
    </nav>
  } />
}

function InboxContent() {
  const user = useAuthStore((s) => s.user)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const state = useAIReviewState()
  const { state: navigation } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const inboxTab = !isSupervisor && searchParams.get('tab') === 'field-observations' ? 'field-observations' : 'cases'
  const obsProjectParam = searchParams.get('projectId') || ''
  const obsIdParam = searchParams.get('observationId') || ''
  const switchInboxTab = (next: 'cases' | 'field-observations') => {
    setSearchParams(prev => {
      const copy = new URLSearchParams(prev)
      if (next === 'field-observations') {
        copy.set('tab', 'field-observations')
        copy.delete('caseId')
      } else {
        copy.delete('tab')
        copy.delete('observationId')
      }
      return copy
    }, { replace: true })
  }
  const caseId = state.intake.caseId
  const listScroll = useRef((navigation as { caseInboxScroll?: number } | null)?.caseInboxScroll ?? 0)
  const previousCase = useRef(caseId)
  const openedCase = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const savedScroll = (navigation as { caseInboxScroll?: number } | null)?.caseInboxScroll ?? 0
    if (caseId) {
      if (!previousCase.current) listScroll.current = savedScroll
      openedCase.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    } else if (previousCase.current) {
      list.current?.focus({ preventScroll: true })
      window.scrollTo({ top: listScroll.current, behavior: 'instant' })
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
    setPublishPublicNote, isRequestSurveyModalOpen, setIsRequestSurveyModalOpen, surveyMode, setSurveyMode,
    surveyReason, setSurveyReason, surveyAssignedCrew, setSurveyAssignedCrew, surveySlaHours, setSurveySlaHours,
    setSelectedCaseId, selectedCase, activeTab, setActiveTab,
    sourceFilter, setSourceFilter, lineTypeFilter, setLineTypeFilter, projectFilter, setProjectFilter, priorityFilter, setPriorityFilter,
    searchQuery, setSearchQuery, showToast,
    isMergeModalOpen, setIsMergeModalOpen,
    isPhotoZoomModalOpen, setIsPhotoZoomModalOpen,
    currentSeverity, setCurrentSeverity, currentUrgency, setCurrentUrgency, currentArea, setCurrentArea,
    currentDepth, setCurrentDepth, currentNotes, setCurrentNotes, filteredCases, pendingCount,
    criticalCount, mergedCount, surveyCount, handleSelectCase, handleToggleClusterItem, handleVerifyDefect,
    handleOpenRequestSurveyModal, handleConfirmRequestSurvey, handleNavigateFastTrack,
    handleToggleSelectReport, handleSelectAllReports, handleOpenLinkReportsModal,
    handleConfirmLinkReports, handleUnlinkReport, handleOpenTriageProject, handleConfirmTriageProject,
    handleOpenNoDefectModal, handleConfirmNoDefect, handleConclusionOutOfScope,
    handleResetConclusion, handleOpenPublishModal, handleConfirmPublishResult,
    handleExecuteMerge
  } = state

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
      <div className="space-y-5">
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

          {!isSupervisor && (
            <Tabs value={inboxTab} onValueChange={v => switchInboxTab(v as 'cases' | 'field-observations')}>
              <TabsList>
                <TabsTrigger value="cases" data-testid="inbox-tab-cases">
                  Phản ánh người dân
                </TabsTrigger>
                <TabsTrigger value="field-observations" data-testid="inbox-tab-field-observations">
                  Lỗi phát sinh hiện trường
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}

          {inboxTab === 'field-observations' ? (
            <FieldObservationsTab
              projects={activeProjects}
              initialProjectId={obsProjectParam}
              initialObservationId={obsIdParam}
              onSelectObservationUrl={(pid, oid) => {
                setSearchParams(prev => {
                  const copy = new URLSearchParams(prev)
                  copy.set('tab', 'field-observations')
                  if (pid) copy.set('projectId', pid)
                  if (oid) copy.set('observationId', oid)
                  else copy.delete('observationId')
                  return copy
                }, { replace: true })
              }}
            />
          ) : (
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

            <section aria-label="Danh sách hồ sơ tiếp nhận" className="min-w-0 space-y-3">
              {state.isLoading && (
                <div role="status" className="panel p-5 space-y-3">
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
          )}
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
        )}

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
