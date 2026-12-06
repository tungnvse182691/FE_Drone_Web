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
  const enabled = retentionService.hasKnownHoldIds(projectId)
  const query = useQuery({ ...projectLegalHoldQuery(epoch, projectId), enabled })
  if (!enabled || !query.data?.holds.some(hold => hold.state === 'ACTIVE')) return null
  return <span className="inline-flex w-fit rounded-full border border-[var(--warning-border)] bg-[var(--warning-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
    Đang phong tỏa pháp lý
  </span>
}
