import type { OperationsDefect, Pm12Input } from '../../api/pm12'

export type DefectRecord = OperationsDefect & { defectId: string }

export function defectRequest(projectId: string, params: URLSearchParams): Pm12Input<'SearchOperationsDefects'> {
  const read = (key: string) => params.get(key)?.trim().slice(0, 255) || undefined
  const routeId = read('routeId')
  const sort = read('sort')
  return {
    projectId, routeId, roadSectionId: read('roadSectionId'), search: read('defectSearch'),
    typeCode: read('typeCode'), severity: read('severity'), status: read('status'), limit: 25,
    sort: sort === 'codeDesc' || sort === 'severityAsc' || sort === 'severityDesc' ||
      (routeId && (sort === 'fromMAsc' || sort === 'fromMDesc')) ? sort : 'codeAsc',
  }
}

export function projectDefects(projectId: string, items: OperationsDefect[]) {
  const records = new Map<string, DefectRecord>()
  for (const item of items) {
    if (item.defectId && item.projectId?.toLowerCase() === projectId.toLowerCase()) {
      records.set(item.defectId.toLowerCase(), { ...item, defectId: item.defectId })
    }
  }
  return records
}
