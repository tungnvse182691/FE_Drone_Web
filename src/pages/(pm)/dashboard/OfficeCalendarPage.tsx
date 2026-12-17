import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { OperationsCalendar } from './OperationsCalendar'
import { officePath, type OfficeRole } from './operationsDashboardModel'
import { useOperationsDashboardState } from './useOperationsDashboardState'

export function officeCalendarPath(role: OfficeRole, search: string) {
  const params = new URLSearchParams(search)
  const calendar = new URLSearchParams()
  for (const key of ['projectId', 'day', 'date', 'period', 'mode', 'source', 'kind']) {
    for (const value of params.getAll(key)) calendar.append(key, value)
  }
  return officePath(role, 'calendar', calendar)
}

export function OfficeDashboardRoute({ role, children }: { role: OfficeRole; children: React.ReactNode }) {
  const { hash, search } = useLocation()
  if (hash === '#work-calendar' || new URLSearchParams(search).get('tab') === 'schedule') {
    return <Navigate replace to={officeCalendarPath(role, search)} />
  }
  return children
}

export default function OfficeCalendarPage({ role }: { role: OfficeRole }) {
  const state = useOperationsDashboardState(role, true, false)
  const navigate = useNavigate()
  const projects = state.scopeDenied ? [] : state.summary.data?.projects ?? []
  const projectNames = new Map(projects.flatMap(project => {
    const name = project?.name || project?.projectCode
    return project?.projectId && name ? [[project.projectId.toLowerCase(), name] as const] : []
  }))

  const { projectId, projectIds } = state
  const projectLabel = projectId ? projectNames.get(projectId.toLowerCase()) ?? 'Dự án đang chọn'
    : projectIds.length ? 'Các dự án đang chọn' : 'Tất cả dự án'

  return <OperationsCalendar state={state} role={role} projectNames={projectNames} projectLabel={projectLabel}
    onClock={role === 'pm'
      ? (projectId, clockId) => navigate(officePath(role, 'dashboard', new URLSearchParams({ projectId, clocks: clockId })))
      : undefined} />
}
