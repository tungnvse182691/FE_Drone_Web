import { useQuery } from '@tanstack/react-query'
import { projectWarrantyService } from '../../api/services/projectWarrantyService'
import { readWarrantyScheduleSupport, surveyScheduleIssue, surveyScheduleUnavailable, surveyTimeAtVietnam, surveyTimeInput, warrantyScheduleContains } from '../../api/services/surveyWarrantySchedule'
import { surveyCreateCommands, type SurveyCreateInput } from '../../api/services/surveyCreateCommands'
import { utm48NToWgs84 } from '../../api/services/alignmentService'
import React, { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { surveyPlanningService, scopeForStations, surveyStatusLabel, type SurveyProject, type SurveyScope } from '../../api/services/surveyPlanningService'
import { useAuthStore } from '../../store/authStore'
import { CreateSurveyHeader } from './create-survey/CreateSurveyHeader'
import { CreateSurveyForm } from './create-survey/CreateSurveyForm'
import { FlightCorridorMap } from './create-survey/FlightCorridorMap'
import { ProjectRouteConfig, AvailablePilot } from './create-survey/types'
import { Icon } from '../../components/ui/Icon'
import { useToastStore } from '../../store/toastStore'

const bandLabels: Record<SurveyScope['targetBand'], string> = {
  SURFACE: 'Mặt đường', LEFT_EDGE: 'Mép trái', RIGHT_EDGE: 'Mép phải',
}
const activePlanMessage = 'Đã có kế hoạch khảo sát đang hoạt động cùng tuyến và loại.'
const scheduleUnavailableMessage = 'Máy chủ chưa xác nhận hỗ trợ lập lịch theo thời hạn bảo hành.'
const createErrorLabels = new Map([
  ['survey_source_scope_invalid', 'Phạm vi khảo sát không còn hợp lệ. Hãy kiểm tra lại tuyến, bộ phân đoạn và dải khảo sát.'],
  ['survey_plan_state_conflict', 'Trạng thái hiện tại của kế hoạch chưa cho phép tạo nhiệm vụ.'],
  ['survey_task_plan_mismatch', 'Loại hoặc phạm vi nhiệm vụ không khớp với kế hoạch.'],
  ['identity_user_not_found', 'Không tìm thấy phi công được chọn. Hãy đọc lại danh sách phi công.'],
  ['auth_unauthorized', 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.'],
  ['access_forbidden', 'Bạn không có quyền thực hiện thao tác này.'],
])

function reportSurveyCreateError(step: string, error: unknown) {
  const value = error as { surveyPhase?: string; response?: { status?: number; data?: { code?: string; correlationId?: string } } } | null
  console.warn('[Tạo kế hoạch khảo sát]', {
    step, phase: value?.surveyPhase, status: value?.response?.status,
    code: value?.response?.data?.code, correlationId: value?.response?.data?.correlationId,
  })
}

export const CreateSurvey: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const queryProject = searchParams.get('project') || searchParams.get('projectId')
  const queryStartKm = searchParams.get('startKm')
  const queryEndKm = searchParams.get('endKm')

  // State nạp trực tiếp 100% từ CSDL Backend Candidate3 Docker
  const [projectCatalogue, setProjectCatalogue] = useState<SurveyProject[]>([])
  const [routes, setRoutes] = useState<ProjectRouteConfig[]>([])
  const [pilots, setPilots] = useState<AvailablePilot[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)

  // State dự án và lý trình
  const [projectId, setProjectId] = useState<string>('')
  const [startKm, setStartKm] = useState<string>('')
  const [endKm, setEndKm] = useState<string>('')
  const [warrantyChoice, setWarrantyChoice] = useState<{route: string; id: string}>({route:'', id:''})
  const [frequency, setFrequency] = useState<'NONE'|'WEEKLY'|'MONTHLY'>('NONE')
  const [scheduleField, setScheduleField] = useState('')
  const [date, setDate] = useState<string>('')
  const [dueAt,setDueAt]=useState('')
  const [commandBusy,setCommandBusy]=useState(false),[commandReload,setCommandReload]=useState(0)
  const [skippedRoutes,setSkippedRoutes]=useState<string[]>([])
  const [conflict,setConflict]=useState<{plans:{id:string;status:string;plannedAt?:string}[];correlationId?:string}|null>(null)
  const [verified,setVerified]=useState<{scope:string;result:Awaited<ReturnType<typeof surveyCreateCommands.run>>}|null>(null)
  const [showResult,setShowResult]=useState(false)
  const notified=useRef(new Set<string>())
  let pendingCommand:ReturnType<typeof surveyCreateCommands.pending>=null,pendingError=''
  try{if(queryProject)pendingCommand=surveyCreateCommands.pending(queryProject)}catch{pendingError='Không đọc được yêu cầu khảo sát đang chờ đối chiếu.'}
  const [surveyType, setSurveyType] = useState<'PERIODIC' | 'AD_HOC' | 'BASELINE' | ''>('')

  // Phi công chỉ định
  const [pilotId, setPilotId] = useState<string>('')

  // Độ cao bay thiết kế
  const [altitudeMode, setAltitudeMode] = useState<'preset' | 'custom'>('preset')
  const [presetAltitude, setPresetAltitude] = useState<string>('')
  const [customAltitude, setCustomAltitude] = useState<string>('')

  // Độ phủ chồng ảnh
  const [overlapMode, setOverlapMode] = useState<'preset' | 'custom'>('preset')
  const [overlap, setOverlap] = useState<string>('')
  const [customOverlapForward, setCustomOverlapForward] = useState<string>('')
  const [customOverlapSide, setCustomOverlapSide] = useState<string>('')
  const [showOverlapHelp, setShowOverlapHelp] = useState<boolean>(false)

  // Ghi chú kỹ thuật
  const [notes, setNotes] = useState('')
  const {authEpoch} = useAuthStore()
  const [readError, setReadError] = useState(''), [operatorError, setOperatorError] = useState(''), [reload, setReload] = useState(0)
  const [targetBand, setTargetBand] = useState('')
  const [operatorReload,setOperatorReload]=useState(0),[operatorLoading,setOperatorLoading]=useState(false)
  useEffect(() => {
    let active = true
    setIsLoading(true); setReadError(''); setRoutes([]); setProjectCatalogue([]); setProjectId(''); setStartKm(queryStartKm || ''); setEndKm(queryEndKm || '')
    setTargetBand('');setPilotId('');setPilots([]);setDate('');setDueAt('');setSurveyType('');setCommandBusy(false);setSubmitError(null);setConflict(null);setVerified(null);setShowResult(false)
    ;(async()=>{
      const projects = await surveyPlanningService.projects()
      if (!active) return
      setProjectCatalogue(projects)
      const candidates = queryProject ? projects.filter(p=>p.projectId===queryProject||p.projectCode===queryProject) : []
      const result: ProjectRouteConfig[] = []
      const skipped:string[]=[]
      for (const project of candidates) result.push(...await surveyPlanningService.routes(project,m=>skipped.push(m)))
      if(active)setSkippedRoutes(skipped)
      if (!active) return
      setRoutes(result)
      const matching = result.filter(r => r.parentProjectId === queryProject || r.parentProjectCode === queryProject)
      // Do not silently substitute another project if the URL has an unmatched project.
      const saved = candidates.length === 1 ? surveyCreateCommands.pending(candidates[0].projectId) : null
      const savedRoute = saved ? matching.find(r=>r.routeVersionId===saved.input.scope[0].routeVersionId && r.serverSet?.id===saved.input.scope[0].segmentSetId) : null
      const selected = saved ? savedRoute : queryProject ? matching.length === 1 ? matching[0] : null : result.length === 1 ? result[0] : null
      if (selected) setProjectId(selected.id)
      if (queryProject && !matching.length) setReadError('Dự án đã chọn chưa có tuyến được xác nhận trong phạm vi được phép đọc.')
    })().catch(e=>{if(active){reportSurveyCreateError('Đọc phạm vi',e);setReadError('Không đọc được phạm vi khảo sát.')}}).finally(()=>{if(active)setIsLoading(false)})
    return()=>{active=false}
  },[authEpoch,queryProject,queryStartKm,queryEndKm,reload])
  const currentProject = useMemo(()=>routes.find(r=>r.id===projectId && (!queryProject || r.parentProjectId===queryProject || r.parentProjectCode===queryProject)),[routes,projectId,queryProject])
  useEffect(()=>{
    let active=true
    setPilots([]);setPilotId('');setOperatorError('');setOperatorLoading(false)
    if (!currentProject || queryProject && currentProject.parentProjectId !== queryProject && currentProject.parentProjectCode !== queryProject) return
    setOperatorLoading(true)
    surveyPlanningService.operators(currentProject.parentProjectId).then(rows=>{if(active){setPilots(rows);if(!rows.length)setOperatorError('Dự án chưa có phi công được phân công hợp lệ.')}}).catch(e=>{if(active){reportSurveyCreateError('Đọc danh sách phi công',e);setOperatorError('Không đọc được danh sách phi công.')}}).finally(()=>{if(active)setOperatorLoading(false)})
    return()=>{active=false}
  },[currentProject?.parentProjectId,authEpoch,queryProject,reload,operatorReload])
  const handleProjectChange=(id:string)=>{setProjectId(id);setStartKm('');setEndKm('');setTargetBand('');setPilotId('')}
  let scopeError='', scopeSummary=''
  try {
    if (currentProject) {
      const scope = scopeForStations(currentProject, startKm, endKm, targetBand)
      scopeSummary = 'Phạm vi đã chọn: ' + bandLabels[scope.targetBand] + ' · ' + scope.segmentIds.length + ' phân đoạn'
    }
  } catch {
    scopeError = 'Chọn dải khảo sát và mốc lý trình đầu, cuối theo các phân đoạn đã công bố.'
  }
  const gsdCmPx = 'Chưa được contract hỗ trợ'

  const sKm = startKm.trim() ? Number(startKm) : Number.NaN
  const eKm = endKm.trim() ? Number(endKm) : Number.NaN
  const flightDistanceKm = Number.isFinite(sKm) && Number.isFinite(eKm) && eKm > sKm ? eKm - sKm : 0

  const fullRouteCoords = currentProject?.defaultCoords || []
  const surveySegmentCoords = useMemo(() => {
    if (!currentProject?.serverSet) return []
    try {
      const scope = scopeForStations(currentProject,startKm,endKm,targetBand)
      const selected = currentProject.serverSet.segments.filter(s=>scope.segmentIds.includes(s.id!))
      const coordinates = selected.map(s => s.wgs84Geometry?.coordinates || (currentProject.engineeringSrid === 32648 ? s.metricGeometry.coordinates.map(([x,y]) => utm48NToWgs84(x,y)) : []))
      if (coordinates.some(c => c.length < 2 || c.some(p => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90))) return []
      return coordinates.flat()
    }catch{return []}
  },[currentProject,startKm,endKm,targetBand])

  const [submitError, setSubmitError] = useState<string | null>(null)
  const toast = useToastStore()

  const scheduleProject = currentProject?.parentProjectId ?? ''
  const warrantyQuery = useQuery({
    queryKey: ['survey-warranty', authEpoch, scheduleProject],
    queryFn: ({signal}) => projectWarrantyService.read(scheduleProject, signal),
    enabled: !!scheduleProject && surveyType === 'PERIODIC', retry:false,
  })
  const capability = useQuery({
    queryKey: ['survey-warranty-support', authEpoch],
    queryFn: ({signal}) => readWarrantyScheduleSupport(signal),
    enabled: !!scheduleProject && surveyType === 'PERIODIC', retry:false,
  })
  const eligibleWarranties = (warrantyQuery.data?.warranties ?? []).filter(w =>
    ['ACTIVE', 'PLANNED'].includes((w.status ?? '').toUpperCase()) &&
    (w.scope === 'PROJECT' || w.scope === 'ROAD_SECTION' && w.roadSectionId === currentProject?.roadSectionId))
  const selectedWarranty = surveyType === 'PERIODIC' ? eligibleWarranties.find(w => warrantyChoice.route === currentProject?.id && w.warrantyId === warrantyChoice.id) : undefined
  const recurring = surveyType === 'PERIODIC' && frequency !== 'NONE'
  const needsNewContract = recurring || !!selectedWarranty
  const windowStart = selectedWarranty?.warrantyStartDate, windowEnd = selectedWarranty?.warrantyEndDate
  const scheduleBlock = needsNewContract && !capability.data
    ? (capability.isFetching ? 'Đang kiểm tra hỗ trợ lập lịch bảo hành…'
      : scheduleUnavailableMessage)
    : recurring && !selectedWarranty ? 'Chọn hồ sơ bảo hành cho chu kỳ đã chọn.'
      : windowStart && windowEnd && date && !warrantyScheduleContains(windowStart, windowEnd, surveyTimeAtVietnam(date), 3600000)
        ? 'Toàn bộ lượt bay một giờ phải nằm trong thời hạn bảo hành đã chọn.'
        : windowStart && windowEnd && dueAt && !warrantyScheduleContains(windowStart, windowEnd, surveyTimeAtVietnam(dueAt), 0)
          ? 'Hạn hoàn thành phải nằm trong thời hạn bảo hành đã chọn.' : ''
  const hasBaseline = false, hasActivePeriodic = false, hasActiveAdHoc = false
  const conflictReason = operatorError || (!surveyType?'Chọn loại khảo sát.':'') || (!date?'Nhập lịch bay.':'') || (!pilotId?'Chọn Operator hiệu lực.':'') || scheduleBlock || pendingError
  const submitSelection=useRef('');submitSelection.current=`${authEpoch}:${queryProject}:${projectId}`
  const resultScope=`${authEpoch}:${queryProject}`
  const verifiedResult=verified?.scope===resultScope && verified.result.plan.projectId===currentProject?.parentProjectId ? verified.result : null
  useEffect(()=>{
    let active=true
    if(!currentProject||!pendingCommand||pendingCommand.phase!=='DONE'||verifiedResult)return
    surveyCreateCommands.run(pendingCommand.projectId).then(result=>{if(active)setVerified({scope:resultScope,result})}).catch(e=>{if(active){reportSurveyCreateError('Đọc lại kết quả',e);setSubmitError('Không đọc lại được kế hoạch và nhiệm vụ.')}})
    return()=>{active=false}
  },[resultScope,currentProject?.id,pendingCommand?.phase,commandReload,!!verifiedResult])
  const handleSubmit = async (e:React.FormEvent)=>{
    e.preventDefault();if(commandBusy||!currentProject)return
    const selected=submitSelection.current;setCommandBusy(true);setSubmitError(null);setConflict(null);setScheduleField('')
    let sentScope:SurveyScope[]|undefined
    try{
      const old=surveyCreateCommands.pending(currentProject.parentProjectId)
      if (old?.taskRejected) {
        if (dueAt && old.input.warrantyId && (!windowStart || !windowEnd ||
          !warrantyScheduleContains(windowStart, windowEnd, surveyTimeAtVietnam(dueAt), 0))) {
          setScheduleField('dueAt')
          throw new Error('Kiểm tra hạn hoàn thành theo hồ sơ bảo hành đã chọn.')
        }
        surveyCreateCommands.reviseRejectedAssignment(currentProject.parentProjectId, pilotId, dueAt ? surveyTimeAtVietnam(dueAt) : undefined)
      }
      const alreadyVerified=old?.phase==='DONE'
      if(!old&&(conflictReason||scopeError))throw new Error(conflictReason||scopeError)
      const input:SurveyCreateInput|undefined=old?undefined:{scope:[scopeForStations(currentProject,startKm,endKm,targetBand)],plannedAt:new Date(surveyTimeAtVietnam(date)).toISOString(),surveyType:surveyType as SurveyCreateInput['surveyType'],operatorId:pilotId,...(dueAt?{dueAt:new Date(surveyTimeAtVietnam(dueAt)).toISOString()}:{}),...(selectedWarranty?{warrantyId:selectedWarranty.warrantyId}:{}),...(recurring?{recurrence:{frequency:frequency as 'WEEKLY'|'MONTHLY',untilWarrantyEnd:true}}:{})}
      sentScope=input?.scope??old?.input.scope
      const result=await surveyCreateCommands.run(currentProject.parentProjectId,input)
      if(selected!==submitSelection.current)return
      setVerified({scope:resultScope,result})
      const notificationKey=`${authEpoch}:${result.plan.id}:${result.task.id}`
      if(!alreadyVerified&&!notified.current.has(notificationKey)){notified.current.add(notificationKey);toast.show('success', 'Đã tạo kế hoạch và giao nhiệm vụ khảo sát.', 'amber')}
    } catch (error: any) {
      if (selected !== submitSelection.current) return
      reportSurveyCreateError('Gửi yêu cầu', error)
      const status = error?.response?.status
      const data = error?.response?.data
      const code = data?.code
      const correlationId = data?.correlationId as string | undefined
      const scheduleIssue = surveyScheduleIssue(error)
      const phase = error?.surveyPhase || pendingCommand?.phase
      const fallback = phase === 'PLAN' ? 'Chưa xác nhận được kết quả tạo kế hoạch khảo sát.'
        : phase === 'TASK' ? 'Chưa hoàn tất bước giao nhiệm vụ khảo sát.'
          : phase === 'READBACK' || phase === 'DONE' ? 'Không đối chiếu được kế hoạch và nhiệm vụ đã gửi.'
            : 'Không hoàn tất được bước kiểm tra yêu cầu khảo sát.'

      const scheduleField = scheduleIssue?.field ?? ''
      const activePlanConflict = status === 409 && error?.surveyPhase === 'PLAN' && code === 'survey_active_plan_conflict'
      setScheduleField(activePlanConflict || surveyType !== 'PERIODIC' && ['warrantyId', 'recurrence'].includes(scheduleField) ? '' : scheduleField)
      let message = scheduleIssue?.hint || createErrorLabels.get(code) ||
        (error?.message === surveyScheduleUnavailable ? scheduleUnavailableMessage :
          !sentScope && (conflictReason || scopeError) ? conflictReason || scopeError : fallback)

      if (activePlanConflict) message = activePlanMessage
      if (activePlanConflict && data?.existingPlanId) {
        setConflict({ plans: [{ id: String(data.existingPlanId), status: String(data.existingPlanStatus || '') }], correlationId })
      } else if (status === 409 && error?.surveyPhase === 'PLAN' && sentScope && !scheduleIssue && !createErrorLabels.has(code)) {
        let plans: Awaited<ReturnType<typeof surveyCreateCommands.activePlansForScope>> = []
        try {
          plans = await surveyCreateCommands.activePlansForScope(currentProject.parentProjectId, sentScope)
          if (!activePlanConflict && plans.length) message = 'Có kế hoạch đang hoạt động trong phạm vi đã chọn. Hãy mở để đối chiếu.'
        } catch (readError) {
          reportSurveyCreateError('Đối chiếu kế hoạch hiện có', readError)
          if (!activePlanConflict) message = 'Không đối chiếu được kế hoạch đang hoạt động trong phạm vi đã chọn.'
        }
        if (selected !== submitSelection.current) return
        setConflict({ plans, correlationId })
      }
      setSubmitError(message)
      toast.show('error', message, 'amber')
    }
    finally{if(selected===submitSelection.current){setCommandBusy(false);setCommandReload(n=>n+1)}}
  }
  const handleCancel=async()=>{
    if(!currentProject||commandBusy){navigate('/pm/surveys');return}
    setCommandBusy(true)
    try{
      const result=await surveyCreateCommands.discard(currentProject.parentProjectId)
      if(result.released){navigate('/pm/surveys');return}
      setConflict(null)
      setSubmitError(result.reason === 'plan-exists' ? 'Tìm thấy kế hoạch khớp yêu cầu. Hãy đối chiếu yêu cầu đang chờ.'
        : result.reason === 'partial' ? 'Đã ghi nhận kế hoạch. Hãy tiếp tục bước giao nhiệm vụ.'
          : result.reason === 'running' ? 'Đang xử lý yêu cầu. Hãy chờ kết quả rồi hủy bỏ.'
            : 'Kết quả yêu cầu chưa rõ. Yêu cầu được giữ để đối chiếu.')
    } catch (error) {
      reportSurveyCreateError('Đối chiếu trước khi hủy', error)
      setSubmitError('Không đối chiếu được yêu cầu đang chờ để hủy bỏ.')
    }
    finally{setCommandBusy(false);setCommandReload(n=>n+1)}
  }
  useEffect(()=>{if(!currentProject)return;try{const c=surveyCreateCommands.pending(currentProject.parentProjectId);if(c){setDueAt(c.input.dueAt?surveyTimeInput(c.input.dueAt):'');setDate(surveyTimeInput(c.input.plannedAt));setSurveyType(c.input.surveyType);setFrequency(c.input.recurrence?.frequency ?? 'NONE');setWarrantyChoice({route:currentProject.id,id:c.input.warrantyId ?? ''});setPilotId(c.input.operatorId);setTargetBand(c.input.scope[0].targetBand);const ss=currentProject.serverSet?.segments.filter(s=>c.input.scope[0].segmentIds.includes(s.id!));if(ss?.length){setStartKm(String(ss[0].startStationMeters/1000));setEndKm(String(ss.at(-1)!.endStationMeters/1000))}}}catch(e){reportSurveyCreateError('Khôi phục yêu cầu đang chờ',e);setSubmitError('Không đọc được yêu cầu khảo sát đang chờ đối chiếu.')}},[currentProject?.id,authEpoch,commandReload])
  if (isLoading && !currentProject) {
    return (
      <div className="w-full max-w-6xl mx-auto p-12 flex flex-col items-center justify-center space-y-3 bg-white border border-[#E2E5E9] rounded-xl shadow-2xs min-h-[360px]">
        <Icon name="sync" size={32} className="text-[#C9A227] animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải danh mục dự án từ CSDL máy chủ...</p>
      </div>
    )
  }

  const projectSelect=<label className="text-xs text-slate-600 block">Dự án server<select aria-label="Dự án khảo sát server" value={projectCatalogue.find(p=>p.projectId===queryProject||p.projectCode===queryProject)?.projectId||''} onChange={e=>navigate(`/pm/surveys/create${e.target.value?`?projectId=${encodeURIComponent(e.target.value)}`:''}`)} className="rg-field ml-2 max-w-full"><option value="">Chọn dự án được phép đọc</option>{projectCatalogue.map(p=><option key={p.projectId} value={p.projectId}>{p.projectCode} · {p.name}</option>)}</select></label>
  if (readError) return <div>{projectSelect}<div role="alert" className="bg-white border rounded-xl p-6 text-sm">{readError}<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-3 underline">Thử lại</button></div></div>

  if (!currentProject) {
    return (
      <div className="w-full max-w-6xl mx-auto p-12 flex flex-col items-center justify-center space-y-3 bg-white border border-[#E2E5E9] rounded-xl shadow-2xs min-h-[360px] text-center">
        <Icon name="wrong_location" size={48} className="text-amber-500" />
        <p className="text-base font-bold text-[#1A1D20]">Chọn tuyến đã xác nhận từ máy chủ</p>
        <p className="text-xs text-slate-500 max-w-md">
          Theo quy chuẩn kỹ thuật bay trắc địa mặt đường UAV, dự án cần được Chỉ huy trưởng (PM) lập tim tuyến và được Giám sát (Supervisor) phê duyệt trước khi ban hành lệnh bay.
        </p>
        {projectSelect}
        <select aria-label="Chọn tuyến server" value={projectId} onChange={e=>handleProjectChange(e.target.value)} className="rg-field max-w-full"><option value="">{routes.length ? 'Chọn tuyến' : queryProject ? 'Chưa có route đã xác nhận trong dự án' : 'Chọn dự án trước'}</option>{routes.map(r=><option key={r.id} value={r.id}>{r.parentProjectCode} · {r.code} · {r.name}</option>)}</select>
        <div className="flex items-center gap-3 mt-4">
          <button
            onClick={() => navigate('/pm/projects')}
            className="px-4 py-2 bg-[#C9A227] text-white text-xs font-semibold rounded-lg hover:bg-[#b08d20] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="route" size={15} />
            <span>Đến thiết lập tim tuyến dự án</span>
          </button>
          <button
            onClick={() => navigate('/pm/surveys')}
            className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Quay lại danh sách khảo sát
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full max-w-6xl mx-auto overflow-x-hidden space-y-6">
      {/* 1. Header */}
      <CreateSurveyHeader onBack={() => navigate('/pm/surveys')} />
      {projectSelect}
      {skippedRoutes.length>0&&<p role="status" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Một số tuyến chưa có đủ dữ liệu hình học để lập kế hoạch.</p>}
      {pendingCommand?.phase==='DONE'&&<button type="button" onClick={()=>{surveyCreateCommands.newRequest(pendingCommand!.projectId);setCommandReload(n=>n+1);setVerified(null);setShowResult(false);setDate('');setDueAt('');setSurveyType('');setPilotId('');setTargetBand('');setStartKm('');setEndKm('')}} className="text-xs underline">Tạo yêu cầu mới</button>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 2. Form Cột Trái (7 cols) */}
        <div className="lg:col-span-7">
          <CreateSurveyForm
            projects={routes}
            projectId={projectId}
            onProjectChange={handleProjectChange}
            currentProject={currentProject}
            startKm={startKm}
            setStartKm={setStartKm}
            endKm={endKm}
            setEndKm={setEndKm}
            altitudeMode={altitudeMode}
            setAltitudeMode={setAltitudeMode}
            presetAltitude={presetAltitude}
            setPresetAltitude={setPresetAltitude}
            customAltitude={customAltitude}
            setCustomAltitude={setCustomAltitude}
            gsdCmPx={gsdCmPx}
            overlap={overlap}
            setOverlap={setOverlap}
            overlapMode={overlapMode}
            setOverlapMode={setOverlapMode}
            customOverlapForward={customOverlapForward}
            setCustomOverlapForward={setCustomOverlapForward}
            customOverlapSide={customOverlapSide}
            setCustomOverlapSide={setCustomOverlapSide}
            showOverlapHelp={showOverlapHelp}
            setShowOverlapHelp={setShowOverlapHelp}
            date={date}
            setDate={setDate}
            surveyType={surveyType}
            setSurveyType={setSurveyType}
            pilots={pilots}
            pilotId={pilotId}
            setPilotId={setPilotId}
            notes={notes}
            setNotes={setNotes}
            hasBaseline={hasBaseline}
            hasActivePeriodic={hasActivePeriodic}
            hasActiveAdHoc={hasActiveAdHoc}
            scopeSummary={scopeSummary}
            targetBand={targetBand}
            onTargetBandChange={setTargetBand}
            commandBlockedReason={pendingError}
            commandBusy={commandBusy}
            recoveryLabel={pendingCommand ? verifiedResult?'Xem kế hoạch và nhiệm vụ':pendingCommand.phase==='READBACK'||pendingCommand.phase==='DONE'?'Đọc lại kế hoạch và nhiệm vụ':pendingCommand.planId?'Tiếp tục giao nhiệm vụ':'Đối chiếu và thử lại đúng yêu cầu':undefined}
            resultVerified={!!verifiedResult}
            onViewResult={()=>setShowResult(true)}
            scheduleField={scheduleField}
            scheduleFieldError={submitError}
            usesSelectedWarranty={!!selectedWarranty}
            scheduleControls={surveyType === 'PERIODIC' && <>
              <label className="grid gap-1 text-xs">Chu kỳ
                <select className="rg-field" value={frequency} aria-invalid={scheduleField === 'recurrence'} aria-describedby={scheduleField === 'recurrence' ? 'survey-create-recurrence-error' : undefined} onChange={e => setFrequency(e.target.value as typeof frequency)}>
                  <option value="NONE">Một lượt</option><option value="WEEKLY">Hằng tuần đến hết bảo hành</option>
                  <option value="MONTHLY">Hằng tháng đến hết bảo hành</option>
                </select>
                {scheduleField === 'recurrence' && <small role="alert" className="text-rose-700" id="survey-create-recurrence-error">{submitError}</small>}
              </label>
              <label className="grid gap-1 text-xs">Hồ sơ bảo hành
                <select className="rg-field" value={selectedWarranty?.warrantyId ?? ''} aria-invalid={scheduleField === 'warrantyId'} aria-describedby={scheduleField === 'warrantyId' ? 'survey-create-warrantyId-error' : undefined} onChange={e => setWarrantyChoice({route:currentProject.id,id:e.target.value})}>
                  <option value="">Chọn hồ sơ bảo hành áp dụng</option>
                  {eligibleWarranties.map(w => <option key={w.warrantyId} value={w.warrantyId}>{w.warrantyStartDate} – {w.warrantyEndDate} · {w.scope === 'PROJECT' ? 'Dự án' : 'Tuyến'}</option>)}
                </select>
                {scheduleField === 'warrantyId' && <small role="alert" className="text-rose-700" id="survey-create-warrantyId-error">{submitError}</small>}
                {warrantyQuery.isFetching && <small>Đang đọc hồ sơ bảo hành…</small>}
                {warrantyQuery.error && <small role="alert">Không đọc được hồ sơ bảo hành.</small>}
                {warrantyQuery.isSuccess && !eligibleWarranties.length && <small>Máy chủ chưa trả hồ sơ bảo hành áp dụng cho tuyến này.</small>}
              </label>
            </>}
            dueAt={dueAt}
            setDueAt={setDueAt}
            scopeError={scopeError}
            operatorError={operatorError}
            operatorLoading={operatorLoading}
            onRetryOperators={()=>setOperatorReload(n=>n+1)}
            conflictReason={conflictReason}
            errorMessage={['plannedAt','dueAt','operatorId','recurrence','warrantyId'].includes(scheduleField) ? null : submitError}
            onClearError={() => { setSubmitError(null); setScheduleField(''); setConflict(null) }}
            errorActions={conflict&&conflict.plans.length?<div className="flex flex-wrap gap-2">{conflict.plans.map(p=><button key={p.id} type="button" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(p.id)}&surveyRecordKind=PLAN`)} className="text-xs underline text-brand-navy cursor-pointer">Xem kế hoạch hiện có</button>)}</div>:undefined}
            onSubmit={handleSubmit}
            onCancel={() => { void handleCancel() }}
          />
          {pendingCommand?.taskRejected && <section className="mt-4 grid gap-2 rounded-xl border border-[#E2E5E9] bg-white p-4 text-xs sm:grid-cols-2">
            <h2 className="font-bold sm:col-span-2">Cập nhật giao nhiệm vụ cho kế hoạch đã lưu</h2>
            <label>Người điều khiển thiết bị bay
              <select className="rg-field w-full" value={pilotId} disabled={commandBusy} onChange={event => setPilotId(event.target.value)}>
                <option value="">Chọn người điều khiển</option>
                {pilots.map(pilot => <option key={pilot.id} value={pilot.id}>{pilot.name}</option>)}
              </select>
            </label>
            <label>Hạn hoàn thành (UTC+07:00)
              <input className="rg-field w-full" type="datetime-local" value={dueAt} disabled={commandBusy}
                onChange={event => setDueAt(event.target.value)} />
              {scheduleField === 'dueAt' && submitError && <span role="alert" className="text-rose-700">{submitError}</span>}
            </label>
          </section>}
          {showResult&&verifiedResult&&<section aria-label="Kết quả kế hoạch và nhiệm vụ" className="mt-4 rounded-xl border border-[#E2E5E9] bg-white p-4 space-y-2 text-xs break-words"><h2 className="font-bold">Kế hoạch và nhiệm vụ đã tạo</h2><p>Kế hoạch: {surveyStatusLabel(verifiedResult.plan.status)}</p><p>Nhiệm vụ: {surveyStatusLabel(verifiedResult.task.status)}</p><p>Người điều khiển: {pilots.find(p=>p.id===verifiedResult.task.operatorId)?.name || 'Chưa có thông tin tên'}</p><div className="flex flex-wrap gap-3"><button type="button" className="underline" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(verifiedResult.plan.id)}&surveyRecordKind=PLAN`)}>Chi tiết kế hoạch</button><button type="button" className="underline" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(verifiedResult.task.id)}&surveyRecordKind=TASK`)}>Chi tiết nhiệm vụ</button></div></section>}
        </div>

        {/* 3. Bản Đồ Cột Phải (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <FlightCorridorMap
            targetBand={targetBand}
            currentProject={currentProject}
            fullRouteCoords={fullRouteCoords}
            surveySegmentCoords={surveySegmentCoords}
            sKm={sKm}
            eKm={eKm}
            flightDistanceKm={flightDistanceKm}
          />
        </div>
      </div>
    </div>
  )
}

export default CreateSurvey
