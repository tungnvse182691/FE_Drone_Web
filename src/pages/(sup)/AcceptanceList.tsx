import type { FC } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session } from '../../api/pm12'
import { PermissionDeniedState } from '../../components/ui/StateBlocks'
import { RepairQueue } from '../../features/repairs-v2/RepairQueue'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export const AcceptanceList: FC = () => {
  const session = useAuthStore(useShallow(selectPm12Session))
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const history = /^\/sup\/closed\/?$/i.test(pathname) || params.get('tab') === 'history'
  const supervisor = session?.[2] === RoleCode.SUPERVISOR
  if (!session || (history ? !supervisor : !supervisor && session[2] !== RoleCode.PROJECT_MANAGER)) {
    return <PermissionDeniedState />
  }
  return <RepairQueue key={session.join(':')} session={session} view={history ? 'history' : 'acceptance'} />
}

export default AcceptanceList
