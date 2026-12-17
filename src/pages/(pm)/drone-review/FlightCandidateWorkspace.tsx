import { useCallback, useDeferredValue, useEffect, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { pm12InfiniteQueryOptions, type AiCandidateOperationsItemDto, type Pm12Session } from '../../../api/pm12'
import { flightError, flightId, isFlightSourceNotReady } from '../../../api/services/pm12FlightService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { flightListReturnSearch } from '../surveys/surveyListNavigation'
import { FlightMissionDetail } from './FlightMissionDetail'
import { FlightCandidateEvidence } from './FlightCandidateEvidence'
import '../surveys/flightWorkspace.css'

export const candidateSourceLabels = {
  READY: 'Nguồn hiện hành', HISTORICAL: 'Nguồn lịch sử', SOURCE_NOT_READY: 'Chờ xác minh nguồn',
}
const decisionLabels = { UNDECIDED: 'Chờ quyết định', CONFIRM: 'Đã xác nhận', LINK: 'Đã liên kết', DISMISS: 'Đã loại' }
const allowed = (value: string | null, options: object) =>
  value && Object.prototype.hasOwnProperty.call(options, value) ? value : ''
const candidateLabel = (row: AiCandidateOperationsItemDto) => row.code === 'REPAIR_PATCH' ? 'Vết vá' : row.code || 'Ứng viên AI'

export function FlightCandidateWorkspace({ session, missionId }: { session: Pm12Session; missionId?: string }) {
  const [params] = useSearchParams()
  const location = useLocation()
  const catalog = useQuery(projectCatalogQuery(...session))
  const requested = params.get('projectId') ?? ''
  const projectId = catalog.data?.find(project => project.id === requested && flightId(requested))?.id ?? ''
  const backParams = flightListReturnSearch(
    (location.state as { surveyListSearch?: string } | null)?.surveyListSearch, projectId,
  )

  return <div className="pm-flight">
    <Link className="rg-link" state={location.state} to={'/pm/surveys?' + backParams}>Về danh sách chuyến bay</Link>
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {catalog.isError && <ErrorState title="Không đọc được dự án" message={flightError(catalog.error)} onRetry={() => void catalog.refetch()} />}
    {!missionId && !requested && catalog.isSuccess &&
      <p className="rg-empty">Chọn dự án trên thanh đầu trang để xem ứng viên AI.</p>}
    {catalog.isSuccess && ((requested && !projectId) || (missionId && (!projectId || !flightId(missionId)))) &&
      <p role="alert" className="rg-alert rg-alert-error">Dự án hoặc mã chuyến bay ngoài phạm vi được phép đọc.</p>}
    {projectId && (!missionId || flightId(missionId)) &&
      (missionId && params.get('view') !== 'ai'
        ? <FlightMissionDetail key={projectId + ':' + missionId} session={session} projectId={projectId} missionId={missionId} />
        : <CandidateQueue key={projectId + ':' + (missionId ?? '')} session={session} projectId={projectId} missionId={missionId} />)}
  </div>
}

function CandidateQueue({ session, projectId, missionId }: { session: Pm12Session; projectId: string; missionId?: string }) {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const location = useLocation()
  const search = (params.get('candidateSearch') ?? '').slice(0, 80)
  const deferred = useDeferredValue(search.trim())
  const sourceStatus = allowed(params.get('candidateSource'), candidateSourceLabels)
  const decision = allowed(params.get('candidateDecision'), decisionLabels)
  const detailParams = new URLSearchParams({ mode: 'b6', projectId })
  const leg = params.get('leg')
  if (flightId(leg)) detailParams.set('leg', leg)
  const change = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true, state: location.state })
  }
  const options = pm12InfiniteQueryOptions(session, 'searchProjectAiCandidates', {
    projectId, missionId, search: deferred || undefined, sourceStatus: sourceStatus || undefined, decision: decision || undefined, limit: 25,
  })
  const query = useInfiniteQuery({ ...options, refetchOnMount: 'always', refetchOnWindowFocus: 'always' })
  const retryQueue = () => void client.resetQueries({ queryKey: options.queryKey, exact: true })
  const rows = [...new Map(query.data?.pages.flatMap(page => page.items ?? [])
    .filter(row => flightId(row.candidateId) && flightId(row.missionId) && (!missionId || row.missionId === missionId))
    .map(row => [row.candidateId, row])).values()]
  const select = (name: string, label: string, value: string, labels: Record<string, string>) => <label className="grid gap-1 text-sm">
    {label}<select className="rg-input" value={value} onChange={event => change(name, event.target.value)}>
      <option value="">Tất cả</option>
      {Object.entries(labels).map(([id, caption]) => <option key={id} value={id}>{caption}</option>)}
    </select>
  </label>

  return <section className="pm-flight">
    <div className="pm-flight-head">
      <h1 className="text-xl font-semibold">Ứng viên AI {missionId ? 'của chuyến bay' : 'theo dự án'}</h1>
      {missionId && <Link className="rg-link" state={location.state}
        to={'/pm/drone-mission/' + missionId + '?' + detailParams}>Chi tiết chuyến bay</Link>}
    </div>
    <div className="pm-flight-filters">
      <label className="grid gap-1 text-sm">Mã ứng viên, nguồn hoặc loại lỗi
        <input type="search" className="rg-input" value={search} maxLength={80} onChange={event => change('candidateSearch', event.target.value)} />
      </label>
      {select('candidateSource', 'Trạng thái nguồn', sourceStatus, candidateSourceLabels)}
      {select('candidateDecision', 'Quyết định', decision, decisionLabels)}
    </div>
    {query.isError && <ErrorState title={isFlightSourceNotReady(query.error) ? 'Chưa có nguồn ứng viên AI' : 'Không đọc được ứng viên AI'}
      message={flightError(query.error)} onRetry={retryQueue} />}
    {query.isPending || deferred !== search.trim() ? <p role="status">Đang đọc ứng viên AI…</p> :
      !query.isError && rows.length ? <CandidateSelection key={JSON.stringify(options.queryKey)} rows={rows} projectId={projectId}
        session={session} onRetry={retryQueue} />
        : !query.isError && <p className="rg-empty">Không có ứng viên phù hợp.</p>}
    {query.hasNextPage && !query.isError && <button type="button" className="rg-btn" disabled={query.isFetching}
      onClick={() => void query.fetchNextPage()}>Tải thêm ứng viên</button>}
  </section>
}

function CandidateSelection({ rows, projectId, session, onRetry }: {
  rows: AiCandidateOperationsItemDto[]; projectId: string; session: Pm12Session; onRetry: () => void
}) {
  const [selected, setSelected] = useState<string>()
  const [sourceError, setSourceError] = useState<unknown>(null)
  const [mode, setMode] = useState<'photo' | 'video'>('photo')
  const [showRegion, setShowRegion] = useState(true)
  const current = rows.findIndex(row => row.candidateId === selected)
  const row = rows[current]
  const onSourceUnavailable = useCallback((error: unknown) => {
    setSelected(undefined)
    setSourceError(error)
  }, [])
  useEffect(() => {
    if (sourceError) return
    const step = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, button, video, [contenteditable]'))) return
      const next = event.key === 'ArrowLeft' ? rows[current - 1] : event.key === 'ArrowRight' ? rows[current + 1] : undefined
      if (next) {
        event.preventDefault()
        setSelected(next.candidateId)
      }
    }
    window.addEventListener('keydown', step)
    return () => window.removeEventListener('keydown', step)
  }, [current, rows, sourceError])
  const navigation = <div className="pm-flight-ai-nav" role="group" aria-label="Chuyển ứng viên">
    <button type="button" className="rg-btn" aria-label="Ứng viên trước" aria-keyshortcuts="ArrowLeft"
      disabled={current <= 0} onClick={() => setSelected(rows[current - 1].candidateId)}><ChevronLeft size={16} aria-hidden="true" />Trước</button>
    <span className="pm-flight-meta" aria-live="polite">{row ? current + 1 + ' / ' : ''}{rows.length} đã tải</span>
    <button type="button" className="rg-btn" aria-label="Ứng viên sau" aria-keyshortcuts="ArrowRight"
      disabled={current + 1 >= rows.length} onClick={() => setSelected(rows[current + 1].candidateId)}>Tiếp<ChevronRight size={16} aria-hidden="true" /></button>
  </div>
  if (sourceError) return <ErrorState title="Chưa có nguồn ứng viên AI" message={flightError(sourceError)} onRetry={onRetry} />
  return <>
    <details className="rg-panel min-w-0 p-3 space-y-3">
      <summary className="font-semibold cursor-pointer">Hàng chờ thẩm định</summary>
      {([['Khiếm khuyết', rows.filter(item => item.code !== 'REPAIR_PATCH')],
        ['Vết vá', rows.filter(item => item.code === 'REPAIR_PATCH')]] as const).map(([title, group]) => group.length > 0 &&
        <section key={title} className="space-y-1">
          <h2 className="font-semibold">{title}</h2>
          <ol role="list">{group.map((item, index) => <li key={item.candidateId}>
            <button type="button" aria-pressed={item === row}
              onClick={() => setSelected(item.candidateId)}
              className="pm-flight-choice pm-flight-card w-full text-left text-sm">
              <span className="pm-flight-meta">{index + 1}</span>
              <span>
                <strong>{candidateLabel(item)}</strong>
                <span className="block font-mono text-xs">{item.candidateId}</span>
                <span className="pm-flight-meta block">{candidateSourceLabels[item.sourceStatus as keyof typeof candidateSourceLabels] ?? item.sourceStatus}
                  {' · '}{decisionLabels[item.decision as keyof typeof decisionLabels] ?? item.decision}</span>
              </span>
            </button>
          </li>)}</ol>
        </section>)}
    </details>
    {navigation}
    {row ? <FlightCandidateEvidence key={row.candidateId} row={row} rows={rows} session={session} projectId={projectId}
      mode={mode} setMode={setMode} showRegion={showRegion} toggleRegion={() => setShowRegion(value => !value)}
      onSelect={next => setSelected(next.candidateId)} onSourceUnavailable={onSourceUnavailable} />
      : <p className="rg-empty">Chọn ứng viên để xem bằng chứng.</p>}
  </>
}
