import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { type SurveyMissionItem as SurveyMission, type HubProject } from '../../api/services'
import { invalidateSurveyLists, surveyPlanningService, type SurveyRecord, type SurveyPresentation } from '../../api/services/surveyPlanningService'
import { SurveyHeader } from './surveys/SurveyHeader'
import { SurveyKpiCards } from './surveys/SurveyKpiCards'
import { SurveyTable } from './surveys/SurveyTable'
import { DroneSimulatorModal } from './surveys/DroneSimulatorModal'
import { useDroneSimulator } from './surveys/useDroneSimulator'
import { Icon } from '../../components/ui/Icon'
import { SurveyRecordDetailModal } from './surveys/SurveyRecordDetailModal'
import type { SurveyCalendarView } from './surveys/SurveyCalendar'
import { surveyPlanRelations } from './surveys/surveyCalendarDates'
import { surveyMissionQuery } from './surveys/surveyMissionQuery'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { surveyListView, surveyListSearch } from './surveys/surveyListNavigation'
import { surveyTaskDisplayCodes } from './surveys/surveyTaskDisplayCodes'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'

const emptyMissions: SurveyMission[] = []

export function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  return warmOfficeQuery(surveyMissionQuery({ authEpoch, userId: user?.id, role: user?.role }), signal)
}

export const SurveyRequests: React.FC = () => (
  <CaseNavigationGuard recordParameter="surveyRecordId"><SurveyRequestsContent /></CaseNavigationGuard>
)

const SurveyRequestsContent: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const highlightCode = searchParams.get('highlightCode')
  const user = useAuthStore(state => state.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const basePath = isSupervisor ? '/sup' : '/pm'

  const {
    view: calendarView, tab: activeTab, project: requestedProject, search: searchQuery, anchor,
  } = surveyListView(searchParams)
  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true, state: location.state })
  }
  const setCalendarView = (view: SurveyCalendarView | null) => updateFilter('flightView', view === 'WEEK' ? '' : view ?? 'list')
  const list = useQuery({
    ...surveyMissionQuery({ authEpoch, userId: user?.id, role: user?.role }),
    enabled: Boolean(user?.id && (isPM || isSupervisor)),
  })
  const missions = list.data?.missions ?? emptyMissions
  const relations = useMemo(() => surveyPlanRelations(missions), [missions])
  const taskCodes = useMemo(() => surveyTaskDisplayCodes(
    missions.filter(mission => mission.serverRecordKind === 'TASK').map(mission => mission.id),
  ), [missions])
  const projects = useMemo(() => (list.data?.projects ?? []).map(p => ({
    id: p.projectId, code: p.projectCode, name: p.name, status: p.status,
  } as HubProject)), [list.data?.projects])
  const selectedRouteFilter = projects.some(project => project.id === requestedProject) ? requestedProject : 'ALL'
  const isLoading = list.isLoading
  const readError = list.isError && !list.data ? 'Không đọc được danh sách khảo sát.' : ''
  const fetchMissions = list.refetch
  useEffect(() => {
    if (list.error) console.warn('[Đợt bay Drone] Không đọc được danh sách khảo sát', list.error)
  }, [list.error])
  const [toastMessage, setToastMessage] = useState<string | null>(location.state?.successMessage || null)
  const successMessage = location.state?.successMessage

  useEffect(() => {
    if (successMessage) {
      setToastMessage(successMessage)
      const timer = setTimeout(() => setToastMessage(null), 4500)
      return () => clearTimeout(timer)
    }
  }, [successMessage])

  useEffect(() => {
    if (highlightCode) {
      setSearchParams(params => {
        const next = new URLSearchParams(params)
        next.set('flightView', 'list')
        next.delete('flightFilter')
        next.delete('flightProject')
        next.delete('flightSearch')
        return next
      }, { replace: true, state: location.state })
    }
  }, [highlightCode])

  const [detail,setDetail] = useState<SurveyRecord | null>(null), [detailError,setDetailError] = useState(''), [detailLoading,setDetailLoading] = useState(false), [detailTarget,setDetailTarget] = useState<SurveyMission | null>(null)
  const [description,setDescription]=useState<SurveyPresentation|null>(null)
  const [refreshingAfterChange, setRefreshingAfterChange] = useState(false)
  const detailGeneration = useRef(0)
  const detailRequest = useRef<AbortController | null>(null)
  const selectedRecord = searchParams.get('surveyRecordId') || '', selectedKind = searchParams.get('surveyRecordKind') || ''
  const listScroll = useRef<number | undefined>(location.state?.surveyListY)
  const listOpener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (selectedRecord) {
      if (Number.isFinite(location.state?.surveyListY)) listScroll.current = location.state.surveyListY
      window.scrollTo(0, 0)
    } else if (list.isSuccess && Number.isFinite(listScroll.current)) {
      listOpener.current?.focus({ preventScroll: true })
      window.scrollTo(0, listScroll.current!)
      listScroll.current = undefined
    }
  }, [selectedRecord, list.isSuccess, location.state?.surveyListY])
  const selectedMission = missions.find(mission => mission.id === selectedRecord && mission.serverRecordKind === selectedKind)
  const selectedMissionRef = useRef(selectedMission)
  selectedMissionRef.current = selectedMission
  const selectedProjectId = selectedMission?.project_id
  const clearDetail = useCallback(() => {
    detailGeneration.current++
    detailRequest.current?.abort()
    setDetailTarget(null)
    setDetail(null)
    setDescription(null)
    setDetailError('')
    setDetailLoading(false)
    setRefreshingAfterChange(false)
  }, [])
  const loadDetail = useCallback(async (mission: SurveyMission, preserveForms = false) => {
    const n=++detailGeneration.current
    detailRequest.current?.abort()
    const controller = new AbortController()
    detailRequest.current = controller
    const current = () => n === detailGeneration.current && useAuthStore.getState().authEpoch === authEpoch
    setDetailTarget(mission)
    setDetailError('')
    setDetailLoading(true)
    setRefreshingAfterChange(preserveForms)
    if (!preserveForms) {
      setDetail(null)
      setDescription(null)
    }
    try {
      const value = await surveyPlanningService.detail(mission.project_id, mission.id, mission.serverRecordKind!, controller.signal)
      if (!current()) return
      setDetail(value)
      setRefreshingAfterChange(false)
      const description = await surveyPlanningService.describe(value, controller.signal)
      if (current()) setDescription(description)
    } catch (error) {
      if (current() && !controller.signal.aborted) {
        console.warn('[Đợt bay Drone] Không đọc được chi tiết khảo sát', error)
        setDetailError('Không đọc được chi tiết khảo sát.')
      }
    } finally {
      if (current()) setDetailLoading(false)
    }
  }, [authEpoch])
  const openDetail = (mission: SurveyMission) => {
    if (selectedRecord === mission.id && selectedKind === mission.serverRecordKind) return
    if (!selectedRecord) {
      listScroll.current = window.scrollY
      listOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    const next = new URLSearchParams(searchParams)
    next.set('surveyRecordId', mission.id)
    next.set('surveyRecordKind', mission.serverRecordKind!)
    next.delete('datasetId')
    next.delete('assessmentId')
    setSearchParams(next, { state: { ...location.state, surveyListY: listScroll.current } })
  }
  useEffect(() => {
    const mission = selectedMissionRef.current
    if (!mission || readError) {
      clearDetail()
      return
    }
    void loadDetail(mission)
    return () => {
      detailGeneration.current++
      detailRequest.current?.abort()
    }
  }, [selectedProjectId, selectedRecord, selectedKind, readError, loadDetail, clearDetail])
  const navigateRead = (path: string) => {
    const id = path.match(/surveys\/([^/]+)\/review/)?.[1]
    const mission = missions.find(m => m.id === id)
    if (mission) openDetail(mission)
    else navigate(path, { state: { surveyListSearch: surveyListSearch(searchParams).toString(), surveyListY: window.scrollY } })
  }
  const sim = useDroneSimulator(fetchMissions)

  const projectMissions = missions.filter(m => selectedRouteFilter === 'ALL' || m.project_id === selectedRouteFilter)
  const scopedMissions = isPM ? [...new Map(projectMissions.map(m => [`${m.project_id}:${m.serverRecordKind}:${m.id}`, m])).values()] : missions
  const filteredMissions = (isPM ? scopedMissions : projectMissions).filter((m) => {
    // 1. Lọc theo Tab trạng thái
    if (activeTab === 'PENDING' && m.serverRecordKind !== 'TASK') return false
    if (activeTab === 'SCHEDULED' && m.serverRecordKind !== 'PLAN') return false

    // Tìm kiếm từ khóa bao quát theo DA05 & BR-32 (Mã, tên tuyến, lý trình từ Km đến Km, phi công, thiết bị)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      return (
        m.code.toLowerCase().includes(q) ||
        m.short_code?.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.project_name.toLowerCase().includes(q) ||
        m.scope_summary?.toLowerCase().includes(q) ||
        m.start_km.toLowerCase().includes(q) ||
        m.end_km.toLowerCase().includes(q) ||
        m.pilot_name.toLowerCase().includes(q) ||
        m.drone_model.toLowerCase().includes(q)
      )
    }
    return true
  })

  const openRelated = (id: string, projectId: string) => {
    const target = missions.find(mission => mission.id === id && mission.project_id === projectId)
    if (target) void openDetail(target)
    else setToastMessage('Bản ghi liên quan không nằm trong danh sách được phép đọc.')
  }
  const planTasks = selectedMission ? relations.tasksByPlan.get(selectedMission)?.map(task => ({ id: task.id, status: task.serverStatus || '' })) : undefined
  const linkedPlan = detail?.planId
    ? missions.find(mission => mission.serverRecordKind === 'PLAN' && mission.project_id === detail.projectId && mission.id === detail.planId)
    : selectedMission && (!detail?.parentTaskId || detail.parentTaskId === selectedMission.parent_task_id)
      ? relations.planByTask.get(selectedMission) : undefined
  const detailPanel = !readError && selectedMission && detailTarget?.project_id === selectedProjectId
    && detailTarget?.id === selectedRecord && detailTarget?.serverRecordKind === selectedKind && (
    <SurveyRecordDetailModal
      key={selectedRecord}
      projectName={detailTarget.project_name}
      target={selectedMission}
      planTasks={planTasks}
      taskCodes={taskCodes}
      linkedPlan={linkedPlan}
      onOpenRelated={id => openRelated(id, detailTarget.project_id)}
      record={detail}
      description={description}
      loading={detailLoading}
      error={detailError}
      refreshingAfterChange={refreshingAfterChange}
      onRetry={() => { void loadDetail(detailTarget, !!detail) }}
      onChanged={() => {
        invalidateSurveyLists(detailTarget.project_id)
        void loadDetail(detailTarget, true)
        void fetchMissions()
      }}
      onClose={() => {
        const next = new URLSearchParams(searchParams)
        next.delete('surveyRecordId')
        next.delete('surveyRecordKind')
        next.delete('datasetId')
        next.delete('assessmentId')
        setSearchParams(next, { state: location.state })
      }}
    />
  )

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-6">
      {selectedRecord && !readError && !!selectedMission && (
        detailPanel || <p role="status" className="rg-empty">Đang đọc chi tiết khảo sát…</p>
      )}
      <div hidden={!!selectedRecord && !!selectedMission && !readError} className="space-y-6">
      {/* 1. Header & Quick Actions */}
      <SurveyHeader
        basePath={basePath}
        isSupervisor={isSupervisor}
        onNavigate={navigate}
      />

      {/* 2. KPI Metrics Summary Cards */}
      <SurveyKpiCards missions={scopedMissions} projectScoped={isPM} serverReadOnly loading={isLoading} readError={readError} />

      {selectedRecord && !selectedMission && !list.isFetching && list.isSuccess && (
        <p role="alert" className="rg-alert rg-alert-error text-sm">Không tìm thấy hồ sơ khảo sát trong phạm vi được phép đọc.</p>
      )}
      <div className="min-w-0">
      {readError ? <div role="alert" className="bg-white border rounded-xl p-6 text-sm">{readError}<button type="button" onClick={()=>{void fetchMissions()}} className="ml-3 underline">Thử lại</button></div> : isLoading ? (
        <div className="bg-white border border-[#E2E5E9] rounded-xl p-8 flex flex-col items-center justify-center space-y-3 min-h-[300px]">
          <Icon name="sync" size={28} className="text-[#C9A227] animate-spin" />
          <p className="text-xs text-slate-500 font-medium">Đang tải danh sách nhiệm vụ bay từ máy chủ...</p>
        </div>
      ) : (
        <SurveyTable
          relations={relations}
          taskCodes={taskCodes}
          projects={projects}
          missions={scopedMissions}
          filteredMissions={filteredMissions}
          activeTab={activeTab}
          setActiveTab={tab => { if (tab !== 'COMPLETED') updateFilter('flightFilter', tab === 'PENDING' ? 'TASK' : tab === 'SCHEDULED' ? 'PLAN' : '') }}
          selectedRouteFilter={selectedRouteFilter}
          setSelectedRouteFilter={project => updateFilter('flightProject', project === 'ALL' ? '' : project)}
          searchQuery={searchQuery}
          setSearchQuery={value => updateFilter('flightSearch', value)}
          highlightedCode={highlightCode}
          basePath={basePath}
          onNavigate={navigateRead}
          onOpenSimulator={mission=>{void openDetail(mission)}}
          onOpenRelated={openRelated}
          serverReadOnly
          calendarView={calendarView}
          setCalendarView={setCalendarView}
          anchor={anchor}
          onAnchorChange={day => updateFilter('flightDate', new Date(day).toISOString().slice(0, 10))}
          selectedRecord={selectedRecord}
          selectedKind={selectedKind}
        />
      )}

      </div>
      </div>
      {/* 4. Drone Simulator Modal */}
      <DroneSimulatorModal
        isOpen={sim.isSimulatorOpen}
        mission={sim.selectedMissionForSim}
        simStep={sim.simStep}
        simFlightProgress={sim.simFlightProgress}
        simPhotosCount={sim.simPhotosCount}
        simDefectCount={sim.simDefectCount}
        simAltitude={sim.simAltitude}
        simSpeed={sim.simSpeed}
        simBattery={sim.simBattery}
        basePath={basePath}
        onClose={sim.handleCloseSimulator}
        onRunSimulation={sim.handleRunSimulation}
        onNavigate={navigate}
      />

      {/* 5. Floating Toast Notification (Style chuẩn Tim tuyến) */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-xl border border-slate-700 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center shrink-0">
            <Icon name="check" size={16} className="text-emerald-400" />
          </div>
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-3"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

export default SurveyRequests
