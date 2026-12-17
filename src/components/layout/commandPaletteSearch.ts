import type { Pm12Session, readPm12 } from '../../api/pm12'
import { readOfficeProjectIds } from './officeProjectScope'

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
const isId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value)
const sameId = (left: string, right: string) => left.toLowerCase() === right.toLowerCase()
const pageSize = 10
const packageStates = new Set(['SUBMITTED', 'RETURNED', 'APPROVED', 'DISPATCHED', 'CLOSED', 'WITHDRAWN'])

export const searchTypes = {
  task: { label: 'Nhiệm vụ', maxLength: 255 },
  defect: { label: 'Khiếm khuyết', maxLength: 255 },
  package: { label: 'Gói sửa chữa', maxLength: 255 },
  mission: { label: 'Chuyến bay', maxLength: 80 },
  result: { label: 'Kết quả', maxLength: 255 },
  case: { label: 'Hồ sơ / Phản ánh', maxLength: 80 },
} as const

export type SearchType = keyof typeof searchTypes

export function allowedSearchTypes(role: string | undefined): readonly SearchType[] {
  if (role === 'PROJECT_MANAGER') return ['task', 'defect', 'package', 'mission', 'result', 'case']
  if (role === 'SUPERVISOR') return ['task', 'defect', 'package', 'case']
  return []
}

export function paletteProject(pathname: string, search: string, scopePath: (path: string) => string) {
  const projects = readOfficeProjectIds(pathname, search)
  if (projects.length !== 1 || !isId(projects[0])) return ''
  const projectId = projects[0]
  // The office shell scopes this existing route only after checking its project catalog.
  const target = scopePath('/pm/field-tasks')
  const [targetPath, targetSearch] = target.split('?')
  const [authorized] = readOfficeProjectIds(targetPath, targetSearch)
  return authorized && sameId(projectId, authorized) ? projectId : ''
}

export function normalizeCommand(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
}

type RecordResult = {
  id: string
  code?: string | null
  caseCode?: string | null
  caseId?: string
  detail?: string | null
  path?: string
}

const invalidIdentity = () => new Error('Kết quả tìm kiếm có mã hoặc phạm vi không hợp lệ.')

function projectRecord(id: unknown, project: unknown, projectId: string, detail?: string | null): RecordResult {
  if (!isId(id) || !isId(project) || !sameId(project, projectId)) throw invalidIdentity()
  return { id, detail }
}

function caseRecord(caseId: unknown, reportId: unknown, detail?: string | null): RecordResult {
  if (!isId(caseId) || !isId(reportId)) throw invalidIdentity()
  return { id: reportId, caseId, detail }
}

const withParams = (path: string, params: Record<string, string>) =>
  path + '?' + new URLSearchParams(params).toString()

export function uniqueExactResult(rows: RecordResult[], search: string, nextCursor?: string | null) {
  const key = search.trim().toLowerCase()
  const matches = rows.filter(row => (row.code && sameId(row.code, key)) || (row.caseCode && sameId(row.caseCode, key)) || sameId(row.id, key) || (row.caseId && (
    sameId(row.caseId, key) || /^[a-f\d]{32}$/.test(key) &&
      [row.caseId, row.id].some(id => id.replace(/-/g, '').toLowerCase() === key)
  )))
  return !nextCursor && matches.length === 1 ? matches[0] : undefined
}

export async function searchPaletteRecords(
  read: typeof readPm12, session: Pm12Session, projectId: string, type: SearchType,
  input: string, signal: AbortSignal,
) {
  const role = session[2]
  const search = input.trim()
  if (!isId(projectId) || !allowedSearchTypes(role).includes(type) || !search ||
      search.length > searchTypes[type].maxLength) {
    throw new Error('Phạm vi hoặc mã tìm kiếm không hợp lệ.')
  }

  const pm = role === 'PROJECT_MANAGER'
  const projectInput = { projectId, search, limit: pageSize }
  switch (type) {
    case 'task': {
      const page = await read('SearchOperationsTasks', projectInput, signal)
      return formatPage(page, row => {
        const result = projectRecord(row.taskId, row.projectId, projectId, row.crewName)
        result.code = row.taskCode
        const path = pm ? '/pm/field-tasks' : '/sup/field-tasks'
        return { ...result, path: withParams(path, { projectId, crewTaskId: result.id }) }
      })
    }
    case 'defect': {
      const page = await read('SearchOperationsDefects', projectInput, signal)
      return formatPage(page, row => {
        const result = projectRecord(row.defectId, row.projectId, projectId, row.typeName ?? row.typeCode)
        result.code = row.defectCode
        return { ...result, path: pm ? withParams('/pm/defects/' + result.id + '/verify', { projectId }) : undefined }
      })
    }
    case 'package': {
      const page = await read('SearchOperationsPackages', projectInput, signal)
      return formatPage(page, row => {
        const result = projectRecord(row.packageId, row.projectId, projectId)
        result.code = row.packageCode
        if (pm) return { ...result, path: withParams('/pm/proposals', { projectId, repairPackageId: result.id }) }
        if ((row.kind !== 'NORMAL' && row.kind !== 'FAST_TRACK_ONLY') || !row.state || !packageStates.has(row.state)) {
          return result
        }
        const section = row.kind === 'NORMAL' && row.state === 'SUBMITTED' ? 'proposals' : 'acceptance'
        return { ...result, path: withParams('/sup/' + section + '/' + result.id, { projectId, source: 'r4' }) }
      })
    }
    case 'mission': {
      const page = await read('searchProjectDroneMissions', projectInput, signal)
      return formatPage(page, row => {
        const result = projectRecord(row.missionId, row.projectId, projectId, row.operatorName)
        result.code = row.missionCode
        return { ...result, path: withParams('/pm/drone-mission/' + result.id, { mode: 'b6', projectId }) }
      })
    }
    case 'result': {
      const page = await read('SearchOperationsResults', projectInput, signal)
      return formatPage(page, row => {
        const result = projectRecord(row.resultId, row.projectId, projectId, row.crewName)
        return { ...result, code: row.resultCode, path: isId(row.taskId) ? withParams('/pm/fast-track', {
          projectId, view: 'results', resultTaskId: row.taskId, resultId: result.id,
        }) : undefined }
      })
    }
    case 'case': {
      if (pm) {
        const page = await read('searchProjectVerificationInbox', projectInput, signal)
        return formatPage(page, row => {
          const result = caseRecord(row.caseId, row.reportId, row.status)
          projectRecord(row.pointId, row.projectId, projectId)
          return { ...result, code: row.reportCode, caseCode: row.caseCode, path: !row.isHistorical && row.caseId && row.pointId
            ? withParams('/pm/ai-inbox', { projectId, caseId: row.caseId, reportId: result.id, pointId: row.pointId, record: 'operations' })
            : undefined }
        })
      }
      // Routing entries are unassigned. This company queue takes no project parameter.
      const page = await read('searchRoutingInbox', { search, limit: pageSize }, signal)
      return formatPage(page, row => {
        const result = caseRecord(row.caseId, row.reportId)
        return { ...result, code: row.reportCode, caseCode: row.caseCode, path: row.state === 'AWAITING_ROUTING' && row.caseId
          ? withParams('/sup/cases', { caseId: row.caseId, reportId: result.id, record: 'operations' })
          : undefined }
      })
    }
  }
}

function formatPage<T>(page: { items: T[] | null; nextCursor?: string | null }, map: (row: T) => RecordResult) {
  return { rows: (page.items ?? []).map(map), nextCursor: page.nextCursor }
}
