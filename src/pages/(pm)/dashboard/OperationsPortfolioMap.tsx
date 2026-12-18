import { businessLabel } from '../../../lib/businessLabel'
import { useCallback, useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { OperationsProjectTotals, Pm12Session } from '../../../api/pm12'
import { projectNavigationPath } from '../../../components/layout/officeProjectScope'
import type { ViewportRoute } from '../../../api/services/operationsViewportService'
import { isMapPosition } from '../alignment/operationsMapGeometry'
import { ViewportOperationsMap } from '../project-overview/ViewportOperationsMap'
import { officePath, routeWarranties, type OfficeRole } from './operationsDashboardModel'

const warrantyStatuses: Record<string, string> = { ACTIVE: 'Đang bảo hành', EXPIRED: 'Hết hạn', PENDING: 'Chưa hiệu lực' }

function warrantyLabel(scope: string, section?: number) {
  return scope === 'PROJECT' ? 'Toàn dự án' : scope === 'ROAD_SECTION'
    ? section ? 'Đoạn ' + section : 'Đoạn đường' : 'Bảo hành'
}

export default function OperationsPortfolioMap({ role, projectId, projects, session, onRefresh }: {
  role: OfficeRole
  projectId?: string
  projects: OperationsProjectTotals[]
  session: Pm12Session
  onRefresh: () => void
}) {
  const [selected, setSelected] = useState<ViewportRoute>()
  const selectRoute = useCallback((route?: ViewportRoute) => setSelected(route), [])
  const names = useMemo(() => Object.fromEntries(projects.flatMap(project => project.projectId
    ? [[project.projectId.toLowerCase(), project.name || project.projectCode || 'Dự án']] : [])), [projects])
  const scopedProjects = projects.filter(project => !projectId || project.projectId?.toLowerCase() === projectId.toLowerCase())
  const initialPoint = scopedProjects.flatMap(project => project.mapRoutes ?? []).map(route => route.start).find(isMapPosition)
  const heading = 'Bản đồ dự án'
  const mapProject = selected?.projectId ?? projectId
  return <section className="operations-panel pm-dashboard-map" aria-label={heading}>
    <header className="operations-panel-head">
      <h2>{heading}</h2>
      <Link className="pm-dashboard-link"
        to={role === 'sup' ? projectNavigationPath('/sup/alignment', mapProject ?? '')
          : projectNavigationPath('/pm/map', mapProject ?? '')}>
        {role === 'pm' ? 'Bản đồ tuyến' : 'Tim tuyến'} <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </header>
    <div className="pm-map-canvas operations-portfolio-canvas">
      <ViewportOperationsMap session={session} projectId={projectId} initialPoint={initialPoint}
        projectNames={names} onRouteSelect={selectRoute} onRetry={onRefresh}
        fallback={<ul className="rg-geo-points">{scopedProjects.flatMap(project => project.projectId ? [
          <li key={project.projectId}><Link className="rg-link"
            to={officePath(role, 'map', new URLSearchParams({ projectId: project.projectId }))}>
            {project.name || project.projectCode || 'Dự án'}
          </Link></li>,
        ] : [])}</ul>} />
    </div>
    {role === 'pm' && <p className="pm-map-caption">
      {projectId ? 'Tim tuyến và vị trí lỗi đã xác nhận' : 'Các vị trí lỗi đã xác nhận trên từng tuyến'}
    </p>}
    {scopedProjects.filter(project => !selected || project.projectId?.toLowerCase() === selected.projectId.toLowerCase()).map(project => {
      const summaryRoute = project.mapRoutes?.find(route => route.routeId?.toLowerCase() === selected?.routeId.toLowerCase() &&
        route.geometryVersion === selected?.geometryVersion)
      const warranties = routeWarranties(project, selected ? summaryRoute?.roadSectionIds ?? [] : undefined)
      return <details className="operations-warranties" key={project.projectId} open={selected ? true : undefined}>
        <summary>{project.name || project.projectCode || 'Dự án'} · Bảo hành</summary>
        {warranties.length ? <ul>{warranties.map(({ warranty, section }) => (
          <li key={warranty.warrantyId}>
            <strong>{warrantyLabel(warranty.scope, section)}</strong>
            {warranty.roadSectionId && !section && <small className="font-mono break-all">{businessLabel(warranty.roadSectionId, warranty, 'roadSectionId')}</small>}
            {warranty.warrantyEndDate && <time dateTime={warranty.warrantyEndDate}>Hết hạn {warranty.warrantyEndDate.split('-').reverse().join('/')}</time>}
            {warranty.status && <small>{warrantyStatuses[warranty.status] ?? warranty.status}</small>}
          </li>
        ))}</ul> : <p>Chưa có thông tin bảo hành trong phạm vi này.</p>}
      </details>
    })}
  </section>
}
