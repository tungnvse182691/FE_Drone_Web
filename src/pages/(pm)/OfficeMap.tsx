import { MapPinned, Route, Images } from 'lucide-react'
import './alignment/routePages.css'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useShallow } from 'zustand/react/shallow'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { selectPm12Session } from '../../api/pm12'
import { RoleCode } from '../../types/enums'
import { ViewportOperationsMap } from './project-overview/ViewportOperationsMap'
import { useAuthStore } from '../../store/authStore'
import { ProjectMapPreviewCard, type MapFilters, type MapSelection } from './project-overview/ProjectMapPreviewCard'
import './alignment/geoWorkspace.css'
import './projects/officeProjects.css'

import { RouteMapRole } from './RouteMapLayout'

export default function OfficeMap({ defects = false }: { defects?: boolean }) {
  const [params, setParams] = useSearchParams()
  const project = params.get('projectId')
  const { pathname, search } = useLocation()
  const base = pathname.startsWith('/sup/') ? '/sup' : '/pm'
  const session = useAuthStore(useShallow(selectPm12Session))
  const catalog = useQuery({
    ...projectCatalogQuery(session?.[0] ?? -1, session?.[1], session?.[2]),
    enabled: !!session,
  })
  const locked = params.get('routeLocked')
  const filters: MapFilters = {
    routes: { search: params.get('routeSearch')?.slice(0, 255), locked: locked === 'true' ? true : locked === 'false' ? false : undefined },
    defects: {
      search: params.get('defectSearch')?.slice(0, 255),
      typeCode: params.get('typeCode')?.slice(0, 255),
      severity: params.get('severity') || undefined,
      status: params.get('status') || undefined,
      sort: (params.get('sort') === 'codeDesc' || params.get('sort') === 'severityAsc' || params.get('sort') === 'severityDesc' || params.get('sort') === 'fromMAsc' || params.get('sort') === 'fromMDesc' || params.get('sort') === 'codeAsc') ? params.get('sort') as MapFilters['defects']['sort'] : 'codeAsc',
    },
  }
  const selection = {
    routeId: params.get('routeId') ?? undefined,
    roadSectionId: params.get('roadSectionId') ?? '',
    defectId: params.get('defectId') ?? '',
  }

  function updateSelection(next: MapSelection, nextFilters?: MapFilters) {
    const updated = new URLSearchParams(params)
    for (const key of ['routeId', 'roadSectionId', 'defectId'] as const) {
      const value = next[key]
      if (value === undefined || (key !== 'routeId' && !value)) updated.delete(key)
      else updated.set(key, value)
    }
    if (nextFilters) {
      const values = {
        routeSearch: nextFilters.routes.search,
        routeLocked: nextFilters.routes.locked?.toString(),
        defectSearch: nextFilters.defects.search,
        typeCode: nextFilters.defects.typeCode,
        severity: nextFilters.defects.severity,
        status: nextFilters.defects.status,
        sort: nextFilters.defects.sort,
      }
      for (const [key, value] of Object.entries(values)) {
        if (value) updated.set(key, value)
        else updated.delete(key)
      }
    }
    if (updated.toString() !== params.toString()) {
      setParams(updated, { replace: true, preventScrollReset: true })
    }
  }

  const allowedRole = session && (base === '/sup' ? session[2] === RoleCode.SUPERVISOR : session[2] === RoleCode.PROJECT_MANAGER)
  if (!allowedRole) return null

  const scoped = project && project !== 'ALL'
  const allowedProject = scoped && !catalog.isError && catalog.data?.some(item => item.id.toLowerCase() === project.toLowerCase())
  const projects = catalog.isError ? [] : catalog.data ?? []
  const names = Object.fromEntries(projects.map(item => [item.id.toLowerCase(), item.name]))
  const activeProject = allowedProject ? names[project.toLowerCase()] : undefined
  const projectScope = scoped ? '?' + params.toString() : ''
  const scopeNotice = <div role="status" className="rg-geo-panel">
    {scoped && catalog.isPending ? 'Đang tải phạm vi dự án…' : scoped && catalog.isError
      ? <><span>Chưa đọc được phạm vi dự án.</span> <button type="button" className="btn" onClick={() => void catalog.refetch()}>Thử lại</button></>
      : scoped ? 'Dự án nằm ngoài phạm vi được cấp.' : 'Chọn dự án trên thanh đầu trang.'}
  </div>
  const alignment = allowedProject && <Link className="btn" to={base + '/projects/' + encodeURIComponent(project) + '/alignment'}
    state={{ mapProjectId: project, mapSearch: search, mapDefects: defects }}><Route size={15} aria-hidden="true" />Tim tuyến</Link>
  const card = allowedProject && <ProjectMapPreviewCard key={pathname} title={defects ? 'Hồ sơ lỗi' : 'Tuyến và điểm đã xác nhận'}
    layout={defects ? 'gallery' : 'map'} projectId={project.toLowerCase()} selection={selection} filters={filters}
    onSelectionChange={updateSelection} onFiltersChange={(next, selected) => updateSelection(selected, next)} />

  if (defects) return <div className="office-projects-ui rg-route-page" data-map-page="false">
    <header className="page-head">
      <div><h1>Kho lỗi</h1><p className="text-sm text-[var(--text-secondary)]">Ảnh và hồ sơ hư hỏng đã xác nhận</p></div>
      {allowedProject && <nav className="office-line" aria-label="Truy cập nhanh">{alignment}
        <Link className="btn" to={base + '/map' + projectScope}><MapPinned size={15} aria-hidden="true" />Bản đồ và mật độ</Link>
      </nav>}
    </header>
    {card || scopeNotice}
  </div>

  return <RouteMapRole.Provider value={base === '/sup' ? 'sup' : 'pm'}>
    <div className="pm-geo office-route-map" data-map-page="true" data-map-role={base.slice(1)}>
      <header className="page-head">
        <div><h1>Bản đồ tuyến</h1>{base === '/pm' && <p>{activeProject || (scoped ? 'Phạm vi dự án' : 'Tất cả dự án')}</p>}</div>
        {allowedProject && <nav aria-label="Truy cập nhanh">{base === '/pm' && alignment}
          <Link className="btn" to={base + '/defects' + projectScope}><Images size={15} aria-hidden="true" />{base === '/pm' ? 'Mở kho lỗi' : 'Kho lỗi'}</Link>
        </nav>}
      </header>
      {scoped ? card || scopeNotice :
        <ViewportOperationsMap inspector key={JSON.stringify(session)} session={session} projectNames={names}
          fallback={<ul className="rg-geo-points">{projects.map(item => <li key={item.id}>
            <Link className="rg-link" to={base + '/map?' + new URLSearchParams({ projectId: item.id })}>{item.name}</Link>
          </li>)}</ul>} />}
    </div>
  </RouteMapRole.Provider>
}
