import './field-tasks/crewScreens.css'
import './fast-track/results.css'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { CrewListPosition } from './field-tasks/CrewListPosition'
import { CrewResults } from './fast-track/CrewResults'

export function FastTrackDispatch() {
  const [params] = useSearchParams()
  const role = useAuthStore(state => state.user?.role)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const supervisor = role === RoleCode.SUPERVISOR
  if (!supervisor && role !== RoleCode.PROJECT_MANAGER) return null

  if (!supervisor && params.get('view') === 'policy') {
    return <Navigate replace to={'/pm/field-tasks?' + params} />
  }
  if (!supervisor && (params.has('defectId') || params.has('itemId') || params.has('open'))) {
    const task = new URLSearchParams(params)
    task.set('view', 'create')
    return <Navigate replace to={'/pm/field-tasks?' + task} />
  }
  const detail = !!params.get('resultId') && !!(params.get('resultTaskId') || params.get('taskId'))
  return <CrewListPosition detail={detail} key={[authEpoch, role, params.get('projectId')].join(':')}>
    <CrewResults readOnly={supervisor} basePath={supervisor ? '/sup' : '/pm'} />
  </CrewListPosition>
}
