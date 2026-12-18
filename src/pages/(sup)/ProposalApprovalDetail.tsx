import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { SupervisorPackageDetail } from './proposal-approval/SupervisorPackageDetail'
import './proposal-approval/supervisorPlanList.css'

export type { ItemApprovalStatus, RepairItemDetail } from './proposal-approval/types'

export function ProposalApprovalDetail() {
  const { id = '' } = useParams()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  if (pathname.startsWith('/pm/')) {
    const next = new URLSearchParams(params)
    next.set('repairPackageId', id)
    return <Navigate replace to={'/pm/proposals?' + next} />
  }
  return <div className="repair-approval">
    <SupervisorPackageDetail project={params.get('projectId')} id={id} screen="approval" />
  </div>
}

export default ProposalApprovalDetail
