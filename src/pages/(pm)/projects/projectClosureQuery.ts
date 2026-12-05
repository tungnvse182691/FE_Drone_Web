import { queryOptions } from '@tanstack/react-query'
import { projectService } from '../../../api/services/projectService'
import { useAuthStore } from '../../../store/authStore'
import type { HubProject } from './types'

const activeReads = new Set<Promise<void>>()

export function projectClosureQuery(authEpoch: number, projectId: string) {
  return queryOptions({
    queryKey: ['project-closure', authEpoch, projectId],
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      while (activeReads.size >= 3) {
        await Promise.race(activeReads)
        signal.throwIfAborted()
      }
      signal.throwIfAborted()
      if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên đã thay đổi.')
      const request = projectService.readProjectClosure(projectId, signal)
      const settled = request.then(() => undefined, () => undefined)
      activeReads.add(settled)
      try {
        return await request
      } finally {
        activeReads.delete(settled)
      }
    },
  })
}

export function projectClosureLabel(closure: HubProject['operationalClosure']) {
  if (closure === 'CONFIRMED') return 'Đã đóng vận hành'
  if (closure === 'BASIS_INVALIDATED') return 'Căn cứ đóng vận hành không còn hiệu lực'
  if (closure === 'UNKNOWN') return 'Chưa xác nhận đóng vận hành'
}

export function projectClosureAction(project: HubProject) {
  try {
    if (projectService.pendingProjectClosure(project.id)) return 'Đối chiếu yêu cầu đóng vận hành'
  } catch {
    // Mở modal để báo lỗi đọc yêu cầu đang chờ và cho phép thử lại.
    return 'Đối chiếu yêu cầu đóng vận hành'
  }
  if (project.status !== 'CLOSED' && project.operationalClosure !== 'CONFIRMED') return 'Đóng vận hành dự án'
}
