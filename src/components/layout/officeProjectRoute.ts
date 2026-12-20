const scopedLists = new Set([
  'alignment', 'surveys', 'drone-mission', 'ai-inbox', 'cases', 'defect-stock', 'field-tasks',
  'dispatch', 'fast-track', 'proposals', 'work-packages', 'repair-batches',
  'repair-batches/assign', 'acceptance', 'reports', 'risk-analytics',
  'project-timeline', 'audit-trail', 'rpt-10',
])

const recordParams = [
  'caseId', 'reportId', 'observationId', 'defectId', 'taskId', 'taskProjectId',
  'submissionId', 'revisionId', 'surveyRecordId', 'highlightCode', 'repairPackageId',
  'packageId', 'itemId', 'pointId', 'run', 'work', 'job', 'dataset', 'det', 'groupId', 'batchId', 'addTo',
]

export function officeProjectRoute(pathname: string, search: string) {
  const match = pathname.replace(/\/$/, '').match(/^\/(pm|sup)\/(.+)$/)
  if (!match) return null
  const [, role, path] = match
  const params = new URLSearchParams(search)
  const alignmentId = path.match(/^projects\/([^/]+)\/alignment$/)?.[1]
  if (role === 'sup' && path === 'alignment') return null
  const list = scopedLists.has(path) || path === 'surveys/create'
  const detail = path.match(/^(surveys|drone-mission|proposals|work-packages|repair-batches|approvals|acceptance|evidence-closeout|work-orders|ai-inbox|defect-stock|defects)\/.+/)?.[1]
  const listPath = list ? path : alignmentId ? 'alignment' :
    detail === 'defects' ? 'ai-inbox' :
    detail === 'drone-mission' ? 'surveys' :
    detail === 'approvals' ? 'proposals' :
    detail === 'evidence-closeout' || detail === 'work-orders' || path === 'evidence-closeout' ? 'acceptance' : detail
  if (!listPath) return null
  const value = alignmentId || (path === 'field-tasks' ? params.get('taskProjectId') : null) ||
    (path === 'surveys/create' || detail === 'defects' || detail === 'ai-inbox' ? params.get('project') : null) ||
    params.get('projectId') || (path === 'surveys' ? params.get('flightProject') : null)
  const inbox = (path === 'ai-inbox' || path === 'cases') && params.get('tab') !== 'field-observations'
  const triage = inbox && (value === 'ALL' || value === 'UNASSIGNED')
  const legacyAll = value === 'ALL' && !inbox
  return {
    path, role, listPath, inbox, triage, scopeRef: value,
    projectRef: triage || legacyAll ? null : value,
    pinned: !list && !alignmentId || recordParams.some(key => params.has(key)),
  }
}

export function officeProjectDestination(
  route: NonNullable<ReturnType<typeof officeProjectRoute>>,
  projectId: string,
  existing?: URLSearchParams,
) {
  const params = new URLSearchParams(existing)
  if (!existing && route.path === 'ai-inbox' && !route.inbox) params.set('tab', 'field-observations')
  const project = encodeURIComponent(projectId)
  if (route.listPath === 'alignment') {
    return { pathname: `/${route.role}/projects/${project}/alignment`, search: params.toString() }
  }
  if (route.listPath === 'surveys') params.delete('flightProject')
  params.set('projectId', projectId)
  return { pathname: `/${route.role}/${route.listPath}`, search: params.toString() }
}
