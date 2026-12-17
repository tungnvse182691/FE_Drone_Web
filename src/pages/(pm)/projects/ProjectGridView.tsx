import { useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { ProjectFacts } from './ProjectFacts'
import { projectClosureAction } from './projectClosureQuery'
import type { HubProject } from './types'

interface ProjectGridViewProps {
  filteredProjects: HubProject[]
  isSupervisor: boolean
  onNavigateAlignment: (projectId: string) => void
  onShowMap: (projectId: string) => void
  onOpenCloseModal?: (project: HubProject) => void
  onOpenEditModal?: (project: HubProject) => void
}

export function ProjectGridView({
  filteredProjects, isSupervisor, onNavigateAlignment, onShowMap, onOpenCloseModal, onOpenEditModal,
}: ProjectGridViewProps) {
  const [detailId, setDetailId] = useState('')
  const trigger = useRef<HTMLButtonElement | null>(null)
  const detail = filteredProjects.find(project => project.id === detailId)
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
                  onClick={event => { trigger.current = event.currentTarget; setDetailId(project.id) }}>Chi tiết dự án</Button>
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
      {detail && <AppDialog open title={detail.name} onOpenChange={open => {
        if (!open) {
          setDetailId('')
          requestAnimationFrame(() => trigger.current?.focus())
        }
      }}>
        <div className="office-project-entry">
          <ProjectFacts project={detail} showName={false} />
          <dl className="office-project-facts">
            <div><dt>Địa bàn</dt><dd>{detail.region || detail.location_detail || 'Chưa thiết lập địa bàn'}</dd></div>
            <div><dt>Lỗi mở</dt><dd>{Number.isFinite(detail.open_defects) ? detail.open_defects : 'Chưa cập nhật'}</dd></div>
            <div><dt>PM chính</dt><dd>{detail.server_facts?.primaryError ? 'Không tải được' : detail.pm_name || 'Chưa phân công'}</dd></div>
            <div><dt>Tiến độ bảo hành</dt><dd>{hasWarrantyData(detail)
              ? `${detail.warranty_passed_percent}% · Còn ${detail.days_remaining} ngày`
              : detail.warranty_read_error ? 'Không tải được' : detail.warranty_message || 'Chưa có dữ liệu'}</dd></div>
            <div><dt>Gói sửa chữa</dt><dd>{Number.isFinite(detail.repair_packages) ? detail.repair_packages : 'Chưa cập nhật'}</dd></div>
          </dl>
          <nav className="office-line" aria-label="Truy cập nhanh">
            <Link className="rg-btn" to={projectPath(detail.id) + '/alignment'}>Tim tuyến</Link>
            {!isSupervisor && <Link className="rg-btn" to={'/pm/field-tasks?' + new URLSearchParams({ projectId: detail.id, view: 'policy' })}>Chính sách</Link>}
            <Link className="rg-btn" to={base + '/personnel?' + new URLSearchParams({ projectId: detail.id })}>Nhân sự</Link>
            <Link className="rg-btn" to={projectPath(detail.id)}>Hồ sơ dự án</Link>
            <Button type="button" size="sm" variant="secondary" onClick={() => {
              setDetailId('')
              onShowMap(detail.id)
            }}>Bản đồ tuyến</Button>
          </nav>
        </div>
      </AppDialog>}
    </section>
  )
}
