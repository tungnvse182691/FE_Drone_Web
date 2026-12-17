import type { ProjectCatalogEntry } from '../../api/services/projectCatalog'

const listProjectParams: Readonly<Record<string, string>> = {
  dashboard: 'projectId',
  map: 'projectId',
  defects: 'projectId',
  retention: 'projectId',
  'system-control': 'projectId',
  notifications: 'projectId',
  offline: 'projectId',
  'conflict-center': 'projectId',
  'audit-trail': 'projectId',
  'rpt-10': 'projectId',
  'risk-analytics': 'projectId',
  reports: 'projectId',
  'research-validation': 'projectId',
  personnel: 'projectId',
  team: 'projectId',
  acceptance: 'projectId',
  'ai-inbox': 'projectId',
  cases: 'projectId',
  dispatch: 'projectId',
  'fast-track': 'projectId',
  'field-tasks': 'projectId',
  proposals: 'projectId',
  'repair-batches': 'projectId',
  surveys: 'flightProject',
  'work-packages': 'projectId',
}

export function readOfficeProjectIds(pathname: string, search: string): string[] {
  const [, , routeSection, resource] = pathname.split('/')
  const section = routeSection?.toLowerCase()
  const params = new URLSearchParams(search)
  const rawPathId = section === 'projects' ? resource : undefined
  const queryIds = ['projectId']
  if (section === 'surveys') queryIds.push(resource?.toLowerCase() === 'create' ? 'project' : 'flightProject')
  if (section === 'field-tasks') queryIds.push('taskProjectId')

  const ids = queryIds.flatMap((key) => params.getAll(key)).filter((id) => id && id !== 'ALL')
  if (rawPathId) {
    try {
      ids.unshift(decodeURIComponent(rawPathId))
    } catch {
      ids.unshift(rawPathId)
    }
  }
  return [...new Set(ids)]
}

export function projectSwitchPath(pathname: string, search: string, projectId: string): string {
  const [, role, section, resource, detail] = pathname.split('/')
  const base = `/${role}`
  const projectPath = `${base}/projects${projectId ? '/' + encodeURIComponent(projectId) : ''}`

  if (section === 'projects' || section === 'alignment') {
    return projectId && (section === 'alignment' || detail === 'alignment')
      ? `${projectPath}/alignment`
      : projectPath
  }

  if (section === 'drone-mission' && new URLSearchParams(search).get('mode') === 'b6') {
    const queue = new URLSearchParams({ mode: 'b6' })
    if (projectId) queue.set('projectId', projectId)
    return `${base}/drone-mission?${queue}`
  }

  const list = section === 'approvals' ? 'proposals' : section
  const projectParam = listProjectParams[list]
  // Creating a flight starts with a project-specific draft. Return to the flight list on a switch.
  if (!projectParam || (section === 'repair-batches' && resource === 'assign')) return projectPath

  const current = new URLSearchParams(search)
  const params = new URLSearchParams()
  const portableFilters = section === 'surveys'
    ? ['flightView', 'flightFilter', 'flightSearch', 'flightDate', 'flightMode', 'missionState', 'missionSearch']
    : section === 'dashboard'
      ? ['period', 'day', 'priority']
      : ['tab', 'status', 'source']
  for (const key of portableFilters) {
    const value = current.get(key)
    if (value) params.set(key, value)
  }
  if (section === 'fast-track' && current.get('view') === 'results') params.set('view', 'results')
  if (section === 'field-tasks' && current.get('view') === 'policy') params.set('view', 'policy')
  if (projectId) params.set(projectParam, projectId)
  return `${base}/${list}${params.size ? '?' + params : ''}`
}

export function projectNavigationPath(target: string, projectId: string): string {
  if (!projectId) return target
  const [route, hash] = target.split('#')
  const [pathname, search] = route.split('?')
  const [, role, section, resource] = pathname.split('/')
  if (resource) return target
  if (section === 'alignment') return `/${role}/projects/${encodeURIComponent(projectId)}/alignment`
  const projectParam = listProjectParams[section]
  if (!projectParam) return target

  const params = new URLSearchParams(search)
  if (!params.has(projectParam)) params.set(projectParam, projectId)
  return `${pathname}?${params}${hash ? '#' + hash : ''}`
}

export function filterOfficeProjects(projects: ProjectCatalogEntry[], search: string): ProjectCatalogEntry[] {
  const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
  const query = normalize(search)
  return projects.filter(({ name, projectCode }) => normalize(`${name} ${projectCode}`).includes(query))
}
