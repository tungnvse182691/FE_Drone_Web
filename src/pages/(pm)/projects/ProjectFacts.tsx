import { FolderOpen } from 'lucide-react'
import { Pill } from '../../../components/ui/PanelKit'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { ProjectLegalHoldBadge } from './ProjectLegalHoldBadge'
import { projectClosureLabel } from './projectClosureQuery'
import type { HubProject } from './types'

export function projectWarrantyDate(project: HubProject) {
  if (project.warranty_read_error) return 'Không tải được'
  return project.warranty_end_date?.replace(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/, '$3/$2/$1') || 'Chưa cập nhật'
}

export function ProjectFacts({ project, showName = true, showIcon = true, mapButton }: {
  project: HubProject
  showName?: boolean
  showIcon?: boolean
  mapButton?: React.ReactNode
}) {
  const closed = project.operationalClosure === 'CONFIRMED' || project.status === 'CLOSED'
  const closureLabel = project.operationalClosure === 'UNKNOWN'
    ? undefined : projectClosureLabel(project.operationalClosure)
  const tone = closed || project.status === 'UNKNOWN' ? 'neutral'
    : project.status === 'ACTIVE' ? 'ok' : project.status === 'NEAR_EXPIRY' ? 'bad' : 'warn'

  return <>
    <div className="office-line office-project-identity">
      <div className="office-line min-w-0">
        {mapButton ?? (showIcon && <span className="office-project-icon" aria-hidden="true"><FolderOpen size={18} /></span>)}
        <div className="min-w-0">
          {showName && <h3>{project.name}</h3>}
          <span className="office-record-code">{project.code}</span>
        </div>
      </div>
      <div className="office-line">
        <Pill tone={tone}>{closureLabel ?? project.status_label}</Pill>
        <ProjectLegalHoldBadge projectId={project.id} />
      </div>
    </div>
    <dl className="office-project-facts">
      <div><dt>Tuyến</dt><dd>{project.stationing_text || 'Chưa cập nhật'}</dd></div>
      <div><dt>Chiều dài</dt><dd>{typeof project.length_km === 'number' && Number.isFinite(project.length_km)
        ? displayKm(project.length_km) : project.geometry_read_error ? 'Không tải được' : 'Chưa cập nhật'}</dd></div>
      <div><dt>Bảo hành đến</dt><dd>{projectWarrantyDate(project)}</dd></div>
    </dl>
  </>
}
