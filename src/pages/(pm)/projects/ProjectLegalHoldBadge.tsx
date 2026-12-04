import { queryOptions, useQuery } from '@tanstack/react-query'
import { retentionService } from '../../../api/services/retentionService'
import { useAuthStore } from '../../../store/authStore'

export function projectLegalHoldQuery(authEpoch: number, projectId: string) {
  return queryOptions({
    queryKey: ['project-legal-holds', authEpoch, projectId],
    queryFn: ({ signal }) => retentionService.readProjectHolds(projectId, signal),
    staleTime: 30_000,
    retry: false,
  })
}

export function ProjectLegalHoldBadge({ projectId }: { projectId: string }) {
  const epoch = useAuthStore(state => state.authEpoch)
  const query = useQuery(projectLegalHoldQuery(epoch, projectId))
  if (!query.data?.holds.some(hold => hold.state === 'ACTIVE')) return null
  return <span className="inline-flex w-fit rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
    Đang phong tỏa pháp lý
  </span>
}
