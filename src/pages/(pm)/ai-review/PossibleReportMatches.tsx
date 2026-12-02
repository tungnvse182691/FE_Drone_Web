import { useId, useState } from 'react'
import { isAxiosError } from 'axios'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { reportMatchingService } from '../../../api/services/reportMatchingService'
import { caseReportService, type CaseReportDetail } from '../../../api/services/caseReportService'
import { evidenceGps, reportError } from './useCaseReportMedia'
import { ComparisonPhoto, useComparisonReportPhoto } from './ComparisonPhoto'
import type { ReportLinkSelection } from '../../../api/services/triageService'

interface Props {
  epoch: number
  projectId: string
  caseId: string
  report: CaseReportDetail
  evidenceId: string
  selected: readonly ReportLinkSelection[]
  onToggle: (selection: ReportLinkSelection) => void
  disabled: boolean
}

const measured = (value: number | null): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function readError(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return 'Phiên đã hết hiệu lực. Vui lòng đăng nhập lại.'
    if (error.response?.status === 403) return 'Bạn không có quyền tìm phản ánh gần trong dự án này.'
    if (error.response?.status === 404) return 'Không tìm thấy ảnh hoặc phản ánh. Hãy đọc lại hồ sơ.'
  }
  return 'Không tải được phản ánh gần. Hãy tải lại từ đầu.'
}

function ReportComparisonCard({ title, report, evidenceId, submittedAt }: {
  title: string; report: CaseReportDetail; evidenceId: string; submittedAt?: string | null
}) {
  const evidence = [...report.originalEvidence, ...report.supplements.flatMap(row => row.evidence)]
    .find(row => row.evidenceId === evidenceId)
  const photo = useComparisonReportPhoto(report.caseId, report.reportId, evidence)
  const gps = evidenceGps(evidence)
  const sentAt = submittedAt ?? report.receivedAt
  return <section className="min-w-0 space-y-1 rounded-lg border border-slate-200 p-2 [overflow-wrap:anywhere]">
    <h4 className="font-semibold">{title} · RPT-{report.reportId.slice(0, 8).toUpperCase()}</h4>
    <ComparisonPhoto key={evidenceId} title={`Ảnh ${title.toLowerCase()}`} {...photo} />
    {report.reporterDisplayName && <p>Người gửi: {report.reporterDisplayName}</p>}
    {sentAt && Number.isFinite(Date.parse(sentAt)) && <p>Thời gian gửi: {new Date(sentAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
    <p>GPS ảnh: {gps.located ? gps.text : 'Chưa xác định'}</p>
    {report.description && <p className="whitespace-pre-wrap">{report.description}</p>}
  </section>
}

export function PossibleReportMatches({ epoch, projectId, caseId, report, evidenceId, selected, onToggle, disabled }: Props) {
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
    queryKey: ['link-case-reports', epoch, activeRow?.caseId],
    queryFn: ({ signal }) => caseReportService.read(activeRow!.caseId, signal),
    enabled: !!activeRow,
    staleTime: 30_000,
    retry: false,
  })
  const target = related.data?.find(row => row.reportId === activeReportId)
  const reload = () => void queryClient.resetQueries({ queryKey, exact: true })

  return <section aria-label="Phản ánh gần theo ảnh" className="space-y-2 border-t pt-2 text-xs">
    <p className="font-semibold text-slate-800">Có thể cùng sự việc</p>
    {query.isFetching && <p role="status">Đang tìm phản ánh gần…</p>}
    {query.error && <p role="alert" className="text-rose-700">{readError(query.error)}</p>}
    {repeatedCursor && <p role="alert">Danh sách chưa tải đủ. Hãy tải lại từ đầu.</p>}
    {!query.error && pages[0]?.locationStatus === 'GPS_MISSING' && (
      <p>Ảnh này thiếu GPS để tìm phản ánh gần.</p>
    )}
    {!query.error && pages[0]?.locationStatus === 'GPS_AVAILABLE' && !rows.length && !cursor && (
      <p>Chưa có phản ánh phù hợp.</p>
    )}
    {!!rows.length && <ul className="space-y-1">
      {rows.map(row => <li key={row.reportId} className="rounded border border-slate-200 px-2 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" className="accent-brand-gold" disabled={disabled}
              checked={selected.some(item => item.reportId === row.reportId)}
              onChange={() => { setActiveReportId(row.reportId); onToggle(row) }} />
            RPT-{row.reportId.slice(0, 8).toUpperCase()}
          </label>
          <button type="button" aria-pressed={activeReportId === row.reportId}
            className="font-semibold text-slate-700 underline" onClick={() => setActiveReportId(row.reportId)}>Đối chiếu</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-slate-600">
          {row.submittedAt && Number.isFinite(Date.parse(row.submittedAt)) &&
            <span>Gửi lúc {new Date(row.submittedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>}
          {measured(row.distanceMeters) && <span>Cách {row.distanceMeters.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m</span>}
        </div>
      </li>)}
    </ul>}
    {activeRow && <section aria-label="Đối chiếu phản ánh" className="space-y-2">
      {measured(activeRow.distanceMeters) && <p className="font-semibold">Khoảng cách: {activeRow.distanceMeters.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m</p>}
      <div className="grid grid-cols-2 items-start gap-2">
        <ReportComparisonCard title="Phản ánh gốc" report={report} evidenceId={evidenceId} />
        {target ? <ReportComparisonCard title="Phản ánh được chọn" report={target} evidenceId={activeRow.evidenceId} submittedAt={activeRow.submittedAt} />
          : related.error || related.isSuccess
            ? <p role="alert" className="text-rose-700">{related.error ? reportError(related.error) : 'Phản ánh không còn thuộc hồ sơ được đề xuất.'}
              {' '}<button type="button" className="underline" onClick={() => void related.refetch()}>Thử lại</button></p>
            : <p role="status">Đang tải phản ánh được chọn…</p>}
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
