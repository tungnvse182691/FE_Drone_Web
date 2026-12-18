import type { RoutingOperationsItem, RoutingOperationsPage } from '@/api/pm12'
import { isCaseId } from '@/api/services/verificationCaseService'
import { inboxSortOptions } from '@/pages/(pm)/ai-review/caseSortOptions'

export const inboxPath = '/sup/cases'

// Mirrors RoutingMapRepository.NormalizeIdSearch at 54bf8afa.
export function validRoutingSearch(input: string) {
  const text = input.trim()
  return !text || (text.length <= 80 && (
    /^[A-HJ-NP-Z2-9]{5}$/i.test(text) || /^[a-f0-9]+$/i.test(text.replace(/-/g, ''))
  ))
}

export function inboxInput(text: string, sortValue: string | null) {
  const search = text.trim()
  const sort = inboxSortOptions.find(option => option.value === sortValue)?.value
  return { limit: 20, ...(search && { search }), ...(sort && { sort }) }
}

export function hrefWithSearch(path: string, params: URLSearchParams) {
  return params.size ? `${path}?${params}` : path
}

export function reportHref(caseId: string, reportId: string, filters: URLSearchParams) {
  const params = new URLSearchParams(filters)
  params.set('reportId', reportId)
  return hrefWithSearch(`${inboxPath}/${encodeURIComponent(caseId)}`, params)
}

type DispatchTarget = { redirect: string } | { caseId?: string; reportId: string | null; filters: URLSearchParams }

export function dispatchRoute(pathname: string, pathCaseId: string | undefined, params: URLSearchParams): DispatchTarget {
  const caseId = pathCaseId ?? params.get('caseId')
  const reportId = params.get('reportId')
  const filters = new URLSearchParams(params)
  for (const key of ['tab', 'caseId', 'reportId', 'pointId', 'record', 'historicalRecord']) filters.delete(key)

  // Case-only deep links and the history tab previously opened publication history.
  if (params.get('tab') === 'history' || (pathCaseId && reportId === null)) {
    const history = new URLSearchParams(filters)
    if (caseId) history.set('caseId', caseId)
    if (reportId) history.set('reportId', reportId)
    return { redirect: hrefWithSearch('/sup/history', history) }
  }

  if (!pathCaseId && caseId && reportId !== null) {
    return { redirect: reportHref(caseId, reportId, filters) }
  }
  if (pathname.toLowerCase().replace(/\/$/, '') === '/sup/ai-inbox') {
    return { redirect: hrefWithSearch(inboxPath, filters) }
  }
  return { caseId: pathCaseId, reportId, filters }
}

export type InboxRow = RoutingOperationsItem & { caseId: string; reportId: string }

export function reportKey(caseId: string, reportId: string) {
  return `${caseId.toLowerCase()}:${reportId.toLowerCase()}`
}

export function inboxRows(pages: readonly RoutingOperationsPage[]) {
  const rows = new Map<string, InboxRow>()
  for (const page of pages) {
    for (const row of page.items ?? []) {
      const { caseId, reportId } = row
      if (!isCaseId(caseId) || !isCaseId(reportId) || row.state !== 'AWAITING_ROUTING') return null
      const key = reportKey(caseId, reportId)
      if (!rows.has(key)) rows.set(key, { ...row, caseId, reportId })
    }
  }
  return [...rows.values()]
}
