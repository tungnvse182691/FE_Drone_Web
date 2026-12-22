import { Link } from 'react-router-dom'
import type { SurveyScopeIssue } from '../../../utils/surveyScope'

/** IDs are navigation keys; never fabricate a business code from a UUID. */
export function SurveyScopeLinks({ issue }: { issue: SurveyScopeIssue | null }) {
  if (!issue?.links.length) return null
  return <div className="flex flex-wrap gap-3">{issue.links.map(link => <Link key={link.kind + link.id}
    className="text-xs underline text-[var(--accent-ink)]"
    to={'/pm/surveys?surveyRecordId=' + encodeURIComponent(link.id) + '&surveyRecordKind=' + link.kind}>
    {link.kind === 'PLAN' ? 'Mở kế hoạch nguồn' : 'Mở nhiệm vụ nguồn'}
  </Link>)}</div>
}
