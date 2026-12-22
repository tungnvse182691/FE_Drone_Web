import { ExecutionMode, type Mode } from './PolicySets'
import { ProposalChainagePicker } from '../repair-proposals/ProposalChainagePicker'
import {serializeTaskLocation,type ProposedLocation} from '../../../utils/taskLocationInstructions'
import { shortDisplayCodes } from '../../../utils/shortDisplayCodes'
import {fieldEvidenceReuseCommands,type FieldReuseChoice} from '../../../api/services/fieldEvidenceReuseCommands'
import { fastTrackTypeName } from '../fast-track/defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import {ReuseSavedResult} from './ReuseSavedResult'
import {fieldTaskStatusLabel,fieldTaskStatuses,fieldTaskCodeLabel,mapBackendTaskStatus} from '../../../api/services/fieldTaskService'
import {fieldCreateCommands,fieldDueError,FieldInputError,type FieldDefectOption} from '../../../api/services/fieldCreateCommands'
import { surveyService } from '../../../api/services/surveyService'
import { severityLabel } from '../../../utils/severity'
import { drawerStatus } from '../ai-review/drawerPresentation'
import { defectGpsPoint } from '../drone-review/detectionLocation'
import { DefectRepairProfiles, useDefectRepairProfiles } from '../repair-proposals/DefectRepairProfiles'
import { DefectSourcesPanel } from '../defect-verify/DefectSourcesPanel'
import {TriageGeometryScope} from '../ai-review/TriageGeometryScope'
import type {TriageGeometryPins} from '../../../api/services/triageGeometryService'
import { FieldTaskReadDetails } from './FieldTaskReadDetails'
import { fieldChainageKm, fieldTaskKindLabel, fieldTime } from './FieldSubmissionBlock'
import { fieldReadError } from '../../../api/services/fieldTaskReadService'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'
import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../../components/ui/Card'
import { Icon } from '../../../components/ui/Icon'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { useRouteBreadcrumb } from '../../../components/layout/BreadcrumbContext'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { TableCellTitle } from '../../../components/ui/DataTable'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgNumberField, RgSearchField, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Feedback, KV, PanelButton } from '../../../components/ui/PanelKit'
import { FieldTask, FieldTaskStatus, Project, HubProject } from '../../../types/domain'
import { SafeImage } from '../../../components/common/SafeImage'
import {
  fieldTaskService,
} from '../../../api/services/fieldTaskService'
import { PhotoLightboxModal } from '../../../components/common/PhotoLightboxModal'
import { dueAtValidationMessage } from '../../../utils/errorNormalizer'
import { evaluateTaskDeadline, validateFutureDueAt } from '../../../utils/taskDeadline'

function MeasurementDefectDialog({ option, names, repairProfiles, onClose }: {
  option: FieldDefectOption
  names: Record<string, string>
  repairProfiles: React.ReactNode
  onClose: () => void
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const detail = useQuery({
    queryKey: ['measurement-defect-detail', epoch, option.project_id, option.id],
    queryFn: async ({ signal }) => {
      const { defect } = await surveyService.getDefectById(option.project_id, option.id, signal)
      if (defect.id !== option.id || defect.projectId !== option.project_id) {
        throw new Error('Chi tiết trả về không khớp khiếm khuyết đã chọn.')
      }
      return defect
    },
    retry: false,
  })

  const [sourceGps, setSourceGps] = useState<{ id: string; gps?: string }>()
  const onDroneGps = React.useCallback((gps?: string) => {
    setSourceGps(previous => previous?.id === option.id && previous.gps === gps ? previous : { id: option.id, gps })
  }, [option.id])
  const defect = detail.data
  const gps = defectGpsPoint(defect?.geometry)
  const droneGps = sourceGps?.id === option.id ? sourceGps.gps : undefined
  return (
    <div className="rg-holo-card p-5 space-y-4 text-sm border border-orange-500/30">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <h4 className="text-base font-semibold">Chi tiết khiếm khuyết · {option.code}</h4>
        <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
          Đóng
        </ArcButton>
      </div>
      {detail.isPending && <SkeletonLayout variant="detail" />}
      {detail.isError && <Feedback error={`Không tải được chi tiết khiếm khuyết · ${fieldReadError(detail.error)}`} />}
      {defect && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4 [&_.rg-kv]:grid-cols-2 [&_.rg-kv]:gap-y-4 [&_.rg-kv-k]:text-xs [&_.rg-kv-v]:mt-1 [&_.rg-kv-v]:text-sm">
          <KV items={[
            { k: 'Mã khiếm khuyết', v: option.code, mono: true },
            { k: 'Loại lỗi', v: fastTrackTypeName(defect.defectTypeCode, names) },
            { k: 'Mức độ nghiêm trọng', v: severityLabel(defect.severity) },
            { k: 'Trạng thái', v: drawerStatus(defect.status) },
            { k: !gps && droneGps ? 'GPS Drone (tham khảo)' : 'GPS khiếm khuyết', v: gps ? [gps.lat, gps.lng].join(', ') : droneGps || 'Chưa xác định' },
          ]} />
        </div>
      )}
      <div className="border-t border-[var(--border)] pt-4">
        <DefectSourcesPanel projectId={option.project_id} defectId={option.id} onDroneGps={onDroneGps} />
      </div>
      <div className="border-t border-white/10 pt-4">{repairProfiles}</div>
    </div>
  )
}

export interface MeasurementsTabProps {
  linkedDefectId?:string
  onOpenFastTrack?: () => void
  fieldTasks: FieldTask[]
  taskPageReady?: boolean
  statusFilter: FieldTaskStatus | 'ALL'
  searchTerm: string
  onStatusFilter: (value: FieldTaskStatus | 'ALL') => void
  onSearchTerm: (value: string) => void
  onRefreshTasks: (projId?: string) => Promise<void>
  onTaskChanged: (projectId: string) => void
  detailOpen: boolean
  taskReference: { id: string; projectId: string } | null
  openedTask?: FieldTask
  onOpenTask: (task: FieldTask) => void
  onCloseTask: () => void
  highlightCode: string | null
  isLoading?: boolean
  showToast?: (msg: string, type?: 'success' | 'info' | 'error') => void
  isSupervisor?: boolean
  selectedProjectId?: string
  projects?: (Project | HubProject)[]
}

export const MeasurementsTab: React.FC<MeasurementsTabProps> = ({
  fieldTasks, taskPageReady = false, statusFilter, searchTerm, onStatusFilter, onSearchTerm,
  onRefreshTasks, onTaskChanged, detailOpen, taskReference, openedTask, onOpenTask, onCloseTask,
  highlightCode,
  isLoading = false,
  showToast,
  isSupervisor = false,
  selectedProjectId = 'ALL',
  projects = [],linkedDefectId='',onOpenFastTrack
}) => {
  const createContext = React.useRef({project:selectedProjectId,active:true})
  if(createContext.current.project!==selectedProjectId)createContext.current={project:selectedProjectId,active:true}
  React.useEffect(()=>{const context=createContext.current;context.active=true;return()=>{context.active=false}},[selectedProjectId])
  const { names: defectNames } = useDefectTypeNames()
  const showCreateToast = useToastStore(state => state.show)
  // Bộ lọc trạng thái & từ khóa
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)

  // Hàm thông báo an toàn
  const notify = (msg: string, type: 'success' | 'info' | 'error' = 'success') => {
    if (showToast) {
      showToast(msg, type)
    }
  }

  // Danh mục khiếm khuyết trong dự án để PM chọn khi tạo lệnh đo đạc
  // Modal Tạo nhiệm vụ mới & danh mục khiếm khuyết / đội hiện trường (TanStack Query)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [selectedCrewId, setSelectedCrewId] = useState('')
  const authEpoch = useAuthStore(state => state.authEpoch)
  const queryClient = useQueryClient()
  const canLoadCatalog = !detailOpen && !isSupervisor && selectedProjectId !== 'ALL'
  const defectCatalog = useQuery({
    queryKey: ['field-create-defects', authEpoch, selectedProjectId],
    queryFn: ({ signal }) => fieldCreateCommands.defects(selectedProjectId, signal),
    enabled: canLoadCatalog && (isCreateModalOpen || !!linkedDefectId),
    staleTime: 30_000,
    retry: false,
  })
  const crewCatalog = useQuery({
    queryKey: ['field-create-crews', authEpoch, selectedProjectId],
    queryFn: ({ signal }) => fieldCreateCommands.crews(selectedProjectId, signal),
    enabled: canLoadCatalog && isCreateModalOpen,
    retry: false,
  })
  const availableDefects = defectCatalog.data ?? []
  const crewMembers = crewCatalog.data ?? []
  const defectsLoading = defectCatalog.isLoading
  const crewLoading = crewCatalog.isLoading
  const catalogPending = defectCatalog.isPending || crewCatalog.isPending
  const catalogError = defectCatalog.isError ? 'Không tải được danh sách khiếm khuyết.' : ''
  const crewError = crewCatalog.isError ? 'Không tải được danh sách đội hiện trường.' : ''
  const [isDefectDetailOpen, setIsDefectDetailOpen] = useState(false)
  const [modeReady, setModeReady] = useState(false)
  const [execution, setExecution] = useState<Mode>({})
  const [createDueError, setCreateDueError] = useState('')
  const [createModalError, setCreateModalError] = useState<{ kind: 'input' | 'server' | 'check'; message: string } | null>(null)
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false)
  const createDueRef = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (createDueError && !isSubmittingCreate) createDueRef.current?.focus()
  }, [createDueError, isSubmittingCreate])


  const [selectedDefectId, setSelectedDefectId] = useState<string>('')
  React.useEffect(() => { setIsCreateModalOpen(false); setSelectedDefectId(''); setCreateScope({ project: selectedProjectId }) }, [selectedProjectId])
  const [newNotes, setNewNotes] = useState('')
  const [proposedLocation,setProposedLocation] = useState<ProposedLocation | null>(null)

  const [newMeasurementType,setNewMeasurementType]=useState(0),[newDueAt,setNewDueAt]=useState('')
  const [createScope,setCreateScope]=useState<{project:string;enabled?:boolean;pins?:TriageGeometryPins}>({project:''})
  React.useEffect(() => { setProposedLocation(null) },[selectedProjectId,selectedDefectId,createScope.pins?.segmentSetId,isCreateModalOpen])
  let heldCreate:ReturnType<typeof fieldCreateCommands.pending>=null,createJournalError=''
  try{if(!isSupervisor&&selectedProjectId!=='ALL')heldCreate=fieldCreateCommands.pending(selectedProjectId)}catch(e){createJournalError=(e as Error).message}
  const displayedPoint = heldCreate ? heldCreate.input.proposedLocation : proposedLocation
  const selectedDefect=availableDefects.find(d=>d.id===selectedDefectId)
  const profileQuery = useDefectRepairProfiles(isCreateModalOpen && !isSupervisor && selectedProjectId !== 'ALL' ? selectedProjectId : undefined)
  const repairProfiles = selectedDefect && (
    <DefectRepairProfiles projectId={selectedProjectId} loading={profileQuery.isPending}
      profiles={profileQuery.isSuccess ? profileQuery.data.get(selectedDefect.id.toLowerCase()) || [] : undefined} />
  )
  const isSelectedDefectEligible=!!selectedDefect&&selectedDefect.status.toUpperCase()==='OPEN'
  const selectedDefectStatusReason=selectedDefect&&!isSelectedDefectEligible?'Chỉ khiếm khuyết đang mở mới được tạo nhiệm vụ đo đạc.':null
  const handleSelectDefect=(id:string)=>{setCreateScope({project:selectedProjectId});setNewMeasurementType(0);setSelectedDefectId(id)}
  const handleOpenCreateModal=()=>{
    setModeReady(false); setExecution({})
    if(isSupervisor||selectedProjectId==='ALL'){notify('Chọn một dự án thật trước khi tạo FIELD.','error');return}
    setCreateModalError(null);setCreateDueError('');setCreateScope({project:selectedProjectId});setIsDefectDetailOpen(false)
    const intended=heldCreate?.input.defectId || linkedDefectId
    setSelectedDefectId(intended);setNewNotes(heldCreate?.input.instructions||'');setSelectedCrewId(heldCreate?.input.assignedToUserId||'');setNewMeasurementType(heldCreate?.input.requiredMeasurementType||0);setNewDueAt(heldCreate?.input.dueAt||'');setIsCreateModalOpen(true)
  }

  // Modal Ghi nhận số đo
  const [isSubmitValueModalOpen, setIsSubmitValueModalOpen] = useState(false)
  const [selectedTaskToSubmit, setSelectedTaskToSubmit] = useState<FieldTask | null>(null)
  const [inputMeasuredValue, setInputMeasuredValue] = useState<number>(38)
  const [submitNotes, setSubmitNotes] = useState<string>('')

  const listedTask = taskReference && (
    openedTask?.id === taskReference.id && openedTask.project_id === taskReference.projectId
      ? openedTask
      : fieldTasks.find(task => task.id === taskReference.id && task.project_id === taskReference.projectId)
  )
  const taskDetailBreadcrumb = React.useMemo(
    () =>
      detailOpen
        ? {
            trailExtension: [{ label: listedTask?.code || 'Chi tiết nhiệm vụ hiện trường' }],
            onExitTrailExtension: onCloseTask,
          }
        : null,
    [detailOpen, listedTask?.code, onCloseTask],
  )
  useRouteBreadcrumb(taskDetailBreadcrumb)
  // Modal Lightbox Phóng to ảnh & So sánh song song
  const [lightboxTask, setLightboxTask] = useState<FieldTask | null>(null)
  const [lightboxInitialMode, setLightboxInitialMode] = useState<'PRIMARY' | 'SECONDARY' | 'SPLIT'>('PRIMARY')
  // Modal Tái sử dụng ảnh phản ánh (API-084 Evidence Reuse)
  const [isReuseModalOpen, setIsReuseModalOpen] = useState(false)
  const [taskForReuse, setTaskForReuse] = useState<Pick<FieldTask, 'id' | 'project_id' | 'task_mode' | 'chainage_km' | 'lane'> | null>(null)
  React.useEffect(() => {
    setIsReuseModalOpen(false)
    setLightboxTask(null)
  }, [taskReference?.id, taskReference?.projectId])
  const [reuseReason,setReuseReason]=useState('')
  const [isSubmittingReuse,setIsSubmittingReuse]=useState(false)
  const [reuseSources,setReuseSources]=useState<FieldReuseChoice[]>([]),[reuseChoice,setReuseChoice]=useState(''),[reuseError,setReuseError]=useState(''),[reuseLoading,setReuseLoading]=useState(false)
  const [loadedReusePhoto,setReusePhoto]=useState<{source:FieldReuseChoice;url:string;checksum:string}|null>(null)
  const [reuseResult,setReuseResult]=useState<Awaited<ReturnType<typeof fieldEvidenceReuseCommands.result>>>(null)
  const reuseScope=`${isReuseModalOpen}:${taskForReuse?.project_id}:${taskForReuse?.id}`
  const latestReuse=React.useRef(reuseScope);latestReuse.current=reuseScope
  let reuseHeld:ReturnType<typeof fieldEvidenceReuseCommands.pending>=null,reuseJournalError=''
  try{if(!isSupervisor&&taskForReuse?.project_id)reuseHeld=fieldEvidenceReuseCommands.pending(taskForReuse.project_id,taskForReuse.id)}catch(e){reuseJournalError=(e as Error).message}
  const reuseSource=reuseSources.find(r=>r.evidence.evidenceId===reuseChoice)
  const reusePhoto=loadedReusePhoto?.source===reuseSource?loadedReusePhoto:null
  React.useEffect(()=>{const c=new AbortController();setReuseSources([]);setReuseChoice('');setReuseError('');setReusePhoto(null);setReuseResult(null);setReuseLoading(false)
    if(isReuseModalOpen&&!isSupervisor&&taskForReuse?.project_id){setReuseLoading(true)
      fieldEvidenceReuseCommands.sources(taskForReuse.project_id,taskForReuse.id,c.signal).then(rows=>{if(!c.signal.aborted)setReuseSources(rows)}).catch(e=>{if(!c.signal.aborted)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)}).finally(()=>{if(!c.signal.aborted)setReuseLoading(false)})
      fieldEvidenceReuseCommands.result(taskForReuse.project_id,taskForReuse.id).then(result=>{if(!c.signal.aborted)setReuseResult(result)}).catch(e=>{if(!c.signal.aborted)setReuseError(e.message)})
    }return()=>c.abort()
  },[reuseScope,isSupervisor])
  React.useEffect(()=>{const c=new AbortController();let url='';setReusePhoto(null)
    if(reuseSource)fieldEvidenceReuseCommands.image(reuseSource,c.signal).then(image=>{if(!c.signal.aborted){url=URL.createObjectURL(image.blob);setReusePhoto({source:reuseSource,url,checksum:image.checksum})}}).catch(e=>{if(!c.signal.aborted)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)})
    return()=>{c.abort();if(url)URL.revokeObjectURL(url)}
  },[reuseScope,reuseSource])

  const [overdueOnly, setOverdueOnly] = useState(false)
  const overdueCount = React.useMemo(
    () => fieldTasks.filter((t) => evaluateTaskDeadline({ status: t.status, dueAt: t.due_at, assignedAt: t.assigned_at }).isOverdue).length,
    [fieldTasks],
  )
  const taskCodeLabels = useMemo(() => shortDisplayCodes(fieldTasks.flatMap(task => task.taskCode ? [task.taskCode] : []), 'TASK'), [fieldTasks])
  const filteredTasks = overdueOnly
    ? fieldTasks.filter((t) => evaluateTaskDeadline({ status: t.status, dueAt: t.due_at, assignedAt: t.assigned_at }).isOverdue)
    : fieldTasks

  // Xử lý tạo nhiệm vụ mới qua API
  const handleCreateTask = async (e:React.FormEvent)=>{
    e.preventDefault();if(isSubmittingCreate||isSupervisor)return
    const context=createContext.current,current=()=>context.active&&createContext.current===context&&useAuthStore.getState().authEpoch===authEpoch
    setCreateModalError(null);setCreateDueError('');setIsSubmittingCreate(true)
    try{
      if(selectedProjectId==='ALL')throw new Error('Chọn dự án cụ thể; không tự lấy dự án đầu tiên.')
      const target=availableDefects.find(d=>d.id===selectedDefectId)
      if(!heldCreate && !modeReady) throw new FieldInputError('Kiểm tra chế độ thực hiện và bộ chính sách trước khi giao.')
      if(!heldCreate){const missing:string[]=[];if(!target)missing.push('Khiếm khuyết');else if(!isSelectedDefectEligible)missing.push('Khiếm khuyết phải ở trạng thái OPEN');if(createScope.project!==selectedProjectId||!createScope.pins||createScope.pins.routeVersionId!==target?.route_version_id)missing.push('Phạm vi hình học đã công bố (PUBLISHED)');if(missing.length)throw new FieldInputError('Chưa nhập hoặc nhập sai: '+missing.join('; ')+'.');const due=validateFutureDueAt(newDueAt);if(due){setCreateDueError(due);return}}
      const choice=heldCreate?.input||{...execution,defectId:target!.id,defectVersion:target!.version,routeVersionId:target!.route_version_id,assignedToUserId:selectedCrewId,requiredMeasurementType:newMeasurementType,instructions:newNotes,...(proposedLocation?{proposedLocation}:{}),dueAt:newDueAt,...(createScope.pins?{pins:createScope.pins}:{})}
      await fieldCreateCommands.request(selectedProjectId, choice)
      if(!current())return
      setIsCreateModalOpen(false)
      if(current())showCreateToast('success', 'Đã tạo nhiệm vụ đo đạc.', 'amber')
      await Promise.resolve(onRefreshTasks()).catch(() => notify('Không tải lại được danh sách nhiệm vụ.', 'error'))
    }catch(e:any){
      if(!current())return
      const dueError = dueAtValidationMessage(e)
      if (dueError) { setCreateDueError(dueError); return }
      const status = e?.response?.status
      const message = e instanceof FieldInputError ? e.message
        : status === 403 ? 'Bạn không có quyền thực hiện yêu cầu này.'
        : status === 409 || status === 412 ? 'Hồ sơ đã thay đổi hoặc có yêu cầu xung đột. Kiểm tra lại trước khi đối soát.'
        : 'Chưa xác nhận được kết quả tạo nhiệm vụ. Kiểm tra yêu cầu đang chờ trước khi thử lại.'
      setCreateModalError({kind:e instanceof FieldInputError?'input':'check',message})
      showCreateToast('error', e instanceof FieldInputError ? 'Kiểm tra lại thông tin nhiệm vụ.' : 'Chưa xác nhận được kết quả tạo nhiệm vụ.', 'amber')
    }finally{if(current())setIsSubmittingCreate(false)}
  }

  // Xử lý chuyển sang trạng thái Đang đo đạc (IN_PROGRESS)
  const handleStartMeasuring = async (taskId: string, code: string) => {
    setActionLoadingId(taskId)
    try {
      const task = fieldTasks.find((t) => t.id === taskId);
      const pId = task?.project_id || (selectedProjectId !== 'ALL' ? selectedProjectId : projects[0]?.id);
      if (!pId) throw new Error('Không xác định được dự án của phiếu đo đạc.');
      await fieldTaskService.startMeasuring(pId, taskId)
      await onRefreshTasks()
      notify(`Đã chuyển phiếu [${code}] sang trạng thái ĐANG ĐO ĐẠC ngoài hiện trường`, 'info')
    } catch (err: any) {
      notify(`Lỗi: ${err?.message || 'Không thể cập nhật'}`, 'error')
    } finally {
      setActionLoadingId(null)
    }
  }

  // Mở modal nhập số đo
  const handleOpenSubmitModal = (task: FieldTask) => {
    setSelectedTaskToSubmit(task)
    setInputMeasuredValue(task.measured_value || 42)
    setSubmitNotes(task.notes || '')
    setIsSubmitValueModalOpen(true)
  }

  // Xác nhận nộp số đo thực tế (chuyển sang SUBMITTED)
  const handleConfirmSubmitValue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTaskToSubmit) return

    setActionLoadingId(selectedTaskToSubmit.id)
    try {
      const pId = selectedTaskToSubmit.project_id || (selectedProjectId !== 'ALL' ? selectedProjectId : projects[0]?.id)
      if (!pId) throw new Error('Không xác định được dự án của phiếu đo đạc.')
      await fieldTaskService.recordMeasurement(
        pId,
        selectedTaskToSubmit.id,
        Number(inputMeasuredValue) || 40,
        submitNotes
      )
      const code = selectedTaskToSubmit.code
      const val = inputMeasuredValue
      setIsSubmitValueModalOpen(false)
      setSelectedTaskToSubmit(null)
      await onRefreshTasks()
      notify(`✅ Đã ghi nhận số đo thực tế ${val} mm cho phiếu ${code}.`, 'success')
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || err?.message || 'Không thể ghi nhận số đo'
      notify(`❌ Lỗi: ${errMsg}`, 'error')
    } finally {
      setActionLoadingId(null)
    }
  }

  // Xác minh số liệu vào hồ sơ (chuyển sang VERIFIED)
  const handleVerifyTask = (taskId:string) => {
    const task=fieldTasks.find(item=>item.id===taskId)
    if(task) onOpenTask(task)
    else notify('Không tìm thấy nhiệm vụ trong danh sách hiện tại; hãy đọc lại.','error')
  }

  // Mở modal phê duyệt tái sử dụng ảnh phản ánh (API-084)
  const handleOpenReuseModal = (task: NonNullable<typeof taskForReuse>) => {
    setTaskForReuse(task)
    setReuseReason('')
    setIsReuseModalOpen(true)
  }

  // Xác nhận gọi API-084 Tái sử dụng ảnh phản ánh
  const handleConfirmReuseEvidence = async () => {
    if (!taskForReuse?.project_id||isSupervisor||isSubmittingReuse||!reuseHeld&&(!reuseSource||!reusePhoto||!reuseReason.trim())) return
    const scope=reuseScope,context=createContext.current
    setIsSubmittingReuse(true);setReuseError('')
    try {
      const result=await fieldEvidenceReuseCommands.request(taskForReuse.project_id,taskForReuse.id,reuseHeld?null:reuseSource||null,reuseHeld?.body.expectedChecksum||reusePhoto?.checksum||'',reuseHeld?.body.reason||reuseReason,reuseHeld?.version||reuseSource?.taskVersion||'')
      const session = useAuthStore.getState()
      if (session.authEpoch === authEpoch) {
        void queryClient.invalidateQueries({
          queryKey: ['field-task-detail', authEpoch, session.user?.id, session.user?.role, taskForReuse.project_id, taskForReuse.id],
        })
      }
      if(latestReuse.current!==scope||!context.active)return
      setReuseResult(result);if(detailOpen)onTaskChanged(taskForReuse.project_id);else await onRefreshTasks();if(latestReuse.current===scope&&context.active)notify('Đã xác nhận tái sử dụng ảnh','success')
    } catch(e:any){if(latestReuse.current===scope&&context.active)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)}
    finally{if(latestReuse.current===scope&&context.active)setIsSubmittingReuse(false)}
  }

  return (
    <>
      {!detailOpen && <div className="rg-holo-card rounded-xl overflow-hidden">
      {selectedProjectId!=='ALL' && onOpenFastTrack && <div className="flex flex-wrap items-center gap-3 p-3 border-b border-[var(--border)] text-xs"><button type="button" className="rg-btn" onClick={onOpenFastTrack}>Xem điểm sửa hiện trường</button></div>}
      {/* Banner thông báo khi được chuyển tiếp từ Triage */}
      {highlightCode && (
        <div className="p-3 bg-[var(--accent-subtle)] border-b border-[var(--accent-border)] flex items-center justify-between gap-3 text-[var(--foreground)] text-xs">
          <div className="flex items-center gap-2">
            <Icon name="bolt" size={16} className="text-[var(--accent-ink)]" />
            <span>
              Đang lọc theo hồ sơ Triage: <strong className="font-mono text-[var(--foreground)]">{highlightCode}</strong>
            </span>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">Đã đồng bộ từ Hộp thư lỗi</span>
        </div>
      )}

      {/* TOOLBAR: COMPACT STATUS BAR & ACTIONS */}
      <div className="p-3.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] space-y-2.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap min-w-0 items-center gap-1.5 text-xs">
            {(
              [
                { key: 'ALL' as const, label: 'Tất cả', dot: undefined },
                { key: 'NewAssigned' as const, label: 'Cần thực hiện', dot: 'bg-slate-400' },
                { key: 'InProgress' as const, label: 'Đang đo đạc', dot: 'bg-sky-500' },
                { key: 'Submitted' as const, label: 'Đã nộp bản đo', dot: 'bg-amber-500' },
                { key: 'Completed' as const, label: 'FIELD hoàn tất', dot: 'bg-emerald-500' },
              ]
            ).map((tab) => {
              const active = statusFilter === tab.key
              const count = !taskPageReady
                ? undefined
                : statusFilter === 'ALL'
                  ? tab.key === 'ALL'
                    ? fieldTasks.length
                    : fieldTasks.filter((t) => t.status === tab.key).length
                  : active
                    ? fieldTasks.length
                    : undefined
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 transition cursor-pointer border ${
                    active
                      ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                      : 'bg-[var(--rg-surface)] hover:bg-[var(--rg-brand-soft)] text-[var(--rg-text-secondary)] border-[var(--rg-border)]'
                  }`}
                >
                  {tab.dot && <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : tab.dot}`} />}
                  <span>{tab.label}</span>
                  {count !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--rg-surface-subtle)] text-[var(--rg-text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}

            {/* Bộ lọc phụ cho các trạng thái còn lại (Accepted, Rejected, SupplementRequired, Cancelled, Unknown...) */}
            <div className="min-w-[10.5rem]">
              <RgSelect
                hideLabel
                label="Trạng thái khác"
                value={statusFilter}
                onValueChange={val => onStatusFilter(val as FieldTaskStatus | 'ALL')}
                options={[
                  { value: 'ALL', label: 'Mọi trạng thái' },
                  ...fieldTaskStatuses.map(status => ({ value: status, label: fieldTaskStatusLabel(status) })),
                ]}
              />
            </div>

            <button
              type="button"
              data-testid="field-tasks-overdue-filter"
              aria-pressed={overdueOnly}
              onClick={() => setOverdueOnly(prev => !prev)}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                overdueOnly
                  ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                  : overdueCount > 0
                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--hover-bg)]'
              }`}
              title="Lọc nhanh các nhiệm vụ đang mở đã quá hạn hoàn thành (giữ nguyên trạng thái nghiệp vụ thật)"
            >
              <Icon name="schedule" size={14} />
              <span>Quá hạn</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                overdueOnly ? 'bg-white/20 text-white' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}>
                {overdueCount}
              </span>
            </button>
          </div>

          {/* Search input & Nút Tạo nhiệm vụ */}
          <div className="flex items-center gap-2 shrink-0">
            <RgSearchField
              aria-label="Tìm theo mã nhiệm vụ"
              placeholder="Tìm theo mã nhiệm vụ"
              value={searchTerm}
              onValueChange={onSearchTerm}
              className="w-48 sm:w-56"
            />

            {!isSupervisor && (
              <ArcButton type="button" size="sm" onClick={handleOpenCreateModal}>
                <Icon name="add" size={15} />
                <span>Tạo nhiệm vụ</span>
              </ArcButton>
            )}
          </div>
        </div>
        {taskPageReady && (
          <p className="text-[11px] text-[var(--text-muted)]">
            Số liệu đếm hiển thị theo trang đang xem ({fieldTasks.length} nhiệm vụ trên trang).
          </p>
        )}
      </div>

      {/* TABLE */}
      <div className="rg-table-wrap overflow-x-auto">
        <table className="rg-table w-full text-left border-collapse text-xs" data-testid="field-tasks-table">
          <thead>
            <tr>
              <th className="w-12 text-center whitespace-nowrap">STT</th>
              <th className="sticky left-0 z-10 whitespace-nowrap">Mã Nhiệm Vụ</th>
              <th className="whitespace-nowrap">Kỹ Sư Phụ Trách</th>
              <th className="whitespace-nowrap">Ngày Giao</th>
              <th className="whitespace-nowrap">Hạn Hoàn Thành</th>
              <th className="text-center whitespace-nowrap">Trạng Thái</th>
              <th className="sticky right-0 z-10 text-right whitespace-nowrap">Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="p-4">
                  <SkeletonLayout variant="table" />
                </td>
              </tr>
            ) : filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6">
                  <EmptyState
                    title="Chưa có nhiệm vụ đo đạc"
                    description='Tuyến đường này chưa phát sinh lệnh đo đạc hiện trường. PM có thể bấm "Tạo nhiệm vụ" để chỉ định kỹ sư thực địa.'
                    icon="straighten"
                  />
                </td>
              </tr>
            ) : (
              filteredTasks.map((task, idx) => {
                const isHighlighted =
                  Boolean(highlightCode) &&
                  (task.id===highlightCode || task.defect_code.toLowerCase().includes(highlightCode!.toLowerCase()) ||
                    task.code.toLowerCase().includes(highlightCode!.toLowerCase()))
                const isProcessing = actionLoadingId === task.id
                const formatVnDateTime = (iso?: string | null) => {
                  if (!iso || !Number.isFinite(Date.parse(iso))) return null
                  const d = new Date(iso)
                  const datePart = new Intl.DateTimeFormat('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  }).format(d)
                  const timePart = new Intl.DateTimeFormat('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  }).format(d)
                  return { datePart, timePart }
                }
                const assignedFmt = formatVnDateTime(task.assigned_at)
                const dueFmt = formatVnDateTime(task.due_at)
                const deadlineEval = evaluateTaskDeadline({
                  status: task.status,
                  dueAt: task.due_at,
                  assignedAt: task.assigned_at,
                })
                const isOverdue = deadlineEval.isOverdue

                return (
                  <tr
                    key={task.id}
                    className={`group transition-colors ${
                      isHighlighted ? 'bg-orange-500/10 border-l-4 border-l-orange-500' : ''
                    }`}
                  >
                    <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                    {/* Mã nhiệm vụ (Sticky trái) */}
                    <td className="sticky left-0 z-10 max-w-[14rem] pr-3 [overflow-wrap:anywhere] break-all">
                      <button
                        type="button"
                        onClick={() => onOpenTask(task)}
                        className="text-left cursor-pointer group/btn"
                        title={task.taskCode || undefined}
                      >
                        <TableCellTitle
                          title={(task.taskCode && taskCodeLabels.get(task.taskCode)) || fieldTaskCodeLabel(task.taskCode)}
                          meta={`${fieldTaskKindLabel(task.task_mode)}${isHighlighted ? ' · Nổi bật' : ''}`}
                        />
                      </button>
                    </td>

                    {/* Kỹ sư phụ trách */}
                    <td className="text-xs max-w-[140px]">
                      <span className="block truncate" title={task.technician_name}>{task.technician_name}</span>
                    </td>

                    {/* Ngày giao (từ assignment thực tế, không dùng createdAt) */}
                    <td className="text-xs whitespace-nowrap" data-testid="field-task-assigned-at">
                      {assignedFmt ? (
                        <div className="leading-snug">
                          <span className="block font-mono font-semibold text-[var(--foreground)]">{assignedFmt.datePart}</span>
                          <span className="block font-mono text-[11px] text-[var(--text-muted)]">{assignedFmt.timePart} (UTC+7)</span>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">
                          {task.assigned_to_user_id ? 'Chưa có ngày giao' : 'Chưa giao'}
                        </span>
                      )}
                    </td>

                    {/* Hạn hoàn thành (từ dueAt thực tế, không dùng updatedAt) */}
                    <td className="text-xs whitespace-nowrap" data-testid="field-task-due-at">
                      {dueFmt ? (
                        <div className="leading-snug space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-mono font-semibold ${isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--foreground)]'}`}>
                              {dueFmt.datePart}
                            </span>
                            {isOverdue && (
                              <span
                                data-testid="field-task-overdue-badge"
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                              >
                                Quá hạn
                              </span>
                            )}
                            {deadlineEval.isDueNow && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                Vừa đến hạn
                              </span>
                            )}
                          </div>
                          <span className="block font-mono text-[11px] text-[var(--text-muted)]">{dueFmt.timePart} (UTC+7)</span>
                          {isOverdue && deadlineEval.overdueDurationLabel && (
                            <span
                              data-testid="field-task-overdue-duration"
                              className="block text-[10px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              {deadlineEval.overdueDurationLabel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">Chưa có hạn</span>
                      )}
                    </td>

                    {/* Trạng thái (Pill 999px V2 Light + Dark contrast) */}
                    <td className="text-center whitespace-nowrap">
                      {task.status === 'NewAssigned' || task.status === 'Accepted' ? (
                        <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border rg-badge-neutral">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : task.status === 'InProgress' ? (
                        <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border rg-badge-info">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : task.status === 'Submitted' ? (
                        <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border rg-badge-accent">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : (
                        <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${task.status==='Cancelled'||task.status==='Rejected'?'rg-badge-neutral':'rg-badge-success'}`}>
                          {task.status === 'Completed' ? 'Đã hoàn thành' : fieldTaskStatusLabel(task.status)}
                        </span>
                      )}
                    </td>

                    {/* Thao tác */}
                    <td className={`sticky right-0 z-10 py-3.5 px-3 text-right whitespace-nowrap border-l border-[var(--border-subtle)] transition-colors ${isHighlighted ? 'bg-[var(--accent-subtle)]' : 'bg-[var(--surface-raised)] group-hover:bg-[var(--row-hover)]'}`}>
                      {isProcessing ? (
                        <span className="text-[11px] text-[var(--text-muted)] flex items-center justify-end gap-1">
                          <Icon name="sync" size={13} className="animate-spin" />
                          <span>Đang lưu...</span>
                        </span>
                      ) : (
                        <div className="flex flex-col items-end justify-center gap-1.5">
                          {/* Nút Tái sử dụng ảnh phản ánh (API-084) - Chỉ hiện khi chưa có ảnh đo thực tế hoặc đã được duyệt tái sử dụng */}
                          {task.reused_evidence ? (
                            <button
                              type="button"
                              onClick={() => handleOpenReuseModal(task)}
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                              title={
                                isSupervisor
                                  ? 'Giám sát xem bằng chứng ảnh phản ánh đã tái sử dụng (API-084)'
                                  : 'Xem & cập nhật ảnh phản ánh đã phê duyệt tái sử dụng (API-084)'
                              }
                            >
                              <Icon name="history_edu" size={13} className="text-amber-600 dark:text-amber-400" />
                              <span>Xem ảnh phản ánh</span>
                            </button>
                          ) : !isSupervisor &&
                            !task.reused_evidence &&
                            (task.source_origin === 'CITIZEN_REPORT' ||
                              Boolean(task.linked_case_code)) &&
                            (task.status === 'NewAssigned' || task.status === 'Accepted' || task.status === 'InProgress' || task.status === 'SupplementRequired') ? (
                            <button
                              type="button"
                              onClick={() => handleOpenReuseModal(task)}
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20"
                              title="Chỉ huy trưởng (PM) tái sử dụng ảnh từ nguồn phản ánh người dân làm bằng chứng đối chứng trước thi công (API-084)"
                            >
                              <Icon name="history_edu" size={13} className="text-amber-600 dark:text-amber-400" />
                              <span>Tái sử dụng ảnh</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => onOpenTask(task)}
                            className="px-2.5 py-1 rounded-lg border border-[var(--border)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1"
                            title="Xem chi tiết phiếu đo & ảnh phóng to"
                          >
                            <Icon name="visibility" size={13} className="text-[var(--text-muted)]" />
                            <span>{task.task_mode === 'MEASURE_ONLY' ? 'Chi tiết & Ảnh' : 'Xem hồ sơ'}</span>
                          </button>

                          {!isSupervisor && task.task_mode === 'MEASURE_ONLY' && task.status === 'Submitted' && task.latest_submission_id && (
                            <button
                              type="button"
                              onClick={() => onOpenTask(task)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Chỉ huy trưởng (PM) thẩm định ảnh đối chứng & xác minh số liệu"
                            >
                              <Icon name="check" size={13} />
                              <span>Xác minh số liệu</span>
                            </button>
                          )}

                          {task.status === 'Completed' && (
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-1">
                              <Icon name="check_circle" size={14} className="text-emerald-600 dark:text-emerald-400" />
                              <span>Đã lưu</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* MÀN HÌNH CHI TIẾT: TẠO NHIỆM VỤ ĐO ĐẠC MỚI */}
      <PageModalSlot
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        breadcrumbs={[
          { label: 'Nhiệm vụ đo đạc' },
          { label: 'Tạo nhiệm vụ mới' }
        ]}
        title="Tạo nhiệm vụ đo đạc hiện trường"
        subtitle="Chọn khiếm khuyết, phạm vi hình học và phân công kỹ sư thực địa"
        backLabel="Quay lại danh sách nhiệm vụ"
      >
        <div className="rg-holo-card p-5 sm:p-6">
          <form onSubmit={handleCreateTask} className="flex min-h-0 min-w-0 flex-col text-xs space-y-4">
            <div className="min-h-0 space-y-3.5">
              {heldCreate&&<p role="status" className="break-all">Có yêu cầu tạo nhiệm vụ đang chờ đối chiếu.</p>}
              {(catalogError||createJournalError)&&<p role="alert" className="text-rose-700">{catalogError||createJournalError}</p>}
              {crewError&&<p role="alert" className="text-rose-700">{crewError}</p>}
              {(catalogError || crewError) && <button type="button" className="underline cursor-pointer" onClick={() => {
                if (catalogError) void defectCatalog.refetch()
                if (crewError) void crewCatalog.refetch()
              }}>Thử lại</button>}
              <fieldset disabled={isSubmittingCreate||!!heldCreate} className="border-0 p-0 m-0 space-y-3.5 min-w-0">
              {/* Chọn khiếm khuyết nguồn từ đợt bay Drone / khảo sát */}
              <div className="flex flex-col bg-[var(--surface-subtle)] p-3.5 rounded-xl border border-[var(--border)]">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                    <Icon name="search_insights" size={15} className="text-[var(--accent-ink)]" />
                    <span>Chọn khiếm khuyết cần đo đạc</span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {catalogPending || defectsLoading ? 'Đang tải khiếm khuyết…' : catalogError ? '' : `${availableDefects.length} hồ sơ trong dự án`}
                  </span>
                </div>
                <RgSelect
                  hideLabel
                  label="Chọn khiếm khuyết"
                  placeholder={availableDefects.length === 0 ? (catalogPending || defectsLoading ? 'Đang tải khiếm khuyết…' : catalogError || 'Chưa có khiếm khuyết trong dự án') : 'Chọn khiếm khuyết'}
                  value={catalogPending ? '' : selectedDefectId}
                  disabled={catalogPending || defectsLoading || !!catalogError}
                  onValueChange={handleSelectDefect}
                  options={[
                    {
                      value: '',
                      label: availableDefects.length === 0
                        ? (catalogPending || defectsLoading ? 'Đang tải khiếm khuyết…' : catalogError || 'Chưa có khiếm khuyết trong dự án')
                        : 'Chọn khiếm khuyết',
                    },
                    ...availableDefects.map((d) => {
                      const notOpen = d.status.toUpperCase() !== 'OPEN'
                      const activeTask = fieldTasks.find(
                        (t) =>
                          (t.defect_id?.toLowerCase() === d.id.toLowerCase() || t.defect_code === d.code) &&
                          (t.status === 'NewAssigned' || t.status === 'Accepted' || t.status === 'InProgress')
                      )
                      const isCompleted = fieldTasks.some(
                        (t) =>
                          (t.defect_id?.toLowerCase() === d.id.toLowerCase() || t.defect_code === d.code) &&
                          t.status === 'Completed'
                      )

                      const label = fastTrackTypeName(d.defect_type, defectNames)
                      const note = notOpen ? ' · Khiếm khuyết chưa ở trạng thái đang mở'
                        : activeTask ? ' · Có nhiệm vụ đang thực hiện'
                        : isCompleted ? ' · Đã có nhiệm vụ hoàn tất' : ''

                      return {
                        value: d.id,
                        disabled: notOpen,
                        label: `${d.code} · ${label} · ${severityLabel(d.severity)}${note}`,
                      }
                    }),
                  ]}
                />

                {!heldCreate && <Link className="rg-link mt-2 inline-block text-sm"
                  to={'/pm/defect-stock?' + new URLSearchParams({ projectId: selectedProjectId, tab: 'stock' })}>
                  Chọn nhiều lỗi để giao theo lô
                </Link>}
                {!catalogPending && selectedDefect && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs shadow-2xs">
                    <div className="min-w-0 space-y-1">
                      <p className="break-words font-semibold text-[var(--foreground)]">{selectedDefect.code} · {fastTrackTypeName(selectedDefect.defect_type, defectNames)}</p>
                      <p className="text-[var(--text-secondary)]">Mức độ: {severityLabel(selectedDefect.severity)} · Trạng thái: {drawerStatus(selectedDefect.status)}</p>
                      <div className="text-[11px] text-[var(--text-secondary)]">{repairProfiles}</div>
                    </div>
                    <PanelButton onClick={() => setIsDefectDetailOpen(true)}>Xem chi tiết khiếm khuyết</PanelButton>
                  </div>
                )}

                {selectedDefectStatusReason && (
                  <div className="mt-2 p-2.5 bg-amber-500/12 rounded-lg border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2 animate-in fade-in">
                    <Icon name="warning" size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-medium">{selectedDefectStatusReason}</span>
                  </div>
                )}
              </div>

              

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col space-y-1">
                <span className="font-medium text-[var(--foreground)]">Kỹ sư / Tổ đo đạc thực hiện <span className="text-rose-500">*</span></span>
                <RgSelect
                  hideLabel
                  label="Chọn đội hiện trường"
                  placeholder={catalogPending || crewLoading ? 'Đang tải đội hiện trường…' : crewError || (crewMembers.length ? 'Chọn đội hiện trường' : 'Chưa có đội hiện trường đủ điều kiện')}
                  value={catalogPending ? '' : selectedCrewId}
                  disabled={catalogPending || crewLoading || !!crewError}
                  onValueChange={setSelectedCrewId}
                  options={[
                    { value: '', label: catalogPending || crewLoading ? 'Đang tải đội hiện trường…' : crewError || (crewMembers.length ? 'Chọn đội hiện trường' : 'Chưa có đội hiện trường đủ điều kiện') },
                    ...crewMembers.map((c) => ({
                      value: c.id,
                      label: c.name === c.id ? 'Chưa có thông tin tên' : c.name,
                    })),
                  ]}
                />
              </div>

              <div className="grid gap-1">
                <span className="font-medium text-[var(--foreground)]">Chỉ số cần đo</span>
                <RgSelect
                  hideLabel
                  label="Chỉ số cần đo"
                  placeholder="Chọn loại đo"
                  value={newMeasurementType ? String(newMeasurementType) : ''}
                  onValueChange={val => setNewMeasurementType(Number(val))}
                  options={[
                    { value: '', label: 'Chọn loại đo' },
                    ...FIELD_MEASUREMENT_TYPES.map(t => ({ value: String(t.code), label: t.label })),
                  ]}
                />
              </div>
              <label className="grid min-w-0 gap-1">Hạn xử lý <span className="sr-only">(bắt buộc)</span>
                <input ref={createDueRef} aria-label="Hạn xử lý nhiệm vụ đo đạc (UTC+07:00)" type="datetime-local" value={newDueAt} required disabled={!!heldCreate || isSubmittingCreate} aria-invalid={!!(createDueError || (!heldCreate && newDueAt && fieldDueError(newDueAt)))} aria-describedby={createDueError || (!heldCreate && newDueAt && fieldDueError(newDueAt)) ? 'field-create-due-error' : undefined} onChange={e=>{setNewDueAt(e.target.value);setCreateDueError('')}} className="rg-field w-full min-w-0" />
                {createDueError && <span id="field-create-due-error" role="alert" className="text-[var(--danger)]">{createDueError}</span>}
                {!createDueError && !heldCreate && newDueAt && fieldDueError(newDueAt) && <span id="field-create-due-error" role="alert" className="text-[var(--danger)]">{fieldDueError(newDueAt)}</span>}
              </label>
              <div className="flex flex-col space-y-1">
                <span className="font-medium text-[var(--foreground)]">Ghi chú chỉ dẫn</span>
                <RgInput
                  hideLabel
                  label="Ghi chú chỉ dẫn"
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                />
                {(() => { try { if (!heldCreate) serializeTaskLocation(proposedLocation,newNotes); return null } catch(e) { return <p role="alert">{(e as Error).message.includes('1000') ? 'Chỉ dẫn quá dài, vui lòng rút gọn nội dung' : (e as Error).message}</p> } })()}

              </div>

              </div>
              <section className="space-y-2 text-sm" aria-label="Vị trí cần đo">
                <p className="font-semibold">Vị trí cần đo</p>
                {displayedPoint ? <p>Lý trình {displayedPoint!.stationMeters} m · Dọc tuyến {displayedPoint.geometricOffsetMeters} m{displayedPoint.segmentSequence ? ` · Phân đoạn ${displayedPoint.segmentSequence}` : ''}</p> : <p>Chưa chọn vị trí. Có thể giao bằng chỉ dẫn thực địa.</p>}
                <ProposalChainagePicker projectId={selectedProjectId} defectId={selectedDefectId} segmentSetId={createScope.pins?.segmentSetId ?? ''} disabled={!!heldCreate || isSubmittingCreate} onConfirm={() => {}} onPointConfirm={point => setProposedLocation({...point,segmentSequence:createScope.pins?.segmentSetId ? point.segmentSequence : null})} />
                {proposedLocation && !heldCreate && <ArcButton type="button" variant="secondary" size="sm" onClick={() => setProposedLocation(null)}>Bỏ vị trí đề xuất</ArcButton>}
              </section>
              {!heldCreate && selectedProjectId && selectedProjectId !== 'ALL' && <ExecutionMode key={selectedProjectId} project={selectedProjectId} value={execution} change={setExecution} ready={setModeReady} disabled={isSubmittingCreate} />}
              <TriageGeometryScope forField initialSource={{ routeVersionId: selectedDefect?.route_version_id }} projectId={selectedProjectId==='ALL'?'':selectedProjectId} caseId={selectedDefectId} disabled={!!heldCreate||isSubmittingCreate} onChange={(enabled,pins)=>setCreateScope(old=>old.project===selectedProjectId&&old.enabled===enabled&&old.pins?.geometryVersion===(enabled?pins?.geometryVersion:undefined)&&old.pins?.routeVersionId===(enabled?pins?.routeVersionId:undefined)&&old.pins?.segmentSetId===(enabled?pins?.segmentSetId:undefined)?old:{project:selectedProjectId,enabled,pins:enabled?pins:undefined})} />
              </fieldset>
              {/* Thông báo lỗi trực tiếp bên trong Modal nếu Backend trả về lỗi */}
              {createModalError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2.5 text-xs animate-in fade-in duration-200">
                  <Icon name="error" size={16} className="text-[var(--danger)] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-bold">{createModalError.kind==='input'?'Thông tin nhập chưa hợp lệ:':createModalError.kind==='server'?'Máy chủ từ chối yêu cầu:':'Đối chiếu dữ liệu trước khi gửi chưa đạt:'}</div>
                    <div className="mt-0.5 leading-relaxed font-medium">{createModalError.message}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateModalError(null)}
                    className="text-[var(--danger)] hover:opacity-80 cursor-pointer p-0.5"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}

              </div>
              <StickyFormFooter>
                <ArcButton type="button" variant="secondary" size="sm" onClick={() => setIsCreateModalOpen(false)}>
                  Hủy
                </ArcButton>
                <ArcButton
                  type="submit"
                  size="sm"
                  loading={isSubmittingCreate}
                  disabled={isSubmittingCreate||!!createJournalError||!heldCreate&&(!modeReady||catalogPending||defectsLoading||crewLoading||!selectedDefectId||!isSelectedDefectEligible||!newMeasurementType||!newDueAt||!selectedCrewId||!!fieldDueError(newDueAt)||!createScope.pins||createScope.pins.routeVersionId!==selectedDefect?.route_version_id)}
                  className="gap-1.5"
                >
                  <Icon name="check" size={15} />
                  <span>{heldCreate?.received?'Đọc lại phiếu đã tạo':heldCreate?'Đối chiếu đúng yêu cầu đang chờ':'Khởi tạo phiếu'}</span>
                </ArcButton>
              </StickyFormFooter>
            </form>
            {isDefectDetailOpen && !catalogPending && selectedDefect && (
              <div className="mt-4">
                <MeasurementDefectDialog option={selectedDefect} names={defectNames} repairProfiles={repairProfiles}
                  onClose={() => setIsDefectDetailOpen(false)} />
              </div>
            )}
          </div>
      </PageModalSlot>

      {/* MÀN HÌNH CHI TIẾT: GHI NHẬN SỐ ĐO THỰC ĐỊA */}
      <PageModalSlot
        isOpen={isSubmitValueModalOpen && !!selectedTaskToSubmit}
        onClose={() => setIsSubmitValueModalOpen(false)}
        breadcrumbs={[
          { label: 'Nhiệm vụ đo đạc' },
          { label: 'Đồng bộ số đo thực địa' }
        ]}
        title="[Mô Phỏng Mobile] Đồng bộ số đo hiện trường"
        subtitle={
          selectedTaskToSubmit
            ? `Giả lập App Mobile nộp số đo cho ${fieldTaskKindLabel(selectedTaskToSubmit.task_mode)}`
            : undefined
        }
        backLabel="Quay lại danh sách nhiệm vụ"
      >
        {selectedTaskToSubmit && (
          <div className="rg-holo-card p-6 space-y-4">
            <form onSubmit={handleConfirmSubmitValue} className="space-y-3.5 text-xs">
              <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
                <div className="font-semibold text-sm">{selectedTaskToSubmit.measurement_type}</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  Người đo: <strong>{selectedTaskToSubmit.technician_name}</strong>
                </div>
              </div>

              <RgNumberField
                label="Giá trị đo thực tế (mm)"
                required
                step={0.1}
                value={inputMeasuredValue}
                onValueChange={(val) => setInputMeasuredValue(parseFloat(val) || 0)}
                unit="mm"
                autoFocus
                className="font-mono font-bold"
              />

              <RgInput
                label="Ghi chú hiện trường"
                type="text"
                value={submitNotes}
                onChange={(e) => setSubmitNotes(e.target.value)}
                placeholder="Ghi chú thêm về điều kiện đo đạc..."
              />

              <StickyFormFooter>
                <ArcButton type="button" variant="secondary" size="sm" onClick={() => setIsSubmitValueModalOpen(false)}>
                  Hủy
                </ArcButton>
                <ArcButton type="submit" size="sm" className="gap-1.5">
                  <Icon name="check" size={15} />
                  <span>Xác nhận nộp số liệu</span>
                </ArcButton>
              </StickyFormFooter>
            </form>
          </div>
        )}
      </PageModalSlot>

      </div>}

      {detailOpen && (
        <section aria-labelledby="field-task-detail-title" className="rg-holo-card p-5 sm:p-6 space-y-4 min-w-0">
          <header className="space-y-2 border-b border-[var(--border)] pb-3">
            <ArcButton type="button" variant="secondary" size="sm" onClick={onCloseTask} className="md:!hidden">
              <Icon name="arrow_back" size={16} />
              <span>Quay lại danh sách nhiệm vụ</span>
            </ArcButton>
            <h1 id="field-task-detail-title" className="text-xl font-bold text-[var(--foreground)]">
              Hồ sơ nhiệm vụ hiện trường
            </h1>
          </header>
          {taskReference ? (
            <FieldTaskReadDetails
              key={taskReference.projectId + ':' + taskReference.id}
              projectId={taskReference.projectId}
              taskId={taskReference.id}
              taskCodeLabels={taskCodeLabels}
              onReviewed={task => onTaskChanged(task.projectId)}
              renderTaskAction={(task) => {
                const status = mapBackendTaskStatus(task.status)
                const reused = listedTask?.reused_evidence
                const canReuse = !isSupervisor && ['NewAssigned', 'Accepted', 'InProgress', 'SupplementRequired'].includes(status)
                return (reused || canReuse) && (
                  <PanelButton
                    onClick={() =>
                      handleOpenReuseModal({
                        id: task.id,
                        project_id: task.projectId,
                        task_mode: task.mode,
                        chainage_km: listedTask?.chainage_km ?? null,
                        lane: listedTask?.lane,
                      })
                    }
                  >
                    {reused ? 'Xem ảnh phản ánh đã tái sử dụng' : 'Tái sử dụng ảnh phản ánh'}
                  </PanelButton>
                )
              }}
            >
              {listedTask && (listedTask.evidence_photo_url || listedTask.defect_photo_url || listedTask.reused_evidence) && (
                <details className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2">
                  <summary className="cursor-pointer font-semibold text-[var(--foreground)]">Ảnh đối chứng bổ sung</summary>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {listedTask.evidence_photo_url && (
                      <button type="button" className="text-left space-y-1 cursor-pointer" onClick={() => { setLightboxTask(listedTask); setLightboxInitialMode('PRIMARY') }}>
                        <img loading="lazy" className="w-full h-28 rounded object-contain bg-slate-900" src={listedTask.evidence_photo_url} alt="Ảnh thước đo" />
                        <span className="text-xs text-[var(--text-secondary)]">Ảnh thước đo</span>
                      </button>
                    )}
                    {listedTask.defect_photo_url && (
                      <button type="button" className="text-left space-y-1 cursor-pointer" onClick={() => { setLightboxTask(listedTask); setLightboxInitialMode('SECONDARY') }}>
                        <img loading="lazy" className="w-full h-28 rounded object-contain bg-slate-900" src={listedTask.defect_photo_url} alt="Ảnh khảo sát Drone" />
                        <span className="text-xs text-[var(--text-secondary)]">Ảnh khảo sát Drone</span>
                      </button>
                    )}
                  </div>
                  {listedTask.evidence_photo_url && listedTask.defect_photo_url && (
                    <button type="button" className="underline text-xs text-[var(--accent-ink)] cursor-pointer" onClick={() => { setLightboxTask(listedTask); setLightboxInitialMode('SPLIT') }}>
                      Đối chiếu ảnh Drone và ảnh thước đo
                    </button>
                  )}
                  {listedTask.reused_evidence?.reason && <p className="text-xs text-[var(--text-secondary)]">{listedTask.reused_evidence.reason}</p>}
                </details>
              )}
            </FieldTaskReadDetails>
          ) : (
            <p role="alert" className="text-sm text-[var(--danger)]">
              Liên kết nhiệm vụ thiếu thông tin dự án hoặc nhiệm vụ hợp lệ.
            </p>
          )}
        </section>
      )}

      {/* MÀN HÌNH CHI TIẾT: TÁI SỬ DỤNG ẢNH PHẢN ÁNH (API-084 Evidence Reuse) */}
      <PageModalSlot
        isOpen={isReuseModalOpen && !!taskForReuse}
        onClose={() => setIsReuseModalOpen(false)}
        breadcrumbs={[
          { label: 'Nhiệm vụ đo đạc' },
          { label: 'Tái sử dụng ảnh phản ánh' }
        ]}
        title="Tái sử dụng ảnh phản ánh hiện trường"
        subtitle={
          taskForReuse
            ? `Dùng ảnh phản ánh làm bằng chứng Trước thi công cho ${fieldTaskKindLabel(taskForReuse.task_mode)}`
            : undefined
        }
        badge={
          <span className="font-mono text-[11px] bg-orange-500/15 text-orange-400 border border-orange-500/30 px-2.5 py-0.5 rounded-full font-bold">
            API-084
          </span>
        }
        backLabel="Quay lại danh sách nhiệm vụ"
      >
        {taskForReuse && (
          <div className="rg-holo-card p-6 space-y-4">
            {reuseLoading&&<p role="status">Đang đọc bằng chứng nguồn…</p>}
            {(reuseError||reuseJournalError)&&<p role="alert" data-testid="reuse-error" className="text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 text-xs break-words">{reuseError||reuseJournalError}</p>}
            {reuseHeld&&<p role="status" className="text-xs break-all">Giữ yêu cầu {reuseHeld.key} cho file {reuseHeld.body.fileId}; không thay body/key/version.</p>}
            {reuseResult&&taskForReuse.project_id&&<ReuseSavedResult projectId={taskForReuse.project_id} taskId={taskForReuse.id} receipt={reuseResult.receipt} file={reuseResult.file} />}
            {!reuseResult&&(<>
            <RgSelect
              hideLabel
              label="Bằng chứng Report tái sử dụng"
              placeholder={reuseLoading?'Đang tải bằng chứng':reuseError?'Chưa tải được bằng chứng':'Chọn bằng chứng Report'}
              disabled={isSubmittingReuse||!!reuseHeld||!!reuseResult}
              value={reuseChoice}
              onValueChange={val=>{setReuseChoice(val);setReuseError('')}}
              options={[
                { value: '', label: reuseLoading?'Đang tải bằng chứng':reuseError?'Chưa tải được bằng chứng':'Chọn bằng chứng Report' },
                ...reuseSources.map(r=>({
                  value: r.evidence.evidenceId,
                  label: `${r.report.reportId} • ${r.evidence.evidenceId}${r.evidence.supplementId?' • Bổ sung':' • Gốc'}`,
                })),
              ]}
            />
            {!reuseLoading&&!reuseError&&!reuseSources.length&&<p className="text-xs">Khiếm khuyết này chưa có ảnh phản ánh liên kết đủ điều kiện tái sử dụng.</p>}
            {/* Modal Body */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Cột trái: Ảnh phản ánh & Metadata GPS/EXIF */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--foreground)] uppercase tracking-wide">
                    Ảnh phản ánh hiện trường
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
                    Metadata từ Report
                  </span>
                </div>

                <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-slate-900 w-full h-56 sm:h-64 group shadow-inner">
                  {reusePhoto?<img src={reusePhoto.url} alt="Ảnh bằng chứng Report được phép đọc" className="w-full h-full object-cover block" />:<p className="text-slate-200 p-4">{reuseSource?'Đang đọc ảnh gốc…':'Chọn bằng chứng để xem ảnh gốc.'}</p>}
                  <div className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] px-2 py-1 rounded flex items-center gap-1 font-semibold">
                    <Icon name="location_on" size={12} className="text-amber-400" />
                    <span>{fieldChainageKm(taskForReuse.chainage_km)}</span>
                  </div>
                </div>

                {/* Box Metadata Kỹ thuật */}
                <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Tọa độ GPS:</span>
                    <span className="font-mono font-medium text-[var(--foreground)]">
                      {reuseSource?.evidence.location?`${reuseSource.evidence.location.latitude ?? '—'}, ${reuseSource.evidence.location.longitude ?? '—'}`:'Chưa có tọa độ nguồn'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Độ lệch vị trí:</span>
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">{reuseSource?.evidence.location?.accuracyMeters!=null?`${reuseSource.evidence.location.accuracyMeters} mét`:'Chưa có độ chính xác vị trí'}</span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Thiết bị ghi nhận:</span>
                    <span className="text-[var(--foreground)]">
                      Chưa có dữ liệu thiết bị
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Thời gian chụp:</span>
                    <span className="text-[var(--foreground)]">
                      {reuseSource?.evidence.capturedAt||'Chưa có thời gian chụp'}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)] block text-[10px]">Mã băm an toàn SHA-256:</span>
                    <span className="font-mono text-[9px] text-[var(--text-secondary)] block truncate">
                      {reusePhoto?.checksum||'Chưa đọc nội dung ảnh'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cột phải: Form thẩm duyệt tái sử dụng của PM */}
              <div className="space-y-3">
                {/* Thông tin hồ sơ nhiệm vụ */}
                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/25 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Nhiệm vụ:</span>
                    <span className="font-mono font-bold text-[var(--foreground)]">{fieldTaskKindLabel(taskForReuse.task_mode)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Khiếm khuyết:</span>
                    <span className="font-mono font-semibold text-[var(--foreground)]">Khiếm khuyết liên quan</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Vị trí:</span>
                    <span className="text-[var(--foreground)] font-medium">
                      {fieldChainageKm(taskForReuse.chainage_km)} • {taskForReuse.lane || 'Chưa có làn'}
                    </span>
                  </div>
                </div>

                {/* Hồ sơ nguồn gốc tin báo (Source Provenance) */}
                <div className="p-3 bg-[var(--surface-raised)] rounded-xl border border-amber-500/30 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-[var(--border-subtle)]">
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Icon name="assignment" size={14} className="text-amber-600 dark:text-amber-400" />
                      <span>Hồ sơ phản ánh tiếp nhận gốc:</span>
                    </span>
                    <span className="font-mono font-bold text-amber-800 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded text-[10px] border border-amber-500/25">
                      {reuseSource?.caseId||'Chưa chọn nguồn'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Người dân phản ánh:</span>
                      <span className="font-semibold text-[var(--foreground)]">
                        {reuseSource?.report.reporterDisplayName||'Chưa có thông tin nguồn'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Kênh tiếp nhận:</span>
                      <span className="text-[var(--foreground)] font-medium flex items-center gap-1">
                        <Icon name="smartphone" size={13} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Report được phép đọc</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Thời gian tiếp nhận:</span>
                      <span className="font-mono text-[var(--foreground)]">{reuseSource?.report.receivedAt||'Chưa có thời gian tiếp nhận'}</span>
                    </div>
                    <div className="pt-1">
                      <span className="text-[var(--text-muted)] block text-[10px]">Nội dung phản ánh:</span>
                      <p className="italic text-[var(--foreground)] bg-[var(--surface-subtle)] p-2.5 rounded border border-[var(--border)] text-[11px] mt-0.5">
                        "{reuseSource?.report.description||'Chưa có nội dung nguồn'}"
                      </p>
                    </div>
                  </div>
                </div>

                {/* Lý do phê duyệt (reason) */}
                <RgTextarea
                  label="Lý do phê duyệt của Chỉ huy trưởng"
                  required
                  rows={4}
                  value={reuseHeld?.body.reason||reuseReason}
                  maxLength={2000}
                  disabled={!!reuseHeld||isSubmittingReuse||!!reuseResult}
                  onChange={(e) => setReuseReason(e.target.value)}
                  placeholder="Nhập căn cứ thẩm định của Chỉ huy trưởng..."
                  description="Tối đa 2000 ký tự"
                />
              </div>
            </div>

</>)}
            <StickyFormFooter
              left={
                <span className="text-[11px] text-[var(--text-muted)] font-medium">
                  Người thực hiện: Chỉ huy trưởng dự án
                </span>
              }
            >
              <ArcButton
                type="button"
                variant={reuseResult ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setIsReuseModalOpen(false)}
                disabled={isSubmittingReuse}
              >
                {reuseResult ? 'Đóng' : 'Hủy bỏ'}
              </ArcButton>
              {reuseResult ? null : !isSupervisor ? (
                <ArcButton
                  type="button"
                  size="sm"
                  loading={isSubmittingReuse}
                  onClick={handleConfirmReuseEvidence}
                  disabled={isSubmittingReuse||!!reuseResult||!!reuseJournalError||!reuseHeld&&(!reuseReason.trim()||!reusePhoto||!reuseSource)}
                  className="gap-1.5"
                >
                  <Icon name="check" size={14} />
                  <span>
                    {isSubmittingReuse
                      ? 'Đang lưu phê duyệt...'
                      : reuseHeld?.received
                      ? 'Đọc lại bằng chứng đã phê duyệt'
                      : reuseHeld
                      ? 'Đối chiếu đúng yêu cầu đang chờ'
                      : 'Xác nhận tái sử dụng ảnh'}
                  </span>
                </ArcButton>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)] italic px-2 py-1">
                  (Giám sát xem bằng chứng đối soát • Quyền duyệt: Chỉ huy trưởng)
                </span>
              )}
            </StickyFormFooter>
          </div>
        )}
      </PageModalSlot>

      {/* MODAL 4: LIGHTBOX PHÓNG TO ẢNH FULLSCREEN VỚI ZOOM & EXIF */}
      {lightboxTask && (
        <PhotoLightboxModal
          isOpen={Boolean(lightboxTask)}
          onClose={() => setLightboxTask(null)}
          title={fieldTaskKindLabel(lightboxTask.task_mode)}
          subtitle="Ảnh nhiệm vụ hiện trường"
          initialViewMode={lightboxInitialMode}
          primaryPhotoUrl={lightboxTask.evidence_photo_url || ''}
          primaryPhotoLabel="Ảnh thước đo hiện trường"
          secondaryPhotoUrl={lightboxTask.defect_photo_url || ''}
          secondaryPhotoLabel="Ảnh khảo sát Drone"
          capturedAt={lightboxInitialMode === 'PRIMARY' && lightboxTask.exif_captured_at ? fieldTime(lightboxTask.exif_captured_at) : undefined}
          notes={lightboxTask.notes}
          statusBadge={
            lightboxTask.status === 'NewAssigned' || lightboxTask.status === 'Accepted' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-700 text-slate-200">
                CẦN THỰC HIỆN
              </span>
            ) : lightboxTask.status === 'InProgress' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-900/80 text-blue-200">
                ĐANG ĐO ĐẠC
              </span>
            ) : lightboxTask.status === 'Submitted' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-900/80 text-amber-200">
                ĐÃ NỘP · CHỜ THẨM ĐỊNH
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/80 text-emerald-200">
                {lightboxTask.status === 'Completed' ? 'Đã hoàn thành' : fieldTaskStatusLabel(lightboxTask.status)}
              </span>
            )
          }
          onVerifyAction={
            !isSupervisor && lightboxTask.status === 'Submitted'
              ? () => {
                  const id = lightboxTask.id
                  setLightboxTask(null)
                  handleVerifyTask(id)
                }
              : undefined
          }
          verifyButtonText="Xác minh số liệu này ngay"
        />
      )}
    </>
  )
}
