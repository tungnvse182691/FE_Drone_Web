import './field-tasks/crewScreens.css'
import './field-tasks/crewTaskList.css'
import { Navigate, useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { useQuery } from '@tanstack/react-query'
import { CrewFieldTasks, CrewTaskList } from './field-tasks/CrewFieldTasks'
import { CrewListPosition } from './field-tasks/CrewListPosition'
import { CrewTaskDetails } from './field-tasks/CrewTaskDetail'
import { crewTaskService } from '../../api/services/crewTaskService'
import { CrewError, routeName, useCrewProjects } from './field-tasks/crewWorkflow'

const resourceId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function FieldTasks() {
  const role = useAuthStore(state => state.user?.role)
  const [params] = useSearchParams()
  const taskId = params.get('taskId') || params.get('highlightCode') || ''
  const projectId = params.get('taskProjectId') || params.get('projectId') || ''
  if (!params.has('crewTaskId') && resourceId.test(taskId) && resourceId.test(projectId)) {
    const next = new URLSearchParams(params)
    for (const key of ['taskId', 'highlightCode', 'taskProjectId']) next.delete(key)
    next.set('projectId', projectId)
    next.set('crewTaskId', taskId)
    return <Navigate replace to={'?' + next} />
  }
  if (role === RoleCode.PROJECT_MANAGER) return <CrewFieldTasks />
  if (role === RoleCode.SUPERVISOR) return <SupervisorFieldTasks />
  return null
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
    <CrewError error={catalog.error} retry={() => void catalog.refetch()} />
    {!allowed && !catalog.isPending && <p>Chọn một dự án trên thanh đầu trang để xem nhiệm vụ.</p>}
    {allowed && !taskId && <CrewError error={routes.error} retry={() => void routes.refetch()} />}
    {allowed && (taskId
      ? <CrewTaskDetails projectId={projectId} taskId={taskId} scope={scope} onBack={back} readOnly basePath="/sup" />
      : <CrewTaskList projectId={projectId} scope={scope} routeNames={routeNames} basePath="/sup" />)}
  </CrewListPosition></div>
}
