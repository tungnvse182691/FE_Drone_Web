import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { ArrowDownWideNarrow, ArrowLeft, ChevronDown, ChevronRight, Clock, Inbox, MapPin, Search, X } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { pm12InfiniteQueryOptions, selectPm12Session } from '@/api/pm12'
import { caseProblemCode, isCaseId } from '@/api/services/verificationCaseService'
import { inboxSortOptions } from '@/pages/(pm)/ai-review/caseSortOptions'
import { useAuthStore } from '@/store/authStore'
import { DispatchDetail } from './DispatchDetail'
import { DispatchShell } from './DispatchShell'
import { dispatchRoute, hrefWithSearch, inboxInput, inboxPath, inboxRows, reportHref, reportKey } from './dispatchInbox'
import './dispatch.css'
import './dispatchCompact.css'

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})

export function DispatchPage() {
  const { caseId } = useParams()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const route = dispatchRoute(pathname, caseId, params)
  if ('redirect' in route) return <Navigate to={route.redirect} replace />
  return <DispatchShell><DispatchInbox caseId={route.caseId} reportId={route.reportId} filters={route.filters} /></DispatchShell>
}

function DispatchInbox({ caseId, reportId, filters }: {
  caseId?: string
  reportId?: string | null
  filters: URLSearchParams
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const session = useAuthStore(useShallow(selectPm12Session))
  const search = filters.get('q') ?? ''
  const sort = filters.get('sort')
  const normalizedSearch = search.trim()
  const [debouncedSearch, setDebouncedSearch] = useState(normalizedSearch)
  useEffect(() => {
    if (!normalizedSearch) {
      setDebouncedSearch('')
      return
    }
    const timer = window.setTimeout(() => setDebouncedSearch(normalizedSearch), 250)
    return () => window.clearTimeout(timer)
  }, [normalizedSearch])

  const waitingSearch = normalizedSearch !== debouncedSearch
  const options = pm12InfiniteQueryOptions(session, 'searchRoutingInbox', inboxInput(debouncedSearch, sort))
  const queue = useInfiniteQuery({ ...options, enabled: options.enabled && !waitingSearch })
  const status = isAxiosError(queue.error) ? queue.error.response?.status : undefined
  const forbidden = !waitingSearch && (status === 401 || status === 403)
  const rows = inboxRows(queue.data?.pages ?? [])
  const list = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const detail = useRef<HTMLElement>(null)
  const listScroll = useRef(0)
  const openedLink = useRef<string | null>(null)
  const hasDetail = caseId !== undefined
  const activeKey = isCaseId(caseId) && isCaseId(reportId) ? reportKey(caseId, reportId) : undefined
  const previouslyHadDetail = useRef(hasDetail)
  const listUrl = hrefWithSearch(inboxPath, filters)

  useLayoutEffect(() => {
    if (!hasDetail && previouslyHadDetail.current) {
      if (list.current) list.current.scrollTop = listScroll.current
      const links = Array.from(list.current?.querySelectorAll('a') ?? [])
      const previousLink = links.find(link => link.getAttribute('href') === openedLink.current)
      const focusTarget = previousLink ?? heading.current
      focusTarget?.focus({ preventScroll: true })
    } else if (hasDetail && !previouslyHadDetail.current && window.matchMedia('(max-width: 767px)').matches) {
      detail.current?.focus({ preventScroll: true })
    }
    previouslyHadDetail.current = hasDetail
  }, [hasDetail])

  function changeFilter(name: 'q' | 'sort', value: string) {
    const next = new URLSearchParams(filters)
    if (value) next.set(name, value)
    else next.delete(name)
    if (caseId && reportId != null) next.set('reportId', reportId)
    navigate(hrefWithSearch(location.pathname, next), { replace: true, state: location.state })
    if (list.current) list.current.scrollTop = 0
    listScroll.current = 0
  }

  function backToInbox() {
    if (location.state?.dispatchListUrl === listUrl) navigate(-1)
    else navigate(listUrl, { replace: true })
  }

  function onDone() {
    openedLink.current = null
    backToInbox()
    if (session) void queryClient.invalidateQueries({ queryKey: ['pm12', ...session, 'searchRoutingInbox'] })
  }

  function rememberRow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    openedLink.current = event.currentTarget.getAttribute('href')
    listScroll.current = list.current?.scrollTop ?? 0
  }

  function retryQueue() {
    if (caseProblemCode(queue.error) === 'invalid_cursor' || rows === null) {
      void queryClient.resetQueries({ queryKey: options.queryKey, exact: true })
    } else if (queue.isFetchNextPageError) {
      void queue.fetchNextPage()
    } else {
      void queue.refetch()
    }
  }

  const loading = waitingSearch || queue.isPending && !queue.isError
  const showRows = !loading && !forbidden && rows !== null
  const queueError = !waitingSearch && (queue.isError || rows === null)

  return (
    <>
      <h1 className="rg-v2-page-title">Điều phối phản ánh</h1>
      <div className="rg-v2-dispatch" data-detail={hasDetail || undefined}>
        <section className="rg-v2-queue" aria-labelledby="dispatch-inbox-title" data-testid="dispatch-inbox">
          <header className="rg-v2-queue-header">
            <h2 id="dispatch-inbox-title" tabIndex={-1} ref={heading}><Inbox size={18} aria-hidden="true" />Hàng chờ</h2>
            <div className="rg-v2-filters">
              <div className="rg-v2-search">
                <label htmlFor="dispatch-search">Mã hồ sơ hoặc phản ánh</label>
                <div className="rg-v2-search-field">
                  <Search size={17} aria-hidden="true" />
                  <input id="dispatch-search" type="search" placeholder="Tìm theo mã…" value={search}
                    onChange={event => changeFilter('q', event.target.value)} />
                  {search && <button type="button" aria-label="Xóa mã tìm kiếm" onClick={() => {
                    changeFilter('q', '')
                    document.getElementById('dispatch-search')?.focus()
                  }}><X size={15} aria-hidden="true" /></button>}
                </div>
              </div>
              <div className="rg-v2-sort">
                <label htmlFor="dispatch-sort">Sắp xếp</label>
                <div className="rg-v2-sort-field">
                  <ArrowDownWideNarrow size={16} aria-hidden="true" />
                  <select id="dispatch-sort" value={inboxInput('', sort).sort ?? ''} onChange={event => changeFilter('sort', event.target.value)}>
                    <option value="">Mặc định</option>
                    {inboxSortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </div>
              </div>
            </div>
          </header>

          <div className="rg-v2-queue-scroll" ref={list} aria-busy={loading || queue.isFetching}>
            {loading && <div className="rg-v2-loading" role="status" aria-label="Đang tải hàng chờ">
              {[0, 1, 2, 3].map(row => <div key={row} aria-hidden="true"><span /><span /></div>)}
            </div>}
            {queueError && <div className="rg-v2-queue-error" role="alert">
              {forbidden ? 'Bạn không có quyền xem hàng chờ điều phối.'
                : rows === null ? 'Dữ liệu hàng chờ chưa hợp lệ.' : 'Không thể tải danh sách phản ánh.'}
              {!forbidden && <button type="button" className="rg-v2-button" disabled={queue.isFetching} onClick={retryQueue}>Thử lại</button>}
            </div>}
            {showRows && rows.length === 0 && !queueError && <div className="rg-v2-state" role="status">
              <Inbox size={24} aria-hidden="true" />
              <p>{normalizedSearch ? 'Không tìm thấy mã này' : 'Chưa có phản ánh chờ điều phối'}</p>
              {normalizedSearch && <button className="rg-v2-button" type="button" onClick={() => changeFilter('q', '')}>Xóa tìm kiếm</button>}
            </div>}
            {showRows && rows.length > 0 &&
              <ul className="rg-v2-rows" aria-label="Phản ánh chờ điều phối">
                {rows.map(row => {
                  const key = reportKey(row.caseId, row.reportId)
                  const queuedAt = row.queuedAt ? Date.parse(row.queuedAt) : NaN
                  return (
                    <li key={key}>
                      <Link className="rg-v2-row" data-testid="dispatch-row" data-case-id={row.caseId} data-report-id={row.reportId}
                        to={reportHref(row.caseId, row.reportId, filters)} aria-current={activeKey === key ? 'true' : undefined}
                        state={hasDetail ? location.state : { dispatchListUrl: listUrl }} replace={hasDetail}
                        onClick={rememberRow}>
                        <span className="rg-v2-row-mark"><MapPin size={17} aria-hidden="true" /></span>
                        <span className="rg-v2-row-info">
                          <span className="rg-v2-row-title" title={row.reportCode ?? undefined}>{row.reportCode || 'Phản ánh'}</span>
                          <span className="rg-v2-row-meta">
                            {row.caseCode && <span title={row.caseCode}>Hồ sơ {row.caseCode}</span>}
                            {typeof row.reportCount === 'number' && <span>{row.reportCount} phản ánh</span>}
                          </span>
                          {Number.isFinite(queuedAt) && <time dateTime={row.queuedAt}>
                            <Clock size={13} aria-hidden="true" />{dateFormat.format(queuedAt)}
                          </time>}
                        </span>
                        <ChevronRight className="rg-v2-row-chevron" size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  )
                })}
              </ul>}
            {showRows && queue.hasNextPage && !queueError && <div className="rg-v2-load-more">
              <button className="rg-v2-button" type="button" disabled={queue.isFetching}
                onClick={() => void queue.fetchNextPage()}>{queue.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}</button>
            </div>}
          </div>
        </section>

        <section className="rg-v2-detail-panel" ref={detail} tabIndex={-1} aria-label="Chi tiết phản ánh" data-testid="dispatch-detail-panel">
          {isCaseId(caseId) && isCaseId(reportId) && !forbidden
            ? <DispatchDetail key={activeKey} caseId={caseId} reportId={reportId} onDone={onDone} onBack={backToInbox} />
            : <div className="rg-v2-state rg-v2-detail-state">
                <MapPin size={26} aria-hidden="true" />
                <p>{hasDetail
                  ? forbidden ? 'Bạn không có quyền xem phản ánh.' : 'Kiểm tra lại mã hồ sơ và mã phản ánh.'
                  : 'Chọn một phản ánh để xem chi tiết'}</p>
                {hasDetail && <button type="button" className="rg-v2-button" onClick={backToInbox}>
                  <ArrowLeft size={16} aria-hidden="true" />Về hàng chờ
                </button>}
              </div>}
        </section>
      </div>
    </>
  )
}
