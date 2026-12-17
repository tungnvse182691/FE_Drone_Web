import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { ProjectFacts } from './ProjectFacts'
import type { HubProject } from './types'

export function ProjectDetailsDialog({ detail, isSupervisor, catalogReturn, onClose, onShowMap }: {
  detail: HubProject
  isSupervisor: boolean
  catalogReturn: string
  onClose: () => void
  onShowMap?: (id: string) => void
}) {
  const base = isSupervisor ? '/sup' : '/pm'
  const projectPath = base + '/projects/' + encodeURIComponent(detail.id)
  return (
    <AppDialog open title={detail.name} className="office-project-dialog" onOpenChange={open => { if (!open) onClose() }}>
      <div className="office-project-entry">
        <ProjectFacts project={detail} showName={false} showIcon={false} />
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
          <Link className="rg-btn" to={projectPath + '/alignment'}>Tim tuyến</Link>
          {!isSupervisor && <Link className="rg-btn" to={'/pm/field-tasks?' + new URLSearchParams({ projectId: detail.id, view: 'policy' })}>Chính sách</Link>}
          <Link className="rg-btn" to={base + '/personnel?' + new URLSearchParams({ projectId: detail.id })}>Nhân sự</Link>
          <Link className="rg-btn" to={projectPath + '#project-records'} state={{ catalogReturn }}>Hồ sơ</Link>
          {onShowMap && <Button type="button" size="sm" variant="secondary"
            onClick={() => onShowMap(detail.id)}>Bản đồ tuyến</Button>}
        </nav>
      </div>
    </AppDialog>
  )
}
