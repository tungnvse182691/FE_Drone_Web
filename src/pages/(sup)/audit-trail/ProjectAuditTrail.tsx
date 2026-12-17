import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, ChevronRight, Files } from 'lucide-react'
import '../risk-analytics/officeReporting.css'
import { type QueryFunctionContext, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../../api/pm12'
import { collectTimeline, timelineActorName, timelineEventKey as eventKey } from './reportingPages'
import { readReportScope, ReportNavigation, reportPeriod, reportScopeError, reportScopeSearch, reportTimeInput, reportWindow, writeReportScope } from '../risk-analytics/ReportScope'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { Empty, Feedback, KV, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

const aggregateTypes = ['Project', 'SurveyRequest', 'SurveyDataVersion', 'DatasetAssessment', 'BaselineSelection'] as const
const actions: Record<string, string> = {
  'FIELD.ASSIGNED': 'Giao nhiệm vụ hiện trường',
  'FIELD.REASSIGNED': 'Giao lại nhiệm vụ hiện trường',
  'FIELD.ACCEPTED': 'Tiếp nhận nhiệm vụ hiện trường',
  'FIELD.REJECTED': 'Từ chối nhiệm vụ hiện trường',
  'FIELD.STARTED': 'Bắt đầu đo đạc',
  'FIELD.SUBMITTED': 'Nộp kết quả đo đạc',
  'FIELD.SUPPLEMENT': 'Yêu cầu bổ sung kết quả đo đạc',
  'FIELD.REVIEWED': 'Đánh giá hồ sơ hiện trường',
  'FIELD.CANCELLED': 'Hủy nhiệm vụ hiện trường',
  'FIELD.IMPACT_CONTINUE': 'Tiếp tục nhiệm vụ bị ảnh hưởng',
  'FIELD.IMPACT_VERIFY': 'Xác minh nhiệm vụ bị ảnh hưởng',
  'REPAIR.PROPOSED': 'Đề xuất hạng mục sửa chữa',
  'REPAIR.APPROVED': 'Phê duyệt hạng mục sửa chữa',
  'REPAIR.ASSIGNED': 'Giao hạng mục sửa chữa',
  'REPAIR.SUBMITTED': 'Nộp kết quả sửa chữa',
  'REPAIR.PM_REVIEWED': 'Chỉ huy trưởng đánh giá hồ sơ sửa chữa',
  'REPAIR.CANCELLED': 'Hủy hạng mục sửa chữa',
  survey_task_created: 'Tạo nhiệm vụ khảo sát',
  survey_task_accept: 'Tiếp nhận nhiệm vụ khảo sát',
  survey_task_cancel: 'Hủy nhiệm vụ khảo sát',
  survey_task_decline: 'Từ chối nhiệm vụ khảo sát',
  survey_task_reassign: 'Điều phối lại nhiệm vụ khảo sát',
  survey_task_supplement: 'Yêu cầu bổ sung khảo sát',
  survey_dataset_submitted: 'Nộp bộ dữ liệu khảo sát',
  dataset_assessment_created: 'Ghi nhận đánh giá bộ dữ liệu',
  'AI_ATTEMPT.Ingested': 'Đã tiếp nhận kết quả AI thực',
  'AI_ATTEMPT.RetryableFailed': 'Lượt AI thực thất bại, có thể chạy lại',
  'AI_ATTEMPT.TerminalFailed': 'Lượt AI thực kết thúc với lỗi',
  'AI_ATTEMPT.Cancelled': 'Đã hủy lượt AI thực',
  processing_job_created: 'Tạo lượt xử lý AI',
  processing_job_retried: 'Chạy lại lượt xử lý AI',
  anh02_ai_mock_admitted: 'Tiếp nhận lượt AI mô phỏng',
  anh02_ai_mock_completed: 'Hoàn thành lượt AI mô phỏng',
  anh02_ai_mock_failed: 'Lượt AI mô phỏng thất bại',
  repair_attempt_intake: 'Tiếp nhận bản nộp sửa chữa',
  repair_attempt_supplement: 'Bổ sung bản nộp sửa chữa',
  repair_attempt_reviewed: 'Đánh giá lần nộp sửa chữa',
  repair_supplement_requested: 'Yêu cầu bổ sung sửa chữa',
  repair_final_confirmed: 'Xác nhận kết quả sửa chữa',
  repair_decision_corrected: 'Hiệu chỉnh quyết định sửa chữa',
  repair_review_requested: 'Yêu cầu đánh giá sửa chữa',
  repair_assessment: 'Đánh giá sửa chữa',
  repair_execution_start: 'Bắt đầu thi công',
  repair_execution_finish: 'Kết thúc thi công',
  baseline_selected: 'Ghi nhận lựa chọn baseline',
  case_routed: 'Điều phối hồ sơ phản ánh',
  case_routing_decided: 'Ghi nhận quyết định điều phối',
  case_triage: 'Phân loại hồ sơ phản ánh',
  case_link: 'Liên kết hồ sơ phản ánh',
  case_split: 'Tách hồ sơ phản ánh',
  case_conclude: 'Kết luận hồ sơ phản ánh',
  case_publish: 'Công bố hồ sơ phản ánh',
  'REPORT.PUBLISHED': 'Công bố kết quả cho phản ánh',
  'CREW.Assign': 'Giao nhiệm vụ cho tổ hiện trường',
  'CREW.Reassign': 'Giao lại nhiệm vụ cho tổ hiện trường',
  'CREW.ResultBatch': 'Nộp lô kết quả hiện trường',
  'CREW.SubmitNormal': 'Nộp kết quả sửa chữa thông thường',
  'CREW.Review': 'Đánh giá kết quả hiện trường',
  'CREW.SubmitNormalPackage': 'Trình gói sửa chữa',
  'CREW.DecideNormalPackage': 'Quyết định duyệt gói sửa chữa',
  'CREW.DispatchNormalPackage': 'Điều động thực hiện gói sửa chữa',
  'CREW.ReviewNormalAttempt': 'Đánh giá lần thực hiện sửa chữa',
  'CREW.ConfirmNormalPackage': 'Xác nhận nghiệm thu gói sửa chữa',
  'CREW.WithdrawNormalPackage': 'Rút gói sửa chữa',
}
const sourceTypes: Record<string, string> = {
  Project: 'Dự án',
  IncidentCase: 'Hồ sơ phản ánh',
  Report: 'Phản ánh',
  CrewTask: 'Nhiệm vụ tổ hiện trường',
  CrewResult: 'Kết quả tổ hiện trường',
  NormalRepairAttempt: 'Lần thực hiện sửa chữa',
  NormalRepairPackage: 'Gói sửa chữa',
  FieldInspectionTask: 'Nhiệm vụ hiện trường',
  RepairItem: 'Hạng mục sửa chữa',
  ProcessingJob: 'Lượt xử lý AI',
  AiMockRun: 'Lượt AI mô phỏng',
  AiVideoAttemptOutcome: 'Kết quả xử lý AI thực',
  SurveyRequest: 'Nhiệm vụ khảo sát',
  SurveyDataVersion: 'Phiên bản bộ dữ liệu khảo sát',
  DatasetAssessment: 'Đánh giá bộ dữ liệu',
  BaselineSelection: 'Lựa chọn baseline',
}
const systemDescriptions = new Map([
  ['Baseline selection recorded.', 'Đã ghi nhận lựa chọn baseline.'],
  ['Manual dataset assessment recorded.', 'Đã ghi nhận đánh giá bộ dữ liệu.'],
  ['FIELD workflow event recorded.', 'Đã ghi nhận sự kiện hiện trường.'],
  ['Repair workflow event recorded.', 'Đã ghi nhận sự kiện sửa chữa.'],
  ['Repair workflow event recorded; decision and evidence contents require their own read authority.', 'Đã ghi nhận sự kiện sửa chữa. Nội dung quyết định và minh chứng có quyền đọc riêng.'],
  ['AI processing workflow event recorded.', 'Đã ghi nhận sự kiện xử lý AI.'],
  ['Persisted worker terminal outcome; no human executor is recorded.', 'Đã lưu kết quả kết thúc lượt xử lý AI.'],
  ['Dataset submitted.', 'Đã nộp bộ dữ liệu khảo sát.'],
  ['Case workflow event recorded.', 'Đã ghi nhận sự kiện hồ sơ phản ánh.'],
  ['Report publication recorded.', 'Đã ghi nhận công bố kết quả cho phản ánh.'],
  ['Crew workflow command recorded.', 'Đã ghi nhận thao tác tổ hiện trường.'],
])
const additionalLimits: Record<string, string> = {
  CASE_CANDIDATE_HISTORY_NOT_INCLUDED: 'Nguồn này chưa bao gồm lịch sử ứng viên của hồ sơ phản ánh.',
  REAL_AI_NONTERMINAL_HISTORY_NOT_RECORDED: 'Nguồn AI thực hiện chỉ ghi nhận kết quả kết thúc lượt xử lý.',
}
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})


function describeEvent(summary: string, action: string) {
  if (!summary?.trim()) return summary === undefined ? 'Mô tả sự kiện chưa được cung cấp.' : 'Chưa ghi nhận mô tả sự kiện.'
  if (summary === 'Survey task workflow recorded.' && action.startsWith('survey_task_') && actions[action]) {
    return actions[action] + '.'
  }
  return systemDescriptions.get(summary) ?? summary
}

function formatTime(value: string) {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Chưa xác định thời điểm'
  const parts = Object.fromEntries(dateTime.formatToParts(timestamp).map(({ type, value }) => [type, value]))
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`
}

function readError(error: Error, subject: string) {
  if (isAxiosError(error) && error.response?.status === 403) return `Bạn không có quyền đọc ${subject}.`
  return error.message ? `Không tải được ${subject}. ${error.message}` : `Không tải được ${subject}.`
}

function ProjectHistory({ projectId, projectName, projectPicker }: {
  projectId: string; projectName: string; projectPicker: ReactNode
}) {
  const [params, setParams] = useSearchParams()
  const { key, state } = useLocation()
  const navigate = useNavigate()
  const scope = readReportScope(params)
  const { from, to } = scope
  const scopeError = reportScopeError({ from, to })
  const requestedType = params.get('aggregateType') ?? 'Project'
  const aggregateType = aggregateTypes.find(type => type === requestedType)
  const wholeProject = aggregateType === 'Project'
  const aggregateId = params.get('aggregateId') || (wholeProject ? projectId : '')
  const validAggregate = !!aggregateType && !!aggregateId && (!wholeProject || aggregateId.toLowerCase() === projectId.toLowerCase())
  const wantSearch = params.get('q') ?? ''
  const sourceType = params.get('sourceType') ?? ''
  const actionFilter = params.get('action') ?? ''
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const [filterKey, setFilterKey] = useState('')
  const selectedId = params.get('event') ?? ''
  const focusDetail = useRef<HTMLElement>(null)
  const previousEvent = useRef('')
  const [revision, setRevision] = useState(0)
  const [draft, setDraft] = useState({ from: '', to: '', search: '', sourceType: '', action: '', sort: 'newest' })
  const [filterError, setFilterError] = useState('')
  const isPM = useAuthStore(state => state.user?.role === RoleCode.PROJECT_MANAGER)
  const reportLink = { pathname: (isPM ? '/pm' : '/sup') + '/reports', search: reportScopeSearch(params, projectId).toString() }
  const aggregateLink = (type?: string, id?: string) => {
    const next = reportScopeSearch(params, projectId)
    if (type && id) { next.set('aggregateType', type); next.set('aggregateId', id) }
    return { search: next.toString() }
  }
  function changeFilter(open: boolean) {
    setFilterKey(open ? key : '')
    if (!open) return
    setDraft({ from: reportTimeInput(from), to: reportTimeInput(to), search: wantSearch, sourceType, action: actionFilter, sort })
    setFilterError('')
  }
  function applyFilters(event: FormEvent) {
    event.preventDefault()
    try {
      const period = draft.from !== reportTimeInput(from) || draft.to !== reportTimeInput(to) || scopeError
        ? reportWindow(draft.from, draft.to) : { from, to }
      const next = new URLSearchParams(params)
      next.set('projectId', projectId)
      for (const [name, value] of Object.entries({ q: draft.search.trim(), sourceType: draft.sourceType, action: draft.action.trim(), sort: draft.sort })) {
        if (wholeProject && value) next.set(name, value)
        else next.delete(name)
      }
      next.delete('event')
      setParams(writeReportScope(next, { ...scope, from: period.from, to: period.to }))
      changeFilter(false)
    } catch (err) {
      setFilterError(err instanceof Error ? err.message : 'Không áp dụng được bộ lọc.')
    }
  }
  const options = pm12InfiniteQueryOptions(selectPm12Session(useAuthStore.getState()), 'ReadProjectsReportsTimeline', {
    projectId, aggregateType, aggregateId, from, to, pageSize: 50,
    ...(wholeProject && { sort, search: wantSearch, sourceType: sourceType || undefined, action: actionFilter || undefined }),
  })
  const query = useInfiniteQuery({
    queryKey: [...options.queryKey, revision] as const,
    enabled: options.enabled === true && validAggregate && !scopeError,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      options.queryFn!({ ...context, queryKey: options.queryKey }),
    gcTime: 0,
    refetchOnWindowFocus: false, select: collectTimeline,
  })
  const resetPage = () => setRevision(n => n + 1)
  const data = validAggregate && !scopeError && query.isSuccess ? query.data : undefined
  const rows = data?.items ?? []
  const coverage = data?.availability.availability
  const limits = data?.availability.reasonCodes.map(code => additionalLimits[code] ?? code) ?? []
  const selected = coverage !== 'UNAVAILABLE' ? rows.find(row => eventKey(row) === selectedId) : undefined
  const hasSelectedEvent = Boolean(selected)
  useEffect(() => {
    if (hasSelectedEvent) focusDetail.current?.focus()
    else if (!selectedId && previousEvent.current) {
      const id = previousEvent.current
      document.getElementById('audit-entry-' + id)?.focus({ preventScroll: true })
    }
    previousEvent.current = selectedId
  }, [selectedId, hasSelectedEvent])
  const listParams = new URLSearchParams(params)
  listParams.delete('event')
  const days: Array<{ day: string; start: number; rows: typeof rows }> = []
  rows.forEach((row, index) => {
    const day = Number.isFinite(Date.parse(row.occurredAt)) ? formatTime(row.occurredAt).slice(0, 10) : 'Chưa xác định ngày'
    const group = days.at(-1)
    if (group?.day === day) group.rows.push(row)
    else days.push({ day, start: index, rows: [row] })
  })

  if (selected) return <section ref={focusDetail} tabIndex={-1} aria-labelledby="audit-event-title">
    <header className="office-reporting-section-head">
      <h2 id="audit-event-title">Chi tiết sự kiện</h2>
      <Link className="rg-btn" to={{ search: listParams.toString() }} onClick={event => {
        if (state?.auditReturnSearch !== listParams.toString() || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        event.preventDefault()
        navigate(-1)
      }}>Quay lại danh sách sự kiện</Link>
    </header>
    <div className="office-audit-entry-detail px-4 py-3">
      <h3 className="font-semibold">{Object.prototype.hasOwnProperty.call(actions, selected.action) ? actions[selected.action] : selected.action}</h3>
      <KV items={[
        { k: 'Thời điểm (UTC+7)', v: formatTime(selected.occurredAt) },
        { k: 'Dự án', v: projectName },
        { k: 'Người thực hiện', v: timelineActorName(selected) },
        { k: 'Nguồn', v: sourceTypes[selected.source.type] ?? 'Nguồn từ máy chủ' },
        { k: 'Mã hành động', v: selected.action },
        { k: 'ID nguồn', v: selected.source.id },
        { k: 'Phiên bản nguồn', v: selected.source.version },
        ...(selected.previousState ? [{ k: 'Trạng thái trước', v: selected.previousState }] : []),
        ...(selected.nextState ? [{ k: 'Trạng thái sau', v: selected.nextState }] : []),
      ]} />
      {selected.actorKind === 'USER' && selected.actorDisplay?.trim() && selected.actorDisplaySemantics === 'CURRENT_ACCOUNT'
        && <p>Tên hiển thị theo tài khoản hiện tại.</p>}
      <p>{describeEvent(selected.summary, selected.action)}</p>
      {wholeProject && aggregateTypes.some(type => type !== 'Project' && type === selected.source.type) &&
        <Link className="rg-btn w-fit" to={aggregateLink(selected.source.type, selected.source.id)}>Xem nhật ký nguồn</Link>}
    </div>
  </section>

  return <>
    <header className="office-reporting-section-head">
      <h2>{wholeProject ? 'Tất cả hoạt động' : sourceTypes[requestedType] ?? 'Nhật ký theo nguồn'}</h2>
      <Link className="rg-btn" to={reportLink}>Xem báo cáo chỉ số</Link>
    </header>
    <div className="office-report-inline-filters">
      {projectPicker}
      <Dialog open={filterKey === key} onOpenChange={changeFilter}>
        <DialogTrigger asChild><button type="button" className="rg-btn">Bộ lọc nhật ký</button></DialogTrigger>
        <DialogContent title="Bộ lọc nhật ký" description="Mốc thời gian dùng UTC+7.">
          <form className="office-report-filter-fields" onSubmit={applyFilters}>
            <label>Từ thời điểm<input className="rg-field" type="datetime-local" value={draft.from}
              onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
            <label>Đến trước thời điểm<input className="rg-field" type="datetime-local" value={draft.to}
              onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
            {wholeProject && <>
              <label>Tìm sự kiện<input className="rg-field" type="search" maxLength={255} value={draft.search}
                onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
              <label>Mã hành động (đúng hoa thường)<input className="rg-field" maxLength={100}
                autoCapitalize="none" spellCheck={false} value={draft.action} placeholder="CREW.DecideNormalPackage"
                onChange={event => setDraft({ ...draft, action: event.target.value })} /></label>
              <label>Loại nguồn<select className="rg-field" value={draft.sourceType}
                onChange={event => setDraft({ ...draft, sourceType: event.target.value })}>
                <option value="">Mọi nguồn</option>
                {Object.entries(sourceTypes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select></label>
              <label>Thứ tự trong phạm vi đã lọc<select className="rg-field" value={draft.sort}
                onChange={event => setDraft({ ...draft, sort: event.target.value })}>
                <option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option>
              </select></label>
            </>}
            <div className="office-report-filter-wide">
              <Feedback error={filterError} />
              <PanelButton type="submit" variant="primary">Áp dụng</PanelButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <PanelButton disabled={query.isFetching || !validAggregate || !!scopeError} onClick={resetPage}>Tải lại</PanelButton>
    </div>
    <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-sm text-[var(--text-secondary)]">
      <span>{projectName} · {reportPeriod({ from, to })}</span>
      {wholeProject && <span>· {sort === 'oldest' ? 'Cũ nhất trước' : 'Mới nhất trước'}</span>}
      {wholeProject && sourceType && <span>· {sourceTypes[sourceType] ?? sourceType}</span>}
      {wholeProject && wantSearch && <span>· “{wantSearch}”</span>}
      {wholeProject && actionFilter && <span className="break-all">· {actionFilter}</span>}
      {!wholeProject && <Link className="rg-btn" to={aggregateLink()}>Quay lại nhật ký dự án</Link>}
    </div>
    {scope.routeVersionId && <p className="px-4 pb-3 text-sm text-[var(--text-secondary)]">
      Nhật ký tra cứu theo dự án và kỳ. Phạm vi tuyến được giữ khi mở báo cáo liên quan.
    </p>}
    <div className="px-4"><Feedback error={scopeError || (!validAggregate ? 'Nguồn nhật ký không hợp lệ với dự án đã chọn.' : '')} /></div>
    <div className="space-y-2 px-4 empty:hidden">
      {query.isFetching && !data && <Loading>Đang tải lịch sử dự án…</Loading>}
      {query.error && <Feedback error={readError(query.error, 'lịch sử dự án')} />}
      {coverage === 'UNAVAILABLE' && <p role="status" className="text-sm font-medium text-brand-navy">Nguồn lịch sử chưa khả dụng</p>}
      {coverage === 'PARTIAL' && <details className="text-xs text-brand-navy">
        <summary className="w-fit cursor-pointer"><Pill tone="warn">Nguồn lịch sử chưa đầy đủ</Pill></summary>
        {limits.length > 0 && <ul className="mt-2 space-y-1 pl-3">{limits.map(reason => <li key={reason}>{reason}</li>)}</ul>}
      </details>}
      {coverage === 'AVAILABLE' && <span className="sr-only">Nguồn lịch sử khả dụng</span>}
      {data && coverage !== 'UNAVAILABLE' && !rows.length && <Empty icon="history">{query.hasNextPage ? 'Trang này chưa có sự kiện. Có thể tải trang tiếp theo.' : 'Không có sự kiện phù hợp bộ lọc.'}</Empty>}
    </div>
    {selectedId && data && <div className="space-y-2 p-4">
      <Feedback error={query.hasNextPage ? 'Sự kiện chưa có trong các trang đã tải.' : 'Không tìm thấy sự kiện trong phạm vi hiện tại.'} />
      <Link className="rg-btn" to={{ search: listParams.toString() }}>Quay lại danh sách sự kiện</Link>
    </div>}
    {!selectedId && coverage !== 'UNAVAILABLE' && days.length > 0 && <div className="office-audit-timeline">
      <div className="office-audit-sequence-heading">STT</div>
      {days.map(({ day, start, rows: events }) => <section key={start} className="office-audit-day">
        <h3>{day}</h3>
        <ol start={start + 1}>
          {events.map((row, index) => {
            const id = eventKey(row)
            const eventParams = new URLSearchParams(listParams)
            eventParams.set('projectId', projectId)
            const returnParams = new URLSearchParams(eventParams)
            eventParams.set('event', id)
            const time = formatTime(row.occurredAt)
            const action = Object.prototype.hasOwnProperty.call(actions, row.action) ? actions[row.action] : row.action
            return <li key={id}>
              <span className="office-audit-number" aria-hidden="true">{String(start + index + 1).padStart(2, '0')}</span>
              <Link id={'audit-entry-' + id} className="office-audit-entry"
                to={{ search: eventParams.toString() }} state={{ auditReturnSearch: returnParams.toString() }} preventScrollReset>
                {Number.isFinite(Date.parse(row.occurredAt))
                  ? <time dateTime={row.occurredAt}>{time.slice(11)}</time>
                  : <span>{time}</span>}
                <span className="office-audit-icon"><Files size={16} aria-hidden="true" /></span>
                <span className="office-audit-entry-text">
                  <span className="office-audit-entry-meta">{[row.displayCode, sourceTypes[row.source.type] ?? row.source.type, timelineActorName(row)].filter(Boolean).join(' · ')}</span>
                  <strong>{action}</strong>
                  <span>{describeEvent(row.summary, row.action)}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </li>
          })}
        </ol>
      </section>)}
    </div>}
    {data?.repeatedCursor && <div className="p-4"><Feedback error="Máy chủ trả lại trang lịch sử đã đọc. Hãy tải lại." /></div>}
    {data && query.hasNextPage && !data.repeatedCursor && <div className="p-4"><PanelButton
      disabled={query.isFetching} onClick={() => { void query.fetchNextPage({ cancelRefetch: false }) }}>Tải thêm sự kiện</PanelButton></div>}
  </>
}

function ProjectPicker() {
  const user = useAuthStore((state) => state.user)
  const epoch = useAuthStore((state) => state.authEpoch)
  const [params, setParams] = useSearchParams()
  const selectedProject = params.get('projectId') ?? ''
  function setSelectedProject(value: string) {
    setParams(current => {
      const next = new URLSearchParams(current)
      next.set('projectId', value)
      for (const key of ['aggregateType', 'aggregateId', 'sourceType', 'action', 'q', 'event', 'routeVersionId', 'segmentSetId', 'segmentIds']) next.delete(key)
      return next
    })
  }
  const projects = useQuery({
    ...projectCatalogQuery(epoch, user?.id, user?.role),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const catalog = projects.isSuccess ? projects.data.map((p) => ({ projectId: p.id, name: p.name })) : []
  const project = selectedProject
    ? catalog.find(row => row.projectId.toLowerCase() === selectedProject.toLowerCase())
    : catalog[0]
  const picker = <label className="grid min-w-0 gap-1">Dự án
    <select aria-label="Dự án" className="rg-field truncate" value={project?.projectId ?? ''} onChange={event => setSelectedProject(event.target.value)}>
      {!project && <option value="" disabled>Chọn dự án</option>}
      {catalog.map(row => <option key={row.projectId} value={row.projectId}>{row.name}</option>)}
    </select>
  </label>

  return <section className="office-reporting-panel min-w-0 overflow-hidden">
    {projects.isPending && <div className="p-4"><Loading>Đang tải danh mục dự án…</Loading></div>}
    {projects.error && <div className="space-y-2 p-4"><Feedback error={readError(projects.error, 'danh mục dự án')} /><PanelButton onClick={() => { void projects.refetch() }}>Tải lại</PanelButton></div>}
    {projects.isSuccess && !catalog.length && <div className="p-4"><Empty>Chưa có dự án trong phạm vi tài khoản.</Empty></div>}
    {projects.isSuccess && !!catalog.length && !project && <div className="grid gap-3 p-4">
      {selectedProject.toLowerCase() === 'all' ? <Empty>Chọn dự án để mở nhật ký.</Empty> : <Feedback error="Dự án được chọn nằm ngoài phạm vi tài khoản." />}
      {picker}
    </div>}
    {project && <>
      <div className="p-4"><ReportNavigation projectId={project.projectId} isPM={user?.role === RoleCode.PROJECT_MANAGER} /></div>
      <ProjectHistory key={project.projectId + ':' + (params.get('aggregateType') ?? '') + ':' + (params.get('aggregateId') ?? '')}
        projectId={project.projectId} projectName={project.name} projectPicker={picker} />
    </>}
  </section>
}

export function ProjectAuditTrail() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const allowed = authenticated && user && (user.role === RoleCode.PROJECT_MANAGER || user.role === RoleCode.SUPERVISOR)
  const session = `${epoch}:${user?.id}:${user?.role}`
  const [params] = useSearchParams()
  const projectId = params.get('projectId')
  const scope = projectId ? '?' + new URLSearchParams({ projectId }) : ''
  const rolePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'

  return <div className="space-y-4 pb-10" data-testid="audit-trail">
    <header className="office-reporting-page-head">
      <div><h1>Nhật ký hoạt động</h1><p>Nhật ký theo dự án · UTC+7</p></div>
      {allowed && <Link className="rg-btn" to={rolePath + '/dashboard' + scope + '#work-calendar'}>
        <CalendarDays size={16} aria-hidden="true" /> Lịch công việc
      </Link>}
    </header>
    {allowed ? <ProjectPicker key={session} /> : <Feedback error="Bạn chưa có quyền đọc lịch sử dự án." />}
  </div>
}
