import { useQuery } from '@tanstack/react-query'
import { dashboardService } from '../../../api/services/dashboardService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import type { Pm12Session } from '../../../api/pm12'
import { OperationalClocksWidget } from './OperationalClocksWidget'
import { operationError } from './useOperationsDashboardState'

export function DashboardDeadlineTools({ projectId, clockId, session, onChanged }: {
  projectId: string
  clockId: string | null
  session: Pm12Session
  onChanged: () => void
}) {
  const [epoch, user, role] = session
  const catalog = useQuery(projectCatalogQuery(epoch, user, role))
  const projects = catalog.data?.filter(row => row.id.toLowerCase() === projectId.toLowerCase()) ?? []
  const query = useQuery({
    queryKey: ['pm-dashboard-clock-tools', ...session, projectId],
    enabled: catalog.isSuccess && projects.length === 1,
    queryFn: ({ signal }) => dashboardService.getPMClocks(projects, epoch, signal),
    retry: false,
  })
  const selected = query.data?.clocks.find(row => row.id === clockId)
  const clocks = selected ? [selected, ...query.data!.clocks.filter(row => row !== selected)] : query.data?.clocks ?? []
  return <OperationalClocksWidget
    clocks={clocks}
    loading={catalog.isPending || query.isLoading}
    truncated={query.data?.clocksTruncated}
    error={catalog.error || query.error ? operationError(catalog.error ?? query.error) : undefined}
    onRetry={() => void (catalog.isError ? catalog.refetch() : query.refetch())}
    onChanged={() => { void query.refetch(); onChanged() }}
  />
}
