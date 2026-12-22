import { useState } from 'react'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgTextarea } from '@/components/ui/FormControls'
import { formatDefectTypeLabel } from '@/api/services/surveyService'
import { fieldMeasurementName } from './FieldSubmissionBlock'
import { repairWorkflowService } from '@/api/services/repairWorkflowService'
import { pointPath, unifiedError, unifiedField, type Point } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

export const referralLabels: Record<string,string> = {
  PENDING_REVIEW: 'Chờ xét số đo', ACCEPTED: 'Đã nhận số đo', SUPPLEMENT_REQUIRED: 'Cần bổ sung', REJECTED: 'Đã từ chối',
}
export function acceptedSource(p: Point) {
  return p.flowVersion === 3 && p.subjectKind === 'ASSIGNED_DEFECT' ? !!p.defectId && p.subjectVersion?.id === p.defectId
    : ['KEEP_NEW','LINK_EXISTING'].includes(p.sourceState)
}
export function MeasurementReview({ project, point: p, etag, refresh }: {
  project: string; point: Point; etag?: string; refresh: () => void
}) {
  const pm = useFieldScope()[2] === 'PROJECT_MANAGER'
  const [decision, choose] = useState('')
  const [editing, edit] = useState(false)
  const [reason, note] = useState('')
  const [plan, change] = useState('')
  const [checklist, setChecklist] = useState(p.measurement?.facts.checklistVersion ?? '')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [created, done] = useState('')
  const facts = p.measurement?.facts
  const scope = facts?.scope
  const result = p.evaluation
  const ref = p.normalReferral
  const current = pm && p.state === 'NORMAL_REFERRED' && !p.startOriginId && ref?.assessmentId && ref.assessmentId === p.latestAssessmentId &&
    ref.assessmentId === p.measurement?.assessmentId && p.subjectVersion?.id && p.subjectVersion.version && p.subjectVersion.kind === p.subjectKind
  const eligible = current && ref?.state === 'ACCEPTED' && ref.measurementAccepted && ref.id && ref.version && ref.contentHash &&
    p.defectId && acceptedSource(p) && scope?.physicalRoadId && scope.routeVersionId
  async function create() {
    if (!eligible || !ref || !scope || !p.defectId || busy) return
    wait(true); fail('')
    try {
      const latest = (await unifiedField.point(project,p.id)).data
      if (latest.version !== p.version || latest.defectId !== p.defectId || !acceptedSource(latest) ||
        latest.normalReferral?.id !== ref.id || latest.normalReferral.version !== ref.version ||
        latest.normalReferral.contentHash !== ref.contentHash || !latest.normalReferral.measurementAccepted ||
        latest.latestAssessmentId !== ref.assessmentId || latest.subjectVersion?.version !== p.subjectVersion?.version)
        throw new Error('Hồ sơ đo đã thay đổi. Tải lại điểm để kiểm tra nguồn.')
      const input = { ...scope, defectId: p.defectId, repairPlan: plan.trim(), reason: reason.trim(), checklistVersion: checklist.trim(),
        measuredSource: { kind: 'POINT_MEASUREMENT' as const, id: ref.id, version: ref.version, contentHash: ref.contentHash } }
      const held = repairWorkflowService.pendingCreation(project)
      if (held && (held.input.measuredSource?.id !== ref.id || held.input.measuredSource.version !== ref.version || held.input.measuredSource.contentHash !== ref.contentHash)) throw new Error('Còn gói khác cần đối soát trong dự án.')
      done(await repairWorkflowService.createAndPropose(project, held?.input ?? input))
      edit(false); refresh()
    } catch (e) { fail(unifiedError(e)) } finally { wait(false) }
  }
  const decisions = { CONFIRM: 'Nhận số đo', REQUEST_SUPPLEMENT: 'Yêu cầu bổ sung số đo', REJECT: 'Từ chối số đo' }
  return <section className={fieldPanel}>
    <h3 className="font-semibold">{p.subjectKind === 'ASSIGNED_DEFECT' ? 'Lỗi đã giao' : 'Lỗi Crew phát hiện'} · {p.assignmentMode === 'MEASURE_ONLY' ? 'Chỉ đo' : 'Đo và sửa nếu đủ điều kiện'}</h3>
    {facts && <p>{formatDefectTypeLabel(facts.defectTypeCode)} · {fieldDate(facts.observedAt)} {facts.locationProof?.observedChainageMeters != null && ' · Lý trình ' + facts.locationProof.observedChainageMeters + ' m'}</p>}
    {scope && <p className={fieldText}>Phạm vi {scope.fromMeters} – {scope.toMeters} m · Ngang {scope.offsetFromMeters} – {scope.offsetToMeters} m</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      {facts?.measurements.map((m,i) => {
        const rule = result?.rules?.find(r => r.code === m.type && r.unit === m.unit && r.observed === m.value)
        return <div className="rounded-lg border border-[var(--border)] p-3" key={m.sampleId || i}>
          <p>{fieldMeasurementName(undefined,m.type)} · <strong>{m.value ?? 'Chưa đo'} {m.unit}</strong></p>
          {rule && <p className="mt-1 text-sm">Ngưỡng sửa nhanh {rule.minimum} – {rule.maximum} {rule.unit} · {' '}
            {rule.result === 'PASS' ? 'Đạt' : rule.result === 'OUTSIDE_THRESHOLD'
              ? <strong className="text-[var(--danger)]">{rule.observed != null && rule.observed > rule.maximum ? 'Vượt ngưỡng' : 'Ngoài ngưỡng'}</strong> : 'Cần kiểm tra'}</p>}
        </div>
      })}
    </div>
    {result && !ref && <div className="space-y-1 text-sm">
      {result.measurementReadiness !== 'READY' && <p>Số đo chưa sẵn sàng.</p>}
      {result.reasonCodes?.includes('FIELD_SCOPE_CONFLICT') && <p>Phạm vi đo trùng với phạm vi xử lý khác.</p>}
      {result.reasonCodes?.includes('FIELD_COVERAGE_UNVERIFIED') && <p>Phạm vi bảo hành chưa được xác minh.</p>}
      <p>{result.fastTrackDisposition === 'ELIGIBLE' ? 'Đạt điều kiện chính sách' : 'Chưa xác nhận đủ điều kiện sửa nhanh'} · {p.state === 'IN_PROGRESS' || p.startedAt ? 'Đã bắt đầu sửa' : 'Chưa ghi nhận bắt đầu sửa'}</p>
      <details className={fieldText}>
        <summary className="cursor-pointer">Chi tiết kỹ thuật</summary>
        <p className="break-words">{result.fastTrackDisposition} · {result.executionAdmission} · {result.reasonCodes?.join(' · ')}</p>
        {result.rules?.map((rule,i) => <p key={i}>{rule.code} · {rule.observed ?? '—'} {rule.unit} · Ngưỡng {rule.minimum} – {rule.maximum} {rule.unit} · {rule.result}</p>)}
      </details>
    </div>}
    {ref && <strong>{referralLabels[ref.state] ?? ref.state}</strong>}
    {ref && pm && !current && <p role="alert">Chưa đối chiếu được bản đo với lần đánh giá hiện hành.</p>}
    {current && !acceptedSource(p) && <p role="status">Xác minh nguồn trước khi nhận số đo.</p>}
    {current && ref?.state === 'PENDING_REVIEW' && <div className="flex flex-wrap gap-2">
      {Object.entries(decisions).map(([key,label]) => <Button key={key} variant={key === 'CONFIRM' ? 'primary' : 'secondary'}
        disabled={key === 'CONFIRM' && (!acceptedSource(p) || result?.measurementReadiness !== 'READY')} onClick={() => choose(key)}>{label}</Button>)}
    </div>}
    {current && ref && decision && <FieldCommandDialog title={decisions[decision as keyof typeof decisions]}
      path={pointPath(project,p.id) + '/measurement-reviews'} etag={etag ?? null} close={() => choose('')} refresh={refresh}
      payload={reason => ({ originId: crypto.randomUUID(), measuredSubmissionId: ref.id, decision, subjectVersion: p.subjectVersion, reason })}
      completed={() => { choose(''); refresh() }} />}
    {eligible && !created && <Button variant="secondary" onClick={() => edit(!editing)}>{editing ? 'Đóng biểu mẫu' : 'Dùng số đo lập gói NORMAL'}</Button>}
    {editing && eligible && <>
      <RgTextarea label="Phương án sửa chữa" value={plan} onValueChange={change} maxLength={2000} />
      <RgInput label="Phiên bản checklist" value={checklist} onValueChange={setChecklist} maxLength={200} />
      <RgTextarea label="Lý do" value={reason} onValueChange={note} maxLength={1000} />
      <Button variant="primary" loading={busy} disabled={busy} onClick={() => void create()}>Tạo gói và trình SUP</Button>
    </>}
    {created && <p role="status">Đã trình gói NORMAL {created.slice(0,8)} cho SUP.</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
