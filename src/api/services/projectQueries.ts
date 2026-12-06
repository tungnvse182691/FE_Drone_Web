import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { apiClient } from '../client'
import { projectService } from './projectService'

export interface ProjectOverviewDto {
  projectId: string
  locality?: string | null
  engineeringUtmSrid?: number | null
  totalLengthMeters?: number | null
  lengthAvailability?: string | null
  warranties?: Array<{
    id: string
    roadSectionId?: string | null
    handoverDate?: string
    startDate?: string
    endDate?: string
    status?: string
  }> | null
  openDefects?: { value?: number | null; availability?: string | null } | null
}

export async function fetchProjectOverviewsBatch(
  projectIds: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, ProjectOverviewDto>> {
  const overviews: Record<string, ProjectOverviewDto> = {}
  for (let i = 0; i < projectIds.length; i += 100) {
    const res = await apiClient.get<ProjectOverviewDto[]>('/projects/overviews', {
      params: { ids: projectIds.slice(i, i + 100) },
      paramsSerializer: { indexes: null },
      signal,
    })
    if (!Array.isArray(res.data)) throw new Error('Tổng quan dự án trả sai contract.')
    for (const o of res.data) {
      if (o?.projectId) overviews[o.projectId] = o
    }
  }
  return overviews
}

export const projectCatalogQuery = (epoch: number, id?: string, role?: string) => queryOptions({
  queryKey: ['project-catalog', epoch, id, role] as const,
  enabled: !!id,
  queryFn: ({ signal }) => projectService.fetchProjectCatalog(signal),
})

export const projectOverviewsQuery = (
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  projectIds: readonly string[],
) =>
  queryOptions({
    queryKey: ['project-overviews', epoch, id, role, [...projectIds].sort()] as const,
    enabled: !!id && projectIds.length > 0,
    staleTime: 60_000,
    queryFn: ({ signal }) => fetchProjectOverviewsBatch(projectIds, signal),
  })

export const projectListKey = (epoch: number, id?: string, role?: string) =>
  ['project-list', epoch, id, role] as const

export function refreshProjectFacts(
  client: QueryClient,
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  projectId: string,
) {
  for (const queryKey of [
    projectListKey(epoch, id, role),
    ['project-detail', epoch, id, role, projectId],
  ]) {
    void client.cancelQueries({ queryKey, exact: true })
    void client.invalidateQueries({ queryKey, exact: true })
  }
  void client.invalidateQueries({ queryKey: ['project-overviews', epoch, id, role] })
}
