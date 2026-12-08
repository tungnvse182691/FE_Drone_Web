import { Fragment, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/react-query'
import { projectReportingService, type TimelineItem } from '../../../api/services/projectReportingService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { Empty, Feedback, KV, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'
import { PageHeader } from '../../../components/ui/PageHeader'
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

const eventKey = (row: TimelineItem) => JSON.stringify([row.source.type, row.eventId])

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

function eventCategory(action: string): { label: string; cls: string } {
  if (action.startsWith('AI_ATTEMPT') || action.startsWith('processing_job') || action.startsWith('anh02_ai')) {
    const failed = action.includes('Failed') || action.includes('failed') || action.includes('Cancelled')
    return failed
      ? { label: 'AI · Lỗi', cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30' }
      : { label: 'Xử lý AI', cls: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/30' }
  }
  if (action.startsWith('survey_') || action.startsWith('dataset_')) {
    return { label: 'Khảo sát', cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30' }
  }
  if (action.startsWith('REPAIR.') || action.startsWith('repair_')) {
    const confirmed = action.includes('APPROVED') || action.includes('confirmed') || action.includes('finish')
    return confirmed
      ? { label: 'Sửa chữa', cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
      : { label: 'Sửa chữa', cls: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/30' }
  }
  if (action.startsWith('FIELD.')) {
    return { label: 'Hiện trường', cls: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30' }
  }
  return { label: 'Hệ thống', cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30' }
}

function readError(error: Error, subject: string) {
  if (isAxiosError(error) && error.response?.status === 403) return `Bạn không có quyền đọc ${subject}.`
  return `Không tải được ${subject}.`
}

function ProjectHistory({ projectId, projectName, session, projectPicker }: {
  projectId: string; projectName: string; session: string; projectPicker: ReactNode
}) {
  const [period, setPeriod] = useState<Period>('30d')
  const [eventType, setEventType] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const query = useQuery({
    queryKey: ['activity-history', session, projectId, period],
    queryFn: async ({ signal }) => {
      const to = Date.now()
      const hours = periods[period]
      const filters = hours ? { from: new Date(to - hours * 3600000).toISOString(), to: new Date(to).toISOString() } : {}
      const result = await projectReportingService.timeline(projectId, filters, signal)
      return { ...result, items: result.items.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)) }
    },
    enabled: !!projectId, retry: false, refetchOnWindowFocus: false,
  })
  const status = isAxiosError(query.error) ? query.error.response?.status : undefined
  const data = status === 401 || status === 403 || status === 404 ? undefined : query.data
  const eventTypes = [...new Set(data?.items.map(row => row.action))]
    .filter(action => Object.prototype.hasOwnProperty.call(actions, action))
  const rows = data?.items.filter(row => !eventType || row.action === eventType) ?? []
  const coverage = data?.availability.availability
  const limits = data?.availability.reasonCodes.map(code => additionalLimits[code]).filter(Boolean) ?? []

  return <>
    <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/80 px-5 py-4">
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        {projectPicker}
        <label className="grid min-w-0 gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Khoảng thời gian
          <select aria-label="Khoảng thời gian" className="rg-field text-xs font-medium normal-case tracking-normal" value={period} onChange={event => {
            setPeriod(event.target.value as Period); setSelectedId(''); setEventType('')
          }}>
            <option value="24h">24 giờ qua</option>
            <option value="7d">7 ngày qua</option>
            <option value="30d">30 ngày qua</option>
            <option value="all">Toàn bộ thời gian</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Loại sự kiện
          <select className="rg-field truncate text-xs font-medium normal-case tracking-normal" aria-describedby="audit-event-filter-hint" value={eventType} onChange={event => { setEventType(event.target.value); setSelectedId('') }}>
            <option value="">Tất cả sự kiện</option>
            {eventType && !eventTypes.includes(eventType) && <option value={eventType}>{actions[eventType]}</option>}
            {eventTypes.map(action => <option key={action} value={action}>{actions[action]}</option>)}
          </select>
        </label>
        <PanelButton className="h-9 justify-self-start" disabled={query.isFetching} onClick={() => { void query.refetch() }}>Tải lại</PanelButton>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 empty:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {coverage === 'PARTIAL' && <details className="text-xs text-[var(--text-secondary)]">
            <summary className="w-fit cursor-pointer list-none flex items-center gap-1.5"><span className="text-amber-600 dark:text-amber-400 text-[10px]">▸</span><Pill tone="warn">Nguồn lịch sử chưa đầy đủ</Pill></summary>
            {limits.length > 0 && <ul className="mt-2 space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300">{limits.map(reason => <li key={reason}>• {reason}</li>)}</ul>}
          </details>}
          {coverage === 'AVAILABLE' && <span className="sr-only">Nguồn lịch sử khả dụng</span>}
        </div>
        {data && coverage !== 'UNAVAILABLE' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            <span>{rows.length} sự kiện</span>
          </span>
        )}
      </div>
    </div>
    <p id="audit-event-filter-hint" className="sr-only">Lọc trong sự kiện đã tải.</p>
    <div className="space-y-2 px-5 py-3 empty:hidden">
      {query.isFetching && !data && <Loading>Đang tải lịch sử dự án…</Loading>}
      {query.error && <Feedback error={readError(query.error, 'lịch sử dự án')} />}
      {coverage === 'UNAVAILABLE' && <p role="status" className="text-sm font-medium text-[var(--foreground)]">Nguồn lịch sử chưa khả dụng</p>}
      {data && coverage !== 'UNAVAILABLE' && !rows.length && <Empty icon="history">Không có sự kiện phù hợp bộ lọc.</Empty>}
    </div>
    {coverage !== 'UNAVAILABLE' && rows.length > 0 && <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed text-left text-xs sm:text-[13px]">
        <thead className="border-b-2 border-[var(--accent-border)] bg-[var(--table-head)] text-[11px] font-bold uppercase tracking-wider text-[var(--table-head-text)]">
          <tr>
            <th scope="col" className="w-[22%] py-3 pl-5 pr-3">Thời điểm <span className="hidden sm:inline">(UTC+7)</span></th>
            <th scope="col" className="w-[26%] px-3 py-3">Người thực hiện</th>
            <th scope="col" className="px-3 py-3 pr-5">Hoạt động</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(row => {
            const key = eventKey(row)
            const expanded = selectedId === key
            const action = actions[row.action] ?? 'Sự kiện từ máy chủ'
            const summary = describeEvent(row.summary, row.action)
            const actor = actorName(row)
            const cat = eventCategory(row.action)
            const isSystemActor = row.actorKind === 'SYSTEM'
            return <Fragment key={key}>
              <tr className={`transition-colors odd:bg-transparent even:bg-[var(--surface-subtle)]/35 hover:bg-[var(--row-hover)] ${expanded ? '!bg-[var(--selected-bg)]' : ''}`}>
                <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-2">
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${expanded ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'}`} />
                    <span>{formatTime(row.occurredAt)}</span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  {isSystemActor ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                      <span>{actor}</span>
                    </span>
                  ) : (
                    <span className="inline-flex max-w-full items-center gap-2 text-[var(--foreground)] font-medium" title={actor}>
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[10px] font-bold text-[var(--accent-ink)] uppercase">
                        {actor.charAt(0)}
                      </span>
                      <span className="truncate">{actor}</span>
                    </span>
                  )}
                </td>
                <td className="px-3 pr-5">
                  <button type="button" aria-expanded={expanded} onClick={() => setSelectedId(expanded ? '' : key)}
                    className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg py-2.5 text-left transition-colors" title={action}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${cat.cls}`}>
                        {cat.label}
                      </span>
                      <span className="truncate font-semibold text-[var(--foreground)] group-hover:text-[var(--accent-ink)] group-hover:underline underline-offset-2">
                        {action}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[11px] text-[var(--text-muted)] transition-transform ${expanded ? 'rotate-90 text-[var(--accent-ink)]' : ''}`} aria-hidden="true">▸</span>
                  </button>
                </td>
              </tr>
              {expanded && <tr className="bg-[var(--surface-subtle)]/70">
                <td colSpan={3} className="break-words px-5 py-3.5 text-[var(--text-secondary)]">
                  <section aria-label="Chi tiết sự kiện" className="space-y-2 rounded-xl border border-[var(--border)] border-l-2 border-l-[var(--accent)] bg-[var(--surface-raised)] p-3.5 shadow-2xs">
                    <KV items={[
                      { k: 'Dự án', v: projectName },
                      { k: 'Nguồn', v: sourceTypes[row.source.type] ?? 'Nguồn từ máy chủ' },
                    ]} />
                    {row.actorKind === 'USER' && row.actorDisplay?.trim() && row.actorDisplaySemantics === 'CURRENT_ACCOUNT'
                      && <p className="text-xs text-[var(--text-muted)]">Tên hiển thị theo tài khoản hiện tại.</p>}
                    {summary !== action + '.' && <p className="text-xs font-medium text-[var(--foreground)]">{summary}</p>}
                  </section>
                </td>
              </tr>}
            </Fragment>
          })}
        </tbody>
      </table>
    </div>}
  </>
}

function ProjectPicker({ session }: { session: string }) {
  const user = useAuthStore((state) => state.user)
  const epoch = useAuthStore((state) => state.authEpoch)
  const [selectedProject, setSelectedProject] = useState('')
  const projects = useQuery({
    ...projectCatalogQuery(epoch, user?.id, user?.role),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const catalog = projects.isSuccess ? projects.data.map((p) => ({ projectId: p.id, name: p.name })) : []
  const project = catalog.find(row => row.projectId === selectedProject) ?? catalog[0]

  return <section className="rg-holo-card min-w-0 rounded-2xl overflow-hidden">
    {projects.isPending && <div className="p-4"><Loading>Đang tải danh mục dự án…</Loading></div>}
    {projects.error && <div className="space-y-2 p-4"><Feedback error={readError(projects.error, 'danh mục dự án')} /><PanelButton onClick={() => { void projects.refetch() }}>Tải lại</PanelButton></div>}
    {projects.isSuccess && !catalog.length && <div className="p-4"><Empty>Chưa có dự án trong phạm vi tài khoản.</Empty></div>}
    {project && <ProjectHistory key={project.projectId} projectId={project.projectId} projectName={project.name} session={session} projectPicker={
      <label className="grid min-w-0 gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Dự án
        <select aria-label="Dự án" className="rg-field truncate text-xs font-medium normal-case tracking-normal" value={project.projectId} onChange={event => setSelectedProject(event.target.value)}>
          {catalog.map(project => <option key={project.projectId} value={project.projectId}>
            {project.name}
          </option>)}
        </select>
      </label>
    } />}
  </section>
}

export function ProjectAuditTrail() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const allowed = authenticated && user && (user.role === RoleCode.PROJECT_MANAGER || user.role === RoleCode.SUPERVISOR)
  const session = `${epoch}:${user?.id}:${user?.role}`

  return <div className="space-y-4 pb-10" data-testid="audit-trail">
    <PageHeader
      title="Nhật ký hoạt động"
    />
    {allowed ? <ProjectPicker key={session} session={session} /> : <Feedback error="Bạn chưa có quyền đọc lịch sử dự án." />}
  </div>
}
