import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { projectSubmissionQuery } from '../projects/projectSubmissionQuery'
import { useAuthStore } from '../../../store/authStore'
import './supGeometry.css'

export function AlignmentApprovalList() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const catalog = useQuery(projectCatalogQuery(epoch, user?.id, user?.role))
  const projects = catalog.data ?? []
  // GeoQueue is a singleton per project. An absent submission is a valid 404.
  const submissions = useQueries({
    queries: projects.map(project => ({
      ...projectSubmissionQuery(epoch, project.id),
      enabled: false,
    })),
  })

  return <div className="sup-geometry-index">
    <header className="page-head"><h1>Tuyến và hình học</h1></header>
    <section className="panel sup-geometry">
      <header><h2>Hồ sơ trình hình học</h2>
        <Link className="btn" to="/sup/projects">Danh mục dự án</Link>
      </header>
      {catalog.isLoading ? <SkeletonLayout variant="table" /> : catalog.isError ?
        <ErrorState title="Không tải được danh mục dự án" message="Vui lòng thử lại." onRetry={() => void catalog.refetch()} /> :
        !projects.length ? <p>Chưa có dự án trong phạm vi giám sát.</p> :
        <table><thead><tr><th>STT</th><th>Dự án</th><th>Hồ sơ trình</th><th>Thao tác</th></tr></thead>
          <tbody>{projects.map((project, index) => {
            const subQuery = submissions[index]
            const unseen = subQuery.isPending && !subQuery.isFetching
            const status = subQuery.data?.status
            const label = subQuery.isFetching ? 'Đang kiểm tra…' : unseen ? 'Chưa kiểm tra' :
              subQuery.isError ? 'Không đọc được hồ sơ' :
              status === 'SUBMITTED' ? 'Chờ duyệt' : status === 'CONFIRMED' ? 'Đã xác nhận' :
              status === 'REJECTED' ? 'Đã trả lại' : 'Chưa nộp hồ sơ tuyến'
            const url = '/sup/projects/' + encodeURIComponent(project.id) + '/alignment'
            return <tr key={project.id}>
              <td>{index + 1}</td>
              <td><Link to={url}><strong>{project.name}</strong></Link>
                <small>{[project.code, project.region].filter(Boolean).join(' · ')}</small></td>
              <td aria-live="polite"><span data-review={subQuery.isError ? 'error' : status ?? ''}>{label}</span></td>
              <td>{subQuery.isSuccess && subQuery.data ?
                <Link className="btn" to={url}>Mở hồ sơ <ArrowRight size={15} /></Link> :
                <button className="btn" disabled={subQuery.isFetching} onClick={() => void subQuery.refetch()}>
                  {subQuery.isFetching && <LoaderCircle size={14} className="animate-spin" />}
                  {subQuery.isError ? 'Thử lại' : unseen ? 'Kiểm tra hồ sơ' : 'Kiểm tra lại'}
                </button>}</td>
            </tr>
          })}</tbody>
        </table>}
    </section>
  </div>
}

export default AlignmentApprovalList
