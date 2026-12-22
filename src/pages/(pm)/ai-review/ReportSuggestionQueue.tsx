import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQueries, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useAuthStore } from '../../../store/authStore'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { caseReportQuery, caseReportPhotoQuery, resetCaseReportMembership } from '../../../api/services/caseReportQueries'
import { triageService } from '../../../api/services/triageService'
import {
  comparisonGroups, sideKey, matchedReport, pairKey, readSuggestions, ReviewChanged, verifySuggestions,
  type ReviewedPair,
} from '../../../api/services/reportSuggestionService'
import { ReportComparisonCard } from './PossibleReportMatches'
import { caseIntakeError } from './useCaseIntake'

const status = (error: unknown) => isAxiosError(error) ? error.response?.status : undefined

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
  const groups = comparisonGroups(rows)
  const reportCount = new Set(groups.flat().map(side => side.reportId)).size
  const sides = groups.find(group => group.some(side => sideKey(side) === active)) ?? []
  const mainIndex = sides.findIndex(side => sideKey(side) === target)
  const main = sides[mainIndex]
  const details = useQueries({ queries: sides.map(side => ({
    ...caseReportQuery(epoch, side.caseId, side.caseVersion),
    select: (reports: Parameters<typeof matchedReport>[0]) => matchedReport(reports, side),
  })) })
  const photos = useQueries({ queries: sides.map((side, i) =>
    caseReportPhotoQuery(epoch, side.caseId, side.reportId, details[i].data?.evidence)) })
  const pending = main && triageService.pendingD2(main.caseId, 'report-links')
  const locked = busy || !!pending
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
  const errors = [...details, ...photos].map(result => result.error)
  const detailError = errors.find(error => error instanceof ReviewChanged || status(error) === 404) || errors.find(Boolean)
  const next = query.data?.pages.at(-1)?.nextCursor
  const badCursor = !!next && (query.data?.pageParams.includes(next) || status(query.error) === 400)
  const stale = detailError instanceof ReviewChanged || status(detailError) === 404
  const canLink = !!main && !!reason.trim() && selected.length > 0 && selected.every(item =>
    rows.some(row => pairKey(row) === pairKey(item.pair)) &&
    [item.pair.source, item.pair.candidate].every((side, i) => {
      const index = sides.findIndex(s => sideKey(s) === sideKey(side))
      return photos[index]?.isSuccess && details[index]?.data?.file === item.files[i]
    }))
  useEffect(() => {
    if (!busy && (badCursor || (active && (stale || !sides.length || (target && !main))))) {
      if (stale) void resetCaseReportMembership(client, epoch, sides.map(side => side.caseId))
      reload(badCursor ? 'Đã tải lại danh sách từ đầu.' : new ReviewChanged().message)
    }
  }, [active, stale, badCursor, busy, sides.length, main])

  const submit = async () => {
    if (sending.current || !main || (!pending && !canLink)) return
    const controller = new AbortController()
    sending.current = controller
    setBusy(true)
    setNotice('')
    try {
      const reports = selected.map(({ pair }) => pair.source.caseId === main.caseId ? pair.candidate : pair.source)
      const result = await triageService.linkDuplicateReports(main.caseId, reports, reason, {
        signal: controller.signal,
        verify: cases => verifySuggestions(projectId, selected, cases, controller.signal),
      })
      if (controller.signal.aborted) return
      reload()
      void resetCaseReportMembership(client, epoch, [main.caseId, ...result.sourceCaseIds])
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
      {!active && notice && <p role="alert" className="text-[var(--danger)]">{notice}</p>}
      {errorText ? <p role="alert">{errorText}</p> :
        <p role="status" className="text-[var(--text-secondary)]">{query.isPending ? 'Đang tải gợi ý…' :
          rows.length ? `${reportCount}${next ? '+' : ''} phản ánh cần đối chiếu · ${rows.length} cặp nghi trùng` : 'Chưa có gợi ý chờ duyệt'}</p>}
    </div>
    <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => reload()}>Làm mới</Button>
    {!!rows.length && !query.error && <Button size="sm" onClick={() => { setNotice(''); setActive(sideKey(groups[0][0])) }}>Đối chiếu</Button>}
    {!rows.length && more}
    {sides.length > 0 && <AppDialog open title={`Đối chiếu ${sides.length} phản ánh nghi trùng`} size="xl" preventClose={busy} onOpenChange={open => { if (!open) close() }}
      className="!h-[min(52rem,calc(100dvh-2rem))] [&>div:last-child]:flex [&>div:last-child]:flex-col [&>div:last-child]:flex-1 [&>div:last-child>div:first-child]:flex-1 [&>div:last-child>div:last-child]:shrink-0"
      footer={<>
        <Button variant="secondary" disabled={busy} onClick={close}>Đóng</Button>
        <Button loading={busy} disabled={busy || (!pending && !canLink)}
          onClick={submit}>{pending ? 'Đối soát lại liên kết' : `Liên kết (${selected.length})`}</Button>
      </>}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {groups.length > 1 && groups.map((group, i) => <Button key={sideKey(group[0])} size="sm"
          variant={group === sides ? 'primary' : 'secondary'} disabled={locked || group === sides}
          onClick={() => { changeTarget(''); setActive(sideKey(group[0])) }}>Nhóm {i + 1} ({group.length})</Button>)}
        {more}
        <p className="text-[var(--text-secondary)]">{main
          ? 'Chỉ đánh dấu phản ánh cùng lỗi với hồ sơ chính. Những phản ánh còn lại vẫn được xử lý riêng.'
          : 'Chọn một hồ sơ chính để giữ lại, sau đó đánh dấu các phản ánh cùng lỗi.'}</p>
      </div>
      {errorText && <p role="alert">{errorText}</p>}
      <div className={`grid gap-4 text-sm sm:grid-cols-2 ${sides.length > 2 ? 'lg:grid-cols-3' : ''}`}>
        {sides.map((side, i) => {
          const view = details[i]
          const home = mainIndex === i
          const pair = main && rows.find(row =>
            sideKey(row.source) === target && sideKey(row.candidate) === sideKey(side) ||
            sideKey(row.candidate) === target && sideKey(row.source) === sideKey(side))
          const checked = !!pair && selected.some(item => pairKey(item.pair) === pairKey(pair))
          const ready = photos[i].isSuccess && photos[mainIndex]?.isSuccess && !!details[mainIndex]?.data && !!view.data
          return <div key={sideKey(side)} className={`flex min-w-0 flex-col gap-3 rounded-xl border p-3 ${home || checked ? 'border-[var(--accent)] bg-[var(--selected-bg)]' : 'border-[var(--border)]'}`}>
            {view.data ? <ReportComparisonCard inDialog title={`Phản ánh ${i + 1}`} report={view.data.report} evidenceId={side.evidenceId} /> :
              view.error ? <p role="alert">{caseIntakeError(view.error)} <button className="underline" onClick={() => void view.refetch()}>Thử lại</button></p> :
              <div role="status" className="space-y-3 rounded-lg border border-[var(--border)] p-3 motion-safe:animate-pulse">
                <p>Đang tải phản ánh…</p>
                <div className="h-36 rounded-lg bg-[var(--surface-muted)]" />
                <div className="h-4 w-3/4 rounded bg-[var(--surface-muted)]" />
                <div className="h-4 w-2/3 rounded bg-[var(--surface-muted)]" />
              </div>}
            <div className="mt-auto space-y-2">
              {pair && <p className="text-xs text-[var(--text-secondary)]">Cách ảnh chính {pair.distanceMeters.toLocaleString('vi-VN')} m · Gửi cách nhau {Math.round(pair.timeDeltaSeconds)} giây
                {pair.reasonCodes.includes('ACCURACY_UNAVAILABLE') && ' · Chưa có độ chính xác GPS của ảnh'}</p>}
              {home ? <p className="py-2 text-center font-semibold text-[var(--accent-ink)]">✓ Hồ sơ chính</p> : <>
                {main && (pair ? <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] p-3 font-semibold">
                  <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={checked} disabled={locked || !ready}
                    onChange={() => setSelected(old => {
                      const rest = old.filter(item => ![item.pair.source, item.pair.candidate].some(s => s.reportId === side.reportId))
                      if (checked) return rest
                      const files = [details[mainIndex].data!.file, view.data!.file]
                      return [...rest, { pair, files: sideKey(pair.source) === target ? files : files.reverse() }]
                    })} />
                  Cùng lỗi với phản ánh {mainIndex + 1}
                </label> : <p className="text-xs text-[var(--text-secondary)]">Không có gợi ý trực tiếp với hồ sơ chính.</p>)}
                <Button className="w-full" size="sm" variant="secondary" disabled={locked || !view.data}
                  onClick={() => changeTarget(sideKey(side))}>{main ? 'Đổi thành hồ sơ chính' : 'Chọn làm hồ sơ chính'}</Button>
              </>}
            </div>
          </div>
        })}
      </div>
      {pending && <p role="status">Liên kết trước cần đối soát. Thử lại sẽ giữ nguyên yêu cầu đã gửi.</p>}
      {main && !pending && selected.length > 0 && <p role="status" className="text-sm font-semibold">Gộp {selected.length + 1} phản ánh vào hồ sơ chính số {mainIndex + 1}.</p>}
      {target && <label className="block space-y-1 text-sm font-medium">Lý do liên kết (bắt buộc)
        <textarea className="rg-field w-full" rows={2} disabled={locked} required maxLength={1000}
          value={pending ? pending.body.reason : reason} onChange={e => setReason(e.target.value)} />
      </label>}
      {notice && <p role="alert" className="text-sm text-[var(--danger)]">{notice}</p>}
    </AppDialog>}
  </section>
}
