import { useInfiniteQuery } from '@tanstack/react-query'
import { ArrowUpRight, ClipboardCheck, ClipboardList, FileCheck, FilePenLine, Files, MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { type OperationsProjectTotals, type OperationsSummary, type Pm12Session } from '../../../api/pm12'
import { Dialog, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { isCount, nextOperationsCursor, type OfficeRole } from './operationsDashboardModel'
import { readCounter, type Counter, type DrilldownRow, type PmCounter, type SupCounter } from './operationsCounterReads'
import { operationError, readDenied } from './useOperationsDashboardState'

const definitions = {
  verificationCases: { label: 'Hồ sơ xác minh', icon: Files },
  verifiedDefects: { label: 'Lỗi đã xác nhận', icon: MapPin },
  pendingResults: { label: 'Chờ hậu kiểm', icon: ClipboardList },
  returnedPackages: { label: 'Gói cần chỉnh sửa', icon: FilePenLine },
  pendingApproval: { label: 'Gói chờ duyệt', icon: ClipboardCheck },
  pendingAcceptance: { label: 'Gói chờ nghiệm thu', icon: FileCheck },
} as const

const pmCounters: PmCounter[] = ['verificationCases', 'verifiedDefects', 'pendingResults', 'returnedPackages']
const pmPages: Record<PmCounter, string> = {
  verificationCases: 'ai-inbox?history=ACTIVE',
  verifiedDefects: 'defects?status=VERIFIED',
  pendingResults: 'fast-track?view=results&canReview=true',
  returnedPackages: 'proposals?state=RETURNED',
}
const supCounters: SupCounter[] = ['pendingApproval', 'pendingAcceptance']
const number = new Intl.NumberFormat('vi-VN')



function CounterList({ counter, session, projectId }: { counter: Counter; session: Pm12Session; projectId: string }) {
  const query = useInfiniteQuery({
    queryKey: ['pm13-dashboard-counter', ...session, projectId, counter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => readCounter(session, counter, projectId, pageParam, signal),
    getNextPageParam: nextOperationsCursor,
    retry: false,
    refetchOnMount: 'always',
  })
  const rows = new Map<string, DrilldownRow>()
  if (!readDenied(query.error)) {
    for (const page of query.data?.pages ?? []) {
      for (const item of page.items ?? []) {
        if (!rows.has(item.id)) rows.set(item.id, item)
      }
    }
  }
  return <>
    {query.isPending && <p role="status">Đang tải danh sách…</p>}
    {query.isError && <ErrorState title="Không tải được danh sách" message={operationError(query.error)}
      onRetry={() => query.isFetchNextPageError ? void query.fetchNextPage() : void query.refetch()} />}
    {query.isSuccess && !rows.size && <EmptyState embedded
      title={query.hasNextPage ? 'Trang đã tải chưa có mục phù hợp' : 'Không có mục phù hợp'} />}
    {rows.size > 0 && <ol className="operations-rows">
      {[...rows.values()].map(({ id, code, label, href }, index) => <li key={id}>
        <div className="operations-row work-row operations-counter-row">
          <span className="operations-row-number pm-stt">{index + 1}</span>
          {href ? <Link className="rg-link operations-row-copy" to={href}>
            <strong>{label}</strong>{code && <small className="font-mono">{code}</small>}
          </Link> : <span className="operations-row-copy">
            <strong>{label}</strong>{code && <small className="font-mono">{code}</small>}
          </span>}
        </div>
      </li>)}
    </ol>}
    {query.hasNextPage && !query.isError && <button type="button" className="btn"
      disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
      {query.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}
    </button>}
  </>
}

function CounterCard({ counter, count, detail, session, projectId, projects, onOpen }: {
  counter: Counter
  count?: number
  detail?: string
  session: Pm12Session
  projectId?: string
  projects: readonly OperationsProjectTotals[]
  onOpen: () => void
}) {
  const { label, icon: Icon } = definitions[counter]
  const [params, setParams] = useSearchParams()
  const open = params.get('workQueue') === counter
  const choice = open ? params.get('queueProject') ?? '' : ''
  const setQueue = (nextOpen: boolean, nextProject?: string) => {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (nextOpen) next.set('workQueue', counter)
      else next.delete('workQueue')
      if (nextOpen && nextProject) next.set('queueProject', nextProject)
      else next.delete('queueProject')
      return next
    }, { replace: true, preventScrollReset: true })
  }
  useEffect(() => {
    if (open) onOpen()
  }, [open, choice, onOpen])
  const selected = projects.find(project => project.projectId?.toLowerCase() === (projectId ?? choice).toLowerCase())
  const contents = <>
    <span className="operations-metric-icon"><Icon size={16} aria-hidden="true" /></span>
    <strong>{isCount(count) ? number.format(count) : '—'}</strong>
    <span>{label}{detail && <small className="operations-counter-detail">{detail}</small>}</span>
  </>
  if (!isCount(count)) return <button type="button" disabled>{contents}</button>
  if (projectId && counter !== 'pendingApproval' && counter !== 'pendingAcceptance' && !open) {
    return <Link to={'/pm/' + pmPages[counter] + '&projectId=' + encodeURIComponent(projectId)}>
      {contents}<ArrowUpRight size={15} aria-hidden="true" className="operations-external" />
    </Link>
  }
  return <Dialog open={open} onOpenChange={next => setQueue(next)}>
    <DialogTrigger asChild><button type="button">{contents}
      <ArrowUpRight size={15} aria-hidden="true" className="operations-external" />
    </button></DialogTrigger>
    <DialogContent title={label} className="operations-counter-dialog">
      {!projectId && <label className="operations-counter-project">Dự án
        <select className="operations-filter" value={selected?.projectId ?? ''} onChange={event => setQueue(true, event.target.value)}>
          <option value="">Chọn dự án</option>
          {projects.map(project => {
            const projectCount = counter === 'pendingApproval' || counter === 'pendingAcceptance'
              ? project.supervisor?.[counter] : project.pm?.[counter]
            return <option key={project.projectId} value={project.projectId}>
              {project.name || project.projectCode || 'Dự án'}{isCount(projectCount) ? ' · ' + number.format(projectCount) : ''}
            </option>
          })}
        </select>
      </label>}
      {!projects.length && <p>Chưa có dự án trong phạm vi.</p>}
      {open && selected?.projectId && <CounterList key={selected.projectId} counter={counter} session={session} projectId={selected.projectId} />}
    </DialogContent>
  </Dialog>
}

export function OperationsCounters({ role, data, session, projectId, projects, onRefresh, loading, error }: {
  role: OfficeRole
  data?: OperationsSummary
  session: Pm12Session
  projectId?: string
  projects: OperationsProjectTotals[]
  onRefresh: () => void
  loading?: boolean
  error?: unknown
}) {
  const selected = projectId ? projects.find(project => project.projectId?.toLowerCase() === projectId.toLowerCase()) : undefined
  const pm = role === 'pm' && data ? data.totals?.pm ?? selected?.pm : undefined
  const sup = role === 'sup' ? data?.totals?.supervisor : undefined
  const counters = role === 'pm' ? pmCounters.map(counter => ({ counter, count: pm?.[counter], detail: undefined }))
    : sup ? supCounters.map(counter => ({
      counter, count: sup[counter],
      detail: counter === 'pendingApproval' && isCount(sup.newPlans) && isCount(sup.resubmittedPlans)
        ? number.format(sup.newPlans) + ' lần đầu · ' + number.format(sup.resubmittedPlans) + ' trình lại' : undefined,
    })) : []
  if (!projectId && !counters.some(entry => isCount(entry.count))) return null
  return <section className="operations-panel" aria-label={role === 'pm' ? 'Chỉ số dự án' : 'Công việc theo vai trò'} aria-busy={loading}>
    <div className={role === 'pm' ? 'operations-metrics office-metrics' : 'operations-metrics sg-metrics'}>
      {counters.map(({ counter, count, detail }) => <CounterCard key={counter}
        counter={counter} count={count} detail={detail} session={session} projectId={projectId} projects={projects} onOpen={onRefresh} />)}
    </div>
    {loading && <p className="operations-message" role="status">Đang tải chỉ số…</p>}
    {error != null && <ErrorState className="operations-message" title="Không tải được chỉ số"
      message={operationError(error)} onRetry={onRefresh} />}
  </section>
}
