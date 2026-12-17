import { useState } from 'react'
import { type QueryFunctionContext, useInfiniteQuery } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, type Pm12Session, type RetentionEvaluationSummary } from '../../api/pm12'
import { offlineError } from '../../api/services/offlineCoordinationService'
import { RgSearchField } from '../../components/ui/FormControls'
import { Empty, Feedback, Loading, PanelButton } from '../../components/ui/PanelKit'

export function OfflineRetentionEvaluations({ projectId, session, onViewEvaluation }: {
  projectId: string
  session: Pm12Session | null
  onViewEvaluation?: (id: string) => void
}) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'' | 'newest' | 'oldest'>('')
  const [revision, setRevision] = useState(0)
  const options = pm12InfiniteQueryOptions(session, 'ReadProjectsRetentionEvaluations', { projectId, search, sort: sort || undefined })
  const evaluations = useInfiniteQuery({
    queryKey: [...options.queryKey, revision] as const,
    enabled: options.enabled === true,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      options.queryFn!({ ...context, queryKey: options.queryKey }),
    gcTime: 0,
    select: data => {
      const rows = new Map<string, RetentionEvaluationSummary & { id: string }>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách đánh giá lưu trữ sai cấu trúc.')
        for (const row of page.items) {
          if (!row.id || row.projectId !== projectId) throw new Error('Đánh giá lưu trữ sai ID hoặc dự án.')
          if (!rows.has(row.id)) rows.set(row.id, { ...row, id: row.id })
        }
      }
      const next = data.pages.at(-1)?.nextCursor
      return { rows: [...rows.values()], repeatedCursor: !!next && data.pageParams.includes(next) }
    },
  })
  const data = evaluations.isSuccess ? evaluations.data : undefined
  return <section className="office-support-panel" aria-labelledby="retention-evaluations-title">
    <div className="office-support-head"><h2 id="retention-evaluations-title">Đợt đánh giá lưu trữ</h2></div>
    <div className="office-support-tools items-end">
      <RgSearchField label="Tìm đánh giá lưu trữ" placeholder="ID, trạng thái hoặc phiên bản chính sách"
        maxLength={255} value={search} onValueChange={value => { setSearch(value); setRevision(n => n + 1) }} />
      <select className="rg-input max-w-full sm:!w-auto" value={sort}
        aria-label="Sắp xếp các đợt đánh giá" onChange={event => setSort(event.target.value as typeof sort)}>
        <option value="">Thứ tự mặc định</option>
        <option value="newest">Tạo mới nhất</option>
        <option value="oldest">Tạo cũ nhất</option>
      </select>
      <PanelButton disabled={evaluations.isFetching} onClick={() => setRevision(n => n + 1)}>Tải lại</PanelButton>
    </div>
    {evaluations.isLoading && <Loading />}
    {evaluations.isError && <Feedback error={offlineError(evaluations.error)} />}
    {data?.repeatedCursor && <Feedback error="Máy chủ trả lại trang đánh giá đã đọc. Hãy tải lại." />}
    {data && !data.rows.length && <Empty>{search.trim() ? 'Không có đánh giá phù hợp.' : 'Chưa có đánh giá lưu trữ trong dự án.'}</Empty>}
    {data && data.rows.length > 0 && <>
      <div className="office-support-row office-support-columns" aria-hidden="true">
        <span>STT</span><span>Đánh giá / Phiên bản chính sách</span><span>Trạng thái</span>
      </div>
      <ol>{data.rows.map((row, index) => <li className="office-support-row" key={row.id}>
        <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
        <div>
          <strong>Phiên bản {row.policyVersion ?? '—'}</strong>
          <div className="office-support-meta">
            {row.createdAt && <time dateTime={row.createdAt}>Tạo {new Date(row.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>}
            {row.evaluatedAt && <time dateTime={row.evaluatedAt}>Đánh giá {new Date(row.evaluatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>}
          </div>
        </div>
        <div className="office-support-actions text-xs">
          <span>{row.status ?? '—'}</span>
          {onViewEvaluation && <PanelButton aria-haspopup="dialog" onClick={() => onViewEvaluation(row.id)}>
            Xem đánh giá
          </PanelButton>}
        </div>
      </li>)}</ol>
    </>}
    {data && evaluations.hasNextPage && !data.repeatedCursor && <PanelButton className="m-3" disabled={evaluations.isFetching}
      onClick={() => { void evaluations.fetchNextPage({ cancelRefetch: false }) }}>Tải thêm đánh giá</PanelButton>}
  </section>
}
