import {fieldEvidenceReuseCommands,type ReuseSource} from '../../../api/services/fieldEvidenceReuseCommands'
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
import {TriageGeometryScope} from '../ai-review/TriageGeometryScope'
import type {TriageGeometryPins} from '../../../api/services/triageGeometryService'
import { FieldTaskReadDetails } from './FieldTaskReadDetails'
import { FieldEvidenceList, fieldChainage, fieldMeasurementName, fieldMeasurementPhase, fieldTaskKindLabel, fieldTime } from './FieldSubmissionBlock'
import { fieldSubmissionQuery, fieldReadError } from '../../../api/services/fieldTaskReadService'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useQueries, useQuery } from '@tanstack/react-query'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'
import React, { useState, useMemo } from 'react'
import { Card } from '../../../components/ui/Card'
import { Icon } from '../../../components/ui/Icon'
import { Feedback, KV, PanelButton } from '../../../components/ui/PanelKit'
import { FieldTask, FieldTaskStatus, Project, HubProject } from '../../../types/domain'
import { SafeImage } from '../../../components/common/SafeImage'
import {
  fieldTaskService,
} from '../../../api/services/fieldTaskService'
import { PhotoLightboxModal } from '../../../components/common/PhotoLightboxModal'

function MeasurementDefectDialog({ option, names, repairProfiles, onClose }: {
  option: FieldDefectOption
  names: Record<string, string>
  repairProfiles: React.ReactNode
  onClose: () => void
}) {
  const dialog = React.useRef<HTMLDialogElement>(null)
  const titleId = React.useId()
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
  React.useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  const defect = detail.data
  const gps = defectGpsPoint(defect?.geometry)
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={titleId}
      className="m-auto max-h-[90dvh] w-[min(36rem,92vw)] space-y-4 overflow-auto rounded-xl border border-brand-border bg-white p-5 text-sm text-brand-dark backdrop:bg-slate-950/60 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 id={titleId} className="text-base font-semibold">Chi tiết khiếm khuyết</h3>
        <PanelButton onClick={() => dialog.current?.close()}>Đóng</PanelButton>
      </div>
      {detail.isPending && <p role="status">Đang tải chi tiết khiếm khuyết…</p>}
      {detail.isError && <Feedback error={`Không tải được chi tiết khiếm khuyết · ${fieldReadError(detail.error)}`} />}
      {defect && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 [&_.rg-kv]:grid-cols-2 [&_.rg-kv]:gap-y-4 [&_.rg-kv-k]:text-xs [&_.rg-kv-v]:mt-1 [&_.rg-kv-v]:text-sm">
          <KV items={[
            { k: 'Mã khiếm khuyết', v: option.code, mono: true },
            { k: 'Loại lỗi', v: fastTrackTypeName(defect.defectTypeCode, names) },
            { k: 'Mức độ nghiêm trọng', v: severityLabel(defect.severity) },
            { k: 'Trạng thái', v: drawerStatus(defect.status) },
            { k: 'GPS khiếm khuyết', v: gps ? `${gps.lat}, ${gps.lng}` : 'Chưa xác định' },
          ]} />
        </div>
      )}
      <div className="border-t border-slate-200 pt-4">{repairProfiles}</div>
    </dialog>
  )
}

export interface MeasurementsTabProps {
  linkedDefectId?:string
  onOpenFastTrack?:(defectId?:string)=>void
  fieldTasks: FieldTask[]
  statusFilter: FieldTaskStatus | 'ALL'
  searchTerm: string
  onStatusFilter: (value: FieldTaskStatus | 'ALL') => void
  onSearchTerm: (value: string) => void
  onRefreshTasks: (projId?: string) => Promise<void>
  highlightCode: string | null
  isLoading?: boolean
  showToast?: (msg: string, type?: 'success' | 'info' | 'error') => void
  isSupervisor?: boolean
  selectedProjectId?: string
  projects?: (Project | HubProject)[]
}

export const MeasurementsTab: React.FC<MeasurementsTabProps> = ({
  fieldTasks, statusFilter, searchTerm, onStatusFilter, onSearchTerm,
  onRefreshTasks,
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
  // Danh mục khiếm khuyết trong dự án từ CSDL Backend để PM chọn khi tạo lệnh đo đạc
  const [availableDefects, setAvailableDefects] = useState<FieldDefectOption[]>([])

  const [catalogError,setCatalogError]=useState('')
  const [crewError,setCrewError]=useState('')
  const [defectsLoading,setDefectsLoading]=useState(true)
  const [crewLoading,setCrewLoading]=useState(true)
  const [catalogProject,setCatalogProject]=useState('')
  const [catalogRetry,setCatalogRetry]=useState(0)
  const catalogPending = catalogProject !== selectedProjectId
  const [crewMembers,setCrewMembers]=useState<{id:string;name:string}[]>([])
  const [selectedCrewId,setSelectedCrewId]=useState('')
  React.useEffect(()=>{const c=new AbortController();setAvailableDefects([]);setCrewMembers([]);setCatalogError('');setCrewError('');setSelectedCrewId('');setCatalogProject(selectedProjectId);setDefectsLoading(false);setCrewLoading(false)
    const error=(e:any, subject:string)=>e?.response?.status === 403 ? `Bạn không có quyền xem ${subject}.` : `Không tải được ${subject}.`
    if(!isSupervisor&&selectedProjectId!=='ALL'){
      setDefectsLoading(true);setCrewLoading(true)
      fieldCreateCommands.defects(selectedProjectId,c.signal).then(defects=>{if(!c.signal.aborted)setAvailableDefects(defects)}).catch(e=>{if(!c.signal.aborted)setCatalogError(error(e,'danh sách khiếm khuyết'))}).finally(()=>{if(!c.signal.aborted)setDefectsLoading(false)})
      fieldCreateCommands.crews(selectedProjectId).then(crews=>{if(!c.signal.aborted)setCrewMembers(crews)}).catch(e=>{if(!c.signal.aborted)setCrewError(error(e,'danh sách đội hiện trường'))}).finally(()=>{if(!c.signal.aborted)setCrewLoading(false)})
    }
    return()=>c.abort()
  },[selectedProjectId,isSupervisor,catalogRetry])

  // Modal Tạo nhiệm vụ mới
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDefectDetailOpen, setIsDefectDetailOpen] = useState(false)
  const [createModalError, setCreateModalError] = useState<{ kind: 'input' | 'server' | 'check'; message: string } | null>(null)
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false)


  const [selectedDefectId, setSelectedDefectId] = useState<string>('')
  React.useEffect(() => { setIsCreateModalOpen(false); setSelectedDefectId(''); setCreateScope({ project: selectedProjectId }) }, [selectedProjectId])
  const [newNotes, setNewNotes] = useState('')

  const [newMeasurementType,setNewMeasurementType]=useState(0),[newDueAt,setNewDueAt]=useState('')
  const [createScope,setCreateScope]=useState<{project:string;enabled?:boolean;pins?:TriageGeometryPins}>({project:''})
  let heldCreate:ReturnType<typeof fieldCreateCommands.pending>=null,createJournalError=''
  try{if(!isSupervisor&&selectedProjectId!=='ALL')heldCreate=fieldCreateCommands.pending(selectedProjectId)}catch(e){createJournalError=(e as Error).message}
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
    if(isSupervisor||selectedProjectId==='ALL'){notify('Chọn một dự án thật trước khi tạo FIELD.','error');return}
    setCreateModalError(null);setCreateScope({project:selectedProjectId});setIsDefectDetailOpen(false)
    const intended=heldCreate?.input.defectId || (availableDefects.some(d=>d.id===linkedDefectId)?linkedDefectId:'')
    setSelectedDefectId(intended);setNewNotes(heldCreate?.input.instructions||'');setSelectedCrewId(heldCreate?.input.assignedToUserId||'');setNewMeasurementType(heldCreate?.input.requiredMeasurementType||0);setNewDueAt(heldCreate?.input.dueAt||'');setIsCreateModalOpen(true)
  }

  // Modal Ghi nhận số đo
  const [isSubmitValueModalOpen, setIsSubmitValueModalOpen] = useState(false)
  const [selectedTaskToSubmit, setSelectedTaskToSubmit] = useState<FieldTask | null>(null)
  const [inputMeasuredValue, setInputMeasuredValue] = useState<number>(38)
  const [submitNotes, setSubmitNotes] = useState<string>('')

  // Modal Xem chi tiết & Ảnh thước đo
  const [selectedDetailTask, setSelectedDetailTask] = useState<FieldTask | null>(null)
  const [linkedTaskError, setLinkedTaskError] = useState('')
  React.useEffect(() => {
    if (selectedProjectId === 'ALL' || !highlightCode || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(highlightCode)) return
    const controller = new AbortController()
    setLinkedTaskError('')
    fieldTaskService.getTaskById(selectedProjectId, highlightCode, controller.signal)
      .then(task => { if (!controller.signal.aborted && task) setSelectedDetailTask(task) })
      .catch(() => { if (!controller.signal.aborted) setLinkedTaskError('Không mở được nhiệm vụ từ liên kết.') })
    return () => controller.abort()
  }, [highlightCode, selectedProjectId])
  // Modal Lightbox Phóng to ảnh & So sánh song song
  const [lightboxTask, setLightboxTask] = useState<FieldTask | null>(null)
  const [lightboxInitialMode, setLightboxInitialMode] = useState<'PRIMARY' | 'SECONDARY' | 'SPLIT'>('PRIMARY')
  // Modal Tái sử dụng ảnh phản ánh (API-084 Evidence Reuse)
  const [isReuseModalOpen, setIsReuseModalOpen] = useState(false)
  const [taskForReuse, setTaskForReuse] = useState<FieldTask | null>(null)
  const [reuseReason,setReuseReason]=useState('')
  const [isSubmittingReuse,setIsSubmittingReuse]=useState(false)
  const [reuseSources,setReuseSources]=useState<ReuseSource[]>([]),[reuseChoice,setReuseChoice]=useState(''),[reuseError,setReuseError]=useState(''),[reuseLoading,setReuseLoading]=useState(false)
  const [reusePhoto,setReusePhoto]=useState<{url:string;checksum:string}|null>(null)
  const [reuseResult,setReuseResult]=useState<Awaited<ReturnType<typeof fieldEvidenceReuseCommands.result>>>(null)
  const reuseScope=`${isReuseModalOpen}:${taskForReuse?.project_id}:${taskForReuse?.id}`
  const latestReuse=React.useRef(reuseScope);latestReuse.current=reuseScope
  let reuseHeld:ReturnType<typeof fieldEvidenceReuseCommands.pending>=null,reuseJournalError=''
  try{if(!isSupervisor&&taskForReuse?.project_id)reuseHeld=fieldEvidenceReuseCommands.pending(taskForReuse.project_id,taskForReuse.id)}catch(e){reuseJournalError=(e as Error).message}
  const reuseSource=reuseSources.find(r=>r.evidence.evidenceId===reuseChoice)
  React.useEffect(()=>{const c=new AbortController();setReuseSources([]);setReuseChoice('');setReuseError('');setReusePhoto(null);setReuseResult(null);setReuseLoading(false)
    if(isReuseModalOpen&&!isSupervisor&&taskForReuse?.project_id){setReuseLoading(true)
      fieldEvidenceReuseCommands.sources(taskForReuse.project_id,taskForReuse.id,c.signal).then(rows=>{if(!c.signal.aborted)setReuseSources(rows)}).catch(e=>{if(!c.signal.aborted)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)}).finally(()=>{if(!c.signal.aborted)setReuseLoading(false)})
      fieldEvidenceReuseCommands.result(taskForReuse.project_id,taskForReuse.id).then(result=>{if(!c.signal.aborted)setReuseResult(result)}).catch(e=>{if(!c.signal.aborted)setReuseError(e.message)})
    }return()=>c.abort()
  },[reuseScope,isSupervisor])
  React.useEffect(()=>{const c=new AbortController();let url='';setReusePhoto(null)
    if(reuseSource)fieldEvidenceReuseCommands.image(reuseSource,c.signal).then(image=>{if(!c.signal.aborted){url=URL.createObjectURL(image.blob);setReusePhoto({url,checksum:image.checksum})}}).catch(e=>{if(!c.signal.aborted)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)})
    return()=>{c.abort();if(url)URL.revokeObjectURL(url)}
  },[reuseScope,reuseChoice])

  const filteredTasks = fieldTasks

  const authEpoch = useAuthStore(state => state.authEpoch)
  const submittedTasks = filteredTasks.flatMap(task => task.project_id && task.latest_submission_id
    ? [{ projectId: task.project_id, taskId: task.id, submissionId: task.latest_submission_id }]
    : [])
  const submissions = useQueries({
    queries: submittedTasks.map(task => fieldSubmissionQuery(authEpoch, task.projectId, task.taskId, task.submissionId)),
  })
  const submissionByTask = new Map(submittedTasks.map((task, index) => [
    task.projectId + ':' + task.taskId, submissions[index],
  ] as const))

  // Xử lý tạo nhiệm vụ mới qua API
  const handleCreateTask = async (e:React.FormEvent)=>{
    e.preventDefault();if(isSubmittingCreate||isSupervisor)return
    const context=createContext.current,current=()=>context.active&&createContext.current===context
    setCreateModalError(null);setIsSubmittingCreate(true)
    try{
      if(selectedProjectId==='ALL')throw new Error('Chọn dự án cụ thể; không tự lấy dự án đầu tiên.')
      const target=availableDefects.find(d=>d.id===selectedDefectId)
      if(!heldCreate){const missing:string[]=[];if(!target)missing.push('Khiếm khuyết');else if(!isSelectedDefectEligible)missing.push('Khiếm khuyết phải ở trạng thái OPEN');if(createScope.project!==selectedProjectId||createScope.enabled&&!createScope.pins)missing.push('Phạm vi hình học đã công bố (PUBLISHED)');if(missing.length)throw new FieldInputError('Chưa nhập hoặc nhập sai: '+missing.join('; ')+'.');const due=fieldDueError(newDueAt);if(due)throw new FieldInputError(due)}
      const choice=heldCreate?.input||{defectId:target!.id,defectVersion:target!.version,routeVersionId:target!.route_version_id,assignedToUserId:selectedCrewId,requiredMeasurementType:newMeasurementType,instructions:newNotes,dueAt:newDueAt,...(createScope.pins?{pins:createScope.pins}:{})}
      await fieldCreateCommands.request(selectedProjectId,choice)
      if(!current())return
      setIsCreateModalOpen(false);await onRefreshTasks();if(current())showCreateToast('success', 'Đã tạo nhiệm vụ đo đạc.', 'amber')
    }catch(e:any){
      if(!current())return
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
      notify(`✅ Đã ghi nhận số đo thực tế ${val} mm cho phiếu [${code}] lên CSDL!`, 'success')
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
    if(task){setSelectedDetailTask(old=>old?.id===task.id?old:task);setTimeout(()=>document.querySelector<HTMLSelectElement>('[aria-label="Quyết định review FIELD"], [aria-label="Quyết định review sửa chữa"]')?.focus(),0)}
    else notify('Không tìm thấy nhiệm vụ trong danh sách hiện tại; hãy đọc lại.','error')
  }

  // Mở modal phê duyệt tái sử dụng ảnh phản ánh (API-084)
  const handleOpenReuseModal = (task: FieldTask) => {
    setTaskForReuse(task)
    setReuseReason('')
    setIsReuseModalOpen(true)
  }

  // Xác nhận gọi API-084 Tái sử dụng ảnh phản ánh
  const handleConfirmReuseEvidence = async () => {
    if (!taskForReuse?.project_id||isSupervisor||isSubmittingReuse) return
    const scope=reuseScope,context=createContext.current
    setIsSubmittingReuse(true);setReuseError('')
    try {
      const result=await fieldEvidenceReuseCommands.request(taskForReuse.project_id,taskForReuse.id,reuseHeld?null:reuseSource||null,reuseHeld?.body.expectedChecksum||reusePhoto?.checksum||'',reuseHeld?.body.reason||reuseReason,reuseHeld?.version||taskForReuse.version||'')
      if(latestReuse.current!==scope||!context.active)return
      setReuseResult(result);await onRefreshTasks();if(latestReuse.current===scope&&context.active)notify('Đã xác nhận tái sử dụng ảnh','success')
    } catch(e:any){if(latestReuse.current===scope&&context.active)setReuseError(e?.response?`HTTP ${e.response.status} ${e.response.data?.code||e.message}`:e.message)}
    finally{if(latestReuse.current===scope&&context.active)setIsSubmittingReuse(false)}
  }

  return (
    <div className="rounded-xl overflow-hidden border border-brand-border bg-white shadow-2xs">
      {selectedProjectId!=='ALL' && onOpenFastTrack && <div className="flex flex-wrap items-center gap-3 p-3 border-b border-slate-200 text-xs"><p className="text-slate-600">{linkedDefectId?'Liên kết đang giữ khiếm khuyết nguồn; mở form để đọc và chọn trước khi tạo FIELD.':'FIELD là hồ sơ đo đạc; quyền thi công Fast Track phải đánh giá riêng.'}</p><button type="button" className="rg-btn" onClick={()=>onOpenFastTrack(selectedDefectId || (availableDefects.some(d=>d.id===linkedDefectId)?linkedDefectId:undefined))}>Mở phương án &amp; Điều phối nhanh</button></div>}
      {/* Banner thông báo khi được chuyển tiếp từ Triage */}
      {highlightCode && (
        <div className="p-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 text-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <Icon name="bolt" size={16} className="text-[#C9A227]" />
            <span>
              Đang lọc theo hồ sơ Triage: <strong className="font-mono text-slate-900">{highlightCode}</strong>
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500">Đã đồng bộ từ Hộp thư lỗi</span>
        </div>
      )}

      {linkedTaskError && <p role="alert" className="p-3 text-xs text-rose-700">{linkedTaskError}</p>}
      {/* TOOLBAR: FILTER TABS & ACTIONS */}
      <div className="p-3.5 border-b border-[#F0E7E0] bg-[#FEFDFC] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <label className="flex min-w-0 items-center gap-2 text-xs">
          Trạng thái
          <select className="rg-field min-w-0" value={statusFilter} onChange={e => onStatusFilter(e.target.value as FieldTaskStatus | 'ALL')}>
            <option value="ALL">Tất cả</option>
            {fieldTaskStatuses.map(status => <option key={status} value={status}>{fieldTaskStatusLabel(status)}</option>)}
          </select>
        </label>

        {/* Search input & Nút Tạo nhiệm vụ */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <Icon name="search" size={14} />
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchTerm(e.target.value)}
              placeholder="Tìm theo mã nhiệm vụ" aria-label="Tìm theo mã nhiệm vụ"
              className="pl-8 pr-3 py-1.5 bg-white border border-brand-border rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#A94109] w-48 sm:w-56"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => onSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-600"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="px-3.5 py-1.5 rounded-lg bg-[#C44D0A] hover:bg-[#A83E08] text-white text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
          >
            <Icon name="add" size={15} />
            <span>Tạo nhiệm vụ</span>
          </button>
        </div>
      </div>

      {/* TABLE */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#F0E7E0] bg-[#FEFDFC] text-slate-600">
              <th className="sticky left-0 bg-[#FEFDFC] z-10 py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 shadow-[1px_0_0_#EDEFF2] whitespace-nowrap">
                Mã Nhiệm Vụ
              </th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">Khiếm Khuyết & Vị Trí</th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">Loại Đo Yêu Cầu</th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">Số Đo Thực Tế</th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">Kỹ Sư Phụ Trách</th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">Ảnh Đối Chứng</th>
              <th className="py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 text-center whitespace-nowrap">Trạng Thái</th>
              <th className="sticky right-0 z-10 bg-[#FEFDFC] py-3.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600 text-right whitespace-nowrap shadow-[-1px_0_0_#EDEFF2]">Thao Tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDEFF2]">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <Icon name="sync" size={16} className="animate-spin text-[#C9A227]" />
                    <span>Đang tải dữ liệu từ máy chủ...</span>
                  </div>
                </td>
              </tr>
            ) : filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                      <div className="w-10 h-10 rounded-full bg-amber-50 text-[#C9A227] flex items-center justify-center border border-amber-200">
                        <Icon name="straighten" size={22} />
                      </div>
                      <div className="font-bold text-sm text-slate-800">Chưa có nhiệm vụ đo đạc nào trong CSDL</div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Tuyến đường này chưa phát sinh lệnh đo đạc hiện trường. PM có thể bấm "+ Tạo Nhiệm Vụ Đo Đạc" để chỉ định kỹ sư thực địa đo đạc bổ sung.
                      </p>
                    </div>
                  </td>
              </tr>
            ) : (
              filteredTasks.map((task) => {
                const isHighlighted =
                  Boolean(highlightCode) &&
                  (task.id===highlightCode || task.defect_code.toLowerCase().includes(highlightCode!.toLowerCase()) ||
                    task.code.toLowerCase().includes(highlightCode!.toLowerCase()))
                const isProcessing = actionLoadingId === task.id
                const query = submissionByTask.get(task.project_id + ':' + task.id)
                const submission = query?.data || null
                const measurements = submission?.measurements || []
                const phase = fieldMeasurementPhase(task.purpose)
                const chainage = fieldChainage(submission)
                const status = (task.server_status || '').toUpperCase().replace(/_/g, '')
                const emptyMeasurement = submission ? 'Chưa có giá trị đo trong bản nộp'
                  : status === 'INPROGRESS' ? 'Đang đo · Chưa nộp'
                  : ['NEWASSIGNED', 'ACCEPTED', 'ASSIGNED'].includes(status) ? 'Chưa bắt đầu'
                  : task.latest_submission_id === undefined ? 'Chưa xác định bản nộp hiện hành' : 'Chưa có bản nộp'


                return (
                  <tr
                    key={task.id}
                    className={`group transition-colors hover:bg-slate-50/80 border-b border-[#F0E7E0] ${
                      isHighlighted ? 'bg-amber-50/80 border-l-4 border-l-[#C9A227]' : ''
                    }`}
                  >
                    {/* Mã nhiệm vụ (Sticky trái) */}
                    <td className={`sticky left-0 z-10 max-w-[14rem] break-all py-3.5 px-3 font-mono font-medium text-slate-800 shadow-[1px_0_0_#EDEFF2] transition-colors ${
                      isHighlighted ? 'bg-amber-50/90' : 'bg-white group-hover:bg-slate-50/90'
                    }`}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailTask(task)}
                        className="flex items-center gap-1.5 hover:text-[#C9A227] text-left transition-colors cursor-pointer group/btn"
                        title="Bấm để xem chi tiết & ảnh phóng to"
                      >
                        {isHighlighted && <Icon name="bolt" size={13} className="text-[#C9A227]" />}
                        <span className="font-semibold underline decoration-slate-300 group-hover/btn:decoration-[#C9A227] underline-offset-2">
                          {fieldTaskCodeLabel(task.taskCode)}
                          <span className="block font-normal text-slate-500">{fieldTaskKindLabel(task.task_mode)}</span>
                        </span>
                      </button>
                    </td>

                    {/* Khiếm khuyết & Vị trí */}
                    <td className="py-3.5 px-3">
                      <div className="text-xs text-slate-700">Khiếm khuyết liên quan</div>
                      {chainage && <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Lý trình bản nộp · {chainage}</div>}
                    </td>

                    {/* Loại đo yêu cầu (requiredMeasurementType) */}
                    <td className="py-3.5 px-3 text-slate-700 max-w-[110px]">
                      <div className="line-clamp-2 leading-relaxed text-xs">{fieldMeasurementName(task.measurement_type_num)}</div>
                      <div className="text-[11px] text-slate-500">{fieldTaskKindLabel(task.task_mode)}</div>
                    </td>

                    {/* Số đo thực tế */}
                    <td className="py-3.5 px-3 font-mono">
                      {query?.isError && !submission ? <span role="alert" className="text-rose-700 text-[11px]">Không tải được số đo · {fieldReadError(query.error)}</span>
                        : query?.isPending ? <span className="text-slate-500 text-[11px]">Đang đọc số đo…</span>
                        : measurements.length ? <ul className="space-y-1 text-xs">
                          {phase && <li className="text-slate-500 font-sans">{phase}</li>}
                          {measurements.map((measurement, index) => <li key={(measurement.sampleId || 'sample') + ':' + index}>
                            <span className="font-sans">{fieldMeasurementName(undefined, measurement.type)} · </span>
                            {typeof measurement.value === 'number' && Number.isFinite(measurement.value)
                              ? <strong>{measurement.value}{measurement.unit ? ' ' + measurement.unit : ' · Chưa có đơn vị'}</strong>
                              : 'Chưa có giá trị'}
                          </li>)}
                        </ul> : <span className="text-slate-500 text-[11px]">{emptyMeasurement}</span>}
                    </td>

                    {/* Kỹ sư phụ trách */}
                    <td className="py-3.5 px-3 text-slate-700 text-xs max-w-[120px]">
                      <span className="block truncate" title={task.technician_name}>{task.technician_name}</span>
                    </td>

                    {/* Ảnh của đúng bản nộp hiện hành. */}
                    <td className="py-3.5 px-3 text-[11px]">
                      {query?.isError && !submission ? <span role="alert" className="text-rose-700">Không tải được hồ sơ ảnh · {fieldReadError(query.error)}</span>
                        : query?.isPending ? <span className="text-slate-500">Đang đọc hồ sơ ảnh…</span>
                        : submission && task.project_id ? <FieldEvidenceList key={submission.id} projectId={task.project_id} taskId={task.id} submission={submission} />
                        : <span className="text-slate-500">{task.latest_submission_id === undefined ? 'Chưa xác định bản nộp hiện hành' : 'Chưa có bản nộp'}</span>}
                      {task.reused_evidence && <button type="button" className="mt-1 block underline text-amber-900" onClick={() => handleOpenReuseModal(task)}>Ảnh phản ánh đã tái sử dụng</button>}
                      {(task.defect_photo_url || task.evidence_photo_url) && <button type="button" className="mt-1 block underline text-slate-600" onClick={() => setSelectedDetailTask(task)}>Ảnh đối chứng bổ sung</button>}
                    </td>

                    {/* Trạng thái (Pill 999px chuẩn spec) */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      {task.status === 'NewAssigned' || task.status === 'Accepted' ? (
                        <span className="inline-block px-[10px] py-[5px] rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : task.status === 'InProgress' ? (
                        <span className="inline-block px-[10px] py-[5px] rounded-full text-[11px] font-bold bg-[#F0F9FF] text-[#1E40AF] border border-[#B8C5D9]">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : task.status === 'Submitted' ? (
                        <span className="inline-block px-[10px] py-[5px] rounded-full text-[11px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#E3D3AC]">
                          {fieldTaskStatusLabel(task.status)}
                        </span>
                      ) : (
                        <span className={`inline-block px-[10px] py-[5px] rounded-full text-[11px] font-bold border ${task.status==='Cancelled'||task.status==='Rejected'?'bg-slate-100 text-slate-700 border-slate-300':'bg-[#F0FDF7] text-[#047857] border-[#A7C4B8]'}`}>
                          {task.status === 'Completed' ? 'Đã hoàn thành' : fieldTaskStatusLabel(task.status)}
                        </span>
                      )}
                    </td>

                    {/* Thao tác */}
                    <td className={`sticky right-0 z-10 py-3.5 px-3 text-right whitespace-nowrap shadow-[-1px_0_0_#EDEFF2] transition-colors ${isHighlighted ? 'bg-amber-50' : 'bg-white group-hover:bg-slate-50'}`}>
                      {isProcessing ? (
                        <span className="text-[11px] text-slate-400 flex items-center justify-end gap-1">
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
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs bg-amber-100/70 border-amber-300 text-amber-900 hover:bg-amber-200/70"
                              title={
                                isSupervisor
                                  ? 'Giám sát xem bằng chứng ảnh phản ánh đã tái sử dụng (API-084)'
                                  : 'Xem & cập nhật ảnh phản ánh đã phê duyệt tái sử dụng (API-084)'
                              }
                            >
                              <Icon name="history_edu" size={13} className="text-amber-700" />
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
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs bg-amber-50/70 border-amber-200 text-amber-800 hover:bg-amber-100"
                              title="Chỉ huy trưởng (PM) tái sử dụng ảnh từ nguồn phản ánh người dân làm bằng chứng đối chứng trước thi công (API-084)"
                            >
                              <Icon name="history_edu" size={13} className="text-amber-700" />
                              <span>Tái sử dụng ảnh</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => setSelectedDetailTask(task)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 hover:border-slate-300 text-slate-700 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1"
                            title="Xem chi tiết phiếu đo & ảnh phóng to"
                          >
                            <Icon name="visibility" size={13} className="text-slate-500" />
                            <span>Chi tiết & Ảnh</span>
                          </button>

                          {!isSupervisor && task.status === 'Submitted' && (
                            <button
                              type="button"
                              onClick={() => setSelectedDetailTask(task)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Chỉ huy trưởng (PM) thẩm định ảnh đối chứng & xác minh số liệu"
                            >
                              <Icon name="check" size={13} />
                              <span>Xác minh số liệu</span>
                            </button>
                          )}

                          {task.status === 'Completed' && (
                            <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                              <Icon name="check_circle" size={14} className="text-emerald-600" />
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

      {/* MODAL 1: TẠO NHIỆM VỤ ĐO ĐẠC MỚI */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden p-4 sm:p-6 border border-slate-200 shadow-2xl gap-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-50 text-[#C9A227] border border-amber-200">
                  <Icon name="straighten" size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tạo Nhiệm Vụ Đo Đạc Hiện Trường</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="flex min-h-0 min-w-0 flex-col text-xs">
              <div className="min-h-0 overflow-y-auto space-y-3.5 pr-1">
              {heldCreate&&<p role="status" className="break-all">Có yêu cầu tạo nhiệm vụ đang chờ đối chiếu.</p>}
              {(catalogError||createJournalError)&&<p role="alert" className="text-rose-700">{catalogError||createJournalError}</p>}
              {crewError&&<p role="alert" className="text-rose-700">{crewError}</p>}
              {(catalogError || crewError) && <button type="button" className="underline" onClick={() => setCatalogRetry(value => value + 1)}>Thử lại</button>}
              <fieldset disabled={isSubmittingCreate||!!heldCreate} className="border-0 p-0 m-0 space-y-3.5 min-w-0">
              {/* Chọn khiếm khuyết nguồn từ đợt bay Drone / khảo sát */}
              <div className="flex flex-col bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Icon name="search_insights" size={15} className="text-[#C9A227]" />
                    <span>Chọn khiếm khuyết cần đo đạc</span>
                  </label>
                  <span className="text-[11px] font-medium text-slate-500">
                    {catalogPending || defectsLoading ? 'Đang tải khiếm khuyết…' : catalogError ? '' : `${availableDefects.length} hồ sơ trong dự án`}
                  </span>
                </div>
                <select
                  value={catalogPending ? '' : selectedDefectId}
                  aria-label="Chọn khiếm khuyết"
                  disabled={catalogPending || defectsLoading || !!catalogError}
                  onChange={(e) => handleSelectDefect(e.target.value)}
                  className="w-full bg-white border border-slate-300 text-slate-800 text-xs p-2.5 rounded-lg focus:outline-none focus:border-[#A94109] cursor-pointer font-medium"
                >
                  <option value="">Chọn khiếm khuyết</option>
                  {availableDefects.length === 0 ? (
                    <option value="">{catalogPending || defectsLoading ? 'Đang tải khiếm khuyết…' : catalogError || 'Chưa có khiếm khuyết trong dự án'}</option>
                  ) : (
                    availableDefects.map((d) => {
                      const notOpen = d.status.toUpperCase()!=='OPEN'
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

                      return (
                        <option key={d.id} value={d.id} disabled={notOpen}>
                          {d.code} · {label} · {severityLabel(d.severity)}{note}
                        </option>
                      )
                    })
                  )}
                </select>

                {!catalogPending && selectedDefect && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-2xs">
                    <div className="min-w-0 space-y-1">
                      <p className="break-words font-semibold text-slate-700">{selectedDefect.code} · {fastTrackTypeName(selectedDefect.defect_type, defectNames)}</p>
                      <p className="text-slate-600">Mức độ: {severityLabel(selectedDefect.severity)} · Trạng thái: {drawerStatus(selectedDefect.status)}</p>
                      <div className="text-[11px] text-slate-600">{repairProfiles}</div>
                    </div>
                    <PanelButton onClick={() => setIsDefectDetailOpen(true)}>Xem chi tiết khiếm khuyết</PanelButton>
                  </div>
                )}

                {selectedDefectStatusReason && (
                  <div className="mt-2 p-2.5 bg-amber-50 rounded-lg border border-amber-300 text-amber-900 text-xs flex items-center gap-2 animate-in fade-in">
                    <Icon name="warning" size={16} className="text-amber-600 shrink-0" />
                    <span className="font-medium">{selectedDefectStatusReason}</span>
                  </div>
                )}
              </div>

              

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col">
                <label className="font-medium text-slate-700 mb-1">Kỹ sư / Tổ đo đạc thực hiện <span className="text-rose-500">*</span></label>
                <select
                  value={catalogPending ? '' : selectedCrewId}
                  aria-label="Chọn đội hiện trường"
                  disabled={catalogPending || crewLoading || !!crewError}
                  onChange={(e) => {
                    setSelectedCrewId(e.target.value)
                  }}
                  className="w-full bg-white border border-slate-200 text-slate-800 text-xs p-2 rounded-lg focus:outline-none focus:border-[#A94109] cursor-pointer"
                >
                  <option value="">{catalogPending || crewLoading ? 'Đang tải đội hiện trường…' : crewError || (crewMembers.length ? 'Chọn đội hiện trường' : 'Chưa có đội hiện trường đủ điều kiện')}</option>
                  {crewMembers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name === c.id ? 'Chưa có thông tin tên' : c.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="grid gap-1">Chỉ số cần đo<select aria-label="Chỉ số cần đo" value={newMeasurementType||''} onChange={e=>setNewMeasurementType(Number(e.target.value))} className="rg-field w-full"><option value="">Chọn loại đo</option>{FIELD_MEASUREMENT_TYPES.map(t=><option key={t.code} value={t.code}>{t.label}</option>)}</select></label>
              <label className="grid min-w-0 gap-1">Hạn xử lý <span className="sr-only">(bắt buộc)</span>
                <input aria-label="Hạn xử lý nhiệm vụ đo đạc (UTC+07:00)" type="datetime-local" value={newDueAt} required disabled={!!heldCreate || isSubmittingCreate} onChange={e=>setNewDueAt(e.target.value)} className="rg-field w-full min-w-0" />
                {!heldCreate && newDueAt && fieldDueError(newDueAt) && <span role="alert" className="text-rose-700">{fieldDueError(newDueAt)}</span>}
              </label>
              <div className="flex flex-col">
                <label className="font-medium text-slate-700 mb-1">Ghi chú chỉ dẫn</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs p-2 rounded-lg focus:outline-none focus:border-[#A94109]"
                />
              </div>

              </div>
              <TriageGeometryScope forField projectId={selectedProjectId==='ALL'?'':selectedProjectId} caseId={selectedDefectId} disabled={!!heldCreate||isSubmittingCreate} onChange={(enabled,pins)=>setCreateScope(old=>old.project===selectedProjectId&&old.enabled===enabled&&old.pins?.geometryVersion===(enabled?pins?.geometryVersion:undefined)&&old.pins?.routeVersionId===(enabled?pins?.routeVersionId:undefined)&&old.pins?.segmentSetId===(enabled?pins?.segmentSetId:undefined)?old:{project:selectedProjectId,enabled,pins:enabled?pins:undefined})} />
              </fieldset>
              {/* Thông báo lỗi trực tiếp bên trong Modal nếu Backend trả về lỗi */}
              {createModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2.5 text-xs animate-in fade-in duration-200">
                  <Icon name="error" size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-bold">{createModalError.kind==='input'?'Thông tin nhập chưa hợp lệ:':createModalError.kind==='server'?'Máy chủ từ chối yêu cầu:':'Đối chiếu dữ liệu trước khi gửi chưa đạt:'}</div>
                    <div className="mt-0.5 text-rose-800 leading-relaxed font-medium">{createModalError.message}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateModalError(null)}
                    className="text-rose-500 hover:text-rose-800 cursor-pointer p-0.5"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}

              </div>
              <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate||!!createJournalError||!heldCreate&&(catalogPending||defectsLoading||crewLoading||!selectedDefectId||!isSelectedDefectEligible||!newMeasurementType||!newDueAt||!selectedCrewId||!!fieldDueError(newDueAt)||createScope.enabled&&!createScope.pins)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#C44D0A] hover:bg-[#A83E08] text-white rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Icon name="check" size={15} />
                  <span>{heldCreate?.received?'Đọc lại phiếu đã tạo':heldCreate?'Đối chiếu đúng yêu cầu đang chờ':'Khởi tạo phiếu'}</span>
                </button>
              </div>
            </form>
            {isDefectDetailOpen && !catalogPending && selectedDefect && (
              <MeasurementDefectDialog option={selectedDefect} names={defectNames} repairProfiles={repairProfiles}
                onClose={() => setIsDefectDetailOpen(false)} />
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: GHI NHẬN SỐ ĐO THỰC ĐỊA */}
      {isSubmitValueModalOpen && selectedTaskToSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-md w-full p-5 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
                  <Icon name="straighten" size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">[Mô Phỏng Mobile] Đồng Bộ Số Đo Hiện Trường</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Giả lập App Mobile của Crew nộp số đo cho {fieldTaskKindLabel(selectedTaskToSubmit.task_mode)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSubmitValueModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmSubmitValue} className="space-y-3.5 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-slate-600">
                <div className="font-medium text-slate-800">{selectedTaskToSubmit.measurement_type}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Người đo: <strong>{selectedTaskToSubmit.technician_name}</strong>
                </div>
              </div>

              <div className="flex flex-col">
                <label className="font-medium text-slate-700 mb-1">
                  Giá trị đo thực tế (mm) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center bg-white border border-slate-300 px-3 py-2 rounded-lg focus-within:border-[#C9A227]">
                  <input
                    type="number"
                    step="0.1"
                    value={inputMeasuredValue}
                    onChange={(e) => setInputMeasuredValue(parseFloat(e.target.value) || 0)}
                    className="w-full bg-transparent font-mono text-sm font-bold text-slate-900 focus:outline-none"
                    required
                    autoFocus
                  />
                  <span className="text-xs font-bold text-slate-500 ml-2">mm</span>
                </div>
              </div>

              <div className="flex flex-col">
                <label className="font-medium text-slate-700 mb-1">Ghi chú hiện trường</label>
                <input
                  type="text"
                  value={submitNotes}
                  onChange={(e) => setSubmitNotes(e.target.value)}
                  placeholder="Ghi chú thêm về điều kiện đo đạc..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs p-2 rounded-lg focus:outline-none focus:border-[#A94109]"
                />
              </div>

<div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSubmitValueModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Icon name="check" size={15} />
                  <span>Xác nhận nộp số liệu</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: XEM CHI TIẾT NHIỆM VỤ & ẢNH THƯỚC ĐO */}
      {selectedDetailTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="field-task-detail-title" className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-brand-border bg-white shadow-2xl">
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brand-border bg-[#FFFBF7] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-50 text-[#C9A227] border border-amber-200">
                  <Icon name="straighten" size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 id="field-task-detail-title" className="text-sm font-bold text-slate-900">Chi Tiết Phiếu Đo Đạc Hiện Trường</h3>
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {fieldTaskCodeLabel(selectedDetailTask.taskCode)} · {fieldTaskKindLabel(selectedDetailTask.task_mode)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">Đối chiếu ảnh chụp thực địa và số đo do Repair Crew nộp về</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailTask(null)}
                aria-label="Đóng chi tiết phiếu đo đạc"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
            {selectedDetailTask.project_id ? (
              <FieldTaskReadDetails
                key={`${selectedDetailTask.project_id}:${selectedDetailTask.id}`}
                projectId={selectedDetailTask.project_id}
                taskId={selectedDetailTask.id}
                defectCode="Thông tin mã khiếm khuyết chưa được cung cấp"
                onReviewed={task => {
                  setSelectedDetailTask(old => old?.id === task.id ? {
                    ...old, version: task.version,
                    status: mapBackendTaskStatus(task.status),
                    code: task.taskCode ?? '',
                    taskCode: task.taskCode,
                  } : old)
                  void onRefreshTasks()
                }}
              >
                {(selectedDetailTask.evidence_photo_url || selectedDetailTask.defect_photo_url || selectedDetailTask.reused_evidence) && (
                  <details className="rounded-lg border border-slate-200 p-2 space-y-2">
                    <summary className="cursor-pointer font-semibold">Ảnh đối chứng bổ sung</summary>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedDetailTask.evidence_photo_url && (
                        <button type="button" onClick={() => { setLightboxTask(selectedDetailTask); setLightboxInitialMode('PRIMARY') }}>
                          <img className="w-full h-28 rounded object-contain bg-slate-900" src={selectedDetailTask.evidence_photo_url} alt="Ảnh thước đo" />
                          <span>Ảnh thước đo</span>
                        </button>
                      )}
                      {selectedDetailTask.defect_photo_url && (
                        <button type="button" onClick={() => { setLightboxTask(selectedDetailTask); setLightboxInitialMode('SECONDARY') }}>
                          <img className="w-full h-28 rounded object-contain bg-slate-900" src={selectedDetailTask.defect_photo_url} alt="Ảnh khảo sát Drone" />
                          <span>Ảnh khảo sát Drone</span>
                        </button>
                      )}
                    </div>
                    {selectedDetailTask.evidence_photo_url && selectedDetailTask.defect_photo_url && (
                      <button type="button" className="underline" onClick={() => { setLightboxTask(selectedDetailTask); setLightboxInitialMode('SPLIT') }}>Đối chiếu ảnh Drone và ảnh thước đo</button>
                    )}
                    {selectedDetailTask.reused_evidence && (
                      <div className="p-2 rounded-lg bg-amber-50 text-amber-900">
                        <button type="button" className="underline" onClick={() => handleOpenReuseModal(selectedDetailTask)}>Xem ảnh phản ánh đã tái sử dụng</button>
                        {selectedDetailTask.reused_evidence.reason && <p>{selectedDetailTask.reused_evidence.reason}</p>}
                      </div>
                    )}
                  </details>
                )}
              </FieldTaskReadDetails>
            ) : <p role="alert" className="text-xs text-rose-700">Nhiệm vụ thiếu dự án. Chưa đọc được hồ sơ.</p>}
            </div>

            {/* Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-brand-border px-4 py-3 sm:px-5">
              <span className="text-[11px] text-slate-400">
                Thẩm quyền: Chỉ huy trưởng (PM) kiểm tra ảnh & xác minh
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Nút Tái sử dụng ảnh phản ánh (API-084) */}
                {selectedDetailTask.reused_evidence ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenReuseModal(selectedDetailTask)
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    title="Xem & cập nhật thông tin bằng chứng ảnh phản ánh đã phê duyệt tái sử dụng (API-084)"
                  >
                    <Icon name="history_edu" size={14} className="text-amber-700" />
                    <span>Xem ảnh phản ánh (API-084)</span>
                  </button>
                ) : !isSupervisor &&
                  !selectedDetailTask.reused_evidence &&
                  (selectedDetailTask.source_origin === 'CITIZEN_REPORT' ||
                    Boolean(selectedDetailTask.linked_case_code)) &&
                  (selectedDetailTask.status === 'NewAssigned' || selectedDetailTask.status === 'Accepted' || selectedDetailTask.status === 'InProgress' || selectedDetailTask.status === 'SupplementRequired') ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenReuseModal(selectedDetailTask)
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    title="Phê duyệt tái sử dụng ảnh từ nguồn phản ánh người dân/tuần kiểm làm bằng chứng đối chứng trước thi công (API-084)"
                  >
                    <Icon name="history_edu" size={14} className="text-amber-700" />
                    <span>Tái sử dụng ảnh phản ánh (API-084)</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setSelectedDetailTask(null)}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>

              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: TÁI SỬ DỤNG ẢNH PHẢN ÁNH (API-084 Evidence Reuse) */}
      {isReuseModalOpen && taskForReuse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 border border-slate-200 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
                  <Icon name="history_edu" size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Tái Sử Dụng Ảnh Phản Ánh Hiện Trường
                    </h3>
                    <span className="font-mono text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                      API-084
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Phê duyệt dùng ảnh phản ánh chất lượng cao làm bằng chứng "Trước thi công" cho nhiệm vụ {fieldTaskKindLabel(taskForReuse.task_mode)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReuseModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {reuseLoading&&<p role="status">Đang đọc bằng chứng nguồn…</p>}
            {(reuseError||reuseJournalError)&&<p role="alert" data-testid="reuse-error" className="text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-xs break-words">{reuseError||reuseJournalError}</p>}
            {reuseHeld&&<p role="status" className="text-xs break-all">Giữ yêu cầu {reuseHeld.key} cho file {reuseHeld.body.fileId}; không thay body/key/version.</p>}
            {reuseResult&&taskForReuse.project_id&&<ReuseSavedResult projectId={taskForReuse.project_id} taskId={taskForReuse.id} receipt={reuseResult.receipt} file={reuseResult.file} />}
            {!reuseResult&&(<>
            <select aria-label="Bằng chứng Report tái sử dụng" disabled={isSubmittingReuse||!!reuseHeld||!!reuseResult} value={reuseChoice} onChange={e=>{setReuseChoice(e.target.value);setReuseError('')}} className="w-full border border-slate-200 rounded-lg p-2 text-xs"><option value="">{reuseLoading?'Đang tải bằng chứng':reuseError?'Chưa tải được bằng chứng':'Chọn bằng chứng Report'}</option>{reuseSources.map(r=><option key={r.evidence.evidenceId} value={r.evidence.evidenceId}>{r.report.reportId} • {r.evidence.evidenceId}{r.evidence.supplementId?' • Bổ sung':' • Gốc'}</option>)}</select>
            {!reuseLoading&&!reuseError&&!reuseSources.length&&<p className="text-xs">Không có bằng chứng của Report trong dữ liệu nguồn.</p>}
            {/* Modal Body */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Cột trái: Ảnh phản ánh & Metadata GPS/EXIF */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wide">
                    Ảnh phản ánh hiện trường
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    Metadata từ Report
                  </span>
                </div>

                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 w-full h-56 sm:h-64 group shadow-inner">
                  {reusePhoto?<img src={reusePhoto.url} alt="Ảnh bằng chứng Report được phép đọc" className="w-full h-full object-cover block" />:<p className="text-slate-200 p-4">{reuseSource?'Đang đọc ảnh gốc…':'Chọn bằng chứng để xem ảnh gốc.'}</p>}
                  <div className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] px-2 py-1 rounded flex items-center gap-1 font-semibold">
                    <Icon name="location_on" size={12} className="text-amber-400" />
                    <span>{taskForReuse.chainage_km!=null?`Km ${taskForReuse.chainage_km}`:'Chưa có lý trình'}</span>
                  </div>
                </div>

                {/* Box Metadata Kỹ thuật */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Tọa độ GPS:</span>
                    <span className="font-mono font-medium text-slate-800">
                      {reuseSource?.evidence.location?`${reuseSource.evidence.location.latitude ?? '—'}, ${reuseSource.evidence.location.longitude ?? '—'}`:'Chưa có tọa độ nguồn'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Độ lệch vị trí:</span>
                    <span className="text-emerald-700 font-semibold">{reuseSource?.evidence.location?.accuracyMeters!=null?`${reuseSource.evidence.location.accuracyMeters} mét`:'Chưa có độ chính xác vị trí'}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Thiết bị ghi nhận:</span>
                    <span className="text-slate-800">
                      Chưa có dữ liệu thiết bị
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Thời gian chụp:</span>
                    <span className="text-slate-800">
                      {reuseSource?.evidence.capturedAt||'Chưa có thời gian chụp'}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-slate-200">
                    <span className="text-slate-500 block text-[10px]">Mã băm an toàn SHA-256:</span>
                    <span className="font-mono text-[9px] text-slate-600 block truncate">
                      {reusePhoto?.checksum||'Chưa đọc nội dung ảnh'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cột phải: Form thẩm duyệt tái sử dụng của PM */}
              <div className="space-y-3">
                {/* Thông tin hồ sơ nhiệm vụ */}
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-800 font-medium">Nhiệm vụ:</span>
                    <span className="font-mono font-bold text-slate-900">{fieldTaskKindLabel(taskForReuse.task_mode)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-800 font-medium">Khiếm khuyết:</span>
                    <span className="font-mono font-semibold text-slate-800">Khiếm khuyết liên quan</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-800 font-medium">Vị trí:</span>
                    <span className="text-slate-700 font-medium">
                      {taskForReuse.chainage_km!=null?`Km ${taskForReuse.chainage_km}`:'Chưa có lý trình'} • {taskForReuse.lane || 'Chưa có làn'}
                    </span>
                  </div>
                </div>

                {/* Hồ sơ nguồn gốc tin báo (Source Provenance) */}
                <div className="p-3 bg-white rounded-xl border border-amber-300 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                    <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                      <Icon name="assignment" size={14} className="text-amber-700" />
                      <span>Hồ sơ phản ánh tiếp nhận gốc:</span>
                    </span>
                    <span className="font-mono font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded text-[10px] border border-amber-200">
                      {reuseSource?.caseId||'Chưa chọn nguồn'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-[11px] text-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Người dân phản ánh:</span>
                      <span className="font-semibold text-slate-900">
                        {reuseSource?.report.reporterDisplayName||'Chưa có thông tin nguồn'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Kênh tiếp nhận:</span>
                      <span className="text-slate-800 font-medium flex items-center gap-1">
                        <Icon name="smartphone" size={13} className="text-emerald-600" />
                        <span>Report được phép đọc</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Thời gian tiếp nhận:</span>
                      <span className="font-mono text-slate-800">{reuseSource?.report.receivedAt||'Chưa có thời gian tiếp nhận'}</span>
                    </div>
                    <div className="pt-1">
                      <span className="text-slate-500 block text-[10px]">Nội dung phản ánh:</span>
                      <p className="italic text-slate-800 bg-slate-50 p-2.5 rounded border border-slate-200 text-[11px] mt-0.5">
                        "{reuseSource?.report.description||'Chưa có nội dung nguồn'}"
                      </p>
                    </div>
                  </div>
                </div>

                {/* Lý do phê duyệt (reason) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-slate-700">
                      Lý do phê duyệt của Chỉ huy trưởng <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] text-slate-400">Tối đa 2000 ký tự</span>
                  </div>

                  <textarea
                    rows={4}
                    value={reuseHeld?.body.reason||reuseReason}
                    maxLength={2000}
                    disabled={!!reuseHeld||isSubmittingReuse||!!reuseResult}
                    onChange={(e) => setReuseReason(e.target.value)}
                    placeholder="Nhập căn cứ thẩm định của Chỉ huy trưởng..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs p-2.5 rounded-lg focus:outline-none focus:border-[#A94109] focus:bg-white transition-colors"
                    required
                  />
                </div>
              </div>
            </div>

</>)}
            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <span className="text-[11px] text-slate-400 font-medium">
                Người thực hiện: Chỉ huy trưởng dự án
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsReuseModalOpen(false)}
                  disabled={isSubmittingReuse}
                  className={reuseResult?"px-4 py-1.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#b08d20] text-white rounded-lg cursor-pointer":"px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"}
                >
                  {reuseResult?'Đóng':'Hủy bỏ'}
                </button>
                {reuseResult ? null : !isSupervisor ? (
                  <button
                    type="button"
                    onClick={handleConfirmReuseEvidence}
                    disabled={isSubmittingReuse||!!reuseResult||!!reuseJournalError||!reuseHeld&&(!reuseReason.trim()||!reusePhoto||!reuseSource)}
                    className="px-4 py-1.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#b08d20] disabled:bg-slate-300 text-white rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    {isSubmittingReuse ? (
                      <>
                        <Icon name="sync" size={14} className="animate-spin" />
                        <span>Đang lưu phê duyệt...</span>
                      </>
                    ) : (
                      <>
                        <Icon name="check" size={14} />
                        <span>{reuseHeld?.received?'Đọc lại bằng chứng đã phê duyệt':reuseHeld?'Đối chiếu đúng yêu cầu đang chờ':'Xác nhận tái sử dụng ảnh'}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 italic px-2 py-1">
                    (Giám sát xem bằng chứng đối soát • Quyền duyệt: Chỉ huy trưởng)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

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
    </div>
  )
}
