import { useEffect, useMemo, useRef } from 'react'
import { type InfiniteData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { notificationService, type NotificationDto } from '../api/services/notificationService'
import { useAuthStore } from '../store/authStore'
import { useToastStore } from '../store/toastStore'
import { RoleCode } from '../types/enums'
import { nextNotificationArrivals } from './notificationArrivals'

type NotificationPage = Awaited<ReturnType<typeof notificationService.page>>
export const notificationHeadQuery = (epoch: number, id?: string, role?: string) => ({
  queryKey: ['notification-inbox', epoch, id, role] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => notificationService.page(undefined, signal),
  retry: false,
  staleTime: 25_000,
})

function useNotificationScope() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const options = notificationHeadQuery(epoch, user?.id, user?.role)
  const enabled = authenticated && (user?.role === RoleCode.PROJECT_MANAGER || user?.role === RoleCode.SUPERVISOR)
  return { options, enabled }
}

export function useNotificationHead(poll = false) {
  const { options, enabled } = useNotificationScope()
  const { queryKey } = options
  const head = useQuery({
    ...options,
    enabled,
    refetchOnMount: poll,
    refetchOnWindowFocus: poll,
    refetchIntervalInBackground: false,
    refetchInterval: poll ? query => {
      const error = query.state.error
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401 || status === 403) return false
      return Math.min(120_000, 25_000 * 2 ** query.state.fetchFailureCount)
    } : false,
  })
  const scope = JSON.stringify(queryKey)
  const arrivals = useRef<{ scope: string; state: ReturnType<typeof nextNotificationArrivals> }>(undefined)
  useEffect(() => {
    if (!poll || !enabled || !head.data || head.isError) return
    const previous = arrivals.current?.scope === scope ? arrivals.current.state : undefined
    const state = nextNotificationArrivals(previous, head.data.items)
    arrivals.current = { scope, state }
    if (state.count) useToastStore.getState().show('info', state.count === 1 ? 'Bạn có thông báo mới.' : `Bạn có ${state.count} thông báo mới.`, 'amber')
  }, [poll, enabled, scope, head.data, head.isError])
  const status = isAxiosError(head.error) ? head.error.response?.status : undefined
  const page = enabled && status !== 401 && status !== 403 ? head.data : undefined
  return { queryKey, head, page }
}

export function useNotificationInbox() {
  const { queryKey, head, page } = useNotificationHead()
  const client = useQueryClient()
  const historyKey = [...queryKey, 'history', page?.nextCursor]
  const history = useInfiniteQuery({
    queryKey: historyKey,
    enabled: false,
    initialPageParam: page?.nextCursor ?? undefined,
    queryFn: ({ pageParam, signal }) => notificationService.page(pageParam, signal),
    getNextPageParam: entry => entry.nextCursor ?? undefined,
    retry: false,
  })
  const historyStatus = isAxiosError(history.error) ? history.error.response?.status : undefined
  const pages = historyStatus === 401 || historyStatus === 403 ? undefined : history.data?.pages
  const items = useMemo(() => {
    if (!page) return []
    const rows = new Map(page.items.map(item => [item.id, item]))
    for (const entry of pages ?? []) {
      for (const item of entry.items) if (!rows.has(item.id)) rows.set(item.id, item)
    }
    return [...rows.values()].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  }, [page, pages])
  const next = pages ? pages.at(-1)?.nextCursor : page?.nextCursor
  const repeatedCursor = !!next && !!history.data?.pageParams.includes(next)

  const loadMore = () => {
    if (!page || !next || repeatedCursor || history.isFetching) return
    return history.fetchNextPage({ cancelRefetch: false })
  }
  const refresh = () => refreshNotificationInbox(client, queryKey)
  return { queryKey, head, page, history, items, repeatedCursor, hasNextPage: !!next, loadMore, refresh }
}

export async function refreshNotificationInbox(client: ReturnType<typeof useQueryClient>, queryKey: ReturnType<typeof notificationHeadQuery>['queryKey']) {
  await Promise.all([
    client.cancelQueries({ queryKey, exact: true }),
    client.resetQueries({ queryKey: [...queryKey, 'history'] }),
  ])
  const [, epoch, userId, role] = queryKey
  const state = useAuthStore.getState()
  if (state.authEpoch !== epoch || state.user?.id !== userId || state.user?.role !== role) return
  await client.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false })
}

export function applyNotificationRead(client: ReturnType<typeof useQueryClient>, queryKey: ReturnType<typeof notificationHeadQuery>['queryKey'], item: NotificationDto) {
  const update = (page: NotificationPage) => ({
    ...page,
    items: page.items.map(row => row.id === item.id ? item : row),
  })
  client.setQueryData<NotificationPage>(queryKey, page => page && update(page))
  client.setQueriesData<InfiniteData<NotificationPage>>({ queryKey: [...queryKey, 'history'] }, data => data && {
    ...data, pages: data.pages.map(update),
  })
}
