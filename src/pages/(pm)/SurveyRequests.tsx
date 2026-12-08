import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { getMainScrollTop, scrollMainTo } from '../../utils/mainScroll'
import { useQuery } from '@tanstack/react-query'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { type SurveyMissionItem as SurveyMission, type HubProject } from '../../api/services'
import { surveyPlanningService, type SurveyRecord, type SurveyPresentation } from '../../api/services/surveyPlanningService'
import { SurveyHeader } from './surveys/SurveyHeader'
import { SurveyKpiCards } from './surveys/SurveyKpiCards'
import { SurveyTable } from './surveys/SurveyTable'
import { DroneSimulatorModal } from './surveys/DroneSimulatorModal'
import { useDroneSimulator } from './surveys/useDroneSimulator'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useToastStore } from '../../store/toastStore'
import { SurveyRecordDetailModal } from './surveys/SurveyRecordDetailModal'
import type { SurveyCalendarView } from './surveys/SurveyCalendar'
import { surveyPlanRelations } from './surveys/surveyCalendarDates'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { surveyMissionQuery } from './surveys/surveyMissionQuery'
import { surveyListView, surveyListSearch } from './surveys/surveyListNavigation'
import { surveyTaskDisplayCodes } from './surveys/surveyTaskDisplayCodes'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'

const emptyMissions: SurveyMission[] = []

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
  const shownSuccessToastRef = useRef<string | null>(null)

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
  const catalog = useQuery({
    ...projectCatalogQuery(authEpoch, user?.id, user?.role),
    enabled: Boolean(user?.id && (isPM || isSupervisor)),
  })
  const list = useQuery({
    ...surveyMissionQuery({
      authEpoch,
      userId: user?.id,
      role: user?.role,
      catalogProjects: catalog.data,
    }),
    enabled: Boolean(user?.id && (isPM || isSupervisor) && catalog.data !== undefined),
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
  const isLoading = catalog.isLoading || list.isLoading
  const readError = (catalog.isError && !catalog.data) || (list.isError && !list.data)
    ? 'Không đọc được danh sách khảo sát.'
    : ''
  const fetchMissions = async () => {
    await catalog.refetch()
    return list.refetch()
  }

  useEffect(() => {
    if (list.error) console.warn('[Đợt bay Drone] Không đọc được danh sách khảo sát', list.error)
  }, [list.error])

  const successMessage = (location.state as { successMessage?: string } | null)?.successMessage
  useEffect(() => {
    if (successMessage && shownSuccessToastRef.current !== successMessage) {
      shownSuccessToastRef.current = successMessage
      useToastStore.getState().success(successMessage)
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

  const [detail, setDetail] = useState<SurveyRecord | null>(null)
  const [detailError, setDetailError] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTarget, setDetailTarget] = useState<SurveyMission | null>(null)
  const [description, setDescription] = useState<SurveyPresentation | null>(null)
  const [refreshingAfterChange, setRefreshingAfterChange] = useState(false)
  const detailGeneration = useRef(0)
  const detailRequest = useRef<AbortController | null>(null)
  const selectedRecord = searchParams.get('surveyRecordId') || '', selectedKind = searchParams.get('surveyRecordKind') || ''
  const navState = location.state as { surveyListY?: number } | null
  const listScroll = useRef<number | undefined>(navState?.surveyListY)
  const listOpener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (selectedRecord) {
      if (Number.isFinite(navState?.surveyListY)) listScroll.current = navState?.surveyListY
      scrollMainTo(0, 'auto')
    } else if (list.isSuccess && Number.isFinite(listScroll.current)) {
      listOpener.current?.focus({ preventScroll: true })
      scrollMainTo(listScroll.current!, 'auto')
      listScroll.current = undefined
    }
  }, [selectedRecord, list.isSuccess, navState?.surveyListY])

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
    const n = ++detailGeneration.current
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
      const nextDesc = await surveyPlanningService.describe(value, controller.signal)
      if (current()) setDescription(nextDesc)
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
      listScroll.current = getMainScrollTop()
      listOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    const next = new URLSearchParams(searchParams)
    next.set('surveyRecordId', mission.id)
    next.set('surveyRecordKind', mission.serverRecordKind!)
    next.delete('datasetId')
    next.delete('assessmentId')
    setSearchParams(next, { state: { ...(location.state as Record<string, unknown> | null), surveyListY: listScroll.current } })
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
    else navigate(path, { state: { surveyListSearch: surveyListSearch(searchParams).toString(), surveyListY: getMainScrollTop() } })
  }
  const sim = useDroneSimulator(() => { void fetchMissions() })

  const projectMissions = missions.filter(m => selectedRouteFilter === 'ALL' || m.project_id === selectedRouteFilter)
  const scopedMissions = isPM ? [...new Map(projectMissions.map(m => [`${m.project_id}:${m.serverRecordKind}:${m.id}`, m])).values()] : missions
  const filteredMissions = (isPM ? scopedMissions : projectMissions).filter((m) => {
    if (activeTab === 'PENDING' && m.serverRecordKind !== 'TASK') return false
    if (activeTab === 'SCHEDULED' && m.serverRecordKind !== 'PLAN') return false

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
    else useToastStore.getState().warning('Bản ghi liên quan không nằm trong danh sách được phép đọc.')
  }
  const planTasks = selectedMission ? relations.tasksByPlan.get(selectedMission)?.map(task => ({ id: task.id, status: task.serverStatus || '' })) : undefined
  const linkedPlan = detail?.planId
    ? missions.find(mission => mission.serverRecordKind === 'PLAN' && mission.project_id === detail.projectId && mission.id === detail.planId)
    : selectedMission && (!detail?.parentTaskId || detail.parentTaskId === selectedMission.parent_task_id)
      ? relations.planByTask.get(selectedMission) : undefined

  const detailPanel = !readError && selectedMission && detailTarget?.project_id === selectedProjectId
    && detailTarget?.id === selectedRecord && detailTarget?.serverRecordKind === selectedKind && (
    <SurveyRecordDetailModal
      key={JSON.stringify([authEpoch, selectedProjectId, selectedKind, selectedRecord])}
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
          <ArcAlert tone="danger" title="Không tìm thấy hồ sơ khảo sát">
            Không tìm thấy hồ sơ khảo sát trong phạm vi được phép đọc.
          </ArcAlert>
        )}

        <div className="min-w-0">
          {readError ? (
            <ErrorState
              title="Không đọc được danh sách khảo sát"
              message={readError}
              onRetry={() => {
                void fetchMissions()
              }}
            />
          ) : isLoading ? (
            <SkeletonLayout variant="grid" />
          ) : (
            <SurveyTable
              relations={relations}
              taskCodes={taskCodes}
              projects={projects}
              missions={scopedMissions}
              filteredMissions={filteredMissions}
              activeTab={activeTab}
              setActiveTab={tab => {
                if (tab !== 'COMPLETED') {
                  updateFilter('flightFilter', tab === 'PENDING' ? 'TASK' : tab === 'SCHEDULED' ? 'PLAN' : '')
                }
              }}
              selectedRouteFilter={selectedRouteFilter}
              setSelectedRouteFilter={project => updateFilter('flightProject', project === 'ALL' ? '' : project)}
              searchQuery={searchQuery}
              setSearchQuery={value => updateFilter('flightSearch', value)}
              highlightedCode={highlightCode}
              basePath={basePath}
              onNavigate={navigateRead}
              onOpenSimulator={mission => { void openDetail(mission) }}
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
    </div>
  )
}

export default SurveyRequests
