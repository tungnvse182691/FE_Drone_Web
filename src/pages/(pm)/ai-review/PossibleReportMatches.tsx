import { useCallback, useEffect, useId, useState } from 'react'
import { isAxiosError } from 'axios'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { reportMatchingService } from '../../../api/services/reportMatchingService'
import type { CaseReportDetail } from '../../../api/services/caseReportService'
import { caseReportPhotoQuery, caseReportQuery } from '../../../api/services/caseReportQueries'
import { evidenceGps, reportError } from './useCaseReportMedia'
import { ComparisonPhoto, useComparisonReportPhoto } from './ComparisonPhoto'
import type { ReportLinkSelection } from '../../../api/services/triageService'

interface Props {
  epoch: number
  projectId: string
  caseId: string
  report: CaseReportDetail
  evidenceId: string
  selected?: readonly ReportLinkSelection[]
  onToggle?: (selection: ReportLinkSelection) => void
  disabled?: boolean
}

const measured = (value: number | null): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function readError(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return 'Phiên đã hết hiệu lực. Vui lòng đăng nhập lại.'
    if (error.response?.status === 403) return 'Bạn không có quyền tìm phản ánh gần trong dự án này.'
    if (error.response?.status === 404) return 'Hiện chưa tìm được phản ánh gần cho ảnh này. Hãy đọc lại hồ sơ hoặc thử lại.'
  }
  return 'Không tải được phản ánh gần. Hãy tải lại từ đầu.'
}

export function ReportComparisonCard({ title, report, evidenceId, submittedAt, inDialog }: {
  title: string; report: CaseReportDetail; evidenceId: string; submittedAt?: string | null; inDialog?: boolean
}) {
  const evidence = [...report.originalEvidence, ...report.supplements.flatMap(row => row.evidence)]
    .find(row => row.evidenceId === evidenceId)
  const photo = useComparisonReportPhoto(report.caseId, report.reportId, evidence)
  const gps = evidenceGps(evidence)
  const sentAt = submittedAt ?? report.receivedAt
  return <section className="min-w-0 space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 [overflow-wrap:anywhere]">
    <h4 className="font-semibold">{title}{!inDialog && ' · RPT-' + report.reportId.slice(0, 8).toUpperCase()}</h4>
    <ComparisonPhoto inDialog={inDialog} key={evidenceId} title={`Ảnh ${title.toLowerCase()}`} {...photo} />
    {report.reporterDisplayName && <p>Người gửi: {report.reporterDisplayName}</p>}
    {sentAt && Number.isFinite(Date.parse(sentAt)) && <p>Thời gian gửi: {new Date(sentAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
    <p>GPS ảnh: {gps.located ? gps.text : 'Chưa xác định'}</p>
    {report.description && <p className="whitespace-pre-wrap">{report.description}</p>}
  </section>
}

export function PossibleReportMatches({ epoch, projectId, caseId, report, evidenceId, selected = [], onToggle, disabled = false }: Props) {
  const { reportId } = report
  const [activeReportId, setActiveReportId] = useState('')
  const viewId = useId()
  const queryKey = ['possible-report-matches', epoch, projectId, caseId, reportId, evidenceId, viewId]
  const queryClient = useQueryClient()
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => reportMatchingService.possibleMatches(projectId, caseId, reportId, evidenceId, pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const pages = query.data?.pages ?? []
  const cursor = pages.at(-1)?.nextCursor
  const repeatedCursor = !!cursor && !!query.data?.pageParams.includes(cursor)
  const rows = [...new Map(pages.flatMap(page => page.items).map(item => [item.reportId, item])).values()]
    .filter(row => row.caseId !== caseId)
  const activeRow = rows.find(row => row.reportId === activeReportId)
  const related = useQuery({
    ...caseReportQuery(epoch, activeRow?.caseId),
    enabled: !!activeRow,
    staleTime: 300_000,
    retry: false,
  })
  const target = related.data?.find(row => row.reportId === activeReportId)
  const reload = () => void queryClient.resetQueries({ queryKey, exact: true })

  // Warm candidate report detail + matching comparison photo in React Query cache (bounded, authEpoch-scoped)
  const prefetchCandidate = useCallback(async (row: { caseId: string; reportId: string; evidenceId: string }) => {
    try {
      const reportOpts = { ...caseReportQuery(epoch, row.caseId), staleTime: 300_000 }
      const details = await queryClient.ensureQueryData(reportOpts)
      const matched = details?.find(item => item.reportId === row.reportId)
      const ev = matched
        ? [...matched.originalEvidence, ...matched.supplements.flatMap(s => s.evidence)].find(e => e.evidenceId === row.evidenceId)
        : undefined
      if (ev) {
        await queryClient.prefetchQuery(caseReportPhotoQuery(epoch, row.caseId, row.reportId, ev))
      }
    } catch {
      // Foreground card handles real errors explicitly with retry.
    }
  }, [epoch, queryClient])

  // Prefetch master photo + first 6 candidate matches in bounded parallel (concurrency = 2)
  const candidateSig = rows.slice(0, 6).map(r => `${r.caseId}:${r.reportId}:${r.evidenceId}`).join('|')
  useEffect(() => {
    const masterEv = [...report.originalEvidence, ...report.supplements.flatMap(s => s.evidence)].find(e => e.evidenceId === evidenceId)
    if (masterEv) {
      void queryClient.prefetchQuery(caseReportPhotoQuery(epoch, report.caseId, report.reportId, masterEv))
    }
    const candidates = rows.slice(0, 6)
    if (!candidates.length) return
    let cancelled = false
    let cursor = 0
    const worker = async () => {
      while (!cancelled) {
        const idx = cursor++
        if (idx >= candidates.length) return
        await prefetchCandidate(candidates[idx])
      }
    }
    for (let w = 0; w < 2; w++) void worker()
    return () => { cancelled = true }
  }, [epoch, report.caseId, report.reportId, evidenceId, candidateSig, prefetchCandidate, queryClient]) // eslint-disable-line react-hooks/exhaustive-deps

  return <section aria-label="Phản ánh gần theo ảnh" className="space-y-2 border-t border-[var(--border)] pt-3 text-sm">
    <p className="font-semibold text-[var(--foreground)]">Có thể cùng sự việc</p>
    {query.isFetching && <p role="status">Đang tìm phản ánh gần…</p>}
    {query.error && <p role="alert" className="text-[var(--danger)]">{readError(query.error)}</p>}
    {repeatedCursor && <p role="alert">Danh sách chưa tải đủ. Hãy tải lại từ đầu.</p>}
    {!query.error && pages[0]?.locationStatus === 'GPS_MISSING' && (
      <p>Ảnh này thiếu GPS để tìm phản ánh gần.</p>
    )}
    {!query.error && pages[0]?.locationStatus === 'GPS_AVAILABLE' && !rows.length && !cursor && (
      <p>Chưa có phản ánh phù hợp.</p>
    )}
    {!!rows.length && <ul className="space-y-1">
      {rows.map(row => <li key={row.reportId} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onToggle ? <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" className="accent-[var(--accent)]" disabled={disabled}
              checked={selected.some(item => item.reportId === row.reportId)}
              onChange={() => {
                const alreadyChecked = selected.some(item => item.reportId === row.reportId)
                if (!alreadyChecked && !activeReportId) setActiveReportId(row.reportId)
                onToggle(row)
              }} />
            RPT-{row.reportId.slice(0, 8).toUpperCase()}
          </label> : <span className="font-mono" title={row.reportId}>RPT-{row.reportId.slice(0, 8).toUpperCase()}</span>}
          <button
            type="button"
            aria-pressed={activeReportId === row.reportId}
            className="font-semibold text-[var(--accent-ink)] underline cursor-pointer"
            onPointerEnter={() => void prefetchCandidate(row)}
            onFocus={() => void prefetchCandidate(row)}
            onClick={() => setActiveReportId(row.reportId)}
          >
            Đối chiếu
          </button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[var(--text-secondary)]">
          {row.submittedAt && Number.isFinite(Date.parse(row.submittedAt)) &&
            <span>Gửi lúc {new Date(row.submittedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>}
          {measured(row.distanceMeters) && <span>Cách {row.distanceMeters.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m</span>}
        </div>
      </li>)}
    </ul>}
    {activeRow && <section aria-label="Đối chiếu phản ánh" className="space-y-2">
      {measured(activeRow.distanceMeters) && <p className="font-semibold">Khoảng cách: {activeRow.distanceMeters.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-2.5">
        <ReportComparisonCard key={`master:${report.reportId}:${evidenceId}`} title="Phản ánh gốc" report={report} evidenceId={evidenceId} />
        {target ? (
          <ReportComparisonCard
            key={`target:${target.reportId}:${activeRow.evidenceId}`}
            title="Phản ánh được chọn"
            report={target}
            evidenceId={activeRow.evidenceId}
            submittedAt={activeRow.submittedAt}
          />
        ) : related.error || related.isSuccess ? (
          <div className="flex h-36 flex-col items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-center text-xs">
            <p role="alert" className="text-[var(--danger)]">
              {related.error ? reportError(related.error) : 'Phản ánh không còn thuộc hồ sơ được đề xuất.'}
            </p>
            <button type="button" className="font-semibold underline text-[var(--accent-ink)] cursor-pointer" onClick={() => void related.refetch()}>
              Thử lại
            </button>
          </div>
        ) : (
          <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-secondary)] animate-pulse" role="status">
            <div className="h-16 w-24 rounded bg-[var(--surface-muted)]" />
            <span>Đang tải phản ánh được chọn…</span>
          </div>
        )}
      </div>
    </section>}
    <div className="flex flex-wrap gap-2">
      {query.hasNextPage && !query.error && !repeatedCursor && (
        <button type="button" className="rg-btn" disabled={disabled || query.isFetching} onClick={() => void query.fetchNextPage()}>Tải thêm</button>
      )}
      {(query.error || repeatedCursor || !!rows.length) && (
        <button type="button" className="underline" disabled={disabled || query.isFetching} onClick={reload}>Tải lại từ đầu</button>
      )}
    </div>
  </section>
}
