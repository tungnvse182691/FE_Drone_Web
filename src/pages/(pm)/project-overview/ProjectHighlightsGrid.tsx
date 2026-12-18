import { displayKm } from '../../../utils/projectDistanceDisplay'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import React from 'react'
import { CalendarDays, Route, TriangleAlert, Wrench } from 'lucide-react'
import { HubProject } from '../projects/types'

interface ProjectHighlightsGridProps {
  project: HubProject
}

export const ProjectHighlightsGrid: React.FC<ProjectHighlightsGridProps> = ({
  project,
}) => {
  const warrantyReady = hasWarrantyData(project)
  return (
    <section aria-label="Chỉ số dự án" className="office-panel office-metrics">
      <article>
        <span>Thời hạn bảo hành</span><CalendarDays size={18} aria-hidden="true" />
        <strong>{warrantyReady ? `Còn ${project.days_remaining} ngày` :
          project.warranty_read_error ? 'Không tải được' : project.warranty_message || 'Chưa có dữ liệu'}</strong>
        {warrantyReady && <>
          <small>{project.warranty_passed_percent}% đã qua · {project.warranty_end_date}</small>
          <progress aria-label="Thời hạn đã qua" max={100} value={project.warranty_passed_percent} />
        </>}
      </article>
      <article>
        <span>Chiều dài tuyến</span><Route size={18} aria-hidden="true" />
        <strong>{Number.isFinite(project.length_km) ? displayKm(project.length_km!) :
          project.geometry_read_error ? 'Không tải được' : 'Chưa có dữ liệu'}</strong>
        <small>{[project.stationing_text, project.kml_status].filter(Boolean).join(' · ')}</small>
      </article>
      <article>
        <span>Khiếm khuyết mở</span><TriangleAlert size={18} aria-hidden="true" />
        <strong>{Number.isFinite(project.open_defects) ? project.open_defects : 'Chưa có số liệu'}</strong>
      </article>
      <article>
        <span>Gói sửa chữa</span><Wrench size={18} aria-hidden="true" />
        <strong>{Number.isFinite(project.repair_packages) ? project.repair_packages : 'Chưa có số liệu'}</strong>
      </article>
    </section>
  )
}
