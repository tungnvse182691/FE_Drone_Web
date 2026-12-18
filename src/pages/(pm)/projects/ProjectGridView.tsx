import { ArrowUpRight, ChevronRight, FolderOpen, Map } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ProjectFacts, projectWarrantyDate } from './ProjectFacts'
import { projectClosureAction } from './projectClosureQuery'
import type { HubProject } from './types'

interface ProjectGridViewProps {
  filteredProjects: HubProject[]
  mapProjectId?: string
  onShowMap: (projectId: string) => void
  isSupervisor: boolean
  catalogReturn: string
  onNavigateAlignment: (projectId: string) => void
  onOpenDetails: (project: HubProject, trigger: HTMLButtonElement) => void
  onOpenCloseModal?: (project: HubProject) => void
  onOpenEditModal?: (project: HubProject) => void
}

export function ProjectGridView({
  filteredProjects, mapProjectId, onShowMap, isSupervisor, catalogReturn, onNavigateAlignment, onOpenDetails, onOpenCloseModal, onOpenEditModal,
}: ProjectGridViewProps) {
  const base = isSupervisor ? '/sup' : '/pm'
  const projectPath = (id: string) => base + '/projects/' + encodeURIComponent(id)

  if (!filteredProjects.length) return null
  return (
    <>
      <div className="office-column-label office-card-heading" aria-hidden="true"><span className="office-stt pm-stt">STT</span></div>
      <div className="office-catalog-records" role="list">
        {filteredProjects.map((project, index) => {
          const mapButton = (
            <button type="button" className="office-project-icon catalog-map-trigger"
              title="Xem trên bản đồ" aria-label={`Xem ${project.name} trên bản đồ`}
              aria-controls="catalog-project-map" aria-pressed={mapProjectId === project.id}
              onClick={() => onShowMap(project.id)}>
              {isSupervisor ? <Map size={16} aria-hidden="true" /> : <FolderOpen size={18} aria-hidden="true" />}
            </button>
          )
          const closeAction = isSupervisor && onOpenCloseModal && projectClosureAction(project)
          if (isSupervisor) return <article className="office-project-entry office-catalog-supervisor-row" key={project.id} role="listitem">
            <Link className="office-catalog-supervisor-link work-row" to={projectPath(project.id)} state={{ catalogReturn }}>
              <span className="office-stt pm-stt" aria-label={'STT ' + (index + 1)}>{String(index + 1).padStart(2, '0')}</span>
              <span className="office-catalog-supervisor-copy office-work-copy">
                <strong>{project.name}</strong>
                <small>{[project.code, project.stationing_text].filter(Boolean).join(' · ')}</small>
                <small>PM · {project.server_facts?.primaryError ? 'Không tải được' : project.pm_name || 'Chưa phân công'}</small>
                <small>Bảo hành đến {projectWarrantyDate(project)}</small>
              </span>
              <span className="office-short-label office-work-status" data-status={project.operationalClosure === 'CONFIRMED' ? 'CLOSED' : project.status}>{project.operationalClosure === 'CONFIRMED' ? 'Đã đóng vận hành' : project.status_label}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
            <div className="office-line office-catalog-supervisor-actions">
              {mapButton}
              <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                onClick={event => onOpenDetails(project, event.currentTarget)}>Chi tiết dự án</Button>
              {onOpenEditModal && <Button type="button" size="sm" variant="ghost"
                onClick={() => onOpenEditModal(project)} aria-label={'Sửa dự án ' + project.code}>Sửa</Button>}
              {closeAction && onOpenCloseModal && <Button type="button" size="sm" variant="danger"
                onClick={() => onOpenCloseModal(project)}>{closeAction}</Button>}
            </div>
          </article>
          return <article className="office-project-entry office-numbered-card" key={project.id} role="listitem">
            <span className="office-stt pm-stt" aria-label={'STT ' + (index + 1)}>{String(index + 1).padStart(2, '0')}</span>
            <div className="min-w-0">
              <ProjectFacts project={project} mapButton={mapButton} />
              <div className="office-line">
                <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                  onClick={event => onOpenDetails(project, event.currentTarget)}>Chi tiết dự án</Button>
                <Link className="btn office-ghost" to={projectPath(project.id)} state={{ catalogReturn }}>
                  {project.status === 'CLOSED' ? 'Tra cứu hồ sơ lưu trữ' : 'Tổng quan'} <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
                {project.status === 'PENDING_ALIGNMENT' && <Button type="button" size="sm" variant="ghost"
                  onClick={() => onNavigateAlignment(project.id)}>Xem thiết lập tuyến</Button>}
              </div>
            </div>
          </article>
        })}
      </div>
    </>
  )
}
