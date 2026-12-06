import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { caseReportService, type CaseReportEvidence } from './caseReportService'

export const caseReportQuery = (epoch: number, caseId?: string, version?: string) => queryOptions({
  queryKey: ['case-reports', epoch, caseId, version || undefined] as const,
  queryFn: ({ signal }) => caseReportService.read(caseId!, signal),
  enabled: !!caseId,
})

export const caseReportPhotoQuery = (epoch: number, caseId: string, reportId?: string, evidence?: CaseReportEvidence) => queryOptions({
  queryKey: ['case-report-photo', epoch, caseId, reportId, evidence?.evidenceId, evidence?.fileId, evidence?.fileVersion, evidence?.contentPath] as const,
  queryFn: ({ signal }) => caseReportService.image(caseId, reportId!, evidence!, signal),
  enabled: !!(reportId && evidence),
  staleTime: evidence?.fileVersion ? 600_000 : 30_000,
  meta: { image: true },
})

export function resetCaseReportMembership(client: QueryClient, epoch: number, caseIds: readonly string[]) {
  return client.resetQueries({ predicate: ({ queryKey: [resource, scope, caseId] }) =>
    (resource === 'case-reports' || resource === 'case-report-photo') &&
    scope === epoch && typeof caseId === 'string' && caseIds.includes(caseId),
  })
}

export function refreshCaseInbox(client: QueryClient, queryKey: readonly ['case-inbox', string], patch?: () => void) {
  // Cancel synchronously before applying the readback or starting a fresh GET.
  void client.cancelQueries({ queryKey })
  patch?.()
  return client.invalidateQueries({ queryKey }, { cancelRefetch: false })
}
