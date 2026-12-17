import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ProjectMapPreviewCard } from './project-overview/ProjectMapPreviewCard'
import './alignment/geoWorkspace.css'

export default function OfficeMap({ defects = false }: { defects?: boolean }) {
  const [params] = useSearchParams()
  const project = params.get('projectId')
  const { pathname } = useLocation()
  const base = pathname.startsWith('/sup/') ? '/sup' : '/pm'
  const status = defects && params.get('status') === 'VERIFIED' ? 'VERIFIED' : undefined
  const navigate = useNavigate()
  return <div className="grid min-w-0 gap-4">
    <h1 className="font-sansation text-2xl font-bold">{defects ? 'Kho lỗi' : 'Bản đồ tuyến'}</h1>
    {project && project !== 'ALL'
      ? <ProjectMapPreviewCard key={pathname + (status ?? '')} initialStatus={status} projectId={project} allDefects={defects}
          onOpenAlignment={() => navigate(base + '/projects/' + encodeURIComponent(project) + '/alignment')} />
      : <p role="status" className="rg-geo-panel">Chọn dự án trên thanh đầu trang để xem {defects ? 'kho lỗi' : 'bản đồ tuyến'}.</p>}
  </div>
}
