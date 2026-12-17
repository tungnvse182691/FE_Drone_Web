import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore'
import { TriageCase } from './types'
import { useToastStore } from '../../../store/toastStore'
import { useCaseIntake } from './useCaseIntake'
import { useCaseEvidenceRequest } from './useCaseEvidenceRequest'
import { useAIReviewFilters } from './useAIReviewFilters'
import { useAIReviewDrawer } from './useAIReviewDrawer'
import { useAIReviewActions } from './useAIReviewActions'
import { useAIReviewLinkActions } from './useAIReviewLinkActions'
import { useCaseNavigationState } from './CaseNavigationGuard'

export const useAIReviewState = () => {
  const { state: locationState } = useLocation()
  const userId = useAuthStore(state => state.user?.id)
  const saved = locationState?.caseInboxFilters
  const [searchQuery, setSearchQuery] = useState<string>(saved?.userId === userId ? saved?.searchQuery ?? '' : '')
  const intake = useCaseIntake('ALL', searchQuery)
  const { cases, setCases } = intake
  const selectedCaseId = intake.caseId
  const setSelectedCaseId = (id: string) => intake.openCase(id)
  const completedNavigation = useRef<{ action: () => void; caseId: string } | null>(null)
  useEffect(() => {
    const navigation = completedNavigation.current
    if (!navigation) return
    completedNavigation.current = null
    if (navigation.caseId === selectedCaseId) navigation.action()
  })

  const selectedCase = useMemo(() => {
    if (!intake.selected) return {} as TriageCase
    const project = intake.projects.find(p => p.id === intake.selected!.project_id)
    return project ? { ...intake.selected, project_name: project.name, project_code: project.code } : intake.selected
  }, [intake.selected, intake.projects])

  const showToast = useCallback((msg: string) => {
    useToastStore.getState().info(msg)
  }, [])
  const setToastMessage = useCallback((msg: string | null) => {
    if (msg) useToastStore.getState().info(msg)
    else useToastStore.getState().dismiss()
  }, [])

  useEffect(() => { if (intake.message) showToast(intake.message) }, [intake.message, showToast])

  // Thu gọn / Mở rộng nhóm báo cáo trùng (Accordion)
  const [expandedMasterIds, setExpandedMasterIds] = useState<string[]>([])
  const [collapseMergedRows, setCollapseMergedRows] = useState<boolean>(true)

  const handleToggleExpandMaster = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setExpandedMasterIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  // Form states for selected case editing
  const [currentSeverity, setCurrentSeverity] = useState<TriageCase['severity']>(
    selectedCase?.severity || 'UNKNOWN'
  )
  const [currentUrgency, setCurrentUrgency] = useState<TriageCase['urgency']>(
    selectedCase?.urgency || 'UNKNOWN'
  )
  const [currentArea, setCurrentArea] = useState<number>(selectedCase?.area_sqm ?? Number.NaN)
  const [currentDepth, setCurrentDepth] = useState<number>(selectedCase?.max_depth_cm ?? Number.NaN)
  const [notesDraft, setNotesDraft] = useState<{ caseId: string; text: string }>()
  const currentNotes = notesDraft?.caseId === selectedCaseId ? notesDraft.text : selectedCase?.pm_notes || ''
  const setCurrentNotes = (text: string) => setNotesDraft({ caseId: selectedCaseId, text })
  useEffect(() => setNotesDraft(undefined), [selectedCaseId])

  const evidenceRequest = useCaseEvidenceRequest(intake.selected, currentNotes, intake.applyReadback)
  useCaseNavigationState(
    Boolean(
      intake.selected?.case_status === 'OPEN' &&
      !evidenceRequest.pending &&
      currentNotes !== (intake.selected.pm_notes || ''),
    ),
    intake.busy || evidenceRequest.busy,
  )

  useEffect(() => {
    if (!intake.selected) return
    setCurrentSeverity(intake.selected.severity)
    setCurrentUrgency(intake.selected.urgency)
    setCurrentArea(intake.selected.area_sqm)
    setCurrentDepth(intake.selected.max_depth_cm)
  }, [intake.selected])

  const handleSelectCase = (c: TriageCase) => {
    intake.openCase(c.id)
  }
  const handleOpenTriageProject = (c: TriageCase, e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (!intake.isSupervisor && !intake.isProjectManager) return
    if (intake.selected?.id === c.id) intake.openTriage()
    else intake.openCase(c.id, true)
  }

  // Checkbox toggle for duplicate cluster items
  const handleToggleClusterItem = (code: string) => {
    if (!selectedCase?.cluster_duplicates) return
    const updatedDuplicates = selectedCase.cluster_duplicates.map((dup) =>
      dup.code === code ? { ...dup, selected: !dup.selected } : dup
    )
    setCases((prev) =>
      prev.map((c) =>
        c.id === selectedCase.id ? { ...c, cluster_duplicates: updatedDuplicates } : c
      )
    )
  }

  // Sub-hook: Filters & Search
  const filters = useAIReviewFilters({ cases, citizenOnly: intake.isProjectManager, searchQuery })

  // Sub-hook: Drawer & GIS maps
  const drawer = useAIReviewDrawer({ selectedCase })

  // Sub-hook: Linking actions & citizen reports
  const linkActions = useAIReviewLinkActions({
    cases,
    selectedCaseId,
    listScope: `${intake.projectFilter}:${intake.statusFilter}`,
    applyCaseReadback: intake.applyReadback,
    onReportsLinked: master => {
      completedNavigation.current = {
        caseId: selectedCaseId,
        action: () => {
          intake.openLinkedMaster(master)
        },
      }
    },
    showToast,
    filteredCases: collapseMergedRows ? filters.filteredCases.filter(c => !c.master_case_id) : filters.filteredCases,
  })

  // Sub-hook: Actions (Triage decisions, survey, publish, modals)
  const actions = useAIReviewActions({
    cases,
    setCases,
    selectedCase,
    applyCaseReadback: intake.applyReadback,
    setExpandedMasterIds,
    showToast,
    setIsMergeModalOpen: drawer.setIsMergeModalOpen,
    currentSeverity,
    currentUrgency,
    currentArea,
    currentDepth,
    currentNotes,
    onConclusionReadback: () => {
      completedNavigation.current = { caseId: selectedCaseId, action: () => intake.openCase('') }
    },
  })

  return {
    intake,
    evidenceRequest,
    projects: intake.projects,
    loadError: intake.listError,
    retryLoad: intake.retry,
    reloadCases: intake.retry,
    cases,
    setCases,
    isLoading: intake.listLoading,
    expandedMasterIds,
    handleToggleExpandMaster,
    collapseMergedRows,
    setCollapseMergedRows,
    selectedCaseId,
    setSelectedCaseId,
    selectedCase,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    currentSeverity,
    setCurrentSeverity,
    currentUrgency,
    setCurrentUrgency,
    currentArea,
    setCurrentArea,
    currentDepth,
    setCurrentDepth,
    currentNotes,
    setCurrentNotes,
    handleSelectCase,
    handleToggleClusterItem,

    // Spread filters
    viewSourceMode: filters.viewSourceMode,
    handleSetViewSourceMode: filters.handleSetViewSourceMode,
    activeTab: filters.activeTab,
    setActiveTab: filters.setActiveTab,
    sourceFilter: filters.sourceFilter,
    setSourceFilter: filters.setSourceFilter,
    lineTypeFilter: filters.lineTypeFilter,
    setLineTypeFilter: filters.setLineTypeFilter,
    projectFilter: filters.projectFilter,
    setProjectFilter: filters.setProjectFilter,
    priorityFilter: filters.priorityFilter,
    setPriorityFilter: filters.setPriorityFilter,
    searchQuery,
    setSearchQuery,
    filteredCases: filters.filteredCases,
    pendingCount: filters.pendingCount,
    criticalCount: filters.criticalCount,
    mergedCount: filters.mergedCount,
    surveyCount: filters.surveyCount,
    citizenCount: filters.citizenCount,
    unassignedCitizenCount: filters.unassignedCitizenCount,
    droneAICount: filters.droneAICount,

    // Spread drawer & maps
    isMergeModalOpen: drawer.isMergeModalOpen,
    setIsMergeModalOpen: drawer.setIsMergeModalOpen,
    isPhotoZoomModalOpen: drawer.isPhotoZoomModalOpen,
    setIsPhotoZoomModalOpen: drawer.setIsPhotoZoomModalOpen,

    // Spread link actions
    selectedReportIds: linkActions.selectedReportIds,
    setSelectedReportIds: linkActions.setSelectedReportIds,
    isLinkReportsModalOpen: linkActions.isLinkReportsModalOpen,
    setIsLinkReportsModalOpen: linkActions.setIsLinkReportsModalOpen,
    linkMasterCaseId: linkActions.linkMasterCaseId,
    setLinkMasterCaseId: linkActions.setLinkMasterCaseId,
    linkAuditNotes: linkActions.linkAuditNotes,
    setLinkAuditNotes: linkActions.setLinkAuditNotes,
    isTriageProjectModalOpen: intake.triageOpen,
    setIsTriageProjectModalOpen: (open: boolean) => { if (open) intake.openTriage(); else intake.closeTriage() },
    selectedProjectId: intake.projectId,
    setSelectedProjectId: intake.setProjectId,
    handleToggleSelectReport: linkActions.handleToggleSelectReport,
    handleSelectAllReports: linkActions.handleSelectAllReports,
    handleOpenLinkReportsModal: linkActions.handleOpenLinkReportsModal,
    handleConfirmLinkReports: linkActions.handleConfirmLinkReports,
    handleUnlinkReport: linkActions.handleUnlinkReport,
    handleOpenTriageProject,
    handleConfirmTriageProject: intake.execute,

    // Spread triage decisions & actions
    targetTriageCase: intake.triageOpen ? intake.selected : actions.targetTriageCase,
    setTargetTriageCase: (c: TriageCase | null) => {
      actions.setTargetTriageCase(c)
    },
    isNoDefectModalOpen: actions.isNoDefectModalOpen,
    setIsNoDefectModalOpen: actions.setIsNoDefectModalOpen,
    noDefectReason: actions.noDefectReason,
    setNoDefectReason: actions.setNoDefectReason,
    isPublishModalOpen: actions.isPublishModalOpen,
    setIsPublishModalOpen: actions.setIsPublishModalOpen,
    publishPublicNote: actions.publishPublicNote,
    setPublishPublicNote: actions.setPublishPublicNote,
    isRequestSurveyModalOpen: actions.isRequestSurveyModalOpen,
    setIsRequestSurveyModalOpen: actions.setIsRequestSurveyModalOpen,
    surveyMode: actions.surveyMode,
    setSurveyMode: actions.setSurveyMode,
    surveyReason: actions.surveyReason,
    setSurveyReason: actions.setSurveyReason,
    surveyAssignedCrew: actions.surveyAssignedCrew,
    setSurveyAssignedCrew: actions.setSurveyAssignedCrew,
    surveySlaHours: actions.surveySlaHours,
    setSurveySlaHours: actions.setSurveySlaHours,
    handleVerifyDefect: evidenceRequest.execute,
    handleRejectDefect: actions.handleRejectDefect,
    handleOpenRequestSurveyModal: actions.handleOpenRequestSurveyModal,
    handleConfirmRequestSurvey: actions.handleConfirmRequestSurvey,
    handleNavigateFastTrack: actions.handleNavigateFastTrack,
    handleOpenNoDefectModal: actions.handleOpenNoDefectModal,
    handleConfirmNoDefect: actions.handleConfirmNoDefect,
    handleReviewNoDefect: actions.handleReviewNoDefect,
    handleConclusionOutOfScope: actions.handleConclusionOutOfScope,
    handleResetConclusion: actions.handleResetConclusion,
    handleOpenPublishModal: actions.handleOpenPublishModal,
    handleConfirmPublishResult: actions.handleConfirmPublishResult,
    handleExecuteMerge: actions.handleExecuteMerge,
  }
}
