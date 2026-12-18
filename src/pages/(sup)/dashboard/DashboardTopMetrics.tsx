import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, BadgeCheck, ClipboardCheck, FilePlus2, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { pm12InfiniteQueryOptions, type OperationsPackage, type OperationsRoleTotals, type Pm12Session } from '../../../api/pm12'
import { Dialog, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { displayCode, isCount, nextOperationsCursor, officePath } from '../../(pm)/dashboard/operationsDashboardModel'
import { operationError, readDenied } from '../../(pm)/dashboard/useOperationsDashboardState'

type SupervisorCounts = NonNullable<OperationsRoleTotals['supervisor']>
type Metric = keyof SupervisorCounts

const metrics = {
  pendingApproval: { label: 'Chờ duyệt', icon: ClipboardCheck },
  newPlans: { label: 'Kế hoạch mới', icon: FilePlus2 },
  resubmittedPlans: { label: 'Trình lại', icon: RotateCcw },
  pendingAcceptance: { label: 'Chờ nghiệm thu', icon: BadgeCheck },
} as const

const number = new Intl.NumberFormat('vi-VN')

function PackageQueue({ metric, projectId, session }: { metric: Metric; projectId: string; session: Pm12Session }) {
  const acceptance = metric === 'pendingAcceptance'
  const queryClient = useQueryClient()
  const options = pm12InfiniteQueryOptions(session, 'SearchOperationsPackages', { projectId, queue: metric, limit: 25 })
  const queue = useInfiniteQuery({
    ...options,
    getNextPageParam: nextOperationsCursor,
    refetchOnMount: 'always',
  })
  function retry() {
    const response = (queue.error as { response?: { status?: number } } | null)?.response
    if (response?.status === 400 && queue.data) {
      void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })
    } else if (queue.isFetchNextPageError) {
      void queue.fetchNextPage()
    } else {
      void queue.refetch()
    }
  }
  const rows = new Map<string, OperationsPackage>()
  if (!readDenied(queue.error)) {
    for (const page of queue.data?.pages ?? []) {
      for (const row of page.items ?? []) {
        if (!row.packageId || row.projectId?.toLowerCase() !== projectId.toLowerCase()) continue
        rows.set(row.packageId, row)
      }
    }
  }

  return <>
    {queue.isPending && <p role="status">Đang tải danh sách…</p>}
    {queue.isError && <ErrorState title="Không tải được danh sách gói" message={operationError(queue.error)} onRetry={retry} />}
    {queue.isSuccess && !rows.size && <EmptyState embedded
      title={queue.data?.pages.at(-1)?.nextCursor ? 'Chưa có gói phù hợp trong phần đã tải' : 'Không có gói phù hợp'} />}
    {rows.size > 0 && <>
      <div className="operations-column-label">STT</div>
      <ol className="operations-rows">
        {[...rows].map(([id, row], index) => {
          const section = acceptance || row.kind === 'FAST_TRACK_ONLY' ? 'acceptance' : 'proposals'
          return <li key={id}>
            <Link className="operations-row sg-list-row operations-counter-row"
              to={officePath('sup', section + '/' + encodeURIComponent(id), new URLSearchParams({ projectId, source: 'r4' }))}>
              <span className="operations-row-number pm-stt">{String(index + 1).padStart(2, '0')}</span>
              <span className="operations-row-copy">
                <strong>{displayCode(row.packageCode) ?? 'Gói sửa chữa'}</strong>
                {isCount(row.revision) && <small>Bản {row.revision}</small>}
              </span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </li>
        })}
      </ol>
    </>}
    {queue.hasNextPage && !queue.isError && <button type="button" className="btn" disabled={queue.isFetching}
      onClick={() => void queue.fetchNextPage()}>
      {queue.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}
    </button>}
  </>
}

function MetricQueue({ metric, projectId, session, value, progress }: {
  metric: Metric
  projectId: string
  session: Pm12Session
  value?: number
  progress?: boolean
}) {
  const { label, icon: Icon } = metrics[metric]
  return <Dialog>
    <DialogTrigger asChild>
      {progress ? <button type="button" className="pm-progress-row sup-progress-row" disabled={!isCount(value)}>
        <span className="pm-progress-label">
          <b><Icon size={15} aria-hidden="true" />{label}</b>
          <small>{isCount(value) ? number.format(value) + ' gói' : '—'}</small>
        </span>
      </button> : <button type="button" disabled={!isCount(value)}>
        <span className="operations-metric-icon"><Icon size={16} aria-hidden="true" /></span>
        <strong>{isCount(value) ? number.format(value) : '—'}</strong>
        <span>{label}</span>
        <ArrowUpRight size={15} aria-hidden="true" className="operations-external" />
      </button>}
    </DialogTrigger>
    <DialogContent title={label} className="operations-counter-dialog sup-queue-dialog">
      <PackageQueue metric={metric} session={session} projectId={projectId} />
    </DialogContent>
  </Dialog>
}

export function DashboardTopMetrics({ counts, projectId, session, progress }: {
  counts?: SupervisorCounts | null
  projectId: string
  session: Pm12Session
  progress?: boolean
}) {
  const fields: Metric[] = progress ? ['pendingApproval', 'pendingAcceptance'] : Object.keys(metrics) as Metric[]
  return <div className={progress ? undefined : 'operations-metrics sg-metrics'} role="group" aria-label="Tình hình sửa chữa">
    {fields.map(metric =>
      <MetricQueue key={metric} {...{ metric, projectId, session, progress }} value={counts?.[metric]} />)}
  </div>
}
