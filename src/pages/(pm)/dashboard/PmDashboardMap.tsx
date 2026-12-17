import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { pm12QueryOptions, type Pm12Session } from '../../../api/pm12'
import { officePath } from './operationsDashboardModel'
import { isMapPosition } from '../alignment/operationsMapGeometry'
import { mapReadDenied, ViewportOperationsMap } from '../project-overview/ViewportOperationsMap'

export default function PmDashboardMap({ projectId, session }: { projectId: string; session: Pm12Session }) {
  const summary = useQuery(pm12QueryOptions(session, 'GetPortfolioOperationsSummary', { projectIds: [projectId] }))
  const project = !summary.isError && summary.data?.projects?.find(row =>
    row.projectId?.toLowerCase() === projectId.toLowerCase())
  const start = project ? project.mapRoutes?.map(route => route.start).find(isMapPosition) : undefined
  if (mapReadDenied(summary.error)) return <p role="alert">Không còn đọc được bản đồ dự án.</p>
  return <div className="pm-map-content">
    <div className="pm-map-canvas">
      {summary.isPending ? <p role="status">Đang mở bản đồ…</p>
        : <ViewportOperationsMap session={session} projectId={projectId} initialPoint={start}
          fallback={<Link className="rg-link" to={officePath('pm', 'map', new URLSearchParams({ projectId }))}>
            Danh sách tuyến và lỗi của dự án
          </Link>} />}
    </div>
  </div>
}
