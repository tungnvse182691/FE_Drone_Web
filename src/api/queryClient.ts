import { QueryCache, QueryClient } from '@tanstack/react-query'

export const CACHE_RETENTION = 600_000
const MAX_CACHED_IMAGES = 24
const MAX_CACHED_IMAGE_BYTES = 48 * 1024 * 1024

export function discardCaseReports(client: QueryClient, epoch: unknown, caseId: unknown, error: Error, failedQueryHash?: string) {
  for (const resource of ['case-reports', 'case-report-photo']) {
    for (const query of client.getQueryCache().findAll({ queryKey: [resource, epoch, caseId] })) {
      if (query.queryHash === failedQueryHash) continue
      if (query.getObserversCount() === 0) client.getQueryCache().remove(query)
      else {
        void query.cancel({ silent: true })
        query.setState({ data: undefined, dataUpdatedAt: 0, status: 'error', fetchStatus: 'idle', error })
      }
    }
  }
}

export function createWebQueryClient() {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError(error, query) {
        const status = (error as { response?: { status?: number } } | null)?.response?.status
        if (status === 401 || status === 403 || status === 404) {
          query.setState({ data: undefined, dataUpdatedAt: 0 })
          if (query.queryKey[0] === 'case-reports') {
            const [, epoch, caseId] = query.queryKey
            discardCaseReports(client, epoch, caseId, error, query.queryHash)
          }
        }
      },
    }),
    defaultOptions: {
      queries: {
        gcTime: CACHE_RETENTION,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  })

  for (const resource of ['project-list', 'project-detail', 'project-catalog', 'project-catalog-raw', 'project-overviews', 'project-work-package', 'project-warranty-bundle', 'project-construction', 'project-geometry-submission', 'project-closure', 'case-inbox-projects', 'pm-dashboard', 'sup-dashboard', 'activity-history', 'report-menu', 'survey-warranty', 'profile-me', 'audit-trail-timeline', 'project-timeline-audit', 'risk-analytics-exports']) {
    client.setQueryDefaults([resource], { staleTime: 60_000 })
  }
  for (const resource of ['drone-registry', 'drone-registry-detail', 'survey-occurrence-operators', 'field-action-crews', 'field-create-crews', 'project-members', 'project-primary-pm', 'staff-directory', 'personnel-project-members', 'defect-type-admin']) {
    client.setQueryDefaults([resource], { staleTime: 120_000 })
  }
  for (const resource of ['ai-defect-type-catalog', 'route-geometry-version']) {
    client.setQueryDefaults([resource], { staleTime: 600_000 })
  }
  const trimImages = () => {
    const images = client.getQueryCache().findAll({ predicate: query => !!query.meta?.image }).flatMap(query => {
      const data = query.state.data as Blob | { blob?: Blob } | undefined
      const blob = data instanceof Blob ? data : data?.blob
      return blob ? [{ query, bytes: blob.size }] : []
    })
    let count = images.length
    let bytes = images.reduce((total, image) => total + image.bytes, 0)
    const unused = images.filter(({ query }) => query.getObserversCount() === 0)
      .sort((a, b) => a.query.state.dataUpdatedAt - b.query.state.dataUpdatedAt)
    for (const image of unused) {
      if (count <= MAX_CACHED_IMAGES && bytes <= MAX_CACHED_IMAGE_BYTES) break
      client.getQueryCache().remove(image.query)
      count--
      bytes -= image.bytes
    }
  }
  client.getQueryCache().subscribe(event => {
    if (!event.query.meta?.image) return
    if (event.type === 'observerRemoved' || event.type === 'updated' && event.action.type === 'success') {
      queueMicrotask(trimImages)
    }
  })
  return client
}

export const webQueryClient = createWebQueryClient()
