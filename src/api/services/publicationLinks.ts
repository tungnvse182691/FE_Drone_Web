import { mapConcurrent } from '../../utils/mapConcurrent'
import { surveyService } from './surveyService'

// Case.defectIds may be empty even after a REPORT decision has created or linked a defect.
export async function readPublicationLinks(project: string, reports: string[], signal?: AbortSignal) {
  const links = await mapConcurrent(reports, 4, async report => {
    const decision = await surveyService.getCurrentCandidateDecision(project, 'REPORT', report, signal)
    return [report, decision?.defectId ?? null] as const
  }, signal)
  return new Map(links)
}

export function commonPublicationDefect(links: Map<string, string | null>, reports: string[]) {
  const id = links.get(reports[0])
  return id && reports.every(report => links.get(report) === id) ? id : undefined
}
