import './field-tasks/crewScreens.css'
import { useSearchParams } from 'react-router-dom'
import { CrewPackageAssignment } from './field-tasks/CrewPackageAssignment'

export function AssignCrew() {
  const [params, setParams] = useSearchParams()
  if (!params.has('itemId') && params.get('view') !== 'legacy') return <CrewPackageAssignment />

  // W28 dispatches the entire package. Never turn a bookmarked item into a package command.
  const reviewPackage = () => {
    const next = new URLSearchParams()
    const projectId = params.get('projectId')
    const packageId = params.get('packageId')
    if (projectId) next.set('projectId', projectId)
    if (projectId && packageId) next.set('packageId', packageId)
    setParams(next)
  }
  return <div className="pm-crew stack">
    <header className="page-head"><h1>Giao gói sửa chữa</h1></header>
    <section className="panel pad stack">
      <h2>Không thể giao riêng từng hạng mục</h2>
      <p role="status">Liên kết cũ dùng để giao từng hạng mục. Khi xác nhận giao, đội sẽ nhận toàn bộ gói đã duyệt.</p>
      <div><button type="button" className="btn" onClick={reviewPackage}>Xem phạm vi toàn gói</button></div>
    </section>
  </div>
}
