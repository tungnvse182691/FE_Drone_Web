import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useAuthStore } from '../../../store/authStore'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { caseReportQuery, caseReportPhotoQuery, resetCaseReportMembership } from '../../../api/services/caseReportQueries'
import { triageService } from '../../../api/services/triageService'
import {
  matchedReport, pairKey, readSuggestions, ReviewChanged, verifySuggestions,
  type ReviewedPair, type SuggestionSide,
} from '../../../api/services/reportSuggestionService'
import { ReportComparisonCard } from './PossibleReportMatches'
import { caseIntakeError } from './useCaseIntake'

const label = (side: SuggestionSide) => 'RPT-' + side.reportId.slice(0, 8).toUpperCase()
const status = (error: unknown) => isAxiosError(error) ? error.response?.status : undefined

function useSide(epoch: number, side?: SuggestionSide) {
  const details = useQuery({
    ...caseReportQuery(epoch, side?.caseId, side?.caseVersion),
    select: reports => matchedReport(reports, side!),
  })
  const image = useQuery(caseReportPhotoQuery(epoch, side?.caseId ?? '', side?.reportId, details.data?.evidence))
  return { data: details.data, ready: !!image.data && !image.isError, error: details.error || image.error, retry: details.refetch }
}

export function ReportSuggestionQueue({ projectId, onLinked }: { projectId: string; onLinked: () => void }) {
  const epoch = useAuthStore(s => s.authEpoch)
  const userId = useAuthStore(s => s.user?.id)
  const client = useQueryClient()
  const queryKey = ['report-link-suggestions', epoch, userId, projectId]
  const query = useInfiniteQuery({
    queryKey, initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => readSuggestions(projectId, pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    gcTime: 0, retry: false, refetchOnReconnect: false,
  })
  const rows = [...new Map(query.data?.pages.flatMap(page => page.items).map(row => [pairKey(row), row])).values()]
  const [active, setActive] = useState('')
  const [target, setTarget] = useState('')
  const [selected, setSelected] = useState<ReviewedPair[]>([])
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef<AbortController | null>(null)
  useEffect(() => () => sending.current?.abort(), [])
  const pair = rows.find(row => row.suggestionId === active)
  const left = useSide(epoch, pair?.source)
  const right = useSide(epoch, pair?.candidate)
  const pending = target && triageService.pendingD2(target, 'report-links')
  const locked = busy || !!pending
  const sides = pair ? [pair.source, pair.candidate] : []
  const other = sides.find(side => side.caseId !== target)
  const choices = rows.filter(row => !target || row.source.caseId === target || row.candidate.caseId === target)
  const checked = selected.some(row => row.pair.suggestionId === active)
  const changeTarget = (id: string) => {
    setTarget(id)
    setSelected([])
    setReason('')
    setNotice('')
  }
  const close = () => { setActive(''); changeTarget('') }
  const reload = (message = '') => {
    close()
    setNotice(message)
    void client.resetQueries({ queryKey, exact: true })
  }
  const detailError = [left.error, right.error].find(error => error instanceof ReviewChanged || status(error) === 404) || left.error || right.error
  const next = query.data?.pages.at(-1)?.nextCursor
  const badCursor = !!next && (query.data?.pageParams.includes(next) || status(query.error) === 400)
  const stale = detailError instanceof ReviewChanged || status(detailError) === 404
  useEffect(() => {
    if (!busy && (badCursor || (active && (stale || !pair)))) {
      if (stale && pair) void resetCaseReportMembership(client, epoch, [pair.source.caseId, pair.candidate.caseId])
      reload(badCursor ? 'Đã tải lại danh sách từ đầu.' : new ReviewChanged().message)
    }
  }, [active, stale, badCursor, busy, pair])

  const submit = async () => {
    if (sending.current || !target || (!pending && (!selected.length || !reason.trim()))) return
    const controller = new AbortController()
    sending.current = controller
    setBusy(true)
    setNotice('')
    try {
      const reports = selected.map(({ pair }) => pair.source.caseId === target ? pair.candidate : pair.source)
      const result = await triageService.linkDuplicateReports(target, reports, reason, {
        signal: controller.signal,
        verify: cases => verifySuggestions(projectId, selected, cases, controller.signal),
      })
      if (controller.signal.aborted) return
      reload()
      void resetCaseReportMembership(client, epoch, [target, ...result.sourceCaseIds])
      onLinked()
    } catch (error) {
      if (controller.signal.aborted) return
      if (status(error) === 403 && isAxiosError(error) && error.response?.data?.code === 'csrf_failed') {
        if (useAuthStore.getState().authEpoch === epoch) useAuthStore.setState({ csrfToken: null })
        setNotice('Phiên xác nhận đã hết hạn. Vui lòng thử lại để lấy mã xác nhận mới.')
      } else if (error instanceof ReviewChanged || [401, 404, 409, 412].includes(status(error) ?? 0)) {
        void resetCaseReportMembership(client, epoch, [...new Set(selected.flatMap(s => [s.pair.source.caseId, s.pair.candidate.caseId]))])
        reload(new ReviewChanged().message)
      } else {
        setNotice(extractServerFieldErrors(error, { reason: ['reason'] }).reason ||
          (isAxiosError(error) && !error.response ? 'Mất kết nối. Hãy thử lại để kiểm tra kết quả.' : caseIntakeError(error)))
      }
    } finally {
      sending.current = null
      setBusy(false)
    }
  }

  const disabled = isAxiosError(query.error) && status(query.error) === 404 && query.error.response?.data?.code === 'feature_disabled'
  const more = query.hasNextPage && <Button size="sm" variant="secondary" loading={query.isFetchingNextPage}
    disabled={locked || query.isFetching} onClick={() => void query.fetchNextPage()}>Tải thêm</Button>
  const errorText = disabled ? 'Chưa bật gợi ý tự động. Bạn vẫn có thể dò thủ công.' :
    query.error ? caseIntakeError(query.error) : ''
  return <section aria-label="Nghi trùng – chờ duyệt" className="rg-holo-card flex flex-wrap items-center gap-3 p-4 text-sm">
    <div className="min-w-0 flex-1 basis-56">
      <h2 className="font-semibold">Nghi trùng – chờ duyệt</h2>
      {!pair && notice && <p role="alert" className="text-[var(--danger)]">{notice}</p>}
      {errorText ? <p role="alert">{errorText}</p> :
        <p role="status" className="text-[var(--text-secondary)]">{query.isPending ? 'Đang tải gợi ý…' :
          rows.length ? `${rows.length}${next ? '+' : ''} cặp phản ánh có thể cùng sự việc` : 'Chưa có gợi ý chờ duyệt'}</p>}
    </div>
    <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => reload()}>Làm mới</Button>
    {!!rows.length && !query.error && <Button size="sm" onClick={() => { setNotice(''); setActive(rows[0].suggestionId) }}>Đối chiếu</Button>}
    {!rows.length && more}
    {pair && <AppDialog open title="Có thể cùng sự việc" size="lg" preventClose={busy} onOpenChange={open => { if (!open) close() }}
      footer={<>
        <Button variant="secondary" disabled={busy} onClick={close}>Đóng</Button>
        <Button loading={busy} disabled={busy || (!pending && (!selected.length || !reason.trim() || !!detailError))}
          onClick={submit}>{pending ? 'Đối soát lại liên kết' : `Liên kết (${selected.length})`}</Button>
      </>}>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Cặp phản ánh" className="rg-field min-w-0 flex-1 basis-60" disabled={locked} value={active}
          onChange={e => { setActive(e.target.value); setNotice('') }}>
          {choices.map(row => <option key={row.suggestionId} value={row.suggestionId}>
            {selected.some(item => item.pair.suggestionId === row.suggestionId) ? '✓ ' : ''}
            {label(row.source)} ↔ {label(row.candidate)}
          </option>)}
        </select>
        {more}
        {target && <Button size="sm" variant="secondary" disabled={locked} onClick={() => changeTarget('')}>Đổi hồ sơ chính</Button>}
      </div>
      {errorText && <p role="alert">{errorText}</p>}
      <p className="text-sm text-[var(--text-secondary)]">Hai vị trí chụp cách nhau {pair.distanceMeters.toLocaleString('vi-VN')} m · Thời điểm tiếp nhận chênh {pair.timeDeltaSeconds.toLocaleString('vi-VN')} giây
        {pair.reasonCodes.includes('ACCURACY_UNAVAILABLE') && ' · Chưa có độ chính xác GPS của ảnh'}</p>
      <div className="grid gap-3 sm:grid-cols-2 text-sm">
        {sides.map((side, i) => {
          const view = i ? right : left
          return <div key={side.reportId} className="min-w-0 space-y-2">
            <label className="flex items-center gap-2 font-semibold">
              <input type="radio" name="main-case" className="accent-[var(--accent)]" checked={target === side.caseId}
                disabled={locked || !view.data} onChange={() => changeTarget(side.caseId)} />
              {target === side.caseId ? 'Hồ sơ chính' : 'Chọn làm hồ sơ chính'}
            </label>
            {view.data ? <ReportComparisonCard inDialog title="Phản ánh" report={view.data.report} evidenceId={side.evidenceId} /> :
              view.error ? <p role="alert">{caseIntakeError(view.error)} <button className="underline" onClick={() => void view.retry()}>Thử lại</button></p> :
              <p role="status">Đang tải phản ánh…</p>}
          </div>
        })}
      </div>
      {!target && <p className="text-sm text-[var(--text-secondary)]">Chọn hồ sơ chính để đánh dấu từng phản ánh cần liên kết.</p>}
      {target && other && !pending && <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="accent-[var(--accent)]" checked={checked}
          disabled={busy || !left.ready || !right.ready}
          onChange={() => setSelected(old => checked ? old.filter(row => row.pair.suggestionId !== active) :
            [...old.filter(row => ![row.pair.source, row.pair.candidate].some(s => s.reportId === other.reportId)),
              { pair, files: [left.data!.file, right.data!.file] }])} />
        Chuyển {label(other)} vào hồ sơ chính
      </label>}
      {pending && <p role="status">Liên kết trước cần đối soát. Thử lại sẽ giữ nguyên yêu cầu đã gửi.</p>}
      {(pending || selected.length > 0) && <p className="text-sm [overflow-wrap:anywhere]">
        {pending ? 'Đã gửi' : 'Đã chọn'} · {(pending ? pending.body.reportIds as string[] :
          selected.map(({ pair }) => (pair.source.caseId === target ? pair.candidate : pair.source).reportId))
          .map(id => 'RPT-' + id.slice(0, 8).toUpperCase()).join(', ')}
      </p>}
      {target && <label className="block space-y-1 text-sm font-medium">Lý do liên kết
        <textarea className="rg-field w-full" rows={2} disabled={locked} required maxLength={1000}
          value={pending ? pending.body.reason : reason} onChange={e => setReason(e.target.value)} />
      </label>}
      {notice && <p role="alert" className="text-sm text-[var(--danger)]">{notice}</p>}
    </AppDialog>}
  </section>
}
