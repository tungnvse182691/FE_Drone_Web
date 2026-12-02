import { useInfiniteQuery } from '@tanstack/react-query'
import { notificationService } from '../api/services/notificationService'
import { useAuthStore } from '../store/authStore'
import { RoleCode } from '../types/enums'

export function useNotificationInbox() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const queryKey = ['notification-inbox', epoch, user?.id, user?.role] as const
  const query = useInfiniteQuery({
    queryKey,
    enabled: authenticated && (user?.role === RoleCode.PROJECT_MANAGER || user?.role === RoleCode.SUPERVISOR),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => notificationService.page(pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const items = [...new Map(query.data?.pages.flatMap(page => page.items).map(item => [item.id, item])).values()]
  const next = query.data?.pages.at(-1)?.nextCursor
  const repeatedCursor = !!next && !!query.data?.pageParams.includes(next)
  return { queryKey, query, items, repeatedCursor }
}
