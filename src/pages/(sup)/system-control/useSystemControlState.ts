import { RoleCode } from '../../../types/enums'
import { useLegalHoldState } from './useLegalHoldState'
import { useToastStore } from '../../../store/toastStore'

export function useSystemControlState(
  currentUser: { id?: string; full_name?: string; role?: RoleCode } | null,
  isSupervisor: boolean,
) {
  const show = useToastStore(state => state.show)
  return useLegalHoldState(currentUser, isSupervisor, message => show('success', message, 'amber'))
}
