import { useState } from 'react'
import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/react-query'
import { projectReportingService, type TimelineItem } from '../../../api/services/projectReportingService'
import { reportingMenuService } from '../../../api/services/reportingMenuService'
import { Empty, Feedback, KV, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { PageHeader } from '../../../components/ui/PageHeader'
import { PageSubView } from '../../../components/ui/PageSubView'
import { SkeletonLayout } from '../../../components/ui/StateBlocks'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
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

function readError(error: Error, subject: string) {
  if (isAxiosError(error) && error.response?.status === 403) return `Bạn không có quyền đọc ${subject}.`
  return `Không tải được ${subject}.`
}

function ProjectHistory({ projectId, projectName, session }: { projectId: string; projectName: string; session: string }) {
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
  const data = query.isSuccess && !query.isFetching ? query.data : undefined
  const eventTypes = [...new Set(data?.items.map(row => row.action))]
    .filter(action => Object.prototype.hasOwnProperty.call(actions, action))
  const rows = data?.items.filter(row => !eventType || row.action === eventType) ?? []
  const selected = rows.find(row => eventKey(row) === selectedId) ?? null

  return <>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1 text-xs font-medium">Khoảng thời gian
        <select aria-label="Khoảng thời gian" className="rg-input" value={period} onChange={event => {
          setPeriod(event.target.value as Period); setSelectedId(''); setEventType('')
        }}>
          <option value="24h">24 giờ qua</option>
          <option value="7d">7 ngày qua</option>
          <option value="30d">30 ngày qua</option>
          <option value="all">Toàn bộ thời gian</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium">Loại sự kiện
        <select className="rg-input" value={eventType} onChange={event => { setEventType(event.target.value); setSelectedId('') }}>
          <option value="">Tất cả sự kiện</option>
          {eventType && !eventTypes.includes(eventType) && <option value={eventType}>{actions[eventType]}</option>}
          {eventTypes.map(action => <option key={action} value={action}>{actions[action]}</option>)}
        </select>
      </label>
      <ArcButton type="button" variant="secondary" size="sm" disabled={query.isFetching} onClick={() => { void query.refetch() }}>
        Tải lại lịch sử
      </ArcButton>
    </div>
    {query.isFetching && <SkeletonLayout variant="table" />}
    {query.error && <Feedback error={readError(query.error, 'lịch sử dự án')} />}
    {data && data.availability.availability !== 'AVAILABLE' && <div role="status" className="rg-alert rg-alert-warn">
      <div className="min-w-0">
        <p className="font-semibold">{data.availability.availability === 'UNAVAILABLE' ? 'Nguồn lịch sử chưa khả dụng'
          : 'Nguồn lịch sử chưa đầy đủ'}</p>
        {data.availability.reasonCodes.map(code => additionalLimits[code] && <p key={code}>{additionalLimits[code]}</p>)}
      </div>
    </div>}
    {data && data.availability.availability !== 'UNAVAILABLE' && !rows.length && <Empty icon="history">
      {eventType && data.items.length ? 'Không có kết quả khớp trong các sự kiện đã tải.'
        : 'Máy chủ chưa trả sự kiện nào trong nguồn lịch sử và khoảng thời gian đã chọn.'}
    </Empty>}
    {selected ? (
      <PageSubView
        breadcrumbs={[
          { label: 'Nhật ký hoạt động', onClick: () => setSelectedId('') },
          { label: actions[selected.action] ?? selected.action }
        ]}
        title={`Chi tiết sự kiện · ${actions[selected.action] ?? 'Sự kiện từ máy chủ'}`}
        subtitle={projectName}
        backLabel="Quay lại danh sách sự kiện"
        onBack={() => setSelectedId('')}
        actions={<CopyButton value={selected.eventId} label="Sao chép mã sự kiện" />}
      >
        <div className="rg-holo-card p-5 space-y-3 text-xs">
          <KV items={[
            { k: 'Dự án', v: projectName },
            { k: 'Thời điểm (UTC+7)', v: formatTime(selected.occurredAt) },
            { k: 'Người thực hiện', v: actorName(selected) },
            { k: 'Nguồn', v: sourceTypes[selected.source.type] ?? 'Nguồn từ máy chủ' },
          ]} />
          {selected.actorKind === 'USER' && selected.actorDisplay?.trim() && selected.actorDisplaySemantics === 'CURRENT_ACCOUNT'
            && <p className="opacity-75">Tên người thực hiện là tên hiện tại của tài khoản.</p>}
          <p className="whitespace-pre-wrap break-words pt-2 border-t border-white/10">{describeEvent(selected.summary, selected.action)}</p>
        </div>
      </PageSubView>
    ) : rows.length > 0 && (
      <div className="rg-table-wrap overflow-x-auto">
        <table className="rg-table w-full text-xs text-left">
          <thead>
            <tr>
              <th scope="col" className="w-12 text-center">STT</th>
              <th scope="col">Thời điểm (UTC+7)</th>
              <th scope="col">Người thực hiện</th>
              <th scope="col">Hành động</th>
              <th scope="col">Mô tả</th>
              <th scope="col" className="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => <tr key={eventKey(row)} onClick={() => setSelectedId(eventKey(row))}
              className="cursor-pointer transition-colors">
              <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
              <td className="whitespace-nowrap font-mono">{formatTime(row.occurredAt)}</td>
              <td>{actorName(row)}</td>
              <td>
                <Pill tone="neutral">{actions[row.action] ?? 'Sự kiện từ máy chủ'}</Pill>
              </td>
              <td className="max-w-xs truncate" title={describeEvent(row.summary, row.action)}>{describeEvent(row.summary, row.action)}</td>
              <td className="text-right">
                <ArcButton type="button" variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); setSelectedId(eventKey(row)) }}>
                  Chi tiết
                </ArcButton>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
    )}
  </>
}

function ProjectPicker({ session }: { session: string }) {
  const [selectedProject, setSelectedProject] = useState('')
  const projects = useQuery({
    queryKey: ['activity-history-projects', session],
    queryFn: ({ signal }) => reportingMenuService.projects(signal),
    retry: false, refetchOnWindowFocus: false,
  })
  const catalog = projects.isSuccess ? projects.data : []
  const project = catalog.find(row => row.projectId === selectedProject) ?? catalog[0]

  return <PanelShell icon="history" title="Lịch sử dự án"
    actions={projects.isError ? <PanelButton onClick={() => { void projects.refetch() }}>Tải lại danh mục</PanelButton> : undefined}>
    {projects.isPending && <SkeletonLayout variant="table" />}
    {projects.error && <Feedback error={readError(projects.error, 'danh mục dự án')} />}
    {projects.isSuccess && !catalog.length && <Empty>Chưa có dự án trong phạm vi tài khoản.</Empty>}
    {project && <>
      <label className="grid max-w-md gap-1 text-xs font-medium">Dự án
        <select aria-label="Dự án" className="rg-input truncate" value={project.projectId} onChange={event => setSelectedProject(event.target.value)}>
          {catalog.map(project => <option key={project.projectId} value={project.projectId}>
            {project.name}
          </option>)}
        </select>
      </label>
      <ProjectHistory key={project.projectId} projectId={project.projectId} projectName={project.name} session={session} />
    </>}
  </PanelShell>
}

export function ProjectAuditTrail() {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const authenticated = useAuthStore(state => state.isAuthenticated)
  const allowed = authenticated && user && (user.role === RoleCode.PROJECT_MANAGER || user.role === RoleCode.SUPERVISOR)
  const session = `${epoch}:${user?.id}:${user?.role}`
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'

  return <div className="space-y-4 pb-10" data-testid="audit-trail">
    <PageHeader
      breadcrumbs={[
        { label: 'Trang chủ', to: `${basePath}/dashboard` },
        { label: 'Nhật ký hoạt động' }
      ]}
      title="Nhật ký hoạt động"
    />
    {allowed ? <ProjectPicker key={session} session={session} /> : <Feedback error="Bạn chưa có quyền đọc lịch sử dự án." />}
  </div>
}
