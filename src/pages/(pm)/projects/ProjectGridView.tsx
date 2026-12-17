import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ProjectFacts } from './ProjectFacts'
import { projectClosureAction } from './projectClosureQuery'
import type { HubProject } from './types'

interface ProjectGridViewProps {
  filteredProjects: HubProject[]
  isSupervisor: boolean
  onNavigateAlignment: (projectId: string) => void
  onOpenDetails: (project: HubProject, trigger: HTMLButtonElement) => void
  onOpenCloseModal?: (project: HubProject) => void
  onOpenEditModal?: (project: HubProject) => void
}

export function ProjectGridView({
  filteredProjects, isSupervisor, onNavigateAlignment, onOpenDetails, onOpenCloseModal, onOpenEditModal,
}: ProjectGridViewProps) {
  const base = isSupervisor ? '/sup' : '/pm'
  const projectPath = (id: string) => base + '/projects/' + encodeURIComponent(id)

  if (!filteredProjects.length) return null
  return (
    <section className="office-panel" aria-labelledby="office-catalog-heading">
      <div className="section-head">
        <h2 id="office-catalog-heading">{isSupervisor ? 'Dự án trong phạm vi' : 'Dự án đã bàn giao'}</h2>
      </div>
      <div className="office-column-label office-card-heading" aria-hidden="true"><span className="office-stt">STT</span></div>
      <div className="office-catalog-records" role="list">
        {filteredProjects.map((project, index) => {
          const closeAction = isSupervisor && onOpenCloseModal && projectClosureAction(project)
          return <article className="office-project-entry office-numbered-card" key={project.id} role="listitem">
            <span className="office-stt font-mono" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
            <div className="min-w-0">
              <ProjectFacts project={project} />
              <div className="office-line">
                <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                  onClick={event => onOpenDetails(project, event.currentTarget)}>Chi tiết dự án</Button>
                <Link className="rg-btn office-ghost" to={projectPath(project.id)}>
                  {project.status === 'CLOSED' ? 'Tra cứu hồ sơ lưu trữ' : 'Tổng quan'} <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
                {project.status === 'PENDING_ALIGNMENT' && <Button type="button" size="sm" variant="ghost"
                  onClick={() => onNavigateAlignment(project.id)}>Xem thiết lập tuyến</Button>}
                {isSupervisor && onOpenEditModal && <Button type="button" size="sm" variant="ghost"
                  onClick={() => onOpenEditModal(project)} aria-label={'Sửa dự án ' + project.code}>Sửa dự án</Button>}
                {closeAction && onOpenCloseModal && <Button type="button" size="sm" variant="danger"
                  onClick={() => onOpenCloseModal(project)}>{closeAction}</Button>}
              </div>
            </div>
          </article>
        })}
      </div>
    </section>
  )
}
