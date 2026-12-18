import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, List } from 'lucide-react'
import { pm12InfiniteQueryOptions, type AiCandidateOperationsItemDto, type Pm12Session } from '../../../api/pm12'
import { flightError, flightId, isFlightSourceNotReady } from '../../../api/services/pm12FlightService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { Dialog, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { flightText } from '../surveys/flightLabels'
import { flightListReturnSearch } from '../surveys/surveyListNavigation'
import { FlightMissionDetail } from './FlightMissionDetail'
import { FlightCandidateEvidence } from './FlightCandidateEvidence'
import '../surveys/flightWorkspace.css'
import './candidateReview.css'

export const candidateSourceLabels = {
  READY: 'Nguồn hiện hành', HISTORICAL: 'Nguồn lịch sử', SOURCE_NOT_READY: 'Chờ xác minh nguồn',
}
const decisionLabels = { UNDECIDED: 'Chờ quyết định', CONFIRM: 'Đã xác nhận', LINK: 'Đã liên kết', DISMISS: 'Đã loại' }
const allowed = (value: string | null, options: object) =>
  value && Object.prototype.hasOwnProperty.call(options, value) ? value : ''
const candidateLabel = (row: AiCandidateOperationsItemDto) => row.code === 'REPAIR_PATCH' ? 'Vết vá' : flightText(row.code) || 'Ứng viên AI'

export function FlightCandidateWorkspace({ session, missionId, review, inboxBack }: {
  session: Pm12Session; missionId?: string; review?: boolean; inboxBack?: ReactNode
}) {
  const [params] = useSearchParams()
  const showCandidates = review || params.get('view') === 'ai'
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [missionId, showCandidates])
  const location = useLocation()
  const catalog = useQuery(projectCatalogQuery(...session))
  const projects = params.getAll('projectId')
  const requested = projects.length === 1 ? projects[0] : ''
  const projectId = catalog.data?.find(project => project.id === requested && flightId(requested))?.id ?? ''
  const backParams = flightListReturnSearch(
    (location.state as { surveyListSearch?: string } | null)?.surveyListSearch, projectId,
  )

  const listBack = <Link className="rg-link pm-flight-back" state={location.state} to={'/pm/surveys?' + backParams}>
    <ArrowLeft size={16} aria-hidden="true" />Danh sách chuyến
  </Link>
  const canOpen = catalog.isSuccess && !!projectId && (!missionId || flightId(missionId))

  return <div className="pm-flight">
    {!canOpen && <header className="pm-flight-head"><h1 className="pm-flight-title">
      {missionId && !showCandidates ? 'Chi tiết chuyến bay' : 'Thẩm định AI'}
    </h1>{inboxBack ?? listBack}</header>}
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {catalog.isError && <ErrorState title="Không đọc được dự án" message={flightError(catalog.error)} onRetry={() => void catalog.refetch()} />}
    {!requested && catalog.isSuccess &&
      <p className="rg-empty">Chọn dự án trên thanh đầu trang để tiếp tục.</p>}
    {catalog.isSuccess && requested && (!projectId || (missionId && !flightId(missionId))) &&
      <p role="alert" className="rg-alert rg-alert-error">Dự án hoặc mã chuyến bay ngoài phạm vi được phép đọc.</p>}
    {canOpen &&
      (missionId && !showCandidates
        ? <FlightMissionDetail key={projectId + ':' + missionId} session={session} projectId={projectId} missionId={missionId} back={listBack} />
        : <CandidateQueue key={projectId + ':' + (missionId ?? '')} session={session} projectId={projectId} missionId={missionId} listBack={inboxBack ?? listBack} />)}
  </div>
}

function CandidateQueue({ session, projectId, missionId, listBack }: {
  session: Pm12Session; projectId: string; missionId?: string; listBack: ReactNode
}) {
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
  const draft = useRef({ dirty: false, busy: false })
  const [discard, setDiscard] = useState<() => void>()
  const guard = useCallback((action: () => void) => {
    if (draft.current.busy) return
    if (draft.current.dirty) setDiscard(() => action)
    else action()
  }, [])
  const updateDraft = useCallback((dirty: boolean, busy: boolean) => {
    draft.current = { dirty, busy }
  }, [])
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (draft.current.dirty || draft.current.busy) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [])
  const change = (name: string, value: string) => guard(() => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true, state: location.state })
  })
  const options = pm12InfiniteQueryOptions(session, 'searchProjectAiCandidates', {
    projectId, missionId, search: deferred || undefined, sourceStatus: sourceStatus || undefined, decision: decision || undefined, limit: 25,
  })
  const query = useInfiniteQuery({ ...options, refetchOnMount: 'always', refetchOnWindowFocus: 'always' })
  const retryQueue = () => void client.resetQueries({ queryKey: options.queryKey, exact: true })
  const rows = [...new Map(query.data?.pages.flatMap(page => page.items ?? [])
    .filter(row => flightId(row.candidateId) && flightId(row.missionId) && (!missionId || row.missionId === missionId))
    .map(row => [row.candidateId, row])).values()]
  const select = (name: string, label: string, value: string, labels: Record<string, string>) => <label className="grid gap-1 text-sm">
    {label}<select className="ux-input" value={value} onChange={event => change(name, event.target.value)}>
      <option value="">Tất cả</option>
      {Object.entries(labels).map(([id, caption]) => <option key={id} value={id}>{caption}</option>)}
    </select>
  </label>

  return <section className="pm-flight candidate-review">
    <AppDialog open={!!discard} title="Bỏ quyết định chưa lưu?" onOpenChange={open => { if (!open) setDiscard(undefined) }}>
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={() => setDiscard(undefined)}>Tiếp tục sửa</button>
        <button type="button" className="btn" onClick={() => { discard?.(); setDiscard(undefined) }}>Bỏ thay đổi</button>
      </div>
    </AppDialog>
    <div className="pm-flight-head">
      <div>
        <h1 className="pm-flight-title">Thẩm định AI</h1>
        <p className="pm-flight-meta">{missionId ? 'Ứng viên của chuyến bay' : 'Ứng viên theo dự án'}</p>
      </div>
      {missionId ? <Link className="rg-link pm-flight-back" state={location.state}
        to={'/pm/drone-mission/' + missionId + '?' + detailParams}>
        <ArrowLeft size={16} aria-hidden="true" />Chi tiết chuyến bay
      </Link> : listBack}
    </div>
    <div className="panel ux-toolbar candidate-toolbar">
      <label className="grid gap-1 text-sm">Mã ứng viên, nguồn hoặc loại lỗi
        <input type="search" className="ux-input" value={search} maxLength={80} onChange={event => change('candidateSearch', event.target.value)} />
      </label>
      {select('candidateSource', 'Trạng thái nguồn', sourceStatus, candidateSourceLabels)}
      {select('candidateDecision', 'Quyết định', decision, decisionLabels)}
    </div>
    {query.isError && <ErrorState title={isFlightSourceNotReady(query.error) ? 'Chưa có nguồn ứng viên AI' : 'Không đọc được ứng viên AI'}
      message={flightError(query.error)} onRetry={retryQueue} />}
    {query.isPending || deferred !== search.trim() ? <p role="status">Đang đọc ứng viên AI…</p> :
      !query.isError && rows.length ? <CandidateSelection key={JSON.stringify(options.queryKey)} rows={rows} projectId={projectId}
        session={session} onRetry={retryQueue} guard={guard} updateDraft={updateDraft} blocked={!!discard} />
        : !query.isError && <div className="panel pad empty">{search.trim() || sourceStatus || decision
          ? 'Không có ứng viên phù hợp.' : missionId ? 'Chuyến bay chưa có ứng viên AI.' : 'Dự án chưa có ứng viên AI.'}</div>}
    {query.hasNextPage && !query.isError && <button type="button" className="btn" disabled={query.isFetching}
      onClick={() => void query.fetchNextPage()}>Tải thêm ứng viên</button>}
  </section>
}

function CandidateSelection({ rows, projectId, session, onRetry, guard, updateDraft, blocked }: {
  guard: (action: () => void) => void; updateDraft: (dirty: boolean, busy: boolean) => void; blocked: boolean
  rows: AiCandidateOperationsItemDto[]; projectId: string; session: Pm12Session; onRetry: () => void
}) {
  const [selected, setSelected] = useState(rows[0]?.candidateId)
  const choose = useCallback((id?: string) => {
    if (id !== selected) guard(() => setSelected(id))
  }, [guard, selected])
  const [queueOpen, setQueueOpen] = useState(false)
  const [sourceError, setSourceError] = useState<unknown>(null)
  const [mode, setMode] = useState<'photo' | 'video'>('video')
  const queueTrigger = useRef<HTMLButtonElement>(null)
  const [showRegion, setShowRegion] = useState(true)
  const current = rows.findIndex(row => row.candidateId === selected)
  const row = rows[current]
  const onSourceUnavailable = useCallback((error: unknown) => {
    setSelected(undefined)
    setSourceError(error)
  }, [])
  useEffect(() => {
    if (!row || sourceError || queueOpen || blocked) return
    const step = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, button, video, [contenteditable]'))) return
      const next = event.key === 'ArrowLeft' ? rows[current - 1] : event.key === 'ArrowRight' ? rows[current + 1] : undefined
      if (next) {
        event.preventDefault()
        choose(next.candidateId)
      }
    }
    window.addEventListener('keydown', step)
    return () => window.removeEventListener('keydown', step)
  }, [current, row, rows, sourceError, queueOpen, blocked, choose])
  const navigation = <div className="pm-flight-ai-nav" role="group" aria-label="Chuyển ứng viên">
    <button type="button" className="btn" aria-label="Ứng viên trước" aria-keyshortcuts="ArrowLeft"
      disabled={current <= 0} onClick={() => choose(rows[current - 1].candidateId)}><ChevronLeft size={16} aria-hidden="true" />Trước</button>
    <span className="pm-flight-meta" aria-live="polite">{row ? current + 1 + ' / ' : ''}{rows.length} đã tải</span>
    <button type="button" className="btn" aria-label="Ứng viên sau" aria-keyshortcuts="ArrowRight"
      disabled={current + 1 >= rows.length} onClick={() => choose(rows[current + 1].candidateId)}>Tiếp<ChevronRight size={16} aria-hidden="true" /></button>
  </div>
  if (sourceError) return <ErrorState title="Chưa có nguồn ứng viên AI" message={flightError(sourceError)} onRetry={onRetry} />
  return <>
    <Dialog open={queueOpen} onOpenChange={setQueueOpen}>
      <DialogTrigger asChild>
        <button ref={queueTrigger} type="button" className="btn candidate-picker">
          <List size={16} aria-hidden="true" />Hàng chờ ({rows.length})
        </button>
      </DialogTrigger>
      <DialogContent className="pm-flight-queue-dialog" title="Hàng chờ thẩm định" description={rows.length + ' ứng viên đã tải'}
        onCloseAutoFocus={event => {
          event.preventDefault()
          queueTrigger.current?.focus()
        }}>
        <div className="space-y-3">
          {([['Khiếm khuyết', rows.filter(item => item.code !== 'REPAIR_PATCH')],
            ['Vết vá', rows.filter(item => item.code === 'REPAIR_PATCH')]] as const).map(([title, group]) => group.length > 0 &&
            <section key={title} className="space-y-1">
              <h2 className="font-semibold">{title}</h2>
              <div className="pm-flight-ledger-label">STT</div>
              <ol className="pm-flight-queue-rows" role="list">{group.map((item, index) => <li key={item.candidateId}>
                <button type="button" aria-pressed={item === row}
                  onClick={() => { choose(item.candidateId); setQueueOpen(false) }}
                  className="pm-flight-queue-row">
                  <span className="pm-stt">{index + 1}</span>
                  <span>
                    <strong>{candidateLabel(item)}</strong>
                    {item.trace?.timestampMs != null && <span className="block text-xs">{(item.trace.timestampMs / 1000).toFixed(2)} giây</span>}
                    <span className="pm-flight-meta block">{candidateSourceLabels[item.sourceStatus as keyof typeof candidateSourceLabels] ?? 'Chưa rõ'}</span>
                  </span>
                  <span className="pm-flight-status">{decisionLabels[item.decision as keyof typeof decisionLabels] ?? 'Chưa rõ'}</span>
                </button>
              </li>)}</ol>
            </section>)}
        </div>
      </DialogContent>
    </Dialog>
    {row ? <FlightCandidateEvidence key={JSON.stringify([row.candidateId, row.version, row.sourceId])} row={row} rows={rows} session={session} projectId={projectId}
      mode={mode} setMode={setMode} paused={queueOpen || blocked} updateDraft={updateDraft} navigation={navigation} showRegion={showRegion} toggleRegion={() => setShowRegion(value => !value)}
      onSelect={next => choose(next.candidateId)} onSourceUnavailable={onSourceUnavailable} />
      : <p className="rg-panel rg-empty">Chọn một ứng viên từ hàng chờ để xem bằng chứng.</p>}
  </>
}
