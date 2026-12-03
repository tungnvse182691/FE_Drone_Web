import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { acceptanceService, type SubmissionLineage, type SubmissionVersion } from '../../../api/services/acceptanceService'
import { fieldTaskReadService, fieldReadError, type FieldMeasurement } from '../../../api/services/fieldTaskReadService'
import { taskAssigneeService } from '../../../api/services/taskAssigneeService'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { FieldEvidenceList, FieldRepairProjection, fieldMeasurementName, fieldTime, gpsText } from '../field-tasks/FieldSubmissionBlock'
import { proposalResultLabel, proposalStateLabel } from './proposalLabels'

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
  `Bản nộp ${version.revision ?? shortId(version.submissionId)} · ${version.effective ? 'hiện hành' : 'lịch sử'}`
type SubmissionAttempt = SubmissionLineage['attempts'][number]

function Account({ id, name }: { id: string; name?: string | null }) {
  return name?.trim() ? <>{name}</> : <span title={id}>Tài khoản {shortId(id)}</span>
}

function Measurements({ values }: { values: FieldMeasurement[] }) {
  if (!values.length) return <p className="text-slate-500">Bản nộp không có số đo.</p>
  return <div className="overflow-x-auto">
    <table className="w-full text-left">
      <thead className="text-slate-500"><tr><th>Loại đo</th><th>Giá trị</th><th>Đơn vị</th><th>Dụng cụ / phương pháp</th><th>GPS / ghi chú</th></tr></thead>
      <tbody>{values.map((value, index) => (
        <tr key={value.sampleId || index} className="border-t border-slate-100 align-top">
          <td className="py-1 pr-2">{fieldMeasurementName(undefined, value.type)}</td>
          <td className="py-1 pr-2">{value.value ?? '—'}</td>
          <td className="py-1 pr-2">{value.unit || '—'}</td>
          <td className="py-1 pr-2">{[value.instrument, value.method].filter(Boolean).join(' · ') || '—'}</td>
          <td className="py-1">
            {gpsText(value)}
            {value.notes && <p className="whitespace-pre-wrap text-slate-600">{value.notes}</p>}
            {value.locationReason && <p className="text-slate-500">{value.locationReason}</p>}
          </td>
        </tr>
      ))}</tbody>
    </table>
  </div>
}

export function RepairSubmissionDetails({ projectId, packageId, item }: { projectId: string; packageId: string; item: RepairItem }) {
  const epoch = useAuthStore(state => state.authEpoch)
  const [selectedId, setSelectedId] = useState('')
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

  if (!data) return lineage.isError
    ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">Không đọc được hồ sơ kết quả sửa chữa · {fieldReadError(lineage.error)}</p>
    : <p role="status" className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Đang đọc hồ sơ kết quả sửa chữa…</p>

  const projection = submission.data?.currentRepair
  const effectiveProjection = version?.effective && projection?.isEffectiveSubmission && projection.effectiveSubmissionId === version.submissionId
    ? projection : null
  const attemptId = effectiveProjection?.attemptId ?? version?.attemptId
  const selectedAttempt = data.attempts.find(attempt => attempt.taskId === taskId && attempt.id === attemptId)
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

  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4" data-testid="repair-submission-details">
    <header className="space-y-1 text-[11px] text-slate-600">
      <h5 className="text-sm font-bold text-brand-dark">Hồ sơ kết quả sửa chữa</h5>
      <p>Mã khiếm khuyết <strong className="break-all font-mono text-slate-800">{item.defectId}</strong> · Hạng mục <strong>{shortId(item.id)}</strong></p>
      <p>Trạng thái hạng mục · <strong>{proposalStateLabel(item.state)}</strong></p>
      {taskId && <p>Nhiệm vụ liên kết · <strong>{task.data?.taskCode || shortId(taskId)}</strong></p>}
      {selectedPerson && <p>{selectedPerson}</p>}
      {currentAssigneeId && !selectedPerson && <p>Người đang được giao nhiệm vụ · <Account id={currentAssigneeId}
        name={currentAssignee?.userId === currentAssigneeId ? currentAssignee.displayName : undefined} /></p>}
      {task.isError && <p role="alert" className="text-rose-700">Không đọc được thông tin nhiệm vụ · {fieldReadError(task.error)}</p>}
      {assignees.isError && <p role="alert" className="text-rose-700">Không đọc được tên người được giao · {fieldReadError(assignees.error)}</p>}
    </header>

    {lineage.isError && <p role="alert" className="text-rose-700">Không cập nhật được lịch sử · {fieldReadError(lineage.error)}</p>}
    {data.notes.map(note => <p key={note} role="alert" className="text-[11px] text-rose-700">{note}</p>)}
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 space-y-3">
        {version ? <>
          <label className="block text-xs font-semibold text-slate-700">Bản nộp đang xem
            <select value={version.submissionId} onChange={event => setSelectedId(event.target.value)} className="rg-field mt-1 w-full text-xs">
              {data.versions.map(entry => <option key={entry.submissionId} value={entry.submissionId}>
                {versionLabel(entry)}{entry.receivedAt ? ` · ${fieldTime(entry.receivedAt)}` : ''}
              </option>)}
            </select>
          </label>
          <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px]">
            <p>Nhận lúc <strong>{fieldTime(submission.data?.serverReceivedAt ?? version.receivedAt)}</strong></p>
            {parent && <p>Bản trước · {versionLabel(parent)}</p>}
            {review ? <>
              <p className="font-semibold text-slate-800">{reviewLabels[review.decision] ?? 'Đã có đánh giá'}{review.current ? ' · hiện hành' : ''}</p>
              {review.reason && <p className="whitespace-pre-wrap">{review.reason}</p>}
              {review.at && <p>{fieldTime(review.at)}</p>}
              {(roleLabel(review.role) || review.actorId) && <p>
                {roleLabel(review.role)}{review.actorId && <> <Account id={review.actorId} /></>}
              </p>}
            </> : effectiveProjection?.reviewDecision ? <p>{reviewLabels[effectiveProjection.reviewDecision] ?? 'Đã có đánh giá'}</p>
              : !data.notes.length && <p className="text-slate-500">Bản nộp này chưa có đánh giá trong lịch sử.</p>}
            {!review && effectiveProjection?.reviewReason && <p className="whitespace-pre-wrap">{effectiveProjection.reviewReason}</p>}
          </div>
        </> : !data.notes.length && <p className="text-slate-500">Chưa có bản nộp sửa chữa cho hạng mục này.</p>}

        {data.attempts.length > 0 && <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-[11px]">
          <h6 className="font-semibold text-slate-800">Lượt thi công thực tế</h6>
          {data.attempts.map(attempt => <div key={attempt.id} className="space-y-0.5">
            <p className="font-semibold">Lượt {attempt.number}{attempt.id === selectedAttempt?.id && ' · Bản nộp đang xem'}</p>
            <p>Bắt đầu {fieldTime(attempt.startedAt)} · Kết thúc {fieldTime(attempt.finishedAt)}</p>
            <p>{renderAttemptPerson(attempt)}</p>
            {attempt.unperformedReason && <p className="whitespace-pre-wrap">{attempt.unperformedReason}</p>}
          </div>)}
        </div>}
      </div>

      <div className="min-w-0 space-y-3">
        {version && !taskId && <p className="text-slate-600">Chưa xác định được nhiệm vụ của bản nộp đang xem.</p>}
        {submission.data && <>
          <div className="rounded-lg border border-slate-200 p-3">
            <h6 className="mb-2 text-xs font-semibold text-slate-800">Ảnh minh chứng</h6>
            <FieldEvidenceList key={submission.data.id} projectId={projectId} taskId={submission.data.taskId} submission={submission.data} repair={repair} />
          </div>
          {(submission.data.repaired != null || submission.data.unrepairedReason || effectiveProjection) &&
            <div className="space-y-1 rounded-lg border border-slate-200 p-3 text-[11px]">
              <h6 className="text-xs font-semibold text-slate-800">Kết quả đội hiện trường báo cáo</h6>
              {submission.data.repaired != null && <p>{submission.data.repaired ? 'Đã sửa chữa' : 'Chưa sửa chữa'}</p>}
              {submission.data.unrepairedReason && <p className="whitespace-pre-wrap">{submission.data.unrepairedReason}</p>}
              {effectiveProjection && <FieldRepairProjection submission={submission.data} />}
            </div>}
        </>}
        {version && taskId && <div className="rounded-lg border border-slate-200 p-3 text-[11px]">
          <h6 className="mb-2 text-xs font-semibold text-slate-800">Số đo đã nộp</h6>
          {submission.isError ? <p role="alert" className="text-rose-700">Không đọc được dữ liệu bản nộp · {fieldReadError(submission.error)}</p>
            : submission.data ? <Measurements values={submission.data.measurements ?? []} />
              : <p role="status" className="text-slate-500">Đang tải số đo và ảnh của bản nộp…</p>}
        </div>}
        {data.decisions.length > 0 && <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-[11px]">
          <h6 className="text-xs font-semibold text-slate-800">Lịch sử quyết định của hạng mục</h6>
          {data.decisions.map(decision => <div key={decision.id} className="space-y-0.5 border-t border-slate-100 pt-1.5">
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
    </div>
  </section>
}
