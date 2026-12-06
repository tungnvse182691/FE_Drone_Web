import { useQuery } from '@tanstack/react-query'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { useAuthStore } from '../../../store/authStore'

export function useFieldActionCrews(projectId: string, enabled: boolean) {
  const epoch = useAuthStore(state => state.authEpoch)
  const user = useAuthStore(state => state.user)
  return useQuery({
    queryKey: ['field-action-crews', epoch, user?.id, user?.role, projectId],
    queryFn: ({ signal }) => fastTrackService.getCrews(projectId, signal),
    enabled: enabled && user?.role === 'PROJECT_MANAGER',
    retry: false,
  })
}
