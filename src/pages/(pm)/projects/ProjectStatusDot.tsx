import { Tooltip } from '../../../components/arc/tooltip/tooltip'
import { projectClosureLabel } from './projectClosureQuery'
import type { HubProject } from './types'

export function ProjectStatusDot({ project }: { project: HubProject }) {
  const closed = project.operationalClosure === 'CONFIRMED' || project.status === 'CLOSED'
  const color = closed ? 'bg-[var(--text-muted)]'
    : project.status === 'NEAR_EXPIRY' ? 'bg-[var(--danger)]'
    : project.status === 'PENDING_ALIGNMENT' ? 'bg-[var(--warning)]'
    : 'bg-[var(--success)]'
  const label = (project.operationalClosure !== 'UNKNOWN' ? projectClosureLabel(project.operationalClosure) : undefined)
    ?? project.status_label

  return <Tooltip content={label}>
    <span role="img" aria-label={label} tabIndex={0} className="inline-flex size-5 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-[var(--accent-ink)]">
      <span aria-hidden="true" className={`size-2.5 rounded-full ${color}`} />
    </span>
  </Tooltip>
}
