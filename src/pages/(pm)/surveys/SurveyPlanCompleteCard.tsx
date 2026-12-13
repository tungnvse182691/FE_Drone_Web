import React, { useEffect, useState } from 'react'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { surveyActions } from '../../../api/services/surveyActions'
import { surveyDatasetService, type DatasetListItem } from '../../../api/services/surveyDatasetService'
import { surveyPlanningService, surveyStatusLabel, type SurveyRecord } from '../../../api/services/surveyPlanningService'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { Feedback, Field, KV, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useToastStore } from '../../../store/toastStore'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'
import { surveyPlanPrimaryClass } from './surveyPlanAppearance'

const cls = 'rg-field w-full'
const METHOD = 'pm-evidence-review.v1'
const shortOf = (id: string) => `NV-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`
// Mã lý do BE trả khi 409 survey_plan_completion_blocked (SURVEY-TYPE-CONFLICT-AND-PLAN-COMPLETION.md).
const BLOCK_REASONS: Record<string, string> = {
  plan_not_in_progress: 'Kế hoạch không ở trạng thái đang thực hiện.',
  plan_lineage_unavailable: 'Không xác định được quan hệ kế hoạch → nhiệm vụ gốc → nhiệm vụ bổ sung (dữ liệu cũ thiếu liên kết).',
  plan_scope_unavailable: 'Phạm vi đã ghim của kế hoạch không còn xác định được.',
  plan_source_task_invalid: 'Có nhiệm vụ được chọn không thuộc kế hoạch hoặc không hợp lệ làm nguồn.',
  plan_dataset_lineage_invalid: 'Có bản nộp được chọn không thuộc đúng nhiệm vụ đã chọn.',
  plan_assessment_not_current: 'Có đánh giá không còn là đánh giá hiện hành của bản nộp; hãy tải lại.',
  plan_source_scope_mismatch: 'Phạm vi của nguồn được chọn không khớp phạm vi đã ghim của kế hoạch.',
  plan_scope_not_satisfied: 'Các nguồn đã chọn chưa đạt độ phủ cho toàn bộ phạm vi của kế hoạch (vị trí, chất lượng, độ phủ).',
  plan_unhandled_task_branch: 'Còn nhánh nhiệm vụ chưa giải quyết (ví dụ người điều khiển đã từ chối bổ sung): PM phải xử lý, giao lại hoặc hủy nhánh đó trước.',
}
const explain = (e: any, fallback: string) => {
  const data = e?.response?.data
  if (e?.response?.status === 409 && data?.code === 'survey_plan_completion_blocked') {
    const hint = Object.prototype.hasOwnProperty.call(BLOCK_REASONS, data.reasonCode)
      ? BLOCK_REASONS[data.reasonCode] : 'Kế hoạch chưa đủ điều kiện hoàn tất.'
    return aiApiErrorText(e, hint)
  }
  return fallback
}

type Pick = { datasetId: string; assessmentId: string; note: string }

/**
 * PM đóng kế hoạch khảo sát: POST /survey-plans/{planId}/complete {sources[], reason}. Chỉ khi kế hoạch IN_PROGRESS.
 * Với từng nhiệm vụ của kế hoạch (gốc và bổ sung) PM chọn rõ bản nộp; assessmentId đọc từ GET /datasets/{id}/coverage (không tự lấy bản "mới nhất").
 * Khi COMPLETED, hiển thị `completion` do BE lưu (audit bất biến).
 */
export const SurveyPlanCompleteCard: React.FC<{ record: SurveyRecord; planTasks: { id: string; status: string }[]; onDone?: () => void }> = ({ record, planTasks, onDone }) => {
  const [expanded, setExpanded] = useState(false)
  const [datasets, setDatasets] = useState<Record<string, DatasetListItem[]>>({})
  const [picks, setPicks] = useState<Record<string, Pick>>({})
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'reason'>>({})
  const [reasonTouched, setReasonTouched] = useState(false)
  const guard = useSubmitGuard()
  const showToast = useToastStore(s => s.show)
  const open = record.status === 'IN_PROGRESS'
  useCaseNavigationState(open && (Object.keys(picks).length > 0 || !!reason.trim()), busy)

  useEffect(() => {
    if (!open || !expanded) return
    let alive = true
    Promise.all(planTasks.map(async (t) => [t.id, (await surveyDatasetService.listDatasets(t.id)).items] as const))
      .then((rows) => { if (alive) setDatasets(Object.fromEntries(rows)) })
      .catch((e) => { if (alive) setError(explain(e, 'Không đọc được bản nộp của các nhiệm vụ.')) })
    return () => { alive = false }
  }, [open, expanded, record.id, planTasks.map((t) => t.id).join(',')])

  async function choose(taskId: string, datasetId: string) {
    if (!datasetId) { setPicks((p) => { const n = { ...p }; delete n[taskId]; return n }); return }
    setPicks((p) => ({ ...p, [taskId]: { datasetId, assessmentId: '', note: 'Đang đọc đánh giá…' } }))
    try {
      const c = await surveyDatasetService.coverage(datasetId)
      const ok = !!c.assessmentId && c.methodVersion === METHOD
      setPicks((p) => ({ ...p, [taskId]: { datasetId, assessmentId: ok ? c.assessmentId! : '', note: ok ? 'Có đánh giá hiện hành.' : 'Bản nộp chưa có đánh giá hiện hành.' } }))
    } catch (e) { setPicks((p) => ({ ...p, [taskId]: { datasetId, assessmentId: '', note: explain(e, 'Không đọc được đánh giá.') } })) }
  }

  const chosen = Object.entries(picks)
  const reasonError = fieldErrors.reason || (reasonTouched ? (!reason.trim() ? 'Vui lòng nhập lý do xác nhận hoàn tất kế hoạch.' : reason.length > 1000 ? 'Lý do xác nhận tối đa 1.000 ký tự.' : undefined) : undefined)
  const ready = chosen.length > 0 && chosen.every(([, p]) => p.assessmentId) && !!reason.trim() && reason.length <= 1000

  async function submit() {
    setReasonTouched(true)
    if (!ready || !guard.acquire()) return
    setBusy(true); setError(''); setMessage(''); setFieldErrors({})
    try {
      await surveyActions.completePlan(record.projectId, record.id, { sources: chosen.map(([taskId, p]) => ({ taskId, datasetId: p.datasetId, assessmentId: p.assessmentId })), reason })
      const now = await surveyPlanningService.detail(record.projectId, record.id, 'PLAN')
      const confirmation = `Trạng thái kế hoạch: ${surveyStatusLabel(now.status)}.`
      setMessage(confirmation)
      showToast('success', confirmation, 'amber')
      setReasonTouched(false)
      setExpanded(false)
      onDone?.()
    } catch (e) {
      setFieldErrors(extractServerFieldErrors(e, { reason: ['reason'] }))
      const notice = explain(e, 'Không xác nhận được kết quả đóng kế hoạch.')
      setError(notice)
      showToast('error', notice, 'amber')
    } finally { setBusy(false); guard.release() }
  }

  if (record.status === 'COMPLETED' && record.completion) {
    const c = record.completion
    return (
      <PanelShell icon="task_alt" title="Kết quả hoàn tất kế hoạch">
        <div data-testid="plan-completion"><KV items={[
          { k: 'Thời điểm', v: new Date(c.at).toLocaleString('vi-VN') },
          { k: 'Lý do', v: c.reason },
          { k: 'Số nguồn', v: String(c.sources.length) },
        ]} /></div>
        {c.sources.map((s) => <p key={s.datasetId} className="text-xs text-[var(--text-secondary)]">{shortOf(s.taskId)} · bản nộp <span className="font-mono">{s.datasetId.slice(0, 8)}</span> · đánh giá <span className="font-mono">{s.assessmentId.slice(0, 8)}</span></p>)}
      </PanelShell>
    )
  }
  if (!open) return null

  return (
    <>
      <PanelButton onClick={() => setExpanded(true)}>Hoàn tất kế hoạch</PanelButton>
      <AppDialog open={expanded} onOpenChange={setExpanded} preventClose={busy} size="sm"
        title="Xác nhận hoàn tất kế hoạch khảo sát"
        footer={<>
          <PanelButton disabled={busy} onClick={() => setExpanded(false)}>Hủy</PanelButton>
          <PanelButton className={surveyPlanPrimaryClass} loading={busy} disabled={busy || !ready} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận hoàn tất kế hoạch'}</PanelButton>
        </>}>
        <div className="space-y-4">
      {planTasks.length === 0 && <p className="text-xs text-[var(--warning)]">Kế hoạch chưa có nhiệm vụ nào.</p>}
      <div className="space-y-3">
        {planTasks.map((t) => (
          <div key={t.id} className="rg-subcard text-xs space-y-1">
            <p><b>{shortOf(t.id)}</b> · {surveyStatusLabel(t.status)}</p>
            <select aria-label={`Bản nộp của ${shortOf(t.id)}`} className={cls} disabled={busy} value={picks[t.id]?.datasetId || ''} onChange={(e) => { if (error) setError(''); void choose(t.id, e.target.value) }}>
              <option value="">{(datasets[t.id] || []).length ? 'Không dùng nhiệm vụ này làm nguồn' : 'Chưa có bản nộp'}</option>
              {(datasets[t.id] || []).map((d) => <option key={d.id} value={d.id}>{`Bản ${d.versionNo} · ${d.submittedAt ? new Date(d.submittedAt).toLocaleString('vi-VN') : 'chưa rõ giờ nộp'}`}</option>)}
            </select>
            {picks[t.id] && <p className={picks[t.id].assessmentId ? 'text-[var(--text-secondary)]' : 'text-[var(--warning)]'}>{picks[t.id].note}</p>}
          </div>
        ))}
      </div>
      <Field label="Lý do xác nhận" required hint="Tối đa 1.000 ký tự." error={reasonError}>
        <textarea aria-label="Lý do đóng kế hoạch" aria-invalid={Boolean(reasonError) || undefined} rows={2} maxLength={1000} className={cls} disabled={busy} value={reason} onBlur={() => setReasonTouched(true)} onChange={(e) => { setReason(e.target.value); if (error) setError(''); if (fieldErrors.reason) setFieldErrors({}) }} placeholder="Ví dụ: PM xác nhận đủ phạm vi kế hoạch qua hồ sơ đã đánh giá" />
      </Field>
      <Feedback error={error} message={message} />
        </div>
      </AppDialog>
    </>
  )
}
