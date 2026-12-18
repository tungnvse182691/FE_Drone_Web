import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { OperationsPriorityItem } from '../../../api/pm12'
import { CrewPreview } from '../../../components/ui/CrewPreview'
import { isCrewWork, kindNames, officeTimeZone, scheduleCode, sourceNames, stateNames, workDestination } from '../../(pm)/dashboard/operationsDashboardModel'

const dueTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: officeTimeZone,
})

export function DashboardPriorityRows({ items, projectNames }: {
  items: readonly OperationsPriorityItem[]
  projectNames: ReadonlyMap<string, string>
}) {
  return <>
    <div className="operations-column-label">STT</div>
    <ol className="operations-rows">
      {items.map((item, index) => {
        const { id, projectId, sourceKind, kind, state, dueAt } = item
        // Deadline clocks may target a repair item, so only package rows take a package-detail link.
        const isPlan = sourceKind === 'REPAIR_PACKAGE' && state === 'SUBMITTED'
        const isCloseout = sourceKind === 'REPAIR_PACKAGE' && state === 'DISPATCHED'
        const destination = workDestination('sup', item) ?? (projectId ? '/sup/projects/' + encodeURIComponent(projectId) : undefined)
        const title = item.title?.trim() || (isPlan ? 'Duyệt kế hoạch sửa chữa' : isCloseout ? 'Nghiệm thu gói sửa chữa'
          : kindNames[kind ?? ''] ?? sourceNames[sourceKind ?? ''] ?? 'Công việc')
        const project = projectNames.get(projectId?.toLowerCase() ?? '')
        const code = scheduleCode(item)
        const due = dueAt && Number.isFinite(Date.parse(dueAt)) ? dueAt : undefined
        const context = [project, item.crewName].filter(Boolean).join(' · ')
        const content = <>
          <span className="operations-row-number pm-stt">{String(index + 1).padStart(2, '0')}</span>
          <span className="operations-row-copy">
            <strong>{title}</strong>
            {(code || context || due) && <small className="sup-work-context">
              {code && !title.includes(code) && <span className="font-mono">{code}</span>}
              {context && <span>{context}</span>}
              {due && <time dateTime={due}>{dueTime.format(new Date(due))}</time>}
            </small>}
          </span>
          {projectId && isCrewWork(item) && <CrewPreview projectId={projectId} evidence={item.previewEvidence} />}
          <span className="operations-row-state">
            {item.overdue && <b className="operations-overdue-text">Quá hạn</b>}
            {(isPlan || isCloseout || state) && <small className="operations-row-status">
              {isPlan ? 'Chờ duyệt' : isCloseout ? 'Chờ nghiệm thu' : stateNames[state ?? ''] ?? state}
            </small>}
          </span>
          {destination && <ChevronRight size={16} aria-hidden="true" />}
        </>
        return <li key={JSON.stringify([projectId, sourceKind, id])} data-overdue={item.overdue === true}
          data-crew-preview={isCrewWork(item) || undefined}>
          {destination ? <Link className="operations-row sg-list-row" to={destination}>{content}</Link>
            : <div className="operations-row sg-list-row">{content}</div>}
        </li>
      })}
    </ol>
  </>
}
