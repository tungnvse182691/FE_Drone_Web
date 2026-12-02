import { useState, useMemo, useEffect, useRef } from 'react'
import {
  DefectItem as DispatchDefectItem,
  CrewTeam, FastTrackTaskInput
} from './types'
import { useFastTrackPeople } from './useFastTrackPeople'
import { useAuthStore } from '../../../store/authStore'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { repairWorkflowService } from '../../../api/services/repairWorkflowService'
import { fastTrackPending } from '../../../api/services/fastTrackJournal'

export function useFastTrackDispatch(
  selectedProjectId: string,
  showToast: (msg: string) => void
) {
  const epoch=useAuthStore(s=>s.authEpoch)
  const actionBusy=useRef(false),scope=useRef({project:selectedProjectId,epoch});scope.current={project:selectedProjectId,epoch}
  const [revision,setRevision]=useState(0)
  const [dispatchLoading,setDispatchLoading]=useState(false)
  const [dispatchError,setDispatchError]=useState('')
  const [crewTeams, setCrewTeams] = useState<CrewTeam[]>([])
  const [defects, setDefects] = useState<DispatchDefectItem[]>([])
  const [selectedDefectIds, setSelectedDefectIds] = useState<string[]>([])

  const [crewFilter, setCrewFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false)
  const [selectedDispatchCrew, setSelectedDispatchCrew] = useState('')
  const [dispatchNotes, setDispatchNotes] = useState(
    'Yêu cầu kiểm tra bằng thước cơ khí, chụp đầy đủ ảnh đối chiếu lý trình.'
  )
  const [detailSelection, setDetailSelection] = useState<{projectId: string; epoch: number; defect: DispatchDefectItem} | null>(null)
  const detailDefect = detailSelection?.projectId === selectedProjectId && detailSelection.epoch === epoch
    ? detailSelection.defect : null
  const setDetailDefect = (defect: DispatchDefectItem | null) =>
    setDetailSelection(defect ? {projectId: selectedProjectId, epoch, defect} : null)

  useEffect(()=>{const reload=()=>setRevision(n=>n+1);window.addEventListener('fasttrack-refresh',reload);return()=>window.removeEventListener('fasttrack-refresh',reload)},[])
  // Tải dữ liệu thật từ CSDL Backend khi đổi dự án
  useEffect(() => {
    let isMounted = true
    setDefects([]);setCrewTeams([]);setSelectedDefectIds([]);setSelectedDispatchCrew('');setDispatchError('');setDetailSelection(null);setIsDispatchModalOpen(false);setDispatchLoading(!!selectedProjectId)
    if (!selectedProjectId) return

    const loadDispatchData = async () => {
      try {
        const [loadedDefects, loadedCrews] = await Promise.all([
          fastTrackService.getDefects(selectedProjectId),
          fastTrackService.getCrews(selectedProjectId)
        ])
        if (isMounted) {
          if (loadedDefects) {
            setDefects(loadedDefects.map(d=>({...d,assignedCrew:loadedCrews.find(c=>c.id===d.assignedCrewId)?.name})))
            setSelectedDefectIds([])
          }
          if (loadedCrews) {
            setCrewTeams(loadedCrews)

          }
        }
      } catch (err: any) {
        if(isMounted)setDispatchError(exportError(err))
      } finally {if(isMounted)setDispatchLoading(false)}
    }

    loadDispatchData()
    return () => {
      isMounted = false
    }
  }, [selectedProjectId, showToast, epoch, revision])

  const people = useFastTrackPeople(defects.filter(d => d.assignedCrewId).map(d => d.originProjectId || d.projectId))
  const namedDefects = defects.map(d => {
    const project = d.originProjectId || d.projectId
    const name = d.assignedCrewId ? people.name(project, d.assignedCrewId) : undefined
    const lookup = people.status(project)
    return { ...d, assignedCrew: name, crewReadState: name ? 'ready' as const : d.crewReadState === 'ready' && lookup === 'forbidden' ? 'forbidden' as const : d.crewReadState === 'ready' && lookup === 'error' ? 'error' as const : d.crewReadState }
  })

  const filteredDefects = useMemo(() => {
    return namedDefects.filter((d) => {
      if (crewFilter !== 'ALL' && d.assignedCrew !== crewFilter) return false
      if (statusFilter === 'ELIGIBLE' && !d.isFastTrackEligible) return false
      if (statusFilter === 'VIOLATION' && d.canAssign) return false
      return true
    })
  }, [namedDefects, crewFilter, statusFilter])

  const selectedItems = useMemo(() => {
    return defects.filter((d) => selectedDefectIds.includes(d.id))
  }, [defects, selectedDefectIds])

  const openDispatch = (row: DispatchDefectItem) => {
    if (useAuthStore.getState().user?.role !== 'PROJECT_MANAGER' || dispatchLoading || row.projectId !== selectedProjectId ||
        !row.canAssign || !row.itemId || !row.packageId || !row.defectId) return
    if (!fastTrackPending(selectedProjectId, `assign:${row.itemId}`) && !row.checklistVersion) return
    setDispatchError('')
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
    if (actionBusy.current || !isDispatchModalOpen || selectedItems.length !== 1 || row.projectId !== selectedProjectId) return
    actionBusy.current=true
    const project=selectedProjectId,version=epoch
    setDispatchError('')
    try {
      const res=await fastTrackService.executeDispatch({projectId:selectedProjectId,items:selectedItems,task,defectIds:selectedDefectIds,crewName:selectedDispatchCrew,notes:dispatchNotes})
      if(scope.current.project!==project || scope.current.epoch!==version)return
      setIsDispatchModalOpen(false);setRevision(n=>n+1);showToast('Đã đối chiếu nhiệm vụ giao việc. Đội hiện trường vẫn cần kiểm tra điều kiện thi công.')
    }catch(e){if(scope.current.project===project && scope.current.epoch===version)setDispatchError(exportError(e))}finally{actionBusy.current=false}
  }

  return {
    dispatchError,dispatchLoading,
    crewTeams,
    setCrewTeams,
    defects,
    setDefects,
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
    detailDefect: detailDefect ? namedDefects.find(d => d.id === detailDefect.id) || detailDefect : null,
    setDetailDefect,
    filteredDefects,
    selectedItems,
    openDispatch,
    openTask,
    handleExecuteDispatch
  }
}
