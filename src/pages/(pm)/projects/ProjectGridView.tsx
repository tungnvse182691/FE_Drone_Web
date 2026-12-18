import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ProjectFacts } from './ProjectFacts'
import { projectClosureAction } from './projectClosureQuery'
import type { HubProject } from './types'

interface ProjectGridViewProps {
  filteredProjects: HubProject[]
  isSupervisor: boolean
  catalogReturn: string
  onNavigateAlignment: (projectId: string) => void
  onOpenDetails: (project: HubProject, trigger: HTMLButtonElement) => void
  onOpenCloseModal?: (project: HubProject) => void
  onOpenEditModal?: (project: HubProject) => void
}

export function ProjectGridView({
  filteredProjects, isSupervisor, catalogReturn, onNavigateAlignment, onOpenDetails, onOpenCloseModal, onOpenEditModal,
}: ProjectGridViewProps) {
  const base = isSupervisor ? '/sup' : '/pm'
  const projectPath = (id: string) => base + '/projects/' + encodeURIComponent(id)

  if (!filteredProjects.length) return null
  return (
    <section className="office-panel" aria-labelledby="office-catalog-heading">
      <div className="section-head">
        <h2 id="office-catalog-heading">{isSupervisor ? 'Dự án' : 'Dự án đã bàn giao'}</h2>
      </div>
      <div className="office-column-label office-card-heading" aria-hidden="true"><span className="office-stt pm-stt">STT</span></div>
      <div className="office-catalog-records" role="list">
        {filteredProjects.map((project, index) => {
          const closeAction = isSupervisor && onOpenCloseModal && projectClosureAction(project)
          if (isSupervisor) return <article className="office-project-entry office-catalog-supervisor-row" key={project.id} role="listitem">
            <Link className="office-catalog-supervisor-link" to={projectPath(project.id)} state={{ catalogReturn }}>
              <span className="office-stt pm-stt" aria-label={'STT ' + (index + 1)}>{String(index + 1).padStart(2, '0')}</span>
              <span className="office-catalog-supervisor-copy">
                <strong>{project.name}</strong>
                <small>{[project.code, project.stationing_text].filter(Boolean).join(' · ')}</small>
                <small>PM · {project.server_facts?.primaryError ? 'Không tải được' : project.pm_name || 'Chưa phân công'}</small>
                <small>Bảo hành đến {project.warranty_read_error ? 'Không tải được' : project.warranty_end_date || 'Chưa cập nhật'}</small>
              </span>
              <span className="office-short-label">{project.operationalClosure === 'CONFIRMED' ? 'Đã đóng vận hành' : project.status_label}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
            <div className="office-line office-catalog-supervisor-actions">
              <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                onClick={event => onOpenDetails(project, event.currentTarget)}>Chi tiết dự án</Button>
              {onOpenEditModal && <Button type="button" size="sm" variant="ghost"
                onClick={() => onOpenEditModal(project)} aria-label={'Sửa dự án ' + project.code}>Sửa</Button>}
              {closeAction && onOpenCloseModal && <Button type="button" size="sm" variant="danger"
                onClick={() => onOpenCloseModal(project)}>{closeAction}</Button>}
            </div>
          </article>
          return <article className="office-project-entry office-numbered-card" key={project.id} role="listitem">
            <span className="office-stt pm-stt" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
            <div className="min-w-0">
              <ProjectFacts project={project} />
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
    </section>
  )
}
