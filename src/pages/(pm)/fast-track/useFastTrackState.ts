import { useToastStore } from '../../../store/toastStore'
import { useAuthStore } from '../../../store/authStore'
import { exportError } from '../../../api/services/projectExportService'
import { useEffect, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { useSearchParams } from 'react-router-dom'
import { useFastTrackPolicy } from './useFastTrackPolicy'
import { useFastTrackDispatch } from './useFastTrackDispatch'

export const useFastTrackState = (isSupervisor = false) => {
  const [params,setParams]=useSearchParams(),requestedProject=params.get('projectId') || ''
  const requestedView = params.get('view')
  const view = params.has('pointId') ? 'points'
    : params.get('open') === 'prepare' || requestedView === 'legacy' ? 'legacy'
    : requestedView === 'policy' ? 'policy' : 'points'
  const epoch=useAuthStore(s=>s.authEpoch)
  const user = useAuthStore(s => s.user)
  const show = useToastStore(state => state.show)
  const showToast = useCallback((message: string) => show('info', message, 'amber'), [show])

  const projectList = useQuery(projectCatalogQuery(epoch, user?.id, user?.role))
  const projects = projectList.data?.map(project => ({ id: project.id, name: project.name, projectCode: project.code })) ?? []
  const selectedProjectId = projects.find(p => p.id === requestedProject)?.id || ''
  const missingLinkedProject = !requestedProject && (params.has('defectId') || params.has('itemId'))
  const projectError = projectList.isError ? exportError(projectList.error)
    : missingLinkedProject ? 'Liên kết chưa xác định dự án của hạng mục.'
    : projectList.isSuccess && requestedProject && !selectedProjectId
      ? 'Dự án trong liên kết không thuộc danh sách được phép đọc.' : ''
  const policy = useFastTrackPolicy(view === 'points' ? '' : selectedProjectId, showToast)
  const dispatch = useFastTrackDispatch(view === 'legacy' ? selectedProjectId : '', showToast)

  useEffect(() => {
    if (view !== 'legacy' || params.get('open') !== 'prepare' || !selectedProjectId ||
        selectedProjectId !== requestedProject || dispatch.dispatchLoading) return
    const defectId = params.get('defectId'), itemId = params.get('itemId')
    const matches = dispatch.defects.filter(row => row.projectId === selectedProjectId &&
      (itemId ? row.itemId === itemId && (!defectId || row.defectId === defectId) : row.defectId === defectId || row.id === defectId))
    if (matches.length === 1 || isSupervisor && matches.length > 0) dispatch.setDetailDefect(matches[0])
    else if (matches.length > 1) showToast('Chọn Chi tiết tại đúng hạng mục trong danh sách.')
    else if (defectId || itemId) showToast('Khiếm khuyết này đã có hồ sơ sửa chữa hiện hành hoặc không thuộc diện lập phương án xử lý nhanh.')
    else return
    const next = new URLSearchParams(params)
    next.delete('open')
    next.set('view', 'legacy')
    setParams(next, { replace: true })
  }, [params, view, selectedProjectId, requestedProject, dispatch.dispatchLoading, dispatch.defects, isSupervisor, showToast, setParams])

  return {
    view, params, projectLoading: projectList.isPending,
    projectError,
    policyError: policy.policyError,
    policyReadStatus: policy.policyReadStatus,
    dispatchPolicies: policy.dispatchPolicies,
    dispatchError: dispatch.dispatchError,
    dispatchLoading: projectList.isPending || dispatch.dispatchLoading,
    selectedProjectId,
    showToast,
    // Policy states
    loadPolicyData: policy.loadPolicyData,
    policyEditor: policy.policyEditor,
    handleReadHistory: policy.handleReadHistory,
    ruleSelection: policy.ruleSelection,
    setRuleSelection: policy.setRuleSelection,
    currentPolicy: policy.currentPolicy,
    policyHistory: policy.policyHistory,
    auditLogs: policy.auditLogs,
    roadCoverage: policy.roadCoverage,
    adoptCoverage: policy.adoptCoverage,
    selectCoverageScope: policy.selectCoverageScope,
    isRoadCoverageModalOpen: policy.isRoadCoverageModalOpen,
    setIsRoadCoverageModalOpen: policy.setIsRoadCoverageModalOpen,
    handleConfirmRoadCoverage: policy.handleConfirmRoadCoverage,
    coverageError: policy.coverageError,
    isSubmittingCoverage: policy.isSubmittingCoverage,
    formVersionName: policy.formVersionName,
    setFormVersionName: policy.setFormVersionName,
    formMaxArea: policy.formMaxArea,
    setFormMaxArea: policy.setFormMaxArea,
    formMaxDepth: policy.formMaxDepth,
    setFormMaxDepth: policy.setFormMaxDepth,
    formPolicyNote: policy.formPolicyNote,
    setFormPolicyNote: policy.setFormPolicyNote,
    isPolicyModalOpen: policy.isPolicyModalOpen,
    setIsPolicyModalOpen: policy.setIsPolicyModalOpen,
    isAuditModalOpen: policy.isAuditModalOpen,
    setIsAuditModalOpen: policy.setIsAuditModalOpen,
    handleApplyPolicy: policy.handleApplyPolicy,
    handleActivateDraft: policy.handleActivateDraft,
    // Dispatch states
    crewTeams: dispatch.crewTeams,
    defects: dispatch.defects,
    selectedDefectIds: dispatch.selectedDefectIds,
    crewFilter: dispatch.crewFilter,
    setCrewFilter: dispatch.setCrewFilter,
    statusFilter: dispatch.statusFilter,
    setStatusFilter: dispatch.setStatusFilter,
    isDispatchModalOpen: dispatch.isDispatchModalOpen,
    setIsDispatchModalOpen: dispatch.setIsDispatchModalOpen,
    selectedDispatchCrew: dispatch.selectedDispatchCrew,
    setSelectedDispatchCrew: dispatch.setSelectedDispatchCrew,
    dispatchNotes: dispatch.dispatchNotes,
    setDispatchNotes: dispatch.setDispatchNotes,
    detailDefect: dispatch.detailDefect,
    setDetailDefect: dispatch.setDetailDefect,
    filteredDefects: dispatch.filteredDefects,
    selectedItems: dispatch.selectedItems,
    openDispatch: dispatch.openDispatch,
    openTask: dispatch.openTask,
    handleExecuteDispatch: dispatch.handleExecuteDispatch
  }
}
