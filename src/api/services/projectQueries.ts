import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { mapBackendProjectToHub, projectService } from './projectService'
import { projectCatalogOptions } from './projectCatalog'
import { RoleCode } from '../../types/enums'

export const projectCatalogQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  ...projectCatalogOptions(epoch, id, role),
  enabled: !!id,
  select: catalog => catalog.items.map(item => mapBackendProjectToHub(item)),
})

export const projectListKey = (epoch: number, id?: string, role?: string) =>
  ['project-list', epoch, id, role] as const

export const projectListQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: projectListKey(epoch, id, role),
  queryFn: ({ signal }) => projectService.fetchProjectsUncached(undefined, signal),
  enabled: !!id,
})

export const projectMembersQuery = (actor: readonly [number, string | undefined, string | undefined], projectId: string, includeHistory = false) => {
  const readHistory = includeHistory && actor[2] === RoleCode.SUPERVISOR
  return queryOptions({
    queryKey: ['project-members', ...actor, projectId, readHistory] as const,
    queryFn: ({ signal }) => projectService.fetchProjectMembers(projectId, readHistory, signal),
  })
}

export const projectContactsQuery = (actor: readonly [number, string | undefined, string | undefined], projectId: string) => queryOptions({
  queryKey: ['project-member-contacts', ...actor, projectId] as const,
  queryFn: ({ signal }) => projectService.fetchMemberContacts(projectId, signal),
})

export function refreshProjectFacts(client: QueryClient, epoch: number, id: string | undefined, role: string | undefined, projectId: string) {
  for (const queryKey of [projectListKey(epoch, id, role), ['project-detail', epoch, id, role, projectId]]) {
    void client.cancelQueries({ queryKey, exact: true })
    void client.invalidateQueries({ queryKey, exact: true })
  }
}
