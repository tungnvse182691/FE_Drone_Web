import { Fragment, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import '../risk-analytics/officeReporting.css'
import { type QueryFunctionContext, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { TimelineItem } from '../../../api/services/projectReportingService'
import { pm12InfiniteQueryOptions, selectPm12Session } from '../../../api/pm12'
import { collectTimeline, timelineEventKey as eventKey } from './reportingPages'
import { RgSearchField } from '../../../components/ui/FormControls'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { Empty, Feedback, KV, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

const periods = { '24h': 24, '7d': 168, '30d': 720, all: 0 } as const
type Period = keyof typeof periods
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
}
const sourceTypes: Record<string, string> = {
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
])
const additionalLimits: Record<string, string> = {
  CASE_CANDIDATE_HISTORY_NOT_INCLUDED: 'Nguồn này chưa bao gồm lịch sử hồ sơ phản ánh và ứng viên AI.',
  REAL_AI_NONTERMINAL_HISTORY_NOT_RECORDED: 'Nguồn AI thực hiện chỉ ghi nhận kết quả kết thúc lượt xử lý.',
}
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})


function actorName(row: TimelineItem) {
  if (row.actorKind === 'SYSTEM') return 'Hệ thống'
  if (row.actorKind === 'UNKNOWN') {
    if (row.actorUnavailableReason === 'ACCOUNT_UNAVAILABLE') return 'Không xác định được tài khoản người thực hiện'
    if (row.actorUnavailableReason === 'ACTOR_NOT_RECORDED') return 'Chưa ghi nhận người thực hiện'
    return 'Chưa xác định người thực hiện'
  }
  return row.actorDisplay?.trim() || (row.actorDisplay === undefined
    ? 'Thông tin người thực hiện chưa được cung cấp'
    : 'Chưa ghi nhận người thực hiện')
}

function describeEvent(summary: string, action: string) {
  if (!summary?.trim()) return summary === undefined ? 'Mô tả sự kiện chưa được cung cấp.' : 'Chưa ghi nhận mô tả sự kiện.'
  if (summary === 'Survey task workflow recorded.' && action.startsWith('survey_task_') && actions[action]) {
    return actions[action] + '.'
  }
  return systemDescriptions.get(summary) ?? 'Sự kiện do máy chủ ghi nhận.'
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
  const [period, setPeriod] = useState<Period>('30d')
  const [eventType, setEventType] = useState('')
  const [sourceType, setSourceType] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [revision, setRevision] = useState(0)
  const [readTo, setReadTo] = useState(Date.now)
  const hours = periods[period]
  const options = pm12InfiniteQueryOptions(selectPm12Session(useAuthStore.getState()), 'ReadProjectsReportsTimeline', {
    projectId, aggregateType: 'Project', aggregateId: projectId, sort, search, sourceType: sourceType || undefined, pageSize: 50,
    from: hours ? new Date(readTo - hours * 3600000).toISOString() : undefined,
    to: hours ? new Date(readTo).toISOString() : undefined,
  })
  const query = useInfiniteQuery({
    queryKey: [...options.queryKey, revision] as const,
    enabled: options.enabled === true,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      options.queryFn!({ ...context, queryKey: options.queryKey }),
    gcTime: 0,
    refetchOnWindowFocus: false, select: collectTimeline,
  })
  const resetPage = () => { setSelectedId(''); setRevision(n => n + 1) }
  const data = query.isSuccess ? query.data : undefined
  const eventTypes = [...new Set(data?.items.map(row => row.action))]
    .filter(action => Object.prototype.hasOwnProperty.call(actions, action))
  const rows = data?.items.filter(row => !eventType || row.action === eventType) ?? []
  const coverage = data?.availability.availability
  const limits = data?.availability.reasonCodes.map(code => additionalLimits[code] ?? code) ?? []

  return <>
    <header className="office-reporting-section-head">
      <h2>Nhật ký dự án</h2>
    </header>
    <div className="grid min-w-0 items-end gap-3 px-4 py-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
      {projectPicker}
      <label className="grid min-w-0 gap-1">Khoảng thời gian
        <select aria-label="Khoảng thời gian" className="rg-field" value={period} onChange={event => {
          setPeriod(event.target.value as Period); setReadTo(Date.now()); setEventType(''); resetPage()
        }}>
          <option value="24h">24 giờ qua</option>
          <option value="7d">7 ngày qua</option>
          <option value="30d">30 ngày qua</option>
          <option value="all">Toàn bộ thời gian</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Loại sự kiện
        <select className="rg-field truncate" aria-describedby="audit-event-filter-hint" value={eventType} onChange={event => { setEventType(event.target.value); setSelectedId('') }}>
          <option value="">Tất cả sự kiện</option>
          {eventType && !eventTypes.includes(eventType) && <option value={eventType}>{actions[eventType]}</option>}
          {eventTypes.map(action => <option key={action} value={action}>{actions[action]}</option>)}
        </select>
      </label>
      <PanelButton className="h-9 justify-self-start" disabled={query.isFetching} onClick={() => { setReadTo(Date.now()); resetPage() }}>Tải lại</PanelButton>
    </div>
    <p id="audit-event-filter-hint" className="px-4 pb-2 text-xs text-[var(--text-secondary)]">Loại sự kiện lọc trong dữ liệu đã tải.</p>
    <div className="flex flex-wrap items-end gap-3 px-4 pb-3">
      <RgSearchField label="Tìm sự kiện" placeholder="Người thực hiện, hành động hoặc mã nguồn"
        value={search} maxLength={255} onValueChange={value => { setSearch(value); resetPage() }} />
      <label className="grid min-w-0 gap-1">Loại nguồn
        <select className="rg-field" value={sourceType} onChange={event => { setSourceType(event.target.value); setEventType(''); resetPage() }}>
          <option value="">Mọi nguồn</option>
          {Object.entries(sourceTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Thứ tự
        <select className="rg-field" value={sort} onChange={event => { setSort(event.target.value === 'oldest' ? 'oldest' : 'newest'); resetPage() }}>
          <option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option>
        </select>
      </label>
    </div>
    <div className="space-y-2 px-4 empty:hidden">
      {query.isFetching && !data && <Loading>Đang tải lịch sử dự án…</Loading>}
      {query.error && <Feedback error={readError(query.error, 'lịch sử dự án')} />}
      {coverage === 'UNAVAILABLE' && <p role="status" className="text-sm font-medium text-brand-navy">Nguồn lịch sử chưa khả dụng</p>}
      {coverage === 'PARTIAL' && <details className="text-xs text-brand-navy">
        <summary className="w-fit cursor-pointer"><Pill tone="warn">Nguồn lịch sử chưa đầy đủ</Pill></summary>
        {limits.length > 0 && <ul className="mt-2 space-y-1 pl-3">{limits.map(reason => <li key={reason}>{reason}</li>)}</ul>}
      </details>}
      {coverage === 'AVAILABLE' && <span className="sr-only">Nguồn lịch sử khả dụng</span>}
      {data && coverage !== 'UNAVAILABLE' && !rows.length && <Empty icon="history">{query.hasNextPage ? 'Chưa có sự kiện phù hợp trong các dòng đã tải.' : 'Không có sự kiện phù hợp bộ lọc.'}</Empty>}
    </div>
    {coverage !== 'UNAVAILABLE' && rows.length > 0 && <table className="office-audit-timeline mt-3 w-full table-fixed text-left text-xs sm:text-sm">
      <thead className="border-y border-brand-border bg-brand-surfaceAlt/60 text-xs text-brand-navy">
        <tr>
          <th scope="col" className="w-12 pl-4">STT</th>
          <th scope="col" className="w-[30%] py-2 pl-4 pr-2 sm:w-[26%]">Thời điểm <span className="hidden sm:inline">(UTC+7)</span></th>
          <th scope="col" className="w-[27%] px-2">Người thực hiện</th>
          <th scope="col" className="px-2 pr-4">Hoạt động</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const key = eventKey(row)
          const expanded = selectedId === key
          const action = actions[row.action] ?? 'Sự kiện từ máy chủ'
          const summary = describeEvent(row.summary, row.action)
          const occurredAt = formatTime(row.occurredAt)
          const eventDay = occurredAt.slice(0, 10)
          const previous = rows[index - 1]
          const startsDay = !previous || formatTime(previous.occurredAt).slice(0, 10) !== eventDay
          return <Fragment key={key}>
            {startsDay && <tr className="office-audit-day">
              <th colSpan={4}>{Number.isFinite(Date.parse(row.occurredAt)) ? eventDay : 'Chưa xác định ngày'}</th>
            </tr>}
            <tr className={`border-b border-brand-border/70 last:border-0 hover:bg-brand-surfaceAlt/60 ${expanded ? 'bg-brand-surfaceAlt' : ''}`}>
              <td className="pl-4 tabular-nums">{index + 1}</td>
              <td className="break-words py-2.5 pl-4 pr-2 tabular-nums">{occurredAt}</td>
              <td className="break-words px-2 py-2.5">{actorName(row)}</td>
              <td className="px-2 pr-4">
                <button type="button" aria-expanded={expanded} onClick={() => setSelectedId(expanded ? '' : key)}
                  className="w-full cursor-pointer break-words rounded py-2.5 text-left font-semibold text-brand-navy hover:underline">
                  {action}
                </button>
              </td>
            </tr>
            {expanded && <tr className="border-b border-brand-border bg-brand-surfaceAlt/60">
              <td colSpan={4} className="break-words px-4 py-3">
                <section aria-label="Chi tiết sự kiện" className="space-y-2">
                  <KV items={[
                    { k: 'Dự án', v: projectName },
                    { k: 'Nguồn', v: sourceTypes[row.source.type] ?? 'Nguồn từ máy chủ' },
                  ]} />
                  {row.actorKind === 'USER' && row.actorDisplay?.trim() && row.actorDisplaySemantics === 'CURRENT_ACCOUNT'
                    && <p>Tên hiển thị theo tài khoản hiện tại.</p>}
                  {summary !== action + '.' && <p>{summary}</p>}
                </section>
              </td>
            </tr>}
          </Fragment>
        })}
      </tbody>
    </table>}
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
      <Feedback error="Dự án được chọn nằm ngoài phạm vi tài khoản." />
      {picker}
    </div>}
    {project && <ProjectHistory key={project.projectId} projectId={project.projectId} projectName={project.name} projectPicker={picker} />}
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
