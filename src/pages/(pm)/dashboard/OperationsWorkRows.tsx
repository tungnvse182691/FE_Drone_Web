import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CrewPreview } from '../../../components/ui/CrewPreview'
import { isCrewWork, kindNames, missionResources, officeTimeZone, scheduleCode, sourceNames, stateNames, workDestination, type DashboardItem, type OfficeRole } from './operationsDashboardModel'

const dueTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: officeTimeZone,
})



export function WorkRows({ items, role, projectNames, onClock }: {
  items: readonly DashboardItem[]
  role: OfficeRole
  projectNames: ReadonlyMap<string, string>
  onClock?: (projectId: string, clockId: string) => void
}) {
  return <>
    <div className="operations-column-label">STT</div>
    <ol className="operations-rows">
      {items.map((item, index) => {
        const { id, sourceKind, state, kind, projectId, dueAt } = item
        const destination = workDestination(role, item)
        const clock = role === 'pm' && sourceKind === 'DEADLINE_CLOCK' && projectId && id
        const overdue = 'overdue' in item && item.overdue === true
        const title = item.title?.trim() || (kindNames[kind ?? ''] ?? sourceNames[sourceKind ?? ''] ?? 'Công việc')
        const project = projectNames.get(projectId?.toLowerCase() ?? '')
        const code = scheduleCode(item)
        const mission = missionResources(item)
        const content = <>
          <span className="operations-row-number pm-stt">{String(index + 1).padStart(2, '0')}</span>
          <span className="operations-row-copy">
            <strong>{title}</strong>
            {code && !title.includes(code) && <small className="font-mono">{code}</small>}
            {project && <small>{project}</small>}
            {item.crewName && <small>{item.crewName}</small>}
            {mission?.operatorName && <small>Người bay · {mission.operatorName}</small>}
            {mission?.droneName && <small>Drone · {mission.droneName}</small>}
          </span>
          {projectId && isCrewWork(item) && <CrewPreview projectId={projectId} evidence={item.previewEvidence} />}
          <span className="operations-row-state">
            {overdue && <b className="operations-overdue-text">Quá hạn</b>}
            {dueAt && Number.isFinite(Date.parse(dueAt)) && <time dateTime={dueAt}>{dueTime.format(new Date(dueAt))}</time>}
            {state && <small className="operations-row-status">{stateNames[state] ?? state}</small>}
          </span>
          {role === 'pm' && (destination || clock) && <ChevronRight size={16} aria-hidden="true" />}
        </>
        return <li key={JSON.stringify([projectId, sourceKind, id])} data-overdue={overdue} data-crew-preview={isCrewWork(item) || undefined}>
          {destination ? <Link className="operations-row work-row" to={destination}>{content}</Link>
            : clock && onClock ? <button type="button" className="operations-row work-row" onClick={() => onClock(projectId, id)}>{content}</button>
              : <div className="operations-row work-row">{content}</div>}
        </li>
      })}
    </ol>
  </>
}
