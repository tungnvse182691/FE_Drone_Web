import { useQuery, useQueryClient } from '@tanstack/react-query'
import { projectWarrantyService } from '../../api/services/projectWarrantyService'
import { surveyScheduleIssue, surveyTimeAtVietnam, surveyTimeInput, warrantyScheduleContains } from '../../api/services/surveyWarrantySchedule'
import { surveyCreateCommands, type SurveyCreateInput } from '../../api/services/surveyCreateCommands'
import { formatAccessPointDisplay, validateAccessPoint, type SurveyAccessPoint } from '../../utils/accessPoint'
import { extractServerFieldErrors, type FieldErrorMap } from '../../utils/serverValidation'
import { toSurveyUtcIso, validateSurveyDueAt, validateSurveyPlannedAt } from '../../utils/surveyDateTimeValidation'
import { utm48NToWgs84 } from '../../api/services/alignmentService'
import React, { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { invalidateSurveyLists, surveyPlanningService, scopeForStations, surveyStatusLabel, type SurveyProject, type SurveyScope } from '../../api/services/surveyPlanningService'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { useAuthStore } from '../../store/authStore'
import { CreateSurveyHeader } from './create-survey/CreateSurveyHeader'
import { CreateSurveyForm } from './create-survey/CreateSurveyForm'
import { ProjectRouteConfig, AvailablePilot } from './create-survey/types'

const FlightCorridorMap = React.lazy(() =>
  import('./create-survey/FlightCorridorMap').then(m => ({ default: m.FlightCorridorMap })),
)
import { Icon } from '../../components/ui/Icon'
import { useToastStore } from '../../store/toastStore'
import { FormField, RgSelect } from '../../components/ui/FormControls'
import { surveyMissionQuery, surveyWarrantyKey } from './surveys/surveyMissionQuery'

const bandLabels: Record<SurveyScope['targetBand'], string> = {
  SURFACE: 'Mặt đường', LEFT_EDGE: 'Mép trái', RIGHT_EDGE: 'Mép phải',
}
const activePlanMessage = 'Đã có kế hoạch khảo sát đang hoạt động cùng tuyến và loại.'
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
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const queryProject = searchParams.get('project') || searchParams.get('projectId')
  const queryStartKm = searchParams.get('startKm')
  const queryEndKm = searchParams.get('endKm')

  // State nạp trực tiếp 100% từ CSDL Backend Candidate3 Docker (dùng shared TanStack Query cache)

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
  const [accessPoint, setAccessPoint] = useState<SurveyAccessPoint | null>(null)
  const [pickingAccessPoint, setPickingAccessPoint] = useState(false)
  const [accessPointNotice, setAccessPointNotice] = useState('')
  const [accessPointError, setAccessPointError] = useState('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [touchedFields, setTouchedFields] = useState<Partial<Record<'surveyType' | 'plannedAt' | 'dueAt' | 'operatorId', boolean>>>({})
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrorMap<'scope' | 'surveyType' | 'plannedAt' | 'dueAt' | 'operatorId' | 'warrantyId' | 'recurrence'>>({})
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const user = useAuthStore((s) => s.user)
  const [targetBand, setTargetBand] = useState('')
  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    retry: false,
  })
  const projectCatalogue = useMemo<SurveyProject[]>(
    () => (catalogQuery.data ?? []).map(p => ({ projectId: p.id, projectCode: p.code, name: p.name, status: p.status })),
    [catalogQuery.data],
  )
  const candidates = useMemo(
    () => (queryProject ? projectCatalogue.filter(p => p.projectId === queryProject || p.projectCode === queryProject) : []),
    [projectCatalogue, queryProject],
  )
  const candidateKey = candidates.map(c => c.projectId).join(',')
  const routesQuery = useQuery({
    queryKey: ['survey-create-routes', authEpoch, user?.id, candidateKey],
    enabled: catalogQuery.isSuccess && candidates.length > 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const skipped: string[] = []
      const grouped = await mapConcurrent(
        candidates,
        3,
        async (project) => {
          if (signal?.aborted) throw new Error('Đã hủy đọc phạm vi khảo sát.')
          return surveyPlanningService.routes(project, m => skipped.push(m), signal)
        },
        signal,
      )
      return { routes: grouped.flat(), skipped }
    },
  })
  const routes = useMemo<ProjectRouteConfig[]>(() => routesQuery.data?.routes ?? [], [routesQuery.data])
  const skippedRoutes = routesQuery.data?.skipped ?? []
  const matching = useMemo(
    () => routes.filter(r => r.parentProjectId === queryProject || r.parentProjectCode === queryProject),
    [routes, queryProject],
  )
  const isLoading = catalogQuery.isPending || (candidates.length > 0 && routesQuery.isPending)
  const scopeFetchError = catalogQuery.error || routesQuery.error
  const readError = scopeFetchError
    ? 'Không đọc được phạm vi khảo sát.'
    : !isLoading && queryProject && catalogQuery.isSuccess && (candidates.length === 0 || (routesQuery.isSuccess && !matching.length))
      ? 'Dự án đã chọn chưa có tuyến được xác nhận trong phạm vi được phép đọc.'
      : ''

  useEffect(() => {
    setProjectId('')
    setStartKm(queryStartKm || '')
    setEndKm(queryEndKm || '')
    setTargetBand('')
    setPilotId('')
    setDate('')
    setDueAt('')
    setSurveyType('')
    setCommandBusy(false)
    setSubmitError(null)
    setConflict(null)
    setVerified(null)
    setShowResult(false)
    setAccessPoint(null)
    setPickingAccessPoint(false)
    setAccessPointNotice('')
    setAccessPointError('')
    setSubmitAttempted(false)
    setTouchedFields({})
    setServerFieldErrors({})
  }, [authEpoch, queryProject, queryStartKm, queryEndKm])

  useEffect(() => {
    if (!pickingAccessPoint) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickingAccessPoint(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pickingAccessPoint])

  useEffect(() => {
    if (!routesQuery.isSuccess || projectId) return
    // Do not silently substitute another project if the URL has an unmatched project.
    const saved = candidates.length === 1 ? surveyCreateCommands.pending(candidates[0].projectId) : null
    const savedRoute = saved ? matching.find(r => r.routeVersionId === saved.input.scope[0].routeVersionId && r.serverSet?.id === saved.input.scope[0].segmentSetId) : null
    const selected = saved ? savedRoute : queryProject ? (matching.length === 1 ? matching[0] : null) : (routes.length === 1 ? routes[0] : null)
    if (selected) setProjectId(selected.id)
  }, [routesQuery.isSuccess, candidates, matching, routes, queryProject, projectId])

  useEffect(() => {
    if (scopeFetchError) reportSurveyCreateError('Đọc phạm vi', scopeFetchError)
  }, [scopeFetchError])

  const currentProject = useMemo(
    () => routes.find(r => r.id === projectId && (!queryProject || r.parentProjectId === queryProject || r.parentProjectCode === queryProject)),
    [routes, projectId, queryProject],
  )
  const operatorsEnabled = !!currentProject && (!queryProject || currentProject.parentProjectId === queryProject || currentProject.parentProjectCode === queryProject)
  const operatorsQuery = useQuery<AvailablePilot[]>({
    queryKey: ['survey-occurrence-operators', authEpoch, currentProject?.parentProjectId],
    enabled: operatorsEnabled,
    retry: false,
    queryFn: ({ signal }) => surveyPlanningService.operators(currentProject!.parentProjectId, signal),
  })
  const pilots = useMemo(() => operatorsQuery.data ?? [], [operatorsQuery.data])
  const operatorLoading = operatorsQuery.isFetching
  const operatorError = operatorsQuery.error
    ? 'Không đọc được danh sách phi công.'
    : operatorsQuery.isSuccess && !pilots.length
      ? 'Dự án chưa có phi công được phân công hợp lệ.'
      : ''

  useEffect(() => {
    setPilotId('')
  }, [currentProject?.parentProjectId, authEpoch, queryProject])

  useEffect(() => {
    if (operatorsQuery.error) reportSurveyCreateError('Đọc danh sách phi công', operatorsQuery.error)
  }, [operatorsQuery.error])
  const clearAccessPointOnScopeChange = (reason: string) => {
    setPickingAccessPoint(false)
    setAccessPointError('')
    setAccessPoint((prev) => {
      if (prev) setAccessPointNotice(reason)
      return null
    })
  }
  const handleProjectChange=(id:string)=>{setProjectId(id);setStartKm('');setEndKm('');setTargetBand('');setPilotId('');clearAccessPointOnScopeChange('Đã xóa điểm tiếp cận do đổi tuyến khảo sát. Vui lòng chọn lại nếu cần.')}
  const handleTargetBandChange = (value: string) => {
    setTargetBand(value)
    if (value !== targetBand) clearAccessPointOnScopeChange('Đã xóa điểm tiếp cận do đổi dải khảo sát. Vui lòng chọn lại nếu cần.')
  }
  const handleStartKmChange = (value: string) => {
    setStartKm(value)
    if (value !== startKm) clearAccessPointOnScopeChange('Đã xóa điểm tiếp cận do đổi phạm vi lý trình. Vui lòng chọn lại nếu cần.')
  }
  const handleEndKmChange = (value: string) => {
    setEndKm(value)
    if (value !== endKm) clearAccessPointOnScopeChange('Đã xóa điểm tiếp cận do đổi phạm vi lý trình. Vui lòng chọn lại nếu cần.')
  }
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
  const toast = useToastStore.getState()

  const scheduleProject = currentProject?.parentProjectId ?? ''
  const warrantyQuery = useQuery({
    queryKey: surveyWarrantyKey(authEpoch, scheduleProject),
    queryFn: ({signal}) => projectWarrantyService.read(scheduleProject, signal),
    enabled: !!scheduleProject && surveyType === 'PERIODIC', retry:false,
  })
  const eligibleWarranties = (warrantyQuery.data?.warranties ?? []).filter(w =>
    ['ACTIVE', 'PLANNED'].includes((w.status ?? '').toUpperCase()) &&
    (w.scope === 'PROJECT' || w.scope === 'ROAD_SECTION' && w.roadSectionId === currentProject?.roadSectionId))
  const selectedWarranty = surveyType === 'PERIODIC' ? eligibleWarranties.find(w => warrantyChoice.route === currentProject?.id && w.warrantyId === warrantyChoice.id) : undefined
  const recurring = surveyType === 'PERIODIC' && frequency !== 'NONE'
  const effectiveWarrantyStart = selectedWarranty?.warrantyStartDate
    ?? (currentProject?.warrantyWindow.status === 'ready' ? currentProject.warrantyWindow.startDate : undefined)
  const effectiveWarrantyEnd = selectedWarranty?.warrantyEndDate
    ?? (currentProject?.warrantyWindow.status === 'ready' ? currentProject.warrantyWindow.endDate : undefined)
  const windowStart = selectedWarranty?.warrantyStartDate, windowEnd = selectedWarranty?.warrantyEndDate
  const isReplay = !!pendingCommand
  const plannedCheck = validateSurveyPlannedAt(date, {
    required: true,
    warrantyStart: windowStart,
    warrantyEnd: windowEnd,
    durationMs: 3_600_000,
    isReplay,
  })
  const dueCheck = validateSurveyDueAt(dueAt, {
    required: false,
    plannedAt: date,
    warrantyStart: effectiveWarrantyStart,
    warrantyEnd: effectiveWarrantyEnd,
    isReplay,
  })
  const showField = (key: 'surveyType' | 'plannedAt' | 'dueAt' | 'operatorId') => submitAttempted || !!touchedFields[key]
  const inlineFieldErrors = {
    scope: serverFieldErrors.scope || (submitAttempted ? scopeError : '') || undefined,
    surveyType: serverFieldErrors.surveyType || (showField('surveyType') && !surveyType ? 'Vui lòng chọn loại hình khảo sát.' : '') || undefined,
    plannedAt: serverFieldErrors.plannedAt || (showField('plannedAt') || !!date ? plannedCheck.error : '') || undefined,
    dueAt: serverFieldErrors.dueAt || (showField('dueAt') || !!dueAt ? dueCheck.error : '') || undefined,
    operatorId: serverFieldErrors.operatorId || (showField('operatorId') && !pilotId ? (operatorError || 'Vui lòng chọn phi công điều khiển Drone.') : '') || undefined,
    warrantyId: serverFieldErrors.warrantyId || (submitAttempted && recurring && !selectedWarranty ? 'Chọn hồ sơ bảo hành cho chu kỳ đã chọn.' : '') || undefined,
    recurrence: serverFieldErrors.recurrence || undefined,
  }
  const hasBaseline = false, hasActivePeriodic = false, hasActiveAdHoc = false
  const conflictReason = pendingError || (submitAttempted && operatorError ? operatorError : '')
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
    const selected=submitSelection.current
    const old=surveyCreateCommands.pending(currentProject.parentProjectId)
    if (!old) {
      // Fresh submit-time validation (uses current clock so elapsed time is caught before POST)
      setSubmitAttempted(true)
      setServerFieldErrors({})
      const nowMs = Date.now()
      const freshPlanned = validateSurveyPlannedAt(date, {
        required: true,
        warrantyStart: windowStart,
        warrantyEnd: windowEnd,
        durationMs: 3_600_000,
        nowMs,
      })
      const freshDue = validateSurveyDueAt(dueAt, {
        required: false,
        plannedAt: date,
        warrantyStart: effectiveWarrantyStart,
        warrantyEnd: effectiveWarrantyEnd,
        nowMs,
      })
      const apErr = accessPoint ? validateAccessPoint(accessPoint) : null
      if (apErr) setAccessPointError(apErr)
      const hasClientError = Boolean(
        pendingError ||
        scopeError ||
        !surveyType ||
        freshPlanned.error ||
        freshDue.error ||
        !pilotId ||
        operatorError ||
        (recurring && !selectedWarranty) ||
        apErr,
      )
      if (hasClientError) {
        setSubmitError('Vui lòng kiểm tra và hoàn thiện các trường được đánh dấu lỗi bên trên.')
        requestAnimationFrame(() => {
          const invalidEl = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-testid="access-point-error"]')
          invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          invalidEl?.focus?.()
        })
        return
      }
    }
    setCommandBusy(true);setSubmitError(null);setConflict(null);setScheduleField('');setAccessPointError('');setServerFieldErrors({})
    let sentScope:SurveyScope[]|undefined
    try{
      if (old?.taskRejected) {
        if (!pilotId) {
          setScheduleField('operatorId')
          throw new Error('Vui lòng chọn phi công điều khiển Drone.')
        }
        if (dueAt) {
          const revisedDue = validateSurveyDueAt(dueAt, {
            required: false,
            plannedAt: old.input.plannedAt,
            warrantyStart: windowStart,
            warrantyEnd: windowEnd,
            nowMs: Date.now(),
          })
          if (revisedDue.error) {
            setScheduleField('dueAt')
            throw new Error(revisedDue.error)
          }
          if (old.input.warrantyId && (!windowStart || !windowEnd ||
            !warrantyScheduleContains(windowStart, windowEnd, surveyTimeAtVietnam(dueAt), 0))) {
            setScheduleField('dueAt')
            throw new Error('Kiểm tra hạn hoàn thành theo hồ sơ bảo hành đã chọn.')
          }
        }
        surveyCreateCommands.reviseRejectedAssignment(currentProject.parentProjectId, pilotId, dueAt ? toSurveyUtcIso(dueAt) : undefined)
      }
      const alreadyVerified=old?.phase==='DONE'
      const input:SurveyCreateInput|undefined=old?undefined:{scope:[scopeForStations(currentProject,startKm,endKm,targetBand)],plannedAt:toSurveyUtcIso(date),surveyType:surveyType as SurveyCreateInput['surveyType'],operatorId:pilotId,...(dueAt?{dueAt:toSurveyUtcIso(dueAt)}:{}),...(selectedWarranty?{warrantyId:selectedWarranty.warrantyId}:{}),...(recurring?{recurrence:{frequency:frequency as 'WEEKLY'|'MONTHLY',untilWarrantyEnd:true}}:{}),...(accessPoint?{accessPoint}:{})}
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
        (!sentScope && (conflictReason || scopeError) ? conflictReason || scopeError : fallback)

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
      const extractedServerFields = extractServerFieldErrors(error, {
        scope: ['scope'],
        surveyType: ['surveyType'],
        plannedAt: ['plannedAt', 'plannedStartAt', 'plannedEndAt', 'newPlannedStartAt'],
        dueAt: ['dueAt'],
        operatorId: ['operatorId'],
        warrantyId: ['warrantyId'],
        recurrence: ['recurrence', 'recurrence.frequency', 'recurrence.untilWarrantyEnd'],
        accessPoint: [
          'accessPoint',
          'accessPoint.point',
          'accessPoint.point.longitude',
          'accessPoint.point.latitude',
          'accessPoint.source',
          'accessPoint.accuracyMeters',
          'accessPoint.capturedAt',
        ],
      })
      if (extractedServerFields.accessPoint) {
        setAccessPointError(extractedServerFields.accessPoint)
      }
      const { accessPoint: _apErr, ...formServerErrors } = extractedServerFields
      if (Object.keys(formServerErrors).length > 0) {
        setServerFieldErrors(formServerErrors)
      }
      const firstServerFieldMsg = extractedServerFields.accessPoint || Object.values(formServerErrors).find(Boolean)
      setSubmitError(firstServerFieldMsg || message)
      toast.show('error', firstServerFieldMsg || message, 'amber')
    }
    finally {
      if (sentScope && useAuthStore.getState().authEpoch === authEpoch) {
        // The plan may exist even when assignment or readback fails.
        invalidateSurveyLists(currentProject.parentProjectId)
        void queryClient.invalidateQueries({
          queryKey: surveyMissionQuery({ authEpoch, userId: user?.id, role: user?.role }).queryKey,
        })
      }
      if (selected === submitSelection.current) {
        setCommandBusy(false)
        setCommandReload(n => n + 1)
      }
    }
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
  useEffect(()=>{if(!currentProject)return;try{const c=surveyCreateCommands.pending(currentProject.parentProjectId);if(c){setDueAt(c.input.dueAt?surveyTimeInput(c.input.dueAt):'');setDate(surveyTimeInput(c.input.plannedAt));setSurveyType(c.input.surveyType);setFrequency(c.input.recurrence?.frequency ?? 'NONE');setWarrantyChoice({route:currentProject.id,id:c.input.warrantyId ?? ''});setPilotId(c.input.operatorId);setTargetBand(c.input.scope[0].targetBand);setAccessPoint(c.input.accessPoint ?? null);setPickingAccessPoint(false);setAccessPointNotice('');const ss=currentProject.serverSet?.segments.filter(s=>c.input.scope[0].segmentIds.includes(s.id!));if(ss?.length){setStartKm(String(ss[0].startStationMeters/1000));setEndKm(String(ss.at(-1)!.endStationMeters/1000))}}}catch(e){reportSurveyCreateError('Khôi phục yêu cầu đang chờ',e);setSubmitError('Không đọc được yêu cầu khảo sát đang chờ đối chiếu.')}},[currentProject?.id,authEpoch,commandReload])
  if (isLoading && !currentProject) {
    return (
      <div className="w-full max-w-6xl mx-auto p-12 flex flex-col items-center justify-center space-y-3 bg-[var(--surface-raised)] border border-[var(--border)] rounded-2xl shadow-2xs min-h-[360px]">
        <Icon name="sync" size={32} className="text-[var(--accent-ink)] animate-spin" />
        <p className="text-xs text-[var(--text-muted)] font-medium">Đang tải danh mục dự án từ CSDL máy chủ...</p>
      </div>
    )
  }

  const selectedCatalogueProjectId = projectCatalogue.find(p => p.projectId === queryProject || p.projectCode === queryProject)?.projectId || ''
  const projectSelect = (
    <div className="max-w-md">
      <RgSelect
        label="Dự án"
        aria-label="Dự án khảo sát server"
        placeholder="Chọn dự án"
        value={selectedCatalogueProjectId}
        onValueChange={(val) => navigate(`/pm/surveys/create${val ? `?projectId=${encodeURIComponent(val)}` : ''}`)}
        options={projectCatalogue.map(p => ({ value: p.projectId, label: `${p.projectCode} · ${p.name}` }))}
      />
    </div>
  )
  if (readError) return <div className="space-y-4">{projectSelect}<div role="alert" className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-6 text-sm text-[var(--foreground)]">{readError}<button type="button" onClick={() => { void catalogQuery.refetch(); void routesQuery.refetch() }} className="ml-3 underline cursor-pointer">Thử lại</button></div></div>

  if (!currentProject) {
    const noConfirmedRouteInProject = Boolean(queryProject && !routesQuery.isFetching && routes.length === 0)
    return (
      <div className="w-full max-w-6xl mx-auto p-10 flex flex-col items-center justify-center space-y-3 bg-[var(--surface-raised)] border border-[var(--border)] rounded-2xl shadow-2xs min-h-[360px] text-center">
        <Icon name="flight_takeoff" size={44} className="text-[var(--accent-ink)]" />
        <p className="text-base font-bold text-[var(--foreground)]">Tạo đợt bay khảo sát Drone</p>
        <p className="text-xs text-[var(--text-secondary)] max-w-md leading-relaxed">
          {noConfirmedRouteInProject
            ? 'Dự án đã chọn chưa có tuyến đường nào được xác nhận tim tuyến. Hãy hoàn tất tim tuyến trước khi tạo kế hoạch bay.'
            : 'Chọn dự án và tuyến đường đã xác nhận tim tuyến để thiết lập lịch bay và giao nhiệm vụ khảo sát.'}
        </p>
        <div className="w-full max-w-md text-left space-y-3 pt-1">
          {projectSelect}
          <RgSelect
            label="Tuyến đường"
            aria-label="Chọn tuyến server"
            disabled={routesQuery.isFetching}
            placeholder={
              routesQuery.isFetching
                ? 'Đang tải danh sách tuyến…'
                : routes.length
                  ? 'Chọn tuyến đường'
                  : queryProject
                    ? 'Chưa có tuyến đã xác nhận trong dự án'
                    : 'Chọn dự án trước'
            }
            value={projectId}
            onValueChange={handleProjectChange}
            options={routes.map(r => ({ value: r.id, label: `${r.parentProjectCode} · ${r.code} · ${r.name}` }))}
          />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
          {noConfirmedRouteInProject && (
            <button
              type="button"
              onClick={() => navigate('/pm/projects')}
              className="px-4 py-2 bg-[var(--accent)] text-white text-xs font-semibold rounded-lg hover:bg-[var(--accent-strong)] transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Icon name="route" size={15} />
              <span>Đến thiết lập tim tuyến dự án</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/pm/surveys')}
            className="px-4 py-2 bg-[var(--surface-subtle)] text-[var(--foreground)] border border-[var(--border)] text-xs font-semibold rounded-lg hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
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
      {skippedRoutes.length>0&&<p role="status" className="text-xs text-[var(--warning)] bg-amber-500/12 border border-amber-500/30 rounded-lg px-3 py-2">Một số tuyến chưa có đủ dữ liệu hình học để lập kế hoạch.</p>}
      {pendingCommand?.phase==='DONE'&&<button type="button" onClick={()=>{surveyCreateCommands.newRequest(pendingCommand!.projectId);setCommandReload(n=>n+1);setVerified(null);setShowResult(false);setDate('');setDueAt('');setSurveyType('');setPilotId('');setTargetBand('');setStartKm('');setEndKm('');setAccessPoint(null);setPickingAccessPoint(false);setAccessPointNotice('');setAccessPointError('')}} className="text-xs underline">Tạo yêu cầu mới</button>}

      <div className="min-w-0">
          <CreateSurveyForm
            projects={routes}
            projectId={projectId}
            onProjectChange={handleProjectChange}
            currentProject={currentProject}
            corridorMap={<React.Suspense fallback={<div className="h-[260px] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] animate-pulse" aria-label="Đang tải bản đồ hành lang bay" />}><FlightCorridorMap
              targetBand={targetBand}
              currentProject={currentProject}
              fullRouteCoords={fullRouteCoords}
              surveySegmentCoords={surveySegmentCoords}
              sKm={sKm}
              eKm={eKm}
              flightDistanceKm={flightDistanceKm}
              accessPoint={accessPoint}
              pickingAccessPoint={pickingAccessPoint}
              onTogglePickAccessPoint={() => {
                setAccessPointError('')
                setAccessPointNotice('')
                setPickingAccessPoint((v) => !v)
              }}
              onSelectAccessPoint={(ap) => {
                setAccessPoint(ap)
                setPickingAccessPoint(false)
                setAccessPointError('')
                setAccessPointNotice('')
              }}
              onClearAccessPoint={() => {
                setAccessPoint(null)
                setPickingAccessPoint(false)
                setAccessPointError('')
                setAccessPointNotice('')
              }}
              accessPointDisabled={commandBusy || !!pendingCommand}
              accessPointError={accessPointError}
              accessPointNotice={accessPointNotice}
            /></React.Suspense>}
            startKm={startKm}
            setStartKm={handleStartKmChange}
            endKm={endKm}
            setEndKm={handleEndKmChange}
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
            setDate={(v) => { setDate(v); if (serverFieldErrors.plannedAt) setServerFieldErrors((p) => ({ ...p, plannedAt: undefined })); if (serverFieldErrors.dueAt) setServerFieldErrors((p) => ({ ...p, dueAt: undefined })) }}
            surveyType={surveyType}
            setSurveyType={(v) => { setSurveyType(v); if (serverFieldErrors.surveyType) setServerFieldErrors((p) => ({ ...p, surveyType: undefined })) }}
            pilots={pilots}
            pilotId={pilotId}
            setPilotId={(v) => { setPilotId(v); if (serverFieldErrors.operatorId) setServerFieldErrors((p) => ({ ...p, operatorId: undefined })) }}
            notes={notes}
            setNotes={setNotes}
            hasBaseline={hasBaseline}
            hasActivePeriodic={hasActivePeriodic}
            hasActiveAdHoc={hasActiveAdHoc}
            scopeSummary={scopeSummary}
            targetBand={targetBand}
            onTargetBandChange={handleTargetBandChange}
            commandBlockedReason={pendingError}
            commandBusy={commandBusy}
            recoveryLabel={pendingCommand ? verifiedResult?'Xem kế hoạch và nhiệm vụ':pendingCommand.phase==='READBACK'||pendingCommand.phase==='DONE'?'Đọc lại kế hoạch và nhiệm vụ':pendingCommand.planId?'Tiếp tục giao nhiệm vụ':'Đối chiếu và thử lại đúng yêu cầu':undefined}
            resultVerified={!!verifiedResult}
            onViewResult={()=>setShowResult(true)}
            scheduleField={scheduleField}
            scheduleFieldError={submitError}
            fieldErrors={inlineFieldErrors}
            plannedAtWarning={plannedCheck.warning}
            onBlurField={(field) => setTouchedFields((p) => ({ ...p, [field]: true }))}
            usesSelectedWarranty={!!selectedWarranty}
            scheduleControls={surveyType === 'PERIODIC' && <>
              <div className="space-y-1">
                <RgSelect
                  label="Chu kỳ"
                  value={frequency}
                  aria-invalid={scheduleField === 'recurrence' || Boolean(inlineFieldErrors.recurrence)}
                  aria-describedby={scheduleField === 'recurrence' || inlineFieldErrors.recurrence ? 'survey-create-recurrence-error' : undefined}
                  onValueChange={(v) => setFrequency(v as typeof frequency)}
                  options={[
                    { value: 'NONE', label: 'Một lượt' },
                    { value: 'WEEKLY', label: 'Hằng tuần đến hết bảo hành' },
                    { value: 'MONTHLY', label: 'Hằng tháng đến hết bảo hành' },
                  ]}
                />
                {(scheduleField === 'recurrence' || inlineFieldErrors.recurrence) && <small role="alert" className="block text-[var(--danger)] text-xs" id="survey-create-recurrence-error">{inlineFieldErrors.recurrence || submitError}</small>}
              </div>
              <div className="space-y-1">
                <RgSelect
                  label="Hồ sơ bảo hành"
                  placeholder="Chọn hồ sơ bảo hành áp dụng"
                  value={selectedWarranty?.warrantyId ?? ''}
                  aria-invalid={scheduleField === 'warrantyId' || Boolean(inlineFieldErrors.warrantyId)}
                  aria-describedby={scheduleField === 'warrantyId' || inlineFieldErrors.warrantyId ? 'survey-create-warrantyId-error' : undefined}
                  onValueChange={(v) => { setWarrantyChoice({ route: currentProject.id, id: v }); if (serverFieldErrors.warrantyId) setServerFieldErrors((p) => ({ ...p, warrantyId: undefined })) }}
                  options={eligibleWarranties.map(w => ({ value: w.warrantyId, label: `${w.warrantyStartDate} – ${w.warrantyEndDate} · ${w.scope === 'PROJECT' ? 'Dự án' : 'Tuyến'}` }))}
                />
                {(scheduleField === 'warrantyId' || inlineFieldErrors.warrantyId) && <small role="alert" className="block text-[var(--danger)] text-xs" id="survey-create-warrantyId-error">{inlineFieldErrors.warrantyId || submitError}</small>}
                {warrantyQuery.isFetching && <small className="block text-[var(--text-muted)] text-xs">Đang đọc hồ sơ bảo hành…</small>}
                {warrantyQuery.error && <small role="alert" className="block text-[var(--danger)] text-xs">Không đọc được hồ sơ bảo hành.</small>}
                {warrantyQuery.isSuccess && !eligibleWarranties.length && <small className="block text-[var(--text-muted)] text-xs">Máy chủ chưa trả hồ sơ bảo hành áp dụng cho tuyến này.</small>}
              </div>
            </>}
            dueAt={dueAt}
            setDueAt={(v) => { setDueAt(v); if (serverFieldErrors.dueAt) setServerFieldErrors((p) => ({ ...p, dueAt: undefined })) }}
            scopeError={scopeError}
            operatorError={operatorError}
            operatorLoading={operatorLoading}
            onRetryOperators={() => { void operatorsQuery.refetch() }}
            conflictReason={conflictReason}
            errorMessage={['plannedAt','dueAt','operatorId','recurrence','warrantyId'].includes(scheduleField) ? null : submitError}
            onClearError={() => { setSubmitError(null); setScheduleField(''); setConflict(null) }}
            errorActions={conflict&&conflict.plans.length?<div className="flex flex-wrap gap-2">{conflict.plans.map(p=><button key={p.id} type="button" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(p.id)}&surveyRecordKind=PLAN`)} className="text-xs underline text-[var(--accent-ink)] cursor-pointer">Xem kế hoạch hiện có</button>)}</div>:undefined}
            onSubmit={handleSubmit}
            onCancel={() => { void handleCancel() }}
          />
          {pendingCommand?.taskRejected && <section className="mt-4 grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-xs sm:grid-cols-2">
            <h2 className="font-bold text-[var(--foreground)] sm:col-span-2">Cập nhật giao nhiệm vụ cho kế hoạch đã lưu</h2>
            <RgSelect
              label="Người điều khiển thiết bị bay"
              placeholder="Chọn người điều khiển"
              value={pilotId}
              disabled={commandBusy}
              onValueChange={setPilotId}
              options={pilots.map(pilot => ({ value: pilot.id, label: pilot.name }))}
            />
            <FormField
              label="Hạn hoàn thành (UTC+07:00)"
              error={scheduleField === 'dueAt' && submitError ? submitError : undefined}
            >
              <input
                className="rg-input w-full"
                type="datetime-local"
                value={dueAt}
                disabled={commandBusy}
                onChange={event => setDueAt(event.target.value)}
              />
            </FormField>
          </section>}
          {showResult&&verifiedResult&&<section aria-label="Kết quả kế hoạch và nhiệm vụ" className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2 text-xs text-[var(--foreground)] break-words"><h2 className="font-bold">Kế hoạch và nhiệm vụ đã tạo</h2><p>Kế hoạch: {surveyStatusLabel(verifiedResult.plan.status)}</p><p>Nhiệm vụ: {surveyStatusLabel(verifiedResult.task.status)}</p><p>Người điều khiển: {pilots.find(p=>p.id===verifiedResult.task.operatorId)?.name || 'Chưa có thông tin tên'}</p><p>Điểm tiếp cận đã gửi: <span className="font-mono">{formatAccessPointDisplay(pendingCommand?.input.accessPoint ?? accessPoint).text}</span></p><div className="flex flex-wrap gap-3"><button type="button" className="underline text-[var(--accent-ink)] cursor-pointer" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(verifiedResult.plan.id)}&surveyRecordKind=PLAN`)}>Chi tiết kế hoạch</button><button type="button" className="underline text-[var(--accent-ink)] cursor-pointer" onClick={()=>navigate(`/pm/surveys?surveyRecordId=${encodeURIComponent(verifiedResult.task.id)}&surveyRecordKind=TASK`)}>Chi tiết nhiệm vụ</button></div></section>}
      </div>
    </div>
  )
}

export default CreateSurvey
