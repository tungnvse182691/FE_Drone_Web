import { queryOptions } from '@tanstack/react-query'
import { apiClient } from '../client'
import { webQueryClient } from '../queryClient'
import { useAuthStore } from '../../store/authStore'

export interface ProjectCatalogEntry {
  projectId: string
  projectCode: string
  name: string
  status: string
  primaryProjectManagerUserId?: string | null
  primaryProjectManagerName?: string | null
}

export interface ProjectCatalogResult {
  items: ProjectCatalogEntry[]
  asOf: string | null
}

const DAY_MS = 86_400_000

// B08 v1 uses midnight in Vietnam. Offset only when deriving the calendar day, never for wire values.
const VN_OFFSET_MS = 7 * 60 * 60 * 1000
export function catalogDay(asOf: string | null | undefined) {
  const stamp = asOf ? Date.parse(asOf) : NaN
  return Number.isFinite(stamp) ? new Date(stamp + VN_OFFSET_MS).toISOString().slice(0, 10) : undefined
}

export function catalogRefreshDelay(asOf: string | null | undefined) {
  const stamp = asOf ? Date.parse(asOf) : NaN
  return Number.isFinite(stamp) ? DAY_MS - (stamp + VN_OFFSET_MS) % DAY_MS + 1000 : undefined
}

export const projectCatalogOptions = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: ['project-catalog-raw', epoch, id, role] as const,
  staleTime: 60_000,
  queryFn: async ({ signal }): Promise<ProjectCatalogResult> => {
    const items: ProjectCatalogEntry[] = []
    const ids = new Set<string>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    let asOf: string | null = null
    let restarted = false
    while (true) {
      signal.throwIfAborted()
      const current = useAuthStore.getState()
      if (!id || !current.isAuthenticated || current.authEpoch !== epoch || current.user?.id !== id || current.user.role !== role) {
        throw new Error('Phiên đọc dự án đã thay đổi.')
      }
      const { data } = await apiClient.get('/projects', { params: { limit: 100, cursor }, signal })
      signal.throwIfAborted()
      if (!Array.isArray(data?.items) || (data.nextCursor != null && (typeof data.nextCursor !== 'string' || !data.nextCursor))) {
        throw new Error('Danh sách dự án trả sai contract.')
      }
      if (asOf && typeof data.asOf === 'string' &&
          catalogDay(asOf) !== catalogDay(data.asOf)) {
        if (restarted) throw new Error('Ngày hiệu lực thay đổi khi tải danh mục. Vui lòng thử lại.')
        restarted = true
        items.length = 0
        ids.clear()
        cursors.clear()
        asOf = null
        cursor = undefined
        continue
      }
      for (const item of data.items) {
        const projectId = typeof item?.projectId === 'string' && item.projectId.toLowerCase()
        if (!projectId || ids.has(projectId)) throw new Error('Danh sách dự án thiếu hoặc trùng ID.')
        ids.add(projectId)
        items.push(item)
      }
      if (typeof data.asOf === 'string') asOf = data.asOf
      cursor = data.nextCursor || undefined
      if (cursor && cursors.has(cursor)) throw new Error('Cursor dự án bị lặp.')
      if (cursor) cursors.add(cursor)
      if (!cursor) break
    }
    const current = useAuthStore.getState()
    if (!id || !current.isAuthenticated || current.authEpoch !== epoch || current.user?.id !== id || current.user.role !== role) {
      throw new Error('Phiên đọc dự án đã thay đổi.')
    }
    return { items, asOf }
  },
})

export async function readProjectCatalog(signal?: AbortSignal, fresh = false): Promise<ProjectCatalogResult> {
  signal?.throwIfAborted()
  const { authEpoch, user } = useAuthStore.getState()
  const options = projectCatalogOptions(authEpoch, user?.id, user?.role)
  const read = fresh ? { ...options, staleTime: 0 } : options
  const result = await webQueryClient.fetchQuery(read)
  signal?.throwIfAborted()
  const current = useAuthStore.getState()
  if (current.authEpoch !== authEpoch || current.user?.id !== user?.id || current.user?.role !== user?.role) {
    throw new Error('Phiên đọc dự án đã thay đổi.')
  }
  return result
}
