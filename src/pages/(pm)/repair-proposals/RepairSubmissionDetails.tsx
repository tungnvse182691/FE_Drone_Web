import { repairSubmissionLocationMatches } from '../../../api/services/repairLocationInstructions'
import { RepairLocationPanel } from './RepairLocationPanel'
import { shortDisplayCode } from '../../../utils/shortDisplayCodes'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { acceptanceService, type SubmissionLineage, type SubmissionVersion } from '../../../api/services/acceptanceService'
import { fieldTaskReadService, type FieldMeasurement } from '../../../api/services/fieldTaskReadService'
import { taskAssigneeService } from '../../../api/services/taskAssigneeService'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { FieldEvidenceList, FieldRepairProjection, fieldGps, fieldMeasurementName, fieldTime } from '../field-tasks/FieldSubmissionBlock'
import { proposalResultLabel, proposalStateLabel } from './proposalLabels'
import { RgSelect } from '../../../components/ui/FormControls'
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { RepairLateClaimsPanel } from './RepairLateClaimsPanel'

const reviewLabels: Record<string, string> = {
  ACCEPT: 'PM đã chấp nhận hồ sơ',
  SUPPLEMENT: 'PM yêu cầu bổ sung',
  CONFIRM: 'Đã xác nhận kết quả đo',
  NO_DEFECT: 'Không ghi nhận khiếm khuyết',
}
const roleLabels: Record<string, string> = {
  PROJECTMANAGER: 'Chỉ huy trưởng',
  SUPERVISOR: 'Giám sát',
  CREW: 'Đội hiện trường',
}
const shortId = (id: string) => id.slice(0, 8).toUpperCase()
const roleLabel = (role?: string | null) => roleLabels[role?.replace(/_/g, '').toUpperCase() ?? '']
const versionLabel = (version: SubmissionVersion) =>
  `Bản nộp${version.revision == null ? '' : ` ${version.revision}`} · ${version.effective ? 'hiện hành' : 'lịch sử'}`
type SubmissionAttempt = SubmissionLineage['attempts'][number]

function Account({ id, name }: { id: string; name?: string | null }) {
  return name?.trim() ? <>{name}</> : <span title={id}>Tài khoản {shortId(id)}</span>
}

function Measurements({ values }: { values: FieldMeasurement[] }) {
  if (!values.length) return <p className="text-[var(--text-muted)]">Bản nộp không có số đo.</p>
  const rows = values.map(value => ({ value, gps: fieldGps(value), notes: value.notes?.trim() }))
  const showDetails = rows.some(row => row.gps || row.notes)
  return <div className="overflow-x-auto">
    <table className="w-full min-w-[34rem] text-left">
      <thead className="text-[var(--text-muted)] [&_th]:pb-2 [&_th:not(:last-child)]:pr-3"><tr><th>Loại đo</th><th>Giá trị</th><th>Đơn vị</th><th>Dụng cụ / phương pháp</th>{showDetails && <th>GPS / ghi chú</th>}</tr></thead>
      <tbody>{rows.map(({ value, gps, notes }, index) => (
        <tr key={value.sampleId || index} className="border-t border-[var(--border-subtle)] align-top [&_td]:py-2 [&_td:not(:last-child)]:pr-3">
          <td>{fieldMeasurementName(undefined, value.type)}</td>
          <td>{value.value ?? '—'}</td>
          <td>{value.unit || '—'}</td>
          <td>{[value.instrument, value.method].filter(Boolean).join(' · ') || '—'}</td>
          {showDetails && <td>
            {gps}
            {notes && <p className="whitespace-pre-wrap text-[var(--text-secondary)]">{notes}</p>}
          </td>}
        </tr>
      ))}</tbody>
    </table>
  </div>
}

export function RepairSubmissionDetails({ projectId, packageId, item }: { projectId: string; packageId: string; item: RepairItem }) {
  const epoch = useAuthStore(state => state.authEpoch)
  const [selectedId, setSelectedId] = useState('')
  const [activeSubTab, setActiveSubTab] = useState<'formal' | 'late-claims'>('formal')
  const repair = { packageId, itemId: item.id }
  const scope = [epoch, projectId, packageId, item.id, item.version] as const
  const lineage = useQuery({
    queryKey: ['repair-submission-lineage', ...scope],
    queryFn: ({ signal }) => acceptanceService.getSubmissionLineage(projectId, packageId, item.id, signal, false),
    retry: false,
  })
  const data = lineage.data
  const version = data?.versions.find(entry => entry.submissionId === selectedId)
    ?? data?.versions.find(entry => entry.effective)
    ?? data?.versions.at(-1)
  const taskId = version?.taskId ?? (version ? null : data?.currentBinding?.taskId)
  const isLocalTask = !!taskId && data?.originProjectId === projectId
  const task = useQuery({
    queryKey: ['repair-submission-task', ...scope, taskId],
    queryFn: ({ signal }) => fieldTaskReadService.detail(projectId, taskId!, signal),
    enabled: isLocalTask,
    staleTime: 60_000,
    retry: false,
  })
  const localTaskIds = data?.originProjectId === projectId
    ? [...new Set([
      data.currentBinding?.taskId,
      ...data.attempts.map(attempt => attempt.taskId),
      ...data.versions.map(entry => entry.taskId),
    ].filter((id): id is string => !!id))].sort()
    : []
  const assignees = useQuery({
    queryKey: ['repair-submission-assignees', ...scope, localTaskIds],
    queryFn: ({ signal }) => taskAssigneeService.list(projectId, localTaskIds, signal),
    enabled: localTaskIds.length > 0,
    staleTime: 60_000,
    retry: false,
  })
  const submission = useQuery({
    queryKey: ['repair-submission-detail', ...scope, taskId, version?.submissionId],
    queryFn: ({ signal }) => fieldTaskReadService.submission(projectId, taskId!, version!.submissionId, signal, repair),
    enabled: !!taskId && !!version,
    staleTime: 60_000,
    retry: false,
  })

  useEffect(() => {
    const error = lineage.error || task.error || assignees.error || submission.error
    if (error) console.error('Không đọc được hồ sơ kết quả sửa chữa', error)
  }, [lineage.error, task.error, assignees.error, submission.error])

  if (!data) return lineage.isError
    ? <p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-600 dark:text-rose-400">Không đọc được hồ sơ kết quả sửa chữa.</p>
    : <p role="status" className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] p-3 text-xs text-[var(--text-muted)]">Đang đọc hồ sơ kết quả sửa chữa…</p>

  const projection = submission.data?.currentRepair
  const effectiveProjection = version?.effective && projection?.isEffectiveSubmission && projection.effectiveSubmissionId === version.submissionId
    ? projection : null
  const selectedAttempt = data.attempts.find(attempt => attempt.taskId === taskId && attempt.id === version?.attemptId)
  const currentBinding = data.currentBinding?.taskId === taskId ? data.currentBinding : null
  const currentAssignment = data.assignments.find(row => row.taskId === taskId && row.id === currentBinding?.assignmentId)
  const currentAssignee = assignees.data?.find(row =>
    row.taskId === taskId && row.current && row.assignmentId === currentBinding?.assignmentId)
  const currentAssigneeId = currentAssignment?.assignedToUserId ?? currentAssignee?.userId
    ?? (currentBinding ? task.data?.assignedToUserId : null)
  const review = version?.review
  const parentId = submission.data?.parentId ?? version?.parentSubmissionId
  const parent = data.versions.find(entry => entry.taskId === taskId && entry.submissionId === parentId)

  const renderAttemptPerson = (attempt: SubmissionAttempt) => {
    const assigned = data.assignments.find(row => row.taskId === attempt.taskId && row.id === attempt.assignmentId)
    const userId = attempt.crewId ?? assigned?.assignedToUserId
    if (!userId) return null
    const name = assignees.data?.find(row => row.taskId === attempt.taskId &&
      row.assignmentId === attempt.assignmentId && row.userId === userId)?.displayName
    const label = attempt.crewId
      ? (attempt.performed === false ? 'Nhân sự của lượt' : 'Người thực hiện')
      : 'Người được giao trong lượt'
    return <>{label} · <Account id={userId} name={name} /></>
  }
  const selectedPerson = selectedAttempt ? renderAttemptPerson(selectedAttempt) : null

  return <section className="min-w-0 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--foreground)] sm:p-4" data-testid="repair-submission-details">
    <header className="space-y-1 text-[var(--text-secondary)]">
      <h5 className="text-sm font-bold text-[var(--foreground)]">Hồ sơ kết quả sửa chữa</h5>
      <p>Trạng thái hạng mục · <strong>{proposalStateLabel(item.state)}</strong></p>
      {task.data?.taskCode && <p className="min-w-0 break-words">Nhiệm vụ liên kết · <strong title={task.data.taskCode}>{shortDisplayCode(task.data.taskCode, 'TASK')}</strong></p>}
      {selectedPerson && <p>{selectedPerson}</p>}
      {currentAssigneeId && !selectedPerson && <p>Người đang được giao nhiệm vụ · <Account id={currentAssigneeId}
        name={currentAssignee?.userId === currentAssigneeId ? currentAssignee.displayName : undefined} /></p>}
      {task.isError && <p role="alert" className="text-[var(--danger)]">Không đọc được thông tin nhiệm vụ.</p>}
      {assignees.isError && <p role="alert" className="text-[var(--danger)]">Không đọc được tên người được giao.</p>}
    </header>

    {taskId && (
      <Tabs value={activeSubTab} onValueChange={v => setActiveSubTab(v as 'formal' | 'late-claims')}>
        <TabsList>
          <TabsTrigger value="formal">Sửa chữa chính thức</TabsTrigger>
          <TabsTrigger value="late-claims" data-testid="repair-late-claims-tab">Hồ sơ khai báo muộn</TabsTrigger>
        </TabsList>
      </Tabs>
    )}

    {activeSubTab === 'late-claims' && taskId ? (
      <RepairLateClaimsPanel
        ctx={{ projectId, packageId, itemId: item.id, taskId }}
        taskCode={task.data?.taskCode}
        formalRepairState={item.state}
      />
    ) : (
      <>
    {lineage.isError && <p role="alert" className="text-[var(--danger)]">Không cập nhật được lịch sử hồ sơ.</p>}
    {data.notes.map(note => <p key={note} role="alert" className="text-[var(--danger)]">{note}</p>)}
    <div className="space-y-3">
      <div className="min-w-0 space-y-3">
        {version ? <>
          <RgSelect
            label="Bản nộp đang xem"
            value={version.submissionId}
            onValueChange={setSelectedId}
            options={data.versions.map(entry => ({
              value: entry.submissionId,
              label: `${versionLabel(entry)}${entry.receivedAt ? ` · ${fieldTime(entry.receivedAt)}` : entry.revision == null ? ` · ${entry.submissionId}` : ''}`,
            }))}
          />
          <div className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <p>Nhận lúc <strong>{fieldTime(submission.data?.serverReceivedAt ?? version.receivedAt)}</strong></p>
            {parent && <p>Bản trước · {versionLabel(parent)}</p>}
            {review ? <>
              <p className="font-semibold text-[var(--foreground)]">{reviewLabels[review.decision] ?? 'Đã có đánh giá'}{review.current ? ' · hiện hành' : ''}</p>
              {review.reason && <p className="whitespace-pre-wrap">{review.reason}</p>}
              {review.at && <p>{fieldTime(review.at)}</p>}
              {(roleLabel(review.role) || review.actorId) && <p>
                {roleLabel(review.role)}{review.actorId && <> <Account id={review.actorId} /></>}
              </p>}
            </> : effectiveProjection?.reviewDecision && <p>{reviewLabels[effectiveProjection.reviewDecision] ?? 'Đã có đánh giá'}</p>}
            {!review && effectiveProjection?.reviewReason && <p className="whitespace-pre-wrap">{effectiveProjection.reviewReason}</p>}
          </div>
        </> : !data.notes.length && <p className="text-[var(--text-muted)]">Chưa có bản nộp sửa chữa cho hạng mục này.</p>}
      </div>

      <div className="min-w-0 space-y-3">
        {version && !taskId && <p className="text-[var(--text-secondary)]">Chưa xác định được nhiệm vụ của bản nộp đang xem.</p>}
        <div className="space-y-1">
          <h6 className="font-semibold">Đối chiếu vị trí thi công</h6>
          {task.data && submission.data && version && selectedAttempt && repairSubmissionLocationMatches({projectId,item,task:task.data,submission:submission.data,version,attempt:selectedAttempt,binding:currentBinding})
            ? <><p>{submission.data.captureType==='REPAIR_CLAIM' ? 'Vị trí khai báo trong hồ sơ sửa chữa' : 'Vị trí đánh giá trước thi công'}</p><RepairLocationPanel projectId={projectId} itemId={item.id} obligationId={item.obligationId} pins={task.data} observed={submission.data.locationProof?.observedChainageMeters} /></>
            : <p>Chưa đủ căn cứ vị trí đúng bản nộp và lượt thi công; không dùng vị trí của hồ sơ khác.</p>}
        </div>
        {submission.data && <>
          <div className="rounded-lg border border-[var(--border)] p-3 [&_[data-evidence-purpose]_button[aria-expanded=false]>img]:h-[min(42dvh,24rem)]">
            <h6 className="mb-2 text-xs font-semibold text-[var(--foreground)]">Ảnh minh chứng</h6>
            <FieldEvidenceList key={submission.data.id} projectId={projectId} taskId={submission.data.taskId} submission={submission.data} repair={repair} />
          </div>
          {(submission.data.repaired != null || submission.data.unrepairedReason || effectiveProjection) &&
            <div className="space-y-1 rounded-lg border border-[var(--border)] p-3">
              <h6 className="text-xs font-semibold text-[var(--foreground)]">Kết quả đội hiện trường báo cáo</h6>
              {submission.data.repaired != null && <p>{submission.data.repaired ? 'Đã sửa chữa' : 'Chưa sửa chữa'}</p>}
              {submission.data.unrepairedReason && <p className="whitespace-pre-wrap">{submission.data.unrepairedReason}</p>}
              {effectiveProjection && <FieldRepairProjection submission={submission.data} showMissingDecisions={false} />}
            </div>}
        </>}
        {version && taskId && <div className="rounded-lg border border-[var(--border)] p-3">
          <h6 className="mb-2 text-xs font-semibold text-[var(--foreground)]">Số đo đã nộp</h6>
          {submission.isError ? <p role="alert" className="text-[var(--danger)]">Không đọc được dữ liệu bản nộp.</p>
            : submission.data ? <Measurements values={submission.data.measurements ?? []} />
              : <p role="status" className="text-[var(--text-muted)]">Đang tải số đo và ảnh của bản nộp…</p>}
        </div>}
        {data.attempts.length > 0 && <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <h6 className="font-semibold text-[var(--foreground)]">Thời gian thi công</h6>
          {data.attempts.map(attempt => {
            const et = attempt.executionTime
            const startDisplay = et ? et.start.displayAt : attempt.startedAt
            const finishDisplay = et ? et.finish.displayAt : attempt.finishedAt
            const startLabel = et?.start.status === 'CLAIMED_UNVERIFIED' ? 'Bắt đầu (khai báo)' : 'Bắt đầu'
            const finishLabel = et?.finish.status === 'CLAIMED_UNVERIFIED' ? 'Kết thúc (khai báo)' : 'Kết thúc'
            return (
              <div key={attempt.id} className="space-y-0.5">
                <p className="font-semibold">Lượt {attempt.number}{attempt.id === selectedAttempt?.id && ' · Bản nộp đang xem'}</p>
                {et && !et.performed ? (
                  <p>Chưa thực hiện thi công{et.unperformedReason ? ` (${et.unperformedReason})` : ''}</p>
                ) : (
                  <p>{startLabel} {fieldTime(startDisplay)} · {finishLabel} {fieldTime(finishDisplay)}</p>
                )}
                <p>{renderAttemptPerson(attempt)}</p>
                {attempt.unperformedReason && et?.performed !== false && <p className="whitespace-pre-wrap">{attempt.unperformedReason}</p>}
              </div>
            )
          })}
        </div>}
        {data.decisions.length > 0 && <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <h6 className="text-xs font-semibold text-[var(--foreground)]">Lịch sử quyết định của hạng mục</h6>
          {data.decisions.map(decision => <div key={decision.id} className="space-y-0.5 border-t border-[var(--border-subtle)] pt-1.5">
            <p className="font-semibold">{proposalResultLabel(decision.result)}
              {decision.id === effectiveProjection?.finalDecisionId && ' · Nghiệm thu bản nộp đang xem'}
            </p>
            {decision.reason && <p className="whitespace-pre-wrap">{decision.reason}</p>}
            {decision.at && <p>{fieldTime(decision.at)}</p>}
            {(roleLabel(decision.role) || decision.actorId) && <p>
              {roleLabel(decision.role)}{decision.actorId && <> <Account id={decision.actorId} /></>}
            </p>}
          </div>)}
        </div>}
      </div>
      <details className="break-all border-t border-[var(--border)] pt-3 text-[var(--text-secondary)]">
        <summary className="cursor-pointer font-semibold text-[var(--foreground)]">Tham chiếu hồ sơ</summary>
        <div className="mt-2 space-y-1">
          <p>Khiếm khuyết · {item.defectId}</p>
          <p>Hạng mục · {item.id}</p>
          {taskId && <p>Nhiệm vụ · {taskId}</p>}
          {version && <p>Bản nộp · {version.submissionId}</p>}
        </div>
      </details>
    </div>
      </>
    )}
  </section>
}
