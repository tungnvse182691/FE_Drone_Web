import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { projectService } from './projectService'

export const projectCatalogQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: ['project-catalog', epoch, id, role] as const,
  enabled: !!id,
  queryFn: ({ signal }) => projectService.fetchProjectCatalog(signal),
})

export const projectListKey = (epoch: number, id?: string, role?: string) =>
  ['project-list', epoch, id, role] as const

export function refreshProjectFacts(client: QueryClient, epoch: number, id: string | undefined, role: string | undefined, projectId: string) {
  for (const queryKey of [projectListKey(epoch, id, role), ['project-detail', epoch, id, role, projectId]]) {
    void client.cancelQueries({ queryKey, exact: true })
    void client.invalidateQueries({ queryKey, exact: true })
  }
}
