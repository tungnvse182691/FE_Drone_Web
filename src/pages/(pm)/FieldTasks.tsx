import './field-tasks/crewScreens.css'
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { FieldTaskFilterResponseError, fieldTaskService } from '../../api/services/fieldTaskService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { FieldTask, FieldTaskStatus } from '../../types/domain'
import { Icon } from '../../components/ui/Icon'
import { FieldTasksHeader } from './field-tasks/FieldTasksHeader'
import { MeasurementsTab } from './field-tasks/MeasurementsTab'
import { reportKeepNewCommands } from '../../api/services/reportKeepNewCommands'

import { CrewFieldTasks, CrewTaskList } from './field-tasks/CrewFieldTasks'
import { CrewFastTrackPolicy } from './field-tasks/CrewFastTrackPolicy'
import { CrewListPosition } from './field-tasks/CrewListPosition'
import { CrewTaskDetails } from './field-tasks/CrewTaskDetail'
import { crewTaskService } from '../../api/services/crewTaskService'
import { routeName, useCrewProjects } from './field-tasks/crewWorkflow'

const resourceId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const FieldTasks: React.FC = () => {
  const [params] = useSearchParams()
  const { user } = useAuthStore()
  const legacyLink = ['taskId', 'highlightCode', 'defectId', 'tab'].some(key => params.has(key))
  if (user?.role === RoleCode.PROJECT_MANAGER && params.get('view') === 'policy') return <CrewFastTrackPolicy />
  if (user?.role === RoleCode.PROJECT_MANAGER && (params.has('crewTaskId') || (!legacyLink && params.get('view') !== 'legacy'))) {
    return <CrewFieldTasks />
  }
  if (user?.role === RoleCode.SUPERVISOR && !legacyLink && params.get('view') !== 'legacy') return <SupervisorFieldTasks />
  return <LegacyFieldTasks />
}

function SupervisorFieldTasks() {
  const [params, setParams] = useSearchParams()
  const projectId = params.get('projectId') ?? ''
  const taskId = params.get('crewTaskId') ?? ''
  const navigation = useLocation()
  const navigate = useNavigate()
  const { catalog, allowed, scope } = useCrewProjects(projectId)
  const routes = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'routes'],
    queryFn: ({ signal }) => crewTaskService.routes(projectId, signal),
    enabled: allowed && !taskId, retry: false,
  })
  const routeNames = new Map((routes.data ?? []).map(row => [row.routeId, routeName(row)]))
  const back = () => {
    const next = new URLSearchParams(params)
    next.delete('crewTaskId')
    if (navigation.state?.crewListSearch === next.toString()) navigate(-1)
    else setParams(next, { replace: true })
  }
  return <div className="pm-crew"><CrewListPosition detail={!!taskId} key={scope + ':' + projectId}>
    {!taskId && <header className="page-head"><h1>Nhiệm vụ đội</h1></header>}
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {catalog.error && <p role="alert">Không đọc được danh sách dự án.</p>}
    {!allowed && !catalog.isPending && <p>Chọn một dự án trên thanh đầu trang để xem nhiệm vụ.</p>}
    {allowed && (taskId
      ? <CrewTaskDetails projectId={projectId} taskId={taskId} scope={scope} onBack={back} readOnly basePath="/sup" />
      : <CrewTaskList projectId={projectId} scope={scope} routeNames={routeNames} basePath="/sup" />)}
  </CrewListPosition></div>
}

export const LegacyFieldTasks: React.FC = () => {
  const [searchParams,setSearchParams] = useSearchParams()
  const requestedProject=searchParams.get('projectId') || 'ALL',linkedDefect=searchParams.get('defectId') || ''
  const tabParam = searchParams.get('tab')
  const highlightCode = searchParams.get('highlightCode')
  const linkedTaskId = highlightCode && resourceId.test(highlightCode) && requestedProject !== 'ALL' ? highlightCode : ''
  const taskId = searchParams.get('taskId') || linkedTaskId
  const taskProjectId = searchParams.get('taskProjectId') || requestedProject
  const taskReference = taskId && resourceId.test(taskId) && resourceId.test(taskProjectId)
    ? { id: taskId, projectId: taskProjectId } : null
  const detailOpen = !!taskId

  const { user, authEpoch } = useAuthStore()
  const actorScope = `${authEpoch}:${user?.id}:${user?.role}`
  const queryClient = useQueryClient()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const isPM = user?.role === RoleCode.PROJECT_MANAGER

  const navigate = useNavigate()
  const location = useLocation()
  const listScroll = useRef(0)
  const openedTask = useRef<{ actorScope: string; task: FieldTask } | null>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, detailOpen ? 0 : listScroll.current)
  }, [detailOpen])

  const openTask = (task: FieldTask) => {
    if (!task.project_id || !resourceId.test(task.project_id) || !resourceId.test(task.id)) return
    listScroll.current = window.scrollY
    openedTask.current = { actorScope, task }
    const next = new URLSearchParams(searchParams)
    next.set('taskId', task.id)
    next.set('taskProjectId', task.project_id)
    setSearchParams(next, { state: { returnToFieldList: true }, preventScrollReset: true })
  }

  const closeTask = () => {
    if (location.state?.returnToFieldList) {
      navigate(-1)
      return
    }
    const next = new URLSearchParams(searchParams)
    next.delete('taskId')
    next.delete('taskProjectId')
    if (linkedTaskId) next.delete('highlightCode')
    setSearchParams(next, { replace: true, preventScrollReset: true })
  }

  // ?tab=CONFLICTS (liên kết cũ): BE không có API xung đột → chuyển sang màn Điều phối ngoại tuyến
  useEffect(() => {
    if (tabParam === 'CONFLICTS') {
      navigate(isSupervisor ? '/sup/offline' : '/pm/offline', { replace: true })
    }
  }, [tabParam, isSupervisor, navigate])

  // Danh mục tuyến đường / dự án lấy thật 100% từ CSDL Backend
  const catalog = useQuery({ ...projectCatalogQuery(authEpoch, user?.id, user?.role), enabled: !!user && !detailOpen })
  const availableProjects = catalog.data ?? []
  const [selectedProjectId, setSelectedProjectId] = useState<string>(requestedProject)
  const linkedReport = searchParams.get('reportId')
  const linkedSourceScope = isPM && requestedProject !== 'ALL' && linkedDefect && linkedReport
    ? JSON.stringify([actorScope, requestedProject, linkedDefect, linkedReport]) : ''
  const [linkedSource, setLinkedSource] = useState<{ scope: string; error: string }>()
  const linkedSourceError = linkedSource?.scope === linkedSourceScope ? linkedSource.error : ''
  const linkedSourceReady = !linkedSourceScope || linkedSource?.scope === linkedSourceScope && !linkedSourceError
  useEffect(()=>{setSelectedProjectId(requestedProject)},[requestedProject,actorScope])
  useEffect(() => {
    if (!linkedSourceScope || !linkedReport) return
    const controller = new AbortController()
    reportKeepNewCommands.read(requestedProject, linkedReport, controller.signal).then(result => {
      if (!controller.signal.aborted) setLinkedSource({
        scope: linkedSourceScope,
        error: result?.defect.id === linkedDefect ? '' : 'Khiếm khuyết trong liên kết không khớp quyết định nguồn. Chưa lập FIELD.',
      })
    }).catch(error => {
      if (!controller.signal.aborted) setLinkedSource({ scope: linkedSourceScope, error: error.message })
    })
    return () => controller.abort()
  }, [linkedSourceScope, requestedProject, linkedReport, linkedDefect])

  // Dữ liệu danh sách nhiệm vụ đo đạc hiện trường từ CSDL Backend
  const [statusFilter, setStatusFilter] = useState<FieldTaskStatus | 'ALL'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [projectPage, setProjectPage] = useState({ scope: '', index: 0, afterId: undefined as string | undefined, previous: [] as string[] })
  const [searchCode, setSearchCode] = useState('')
  const [pageError, setPageError] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchCode(searchTerm.trim()), searchTerm.trim() ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [searchTerm])

  // Toast Notification State
  const [toast, setToast] = useState<{ message: string; type?: 'success' | 'info' | 'error' } | null>(null)

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => {
      setToast(null)
    }, 4000)
  }

  const scope = JSON.stringify([actorScope, selectedProjectId, statusFilter, searchCode])
  const page = projectPage.scope === scope ? projectPage : { scope, index: 0, afterId: undefined, previous: [] }
  const pageProjects = selectedProjectId === 'ALL' ? availableProjects : availableProjects.filter(project => project.id === selectedProjectId)
  const project = pageProjects[page.index]
  const filterStatus = statusFilter === 'ALL' ? undefined : statusFilter
  const searching = searchCode !== searchTerm.trim()
  const taskPrefix = ['field-task-page', actorScope] as const
  const tasks = useQuery({
    queryKey: [...taskPrefix, project?.id, filterStatus, searchCode, page.afterId],
    queryFn: ({ signal }) => fieldTaskService.getTaskPage(project!, { status: filterStatus, search: searchCode, afterId: page.afterId }, signal),
    enabled: !!project && !detailOpen && !searching && searchCode.length <= 80,
  })
  const fieldTasks = searching ? [] : tasks.data?.items ?? []
  const nextCursor = tasks.data?.nextCursor ?? null
  const isLoadingTasks = searching || catalog.isLoading || tasks.isLoading
  const [dismissedError, setDismissedError] = useState('')
  useEffect(() => setDismissedError(''), [scope, project?.id, page.afterId])
  const apiError = pageError || (catalog.error ? 'Không thể tải danh mục dự án.'
    : catalog.data && selectedProjectId !== 'ALL' && !project ? 'Dự án không thuộc danh mục được phép đọc.'
    : searchCode.length > 80 ? 'Mã tìm kiếm tối đa 80 ký tự.'
    : tasks.error instanceof FieldTaskFilterResponseError ? tasks.error.message
    : isAxiosError(tasks.error) && tasks.error.response?.status === 403 ? 'Bạn không có quyền đọc nhiệm vụ của dự án.'
    : tasks.error ? 'Không tải được danh sách nhiệm vụ.' : '')
  const refreshTasks = async (projectId?: string) => {
    setPageError('')
    setDismissedError('')
    if (catalog.isError) await catalog.refetch()
    await queryClient.invalidateQueries({ queryKey: projectId ? [...taskPrefix, projectId] : taskPrefix })
  }



  const nextPage = () => {
    if (!tasks.data) return
    if (nextCursor) {
      if (page.previous.includes(nextCursor) || nextCursor === page.afterId) {
        setPageError('Máy chủ trả lại trang đã đọc. Hãy tải lại danh sách.')
        return
      }
      setProjectPage({ ...page, afterId: nextCursor, previous: [...page.previous, ...(page.afterId ? [page.afterId] : [])] })
    } else if (page.index + 1 < pageProjects.length) {
      setProjectPage({ scope, index: page.index + 1, afterId: undefined, previous: [] })
    }
  }
  const loadTasks = async () => {
    setProjectPage({ scope, index: 0, afterId: undefined, previous: [] })
    setPageError('')
    setDismissedError('')
    await queryClient.invalidateQueries({
      queryKey: [...taskPrefix, pageProjects[0]?.id, filterStatus, searchCode, undefined],
      exact: true,
    })
  }

  const handleSelectProject = (projId: string) => {
    setProjectPage({ scope: '', index: 0, afterId: undefined, previous: [] })
    setPageError('')
    setSelectedProjectId(projId)
    const next=new URLSearchParams(searchParams);next.set('projectId',projId);next.delete('defectId');next.delete('reportId');next.delete('decisionId');setSearchParams(next,{replace:true})
    const p = availableProjects.find((x) => x.id === projId)
    if (p) {
      showToast(`Đã lọc tuyến đường: ${p.code} - ${p.name}`, 'info')
    } else {
      showToast('Đang hiển thị toàn bộ các tuyến đường phụ trách', 'info')
    }
  }


  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 right-4 z-[10000] max-w-[calc(100vw-2rem)] p-4 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35'
              : toast.type === 'info'
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
          }`}
        >
          <Icon
            name={toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'check_circle'}
            size={18}
          />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Thông báo lỗi nếu có */}
      {!detailOpen && linkedSourceError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{linkedSourceError}</p>}
      {!detailOpen && apiError && apiError !== dismissedError && (
        <div className="p-4 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-300 text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <Icon name="error" size={16} className="text-rose-500 shrink-0" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedError(apiError)}
            className="text-rose-500 hover:text-rose-400 cursor-pointer"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {/* Header & 4 Thẻ KPI Đo Đạc Hiện Trường */}
      {!detailOpen && <FieldTasksHeader
        isSupervisor={isSupervisor}
        isPM={isPM}
        fieldTasks={fieldTasks}
        taskPageReady={!!tasks.data}
        projects={availableProjects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
      />}

      {/* Bảng Nhật Ký Nhiệm Vụ Đo Đạc Hiện Trường */}
      <MeasurementsTab
        key={`${actorScope}:${selectedProjectId}`}
        fieldTasks={fieldTasks}
        onRefreshTasks={refreshTasks}
        onTaskChanged={refreshTasks}
        detailOpen={detailOpen}
        taskReference={taskReference}
        openedTask={openedTask.current?.actorScope === actorScope ? openedTask.current.task : undefined}
        onOpenTask={openTask}
        onCloseTask={closeTask}
        statusFilter={statusFilter}
        searchTerm={searchTerm}
        onStatusFilter={value => { setPageError(''); setStatusFilter(value) }}
        onSearchTerm={value => { setPageError(''); setSearchTerm(value) }}
        highlightCode={highlightCode}
        isLoading={isLoadingTasks}
        showToast={showToast}
        isSupervisor={isSupervisor}
        selectedProjectId={selectedProjectId}
        projects={availableProjects}
        linkedDefectId={linkedSourceReady ? linkedDefect : ''}
        onOpenFastTrack={defectId=>navigate(`${isSupervisor?'/sup':'/pm'}/fast-track?${new URLSearchParams({projectId:selectedProjectId,...(defectId?{defectId,open:'prepare'}:{})})}`)}
      />
      {!detailOpen && project && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{selectedProjectId === 'ALL' ? project.name + ' · ' : ''}{fieldTasks.length} nhiệm vụ trên trang</span>
        <div className="flex gap-2">
          <button type="button" className="rg-btn" onClick={loadTasks}>Trang đầu</button>
          <button type="button" className="rg-btn" disabled={isLoadingTasks || !tasks.data || (!nextCursor && page.index + 1 >= pageProjects.length)} onClick={nextPage}>Trang tiếp</button>
        </div>
      </div>}
    </div>
  )
}
export default FieldTasks
