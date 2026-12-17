import type { RoutingCandidate, verificationCaseService } from '../../api/services/verificationCaseService'

export type DispatchReading = Awaited<ReturnType<typeof verificationCaseService.routing>>

export function chooseCandidate(reading: DispatchReading, candidate: RoutingCandidate) {
  const { caseId, reportId, evaluationVersion } = reading.data
  return { caseId, reportId, evaluationVersion, etag: reading.etag, projectId: candidate.projectId, routeId: candidate.routeId }
}

export function selectedCandidate(reading?: DispatchReading, choice?: ReturnType<typeof chooseCandidate>) {
  if (!reading || !choice || reading.etag !== choice.etag || reading.data.caseId !== choice.caseId ||
    reading.data.reportId !== choice.reportId || reading.data.evaluationVersion !== choice.evaluationVersion) return
  return reading.data.candidates.find(candidate =>
    candidate.eligible === true && candidate.projectId === choice.projectId && candidate.routeId === choice.routeId)
}

export function reporterLocation(point?: { longitude?: number | null; latitude?: number | null }): [number, number] | undefined {
  if (!point) return
  const { longitude, latitude } = point
  if (typeof longitude === 'number' && typeof latitude === 'number' &&
    Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90) return [longitude, latitude]
}

export function readDecisionRecovery(status?: number) {
  if (status === 401 || status === 403 || status === 404) return 'access'
  if (status === 409 || status === 412 || status === 428) return 'refresh'
  return 'retry'
}
