import type { InvalidateQueryFilters, QueryClient } from '@tanstack/react-query'

export function invalidateRepairWorkflow(
  client: QueryClient,
  epoch: number,
  userId: string | undefined,
  role: string | undefined,
  projectId: string,
  taskId?: string | null,
) {
  const actor = `${epoch}:${userId}:${role}`
  const refresh = (filters: InvalidateQueryFilters) => {
    // Invalidation by itself can join an older GET when the query has no data yet.
    void client.cancelQueries(filters)
    // Rebuilding a parent query can already start a new read for a matching child.
    void client.invalidateQueries(filters, { cancelRefetch: false })
  }
  for (const resource of ['repair-packages', 'repair-package-planning', 'repair-package-coverage']) {
    refresh({
      queryKey: [resource, actor],
      predicate: ({ queryKey: [, , requested, projects] }) =>
        requested === projectId || (requested === 'ALL' && Array.isArray(projects) && projects.includes(projectId)),
    })
  }
  refresh({ queryKey: ['fasttrack-defects', epoch, userId, role, projectId] })
  refresh({ queryKey: ['field-task-page', actor, projectId] })
  refresh({ queryKey: ['package-execution-times', epoch, projectId] })
  if (taskId) {
    refresh({ queryKey: ['field-task-detail', epoch, userId, role, projectId, taskId], refetchType: 'none' })
    refresh({ queryKey: ['field-current-submission', epoch, projectId, taskId], refetchType: 'none' })
  }
  refresh({ queryKey: ['acceptance-packages', epoch, userId, role] })
  refresh({ queryKey: ['pm-dashboard', epoch, userId, role, 'repair-batches'] })
  refresh({ queryKey: ['pm-dashboard', epoch, userId, role, 'clocks'] })
  refresh({ queryKey: ['pm-dashboard', epoch, userId, role, 'work-queue'] })
  refresh({ queryKey: ['report-menu', epoch, projectId] })
  refresh({ queryKey: ['defect-repair-profiles', epoch, userId, projectId] })
  refresh({ queryKey: ['sup-dashboard', epoch, userId, role] })
  refresh({ queryKey: ['project-overviews', epoch, userId, role] })
}
