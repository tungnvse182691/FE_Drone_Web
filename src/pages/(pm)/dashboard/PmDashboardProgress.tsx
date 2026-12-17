import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Users, Video } from 'lucide-react'
import { Link } from 'react-router-dom'
import { pm12QueryOptions, type Pm12Session } from '../../../api/pm12'
import { projectNavigationPath } from '../../../components/layout/officeProjectScope'
import { operationError } from './useOperationsDashboardState'

export default function PmDashboardProgress({ projectId, session }: { projectId: string; session: Pm12Session }) {
  const tasks = useQuery(pm12QueryOptions(session, 'SearchOperationsTasks', { projectId, limit: 25 }))
  const rows = new Map(tasks.data?.items?.filter(item => item.taskId && item.projectId?.toLowerCase() === projectId.toLowerCase())
    .map(item => [item.taskId, item]))
  const total = rows.size
  const submitted = [...rows.values()].filter(task => task.state === 'SUBMITTED').length
  const complete = tasks.isSuccess && !tasks.data.nextCursor && [...rows.values()].every(task => !!task.state)
  const fieldTasks = projectNavigationPath('/pm/field-tasks', projectId)
  const flights = projectNavigationPath('/pm/surveys?flightMode=b6', projectId)
  return <section className="operations-panel pm-progress" aria-labelledby="pm-progress-title">
    <header className="operations-panel-head">
      <h2 id="pm-progress-title">Tiến độ công việc</h2>
    </header>
    <Link className="pm-progress-row" to={fieldTasks}>
      <div className="pm-progress-label">
        <b><Users size={15} aria-hidden="true" /> Nhiệm vụ đã nộp</b>
        {complete && <small>{total ? <><strong>{submitted}</strong> / {total}</> : 'Chưa có việc'}</small>}
      </div>
      {complete && total > 0 && <div className="pm-progress-track" aria-hidden="true">
        <span style={{ width: submitted / total * 100 + '%' }} />
      </div>}
      {tasks.isPending && <small role="status">Đang tải tiến độ…</small>}
      {tasks.isSuccess && !complete && <small>Chưa có số liệu tổng hợp · Xem danh sách nhiệm vụ</small>}
    </Link>
    {tasks.isError && <div className="operations-message" role="alert">
      Không tải được tiến độ nhiệm vụ. {operationError(tasks.error)}{' '}
      <button type="button" className="pm-dashboard-link" onClick={() => void tasks.refetch()}>Thử lại</button>
    </div>}
    <Link className="pm-progress-row" to={flights}>
      <div className="pm-progress-label">
        <b><Video size={15} aria-hidden="true" /> Chuyến bay</b>
        <small>Xem trạng thái <ArrowUpRight size={15} aria-hidden="true" /></small>
      </div>
    </Link>
  </section>
}
