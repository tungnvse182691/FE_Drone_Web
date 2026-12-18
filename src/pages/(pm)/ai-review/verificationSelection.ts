import type { VerificationOperationsItem } from '../../../api/pm12'

export function activeVerificationPoint(rows: readonly VerificationOperationsItem[] | undefined,
  projectId: string, caseId: string, reportId: string, pointId: string) {
  const matches = rows?.filter(row => !row.isHistorical && row.projectId === projectId &&
    row.caseId === caseId && row.reportId === reportId && row.pointId === pointId)
  return matches?.length === 1 ? matches[0] : undefined
}
