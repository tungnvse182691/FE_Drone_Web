import type { TriageCase } from '../types/domain'

// Case.reportIds references its active Report intake. Linked Defects and
// verification methods describe what happened after the report was received.
export function hasCitizenIntake(item: Pick<TriageCase, 'report_ids'>): boolean {
  return !!item.report_ids?.length
}
