import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ProjectMapPreviewCard, type MapSelection } from './project-overview/ProjectMapPreviewCard'
import './alignment/geoWorkspace.css'
import './projects/officeProjects.css'

export default function OfficeMap({ defects = false }: { defects?: boolean }) {
  const [params, setParams] = useSearchParams()
  const project = params.get('projectId')
  const { pathname, search } = useLocation()
  const base = pathname.startsWith('/sup/') ? '/sup' : '/pm'
  const status = defects && params.get('status') === 'VERIFIED' ? 'VERIFIED' : undefined
  const selection = {
    routeId: params.get('routeId') ?? undefined,
    roadSectionId: params.get('roadSectionId') ?? '',
    defectId: params.get('defectId') ?? '',
  }

  function updateSelection(next: MapSelection) {
    const updated = new URLSearchParams(params)
    for (const key of ['routeId', 'roadSectionId', 'defectId'] as const) {
      const value = next[key]
      if (value === undefined || (key !== 'routeId' && !value)) updated.delete(key)
      else updated.set(key, value)
    }
    if (updated.toString() !== params.toString()) {
      setParams(updated, { replace: true, preventScrollReset: true })
    }
  }

  const scoped = project && project !== 'ALL'
  const projectScope = scoped ? '?' + new URLSearchParams({ projectId: project }) : ''
  return <div className="office-projects-ui">
    <header className="page-head">
      <h1>{defects ? 'Kho lỗi' : 'Bản đồ tuyến'}</h1>
      {scoped && <nav className="office-line" aria-label="Truy cập nhanh">
        <Link className="rg-btn" to={base + '/projects/' + encodeURIComponent(project) + '/alignment'}
          state={{ mapProjectId: project, mapSearch: search, mapDefects: defects }}>Tim tuyến</Link>
        {base === '/pm' && <Link className="rg-btn" to={base + (defects ? '/map' : '/defects') + projectScope}>
          {defects ? 'Bản đồ tuyến' : 'Mở kho lỗi'}
        </Link>}
      </nav>}
    </header>
    {scoped
      ? <ProjectMapPreviewCard key={pathname + (status ?? '')} initialStatus={status} projectId={project}
          allDefects={defects} selection={selection} onSelectionChange={updateSelection} />
      : <p role="status" className="rg-geo-panel">Chọn dự án trên thanh đầu trang để xem {defects ? 'kho lỗi' : 'bản đồ tuyến'}.</p>}
  </div>
}
