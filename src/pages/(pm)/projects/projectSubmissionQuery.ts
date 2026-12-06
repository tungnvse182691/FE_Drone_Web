import { queryOptions } from '@tanstack/react-query'
import { geometrySubmissionService } from '../../../api/services/geometrySubmissionService'
import { useAuthStore } from '../../../store/authStore'

const activeReads = new Set<Promise<void>>()

export function projectSubmissionQuery(authEpoch: number, projectId: string) {
  return queryOptions({
    queryKey: ['project-geometry-submission', authEpoch, projectId] as const,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      while (activeReads.size >= 3) {
        await Promise.race(activeReads)
        signal.throwIfAborted()
      }
      signal.throwIfAborted()
      if (useAuthStore.getState().authEpoch !== authEpoch) {
        throw new Error('Phiên đã thay đổi.')
      }
      const request = geometrySubmissionService.read(projectId, { signal })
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
