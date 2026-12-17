import type { Pm12Session } from '../pm12'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { caseReportService, type CaseReportEvidence, type CaseReportSort } from './caseReportService'

export const caseReportQuery = (epoch: number, caseId?: string, version?: string) => queryOptions({
  queryKey: ['case-reports', epoch, caseId, version || undefined] as const,
  queryFn: ({ signal }) => caseReportService.read(caseId!, signal),
  enabled: !!caseId,
})

export const caseReportProgressQuery = (
  session: Pm12Session, caseId: string, projectScope: string | undefined, search: string, cursor?: string, sort?: CaseReportSort,
) => queryOptions({
  queryKey: ['case-reports', session[0], caseId, 'progress', session, projectScope, search, cursor, sort] as const,
  queryFn: ({ signal }) => caseReportService.readPage(caseId, { search, cursor, sort }, signal),
  staleTime: 0,
})

export async function refreshCaseReportProgress(client: QueryClient, epoch: number, caseIds?: readonly string[]) {
  const filters = {
    predicate: ({ queryKey: [resource, scope, caseId] }: { queryKey: readonly unknown[] }) =>
      resource === 'case-reports' && scope === epoch &&
      (caseIds === undefined || typeof caseId === 'string' && caseIds.includes(caseId)),
  }
  await client.cancelQueries(filters)
  await client.invalidateQueries(filters)
}

export const caseReportPhotoQuery = (epoch: number, caseId: string, reportId?: string, evidence?: CaseReportEvidence) => queryOptions({
  queryKey: ['case-report-photo', epoch, caseId, reportId, evidence?.evidenceId, evidence?.fileId, evidence?.fileVersion, evidence?.contentPath] as const,
  queryFn: ({ signal }) => caseReportService.image(caseId, reportId!, evidence!, signal),
  enabled: !!(reportId && evidence),
  staleTime: evidence?.fileVersion ? 600_000 : 30_000,
  meta: { image: true },
})

export function resetCaseReportMembership(client: QueryClient, epoch: number, caseIds: readonly string[]) {
  return client.resetQueries({ predicate: ({ queryKey: [resource, scope, caseId] }) =>
    (resource === 'case-reports' || resource === 'case-report-photo' || resource === 'case-reporter-photo') &&
    scope === epoch && typeof caseId === 'string' && caseIds.includes(caseId),
  })
}

export function refreshCaseInbox(client: QueryClient, queryKey: readonly ['case-inbox', string], patch?: () => void) {
  // Cancel synchronously before applying the readback or starting a fresh GET.
  void client.cancelQueries({ queryKey })
  patch?.()
  return client.invalidateQueries({ queryKey }, { cancelRefetch: false })
}
