import { Link, useLocation, useParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { flightSession } from '../../api/services/pm12FlightService'
import { useAuthStore } from '../../store/authStore'
import { FlightCandidateWorkspace } from './drone-review/FlightCandidateWorkspace'

export function DroneMissionAIReview() {
  const { id } = useParams()
  const { pathname, search } = useLocation()
  const session = useAuthStore(useShallow(flightSession))
  if (!session) return <p role="alert" className="panel pad">Chỉ Quản lý dự án được đọc chuyến bay.</p>
  const params = new URLSearchParams(search)
  if (['dataset', 'work', 'job', 'run', 'det'].some(key => params.has(key))) {
    const queue = new URLSearchParams({ tab: 'ai-candidates' })
    if (params.getAll('projectId').length === 1) queue.set('projectId', params.get('projectId')!)
    return <section className="panel pad">
      <h1>Thẩm định AI</h1>
      <p role="status">Liên kết kết quả cũ chưa xác định được chuyến bay. Chọn ứng viên trong dự án để kiểm tra đúng nguồn.</p>
      <Link className="btn" to={{ pathname: '/pm/ai-inbox', search: queue.toString() }}>Mở hàng chờ AI</Link>
    </section>
  }
  return <FlightCandidateWorkspace key={JSON.stringify(session)} session={session} missionId={id}
    review={pathname.endsWith('/review')} />
}
