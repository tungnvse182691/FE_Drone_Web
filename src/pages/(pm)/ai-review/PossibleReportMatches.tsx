import { useId } from 'react'
import { isAxiosError } from 'axios'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { reportMatchingService } from '../../../api/services/reportMatchingService'

interface Props {
  epoch: number
  projectId: string
  caseId: string
  reportId: string
  evidenceId: string
}

const measured = (value: number | null): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function readError(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return 'Phiên đã hết hiệu lực. Vui lòng đăng nhập lại.'
    if (error.response?.status === 403) return 'Bạn không có quyền tìm phản ánh gần trong dự án này.'
    if (error.response?.status === 404) return 'Không tìm thấy ảnh hoặc phản ánh. Hãy đọc lại hồ sơ.'
  }
  return 'Không tải được phản ánh gần. Bạn có thể tải lại từ đầu hoặc tiếp tục đối chiếu thủ công.'
}

export function PossibleReportMatches({ epoch, projectId, caseId, reportId, evidenceId }: Props) {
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
  const reload = () => void queryClient.resetQueries({ queryKey, exact: true })

  return <section aria-label="Phản ánh gần theo ảnh" className="space-y-2 border-t pt-2 text-xs">
    <p className="font-semibold text-slate-800">Có thể cùng sự việc</p>
    {query.isFetching && <p role="status">Đang tìm phản ánh gần…</p>}
    {query.error && <p role="alert" className="text-rose-700">{readError(query.error)}</p>}
    {repeatedCursor && <p role="alert">Danh sách chưa tải đủ. Hãy tải lại từ đầu.</p>}
    {!query.error && pages[0]?.locationStatus === 'GPS_MISSING' && (
      <p>Ảnh này thiếu GPS phù hợp để tìm phản ánh gần. Bạn vẫn có thể đối chiếu thủ công.</p>
    )}
    {!query.error && pages[0]?.locationStatus === 'GPS_AVAILABLE' && !rows.length && !cursor && (
      <p>Chưa tìm thấy phản ánh gần. Bạn vẫn có thể đối chiếu thủ công.</p>
    )}
    {!!rows.length && <ul className="space-y-1">
      {rows.map((row, index) => <li key={row.reportId} className="rounded border border-slate-200 px-2 py-1.5">
        <span className="font-medium">Phản ánh gần {index + 1}</span>
        {row.caseId === caseId && <span className="ml-2">Đã cùng hồ sơ</span>}
        <div className="flex flex-wrap gap-x-3 text-slate-600">
          {row.submittedAt && Number.isFinite(Date.parse(row.submittedAt)) && (
            <span>Gửi lúc {new Date(row.submittedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
          )}
          {measured(row.distanceMeters) && <span>Cách {row.distanceMeters.toLocaleString('vi-VN')} m</span>}
          {measured(row.timeDeltaSeconds) && <span>Chênh {row.timeDeltaSeconds.toLocaleString('vi-VN')} giây</span>}
        </div>
      </li>)}
    </ul>}
    <div className="flex flex-wrap gap-2">
      {query.hasNextPage && !query.error && !repeatedCursor && (
        <button type="button" className="rg-btn" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>Tải thêm</button>
      )}
      {(query.error || repeatedCursor || !!rows.length) && (
        <button type="button" className="underline" disabled={query.isFetching} onClick={reload}>Tải lại từ đầu</button>
      )}
    </div>
  </section>
}
