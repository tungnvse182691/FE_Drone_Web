import React, { useEffect, useMemo, useState } from 'react'
import { acceptanceService, type SubmissionLineage, type SubmissionVersion } from '../../../api/services/acceptanceService'
import { fieldTaskReadService, fieldReadError, type FieldSubmission, type FieldTaskDetail } from '../../../api/services/fieldTaskReadService'
import { taskAssigneeDisplayName, taskAssigneeService } from '../../../api/services/taskAssigneeService'
import { FieldEvidenceList, FieldRepairProjection, fieldMeasurementName, fieldTime, gpsText } from '../field-tasks/FieldSubmissionBlock'
import type { RepairItem } from '../../../api/services/repairWorkflowService'

const decisionLabels: Record<string, string> = { ACCEPT: 'PM đã chấp nhận hồ sơ', SUPPLEMENT: 'PM yêu cầu bổ sung' }
const shortId = (value?: string | null) => value ? value.slice(0, 8).toUpperCase() : 'Chưa có'
const versionLabel = (version: SubmissionVersion) => `Bản nộp #${version.revision ?? '?'}${version.effective ? ' · hiện hành' : ''}`
const measurementsOf = (submission: FieldSubmission | null, version: SubmissionVersion) => submission?.measurements?.length ? submission.measurements : version.measurements

export function RepairSubmissionDetails({ projectId, packageId, item }: { projectId: string; packageId: string; item: RepairItem }) {
  const [lineage, setLineage] = useState<{ scope: string; value: SubmissionLineage } | null>(null)
  const [lineageError, setLineageError] = useState('')
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('')
  const [submission, setSubmission] = useState<{ scope: string; value: FieldSubmission | null } | null>(null)
  const [submissionError, setSubmissionError] = useState('')
  const [task, setTask] = useState<FieldTaskDetail | null>(null)
  const [taskError, setTaskError] = useState('')
  const [assignee, setAssignee] = useState('')
  const [assigneeError, setAssigneeError] = useState('')
  const scope = `${projectId}:${packageId}:${item.id}`

  useEffect(() => {
    const controller = new AbortController()
    setLineage(null); setLineageError(''); setSelectedSubmissionId(''); setSubmission(null); setSubmissionError(''); setTask(null); setAssignee('')
    acceptanceService.getSubmissionLineage(projectId, packageId, item.id, controller.signal, false)
      .then(value => {
        if (controller.signal.aborted) return
        setLineage({ scope, value })
        const current = value.versions.find(version => version.effective) || value.versions[value.versions.length - 1]
        setSelectedSubmissionId(current?.submissionId || '')
      })
      .catch(error => { if (!controller.signal.aborted) setLineageError(fieldReadError(error)) })
    return () => controller.abort()
  }, [projectId, packageId, item.id, scope])

  const data = lineage?.scope === scope ? lineage.value : null
  const selectedVersion = useMemo(() => data?.versions.find(version => version.submissionId === selectedSubmissionId) || null, [data, selectedSubmissionId])

  useEffect(() => {
    const controller = new AbortController()
    setTask(null); setTaskError(''); setAssignee(''); setAssigneeError('')
    if (!data?.taskId) return () => controller.abort()
    fieldTaskReadService.detail(projectId, data.taskId, controller.signal).then(value => { if (!controller.signal.aborted) setTask(value) }).catch(error => { if (!controller.signal.aborted) setTaskError(fieldReadError(error)) })
    taskAssigneeService.list(projectId, [data.taskId], controller.signal).then(rows => {
      if (controller.signal.aborted) return
      const current = rows.find(row => row.taskId === data.taskId && row.current)
      setAssignee(taskAssigneeDisplayName(current?.displayName))
    }).catch(error => { if (!controller.signal.aborted) setAssigneeError(fieldReadError(error)) })
    return () => controller.abort()
  }, [projectId, data?.taskId])

  useEffect(() => {
    const controller = new AbortController()
    setSubmission(null); setSubmissionError('')
    if (!selectedVersion || !data?.taskId) return () => controller.abort()
    fieldTaskReadService.submission(projectId, data.taskId, selectedVersion.submissionId, controller.signal, { packageId, itemId: item.id })
      .then(value => { if (!controller.signal.aborted) setSubmission({ scope: `${scope}:${selectedVersion.submissionId}`, value }) })
      .catch(error => { if (!controller.signal.aborted) setSubmissionError(fieldReadError(error)) })
    return () => controller.abort()
  }, [projectId, packageId, item.id, scope, data?.taskId, selectedVersion?.submissionId])

  const currentSubmission = submission?.scope === `${scope}:${selectedVersion?.submissionId}` ? submission.value : null
  const measurements = selectedVersion ? measurementsOf(currentSubmission, selectedVersion) : []
  if (lineageError) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">Không đọc được hồ sơ kết quả sửa chữa: {lineageError}</div>
  if (!data) return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500" role="status">Đang đọc hồ sơ kết quả sửa chữa…</div>
  if (!data.versions.length) return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">Chưa có bản nộp sửa chữa cho hạng mục này.</div>

  return <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4" data-testid="repair-submission-details">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h5 className="text-sm font-bold text-brand-dark">Hồ sơ kết quả sửa chữa</h5>
        <p className="mt-1 text-[11px] text-slate-600">Mã khiếm khuyết: <strong className="font-mono text-slate-800">{item.defectId || 'Chưa có'}</strong> · Hạng mục: <strong className="font-mono text-slate-800">{shortId(item.id)}</strong></p>
        <p className="text-[11px] text-slate-600">Nhiệm vụ liên kết: <strong className="font-mono text-slate-800">{task?.taskCode || data.taskId || 'Chưa có'}</strong> · Người thực hiện: <strong className="text-slate-800">{assignee || (assigneeError ? 'Không đọc được' : 'Đang đọc…')}</strong></p>
        {assigneeError && <p role="alert" className="text-[11px] text-rose-700">Không đọc được người được giao: {assigneeError}</p>}
        <p className="text-[11px] text-slate-600">Trạng thái hạng mục: <strong className="text-slate-800">{item.state}</strong> · Kết quả: <strong className="text-slate-800">{item.result || 'Chưa có'}</strong></p>
      </div>
      <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700">{data.versions.length} bản nộp</span>
    </div>

    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-3">
        <label className="block text-xs font-semibold text-slate-700">Bản nộp đang xem
          <select value={selectedSubmissionId} onChange={event => setSelectedSubmissionId(event.target.value)} className="rg-field mt-1 w-full text-xs">
            {data.versions.map(version => <option key={version.submissionId} value={version.submissionId}>{versionLabel(version)} · {version.submissionId.slice(0, 8)}</option>)}
          </select>
        </label>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] space-y-1">
          <p>Nhận lúc: <strong>{fieldTime(selectedVersion?.receivedAt)}</strong></p>
          <p>Phiên bản trước: <strong className="font-mono">{shortId(selectedVersion?.parentSubmissionId)}</strong></p>
          {selectedVersion?.contentHash && <p className="break-all">Mã nội dung: <strong className="font-mono">{selectedVersion.contentHash}</strong></p>}
          {selectedVersion?.review ? <div className="border-t border-slate-200 pt-1 mt-1">
            <p className="font-semibold text-slate-800">{decisionLabels[selectedVersion.review.decision] || selectedVersion.review.decision}{selectedVersion.review.current ? ' · hiện hành' : ''}</p>
            {selectedVersion.review.reason && <p className="whitespace-pre-wrap">Lý do: {selectedVersion.review.reason}</p>}
            {selectedVersion.review.at && <p>Thời điểm: {fieldTime(selectedVersion.review.at)}</p>}
            {selectedVersion.review.role && <p>Vai trò: {selectedVersion.review.role}</p>}
            {selectedVersion.review.actorId && <p>Người thực hiện: <span className="font-mono">{selectedVersion.review.actorId}</span></p>}
          </div> : <p className="text-slate-500">Bản nộp này chưa có đánh giá.</p>}
        </div>
        <div className="rounded-lg border border-slate-200 p-3 text-[11px] space-y-1">
          <h6 className="font-semibold text-slate-800">Lượt thi công thực tế</h6>
          {data.attempts.length ? data.attempts.map(attempt => <p key={attempt.id}>Lượt {attempt.number}: bắt đầu {fieldTime(attempt.startedAt)} · kết thúc {fieldTime(attempt.finishedAt)}{attempt.timeProvenance ? ` · ${attempt.timeProvenance}` : ''}</p>) : <p className="text-slate-500">Chưa có thông tin lượt thi công.</p>}
        </div>
        {data.notes.map(note => <p key={note} role="alert" className="text-[11px] text-rose-700">{note}</p>)}
      </div>

      <div className="min-w-0 space-y-3">
        {taskError && <p role="alert" className="text-xs text-rose-700">Không đọc được thông tin nhiệm vụ: {taskError}</p>}
        {submissionError && <p role="alert" className="text-xs text-rose-700">Không đọc được bản nộp đang xem: {submissionError}</p>}
        {!data.taskId && <p className="text-xs text-slate-600">Bản nộp chưa có nhiệm vụ liên kết để đọc ảnh và dữ liệu chi tiết.</p>}
        {data.taskId && !currentSubmission && !submissionError && <p role="status" className="text-xs text-slate-500">Đang đọc ảnh và dữ liệu bản nộp…</p>}
        {currentSubmission && <>
          <div className="rounded-lg border border-slate-200 p-3">
            <h6 className="mb-2 text-xs font-semibold text-slate-800">Ảnh minh chứng</h6>
            <FieldEvidenceList projectId={projectId} taskId={currentSubmission.taskId} submission={currentSubmission} repair={{ packageId, itemId: item.id }} />
          </div>
          <div className="rounded-lg border border-slate-200 p-3 text-[11px] space-y-2">
            <h6 className="text-xs font-semibold text-slate-800">Kết quả và nội dung Crew</h6>
            <FieldRepairProjection submission={currentSubmission} />
            {currentSubmission.unrepairedReason && <p className="whitespace-pre-wrap"><span className="text-slate-500">Lý do chưa sửa: </span>{currentSubmission.unrepairedReason}</p>}
            {!currentSubmission.unrepairedReason && <p className="text-slate-500">Không có lý do chưa sửa trong bản nộp.</p>}
          </div>
        </>}
        <div className="rounded-lg border border-slate-200 p-3 text-[11px]">
          <h6 className="mb-2 text-xs font-semibold text-slate-800">Số đo đã nộp</h6>
          {!measurements.length ? <p className="text-slate-500">Bản nộp không có số đo.</p> : <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="text-slate-500"><th className="pr-2">Loại đo</th><th className="pr-2">Giá trị</th><th className="pr-2">Đơn vị</th><th className="pr-2">Dụng cụ / phương pháp</th><th>GPS / ghi chú</th></tr></thead><tbody>{measurements.map((measurement, index) => <tr key={measurement.sampleId || index} className="border-t border-slate-100 align-top"><td className="py-1 pr-2">{fieldMeasurementName(undefined, measurement.type)}</td><td className="py-1 pr-2">{measurement.value ?? '—'}</td><td className="py-1 pr-2">{measurement.unit || '—'}</td><td className="py-1 pr-2">{[measurement.instrument, measurement.method].filter(Boolean).join(' · ') || '—'}</td><td className="py-1">{gpsText(measurement)}{measurement.notes && <p className="whitespace-pre-wrap text-slate-600">{measurement.notes}</p>}{measurement.locationReason && <p className="text-slate-500">{measurement.locationReason}</p>}</td></tr>)}</tbody></table></div>}
        </div>
      </div>
    </div>
  </section>
}
