import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, useMemo, useEffect, useRef } from 'react'
import {
  DefectItem as DispatchDefectItem,
  FastTrackTaskInput
} from './types'
import { useFastTrackPeople } from './useFastTrackPeople'
import { useAuthStore } from '../../../store/authStore'
import { dueAtValidationMessage } from '../../../utils/errorNormalizer'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { repairWorkflowService } from '../../../api/services/repairWorkflowService'
import { fastTrackPending } from '../../../api/services/fastTrackJournal'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { classifyDefectForFastTrackList, isFastTrackListIncluded } from '../../../api/services/defectProposalEligibility'

export const fastTrackDefectsQuery = (epoch: number, id: string | undefined, role: string | undefined, projectId: string) => ({
  queryKey: ['fasttrack-defects', epoch, id, role, projectId] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => fastTrackService.getDefects(projectId, signal),
})

export function useFastTrackDispatch(
  selectedProjectId: string,
  showToast: (msg: string) => void
) {
  const epoch=useAuthStore(s=>s.authEpoch)
  const actionBusy=useRef(false),scope=useRef({project:selectedProjectId,epoch});scope.current={project:selectedProjectId,epoch}
  const actor = useAuthStore(state => state.user)
  const queryClient = useQueryClient()
  const defectOptions = fastTrackDefectsQuery(epoch, actor?.id, actor?.role, selectedProjectId)
  const defectKey = defectOptions.queryKey
  const defectRead = useQuery({
    ...defectOptions,
    enabled: !!actor && !!selectedProjectId,
  })
  const crews = useQuery({
    queryKey: ['field-action-crews', epoch, actor?.id, actor?.role, selectedProjectId],
    queryFn: ({ signal }) => fastTrackService.getCrews(selectedProjectId, signal),
    enabled: !!actor && !!selectedProjectId,
  })
  const dispatchLoading = defectRead.isLoading
  const [actionError, setDispatchError] = useState<{ project: string; epoch: number; message: string }>()
  const dispatchError = actionError?.project === selectedProjectId && actionError.epoch === epoch ? actionError.message : ''
  const [selectedDefectIds, setSelectedDefectIds] = useState<string[]>([])

  const [crewFilter, setCrewFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false)
  const [selectedDispatchCrew, setSelectedDispatchCrew] = useState('')
  const [dispatchNotes, setDispatchNotes] = useState('')
  const [detailSelection, setDetailSelection] = useState<{projectId: string; epoch: number; defect: DispatchDefectItem} | null>(null)
  const detailDefect = detailSelection?.projectId === selectedProjectId && detailSelection.epoch === epoch
    ? detailSelection.defect : null
  const setDetailDefect = (defect: DispatchDefectItem | null) =>
    setDetailSelection(defect ? {projectId: selectedProjectId, epoch, defect} : null)

  useEffect(() => {
    const reload = (event: Event) => {
      if (event instanceof CustomEvent && event.detail !== selectedProjectId) return
      void queryClient.invalidateQueries(
        { queryKey: ['fasttrack-defects', epoch, actor?.id, actor?.role, selectedProjectId] },
        { cancelRefetch: false },
      )
    }
    window.addEventListener('fasttrack-refresh', reload)
    return () => window.removeEventListener('fasttrack-refresh', reload)
  }, [queryClient, epoch, actor?.id, actor?.role, selectedProjectId])
  useEffect(() => {
    setSelectedDefectIds([])
    setSelectedDispatchCrew('')
    setCrewFilter('ALL')
    setDispatchError(undefined)
    setDetailSelection(null)
    setIsDispatchModalOpen(false)
  }, [selectedProjectId, epoch])

  const currentDefects = defectRead.data ?? []
  const people = useFastTrackPeople(currentDefects.filter(d => d.assignedCrewId).map(d => d.originProjectId || d.projectId))
  const namedDefects = currentDefects.map(d => {
    const project = d.originProjectId || d.projectId
    const name = d.assignedCrewId ? people.name(project, d.assignedCrewId) : undefined
    const lookup = people.status(project)
    return { ...d, assignedCrew: name, crewReadState: name ? 'ready' as const : d.crewReadState === 'ready' && lookup === 'forbidden' ? 'forbidden' as const : d.crewReadState === 'ready' && lookup === 'error' ? 'error' as const : d.crewReadState }
  })

  const activeFastTrackDefects = useMemo(() => {
    return namedDefects.filter((d) =>
      isFastTrackListIncluded(
        classifyDefectForFastTrackList({
          itemId: d.itemId,
          status: d.status,
          defectStatus: d.defectStatus,
          repairProfiles: d.repairProfiles,
          repairProfilesIncomplete: d.repairProfilesIncomplete,
        }),
      ),
    )
  }, [namedDefects])

  const filteredDefects = useMemo(() => {
    return activeFastTrackDefects.filter((d) => {
      if (crewFilter !== 'ALL' && (d.assignedCrewId !== crewFilter || (d.originProjectId || d.projectId) !== selectedProjectId)) return false
      if (statusFilter === 'ELIGIBLE' && !d.isFastTrackEligible) return false
      if (statusFilter === 'VIOLATION' && d.canAssign) return false
      return true
    })
  }, [activeFastTrackDefects, crewFilter, selectedProjectId, statusFilter])

  const selectedItems = useMemo(() => {
    return currentDefects.filter((d) => selectedDefectIds.includes(d.id))
  }, [currentDefects, selectedDefectIds])

  const openDispatch = (row: DispatchDefectItem) => {
    if (useAuthStore.getState().user?.role !== 'PROJECT_MANAGER' || dispatchLoading || row.projectId !== selectedProjectId ||
        !row.canAssign || !row.itemId || !row.packageId || !row.defectId) return
    if (!fastTrackPending(selectedProjectId, `assign:${row.itemId}`) && !row.checklistVersion) return
    setDispatchError(undefined)
    setSelectedDispatchCrew('')
    setSelectedDefectIds([row.id])
    setIsDispatchModalOpen(true)
  }
  const openTask = async (row: DispatchDefectItem, onRead: (project: string, task: string) => void) => {
    if (row.projectId !== selectedProjectId || !row.packageId || !row.itemId || !row.defectId) return
    const current = () => scope.current.project === row.projectId && scope.current.epoch === epoch
    try {
      const item = await repairWorkflowService.detail(row.projectId, row.packageId, row.itemId) as
        Awaited<ReturnType<typeof repairWorkflowService.detail>> & { currentBinding?: { taskId?: string } | null }
      if (!current()) return
      if (item.id !== row.itemId || item.defectId !== row.defectId || item.mode !== 'FastTrack' ||
          !item.currentBinding?.taskId) throw new Error('Hạng mục chưa trả nhiệm vụ hiện hành để mở.')
      onRead(row.originProjectId || row.projectId, item.currentBinding.taskId)
    } catch (error) {
      if (current()) showToast('Không đọc được nhiệm vụ xử lý nhanh.')
    }
  }
  const handleExecuteDispatch = async(task:FastTrackTaskInput) => {
    const row = selectedItems[0]
    if (useAuthStore.getState().authEpoch !== epoch || actionBusy.current || !isDispatchModalOpen || selectedItems.length !== 1 || row.projectId !== selectedProjectId) return
    actionBusy.current=true
    const project=selectedProjectId,version=epoch
    setDispatchError(undefined)
    try {
      const held=row.itemId ? fastTrackPending(selectedProjectId,`assign:${row.itemId}`) : null
      await fastTrackService.executeDispatch({projectId:selectedProjectId,items:selectedItems,task,defectIds:selectedDefectIds,crewName:selectedDispatchCrew,notes:held ? dispatchNotes : task.measurementScope})
      if (useAuthStore.getState().authEpoch !== version) return
      invalidateRepairWorkflow(queryClient, version, actor?.id, actor?.role, project)
      if(scope.current.project!==project || scope.current.epoch!==version)return
      setIsDispatchModalOpen(false)
      showToast('Đã đối chiếu nhiệm vụ giao việc. Đội hiện trường vẫn cần kiểm tra điều kiện thi công.')
    } catch (e) {
      if (useAuthStore.getState().authEpoch !== version || scope.current.project !== project || scope.current.epoch !== version) return
      const deadlineError = dueAtValidationMessage(e)
      if (deadlineError) return deadlineError
      setDispatchError({ project, epoch: version, message: exportError(e) })
    } finally { actionBusy.current = false }
  }

  return {
    dispatchError: dispatchError || (defectRead.error || crews.error ? exportError(defectRead.error ?? crews.error) : ''),
    dispatchLoading,
    crewTeams: crews.data ?? [],
    defects: activeFastTrackDefects,
    selectedDefectIds,
    crewFilter,
    setCrewFilter,
    statusFilter,
    setStatusFilter,
    isDispatchModalOpen: isDispatchModalOpen,
    setIsDispatchModalOpen,
    selectedDispatchCrew,
    setSelectedDispatchCrew,
    dispatchNotes,
    setDispatchNotes,
    detailDefect: defectRead.data && detailDefect ? namedDefects.find(d => d.id === detailDefect.id) || detailDefect : null,
    setDetailDefect,
    filteredDefects,
    selectedItems,
    openDispatch,
    openTask,
    handleExecuteDispatch
  }
}
