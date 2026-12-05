import { surveyScheduleIssue } from '../../../api/services/surveyWarrantySchedule'
import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { canRescheduleSurvey, pendingSurveyOccurrence, surveyActions, SurveyOccurrenceRefreshRequired } from '../../../api/services/surveyActions'
import { useAuthStore } from '../../../store/authStore'
import { surveyPlanningService, surveyStatusLabel, type SurveyRecord, type SurveyScope } from '../../../api/services/surveyPlanningService'
import type { AvailablePilot } from '../create-survey/types'
import { useToastStore } from '../../../store/toastStore'
import { surveyPlanPrimaryClass } from './surveyPlanAppearance'
import { Feedback, Field, PanelButton, PanelShell, SectionTitle } from '../../../components/ui/PanelKit'
import { RgCheckbox, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { canPostpone, taskActions, type TaskAct } from './surveyActionAvailability'

const TASK_LABEL: Record<TaskAct, string> = { reassign: 'Giao lại cho người điều khiển thiết bị bay khác', cancel: 'Hủy nhiệm vụ', supplement: 'Tạo nhiệm vụ bổ sung' }
const BAND_LABEL: Record<string, string> = { SURFACE: 'Mặt đường', LEFT_EDGE: 'Lề trái', RIGHT_EDGE: 'Lề phải' }

/** PM-06: hoãn kế hoạch khảo sát; giao lại, hủy hoặc tạo nhiệm vụ bổ sung cho nhiệm vụ khảo sát. Hiển thị sau khi đã đọc chi tiết từ BE. */
export const SurveyRecordActions: React.FC<{ record: SurveyRecord; onDone: () => void }> = ({ record, onDone }) => {
  const [selectedAct, setAct] = useState<TaskAct>('reassign')
  const reschedule = record.recordKind === 'PLAN' && !!record.warrantyId
  const pending = reschedule ? pendingSurveyOccurrence(record.projectId,record.id,null,'postpone') : null
  const priorSchedule = pending && 'plannedAt' in pending ? pending : null
  const [plannedAt, setPlannedAt] = useState(priorSchedule?.plannedAt ?? '')
  const [reason, setReason] = useState(priorSchedule?.reason ?? '')
  const [operatorId, setOperatorId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [operators, setOperators] = useState<AvailablePilot[]>([])
  const [operatorsLoaded, setOperatorsLoaded] = useState(false)
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  // Kết quả thao tác giữ trong sessionStorage vì chi tiết bản ghi được nạp lại (gỡ khung) ngay sau khi BE đổi trạng thái.
  const memo = `rg_survey_action_${record.id}`
  const saved = (() => { try { return JSON.parse(sessionStorage.getItem(memo) || '{}') as { message?: string; childId?: string } } catch { return {} } })()
  const [childId, setChildId] = useState(saved.childId || '')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const showToast = useToastStore(state => state.show)
  const [error, setError] = useState('')
  const [errorField, setErrorField] = useState('')
  const fieldFeedback = (field: string) => errorField === field && error
    ? <small id={'survey-action-error-' + field} role="alert" className="block text-rose-700">{error}</small> : null
  const fieldAttributes = (field: string) => ({
    'aria-invalid': errorField === field,
    'aria-describedby': errorField === field ? 'survey-action-error-' + field : undefined,
  })
  const [message, setMessage] = useState(saved.message || '')
  const [params, setParams] = useSearchParams()
  const isTask = record.recordKind === 'TASK'
  const allowed = isTask ? taskActions(record.status, record.supplementTaskId) : []
  const act = allowed.includes(selectedAct) ? selectedAct : allowed[0]
  const closed = isTask ? !act : reschedule ? !priorSchedule && !canRescheduleSurvey(record.status) : !canPostpone(record.status)
  const operatorNeeded = allowed.some(action => action !== 'cancel')

  useEffect(() => {
    if (!operatorNeeded) return
    let alive = true
    surveyPlanningService.operators(record.projectId).then((rows) => { if (alive) { setOperators(rows); setOperatorsLoaded(true) } }).catch((e) => { if (alive) setError('Không đọc được danh sách người điều khiển thiết bị bay.') })
    return () => { alive = false }
  }, [operatorNeeded, record.projectId])

  if (closed && message) return <div className="rg-alert rg-alert-ok mt-4"><Icon name="check_circle" size={16} className="mt-px" /><p role="status" className="min-w-0">{message}</p></div>
  if (closed) return <div className="rg-empty mt-4 text-xs"><Icon name="lock" size={18} className="text-slate-400" /><p>Bản ghi ở trạng thái {surveyStatusLabel(record.status)}: không còn thao tác.</p></div>

  const supplementScope = (): SurveyScope[] => (record.scope || [])
    .map((s, i) => ({ routeVersionId: s.routeVersionId, segmentSetId: s.segmentSetId, targetBand: s.targetBand, segmentIds: s.segmentIds.filter((id) => picked[`${i}:${id}`]) }))
    .filter((s) => s.segmentIds.length > 0)
  const hasSupplementScope = supplementScope().length > 0

  const submit = async () => {
    if (closed || !guard.acquire()) return
    const epoch = useAuthStore.getState().authEpoch
    setBusy(true); setError(''); setErrorField(''); setMessage(''); setChildId('')
    try { sessionStorage.removeItem(memo) } catch { /* không bắt buộc */ }
    let createdChild = ''
    try {
      if (reschedule) await surveyActions.scheduleOccurrence(record.projectId, record.id, null, {plannedAt,reason})
      else if (!isTask) await surveyActions.postponePlan(record.projectId, record.id, reason)
      else if (act === 'cancel') await surveyActions.cancelTask(record.projectId, record.id, reason)
      else if (act === 'supplement') {
        const r = await surveyActions.supplementTask(record.projectId, record.id, { operatorId, reason, scope: supplementScope() })
        setChildId(r.supplementTaskId); createdChild = r.supplementTaskId
      } else await surveyActions.reassignTask(record.projectId, record.id, { operatorId, reason, dueAt: dueAt || undefined })
      if (useAuthStore.getState().authEpoch !== epoch) return
      const done = reschedule ? 'Đã dời lượt khảo sát.' : !isTask ? 'Đã hoãn kế hoạch khảo sát.' : act === 'cancel' ? 'Đã hủy nhiệm vụ khảo sát.' : act === 'supplement' ? 'Đã tạo nhiệm vụ bổ sung; nhiệm vụ gốc chuyển sang chờ bổ sung.' : 'Đã giao lại nhiệm vụ khảo sát.'
      setMessage(done)
      showToast('success', done, 'amber')
      try { sessionStorage.setItem(memo, JSON.stringify({ message: done, childId: act === 'supplement' && isTask ? createdChild : '' })) } catch { /* không bắt buộc */ }
      setReason('')
      onDone()
    } catch (e) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      const issue = surveyScheduleIssue(e)
      const fields = reschedule ? ['plannedAt', 'reason', 'warrantyId'] : act === 'reassign' ? ['dueAt', 'operatorId', 'reason'] : []
      setErrorField(issue?.field && fields.includes(issue.field) ? issue.field : '')
      const notice = e instanceof SurveyOccurrenceRefreshRequired && !e.refreshed
        ? `${issue?.hint || 'Lệnh đã bị từ chối.'} Chưa đọc lại được lịch. Hãy thử đối chiếu lại.`
        : issue?.hint || (isTask ? 'Chưa xác nhận được kết quả cập nhật nhiệm vụ.' : 'Chưa xác nhận được kết quả cập nhật kế hoạch.')
      setError(notice)
      showToast('error', notice, 'amber')
      if (e instanceof SurveyOccurrenceRefreshRequired && e.refreshed) onDone()
    } finally {
      setBusy(false); guard.release()
    }
  }
  const openChild = () => { const next = new URLSearchParams(params); next.set('surveyRecordId', childId); next.set('surveyRecordKind', 'TASK'); setParams(next) }
  const needOperator = isTask && (act === 'reassign' || act === 'supplement')
  // Giao lại: không cho chọn lại Operator đang giữ nhiệm vụ (lịch sử Operator cũ vẫn do BE giữ).
  const candidates = operators.filter((o) => !(isTask && act === 'reassign' && o.id === record.operatorId))
  const noOtherOperator = isTask && act === 'reassign' && operatorsLoaded && candidates.length === 0
  const cls = 'rg-field w-full'

  return (
    <PanelShell icon={isTask ? 'edit_note' : 'event_busy'} title={isTask ? 'PM giao lại, hủy hoặc bổ sung nhiệm vụ khảo sát' : reschedule ? 'PM dời lượt khảo sát' : 'PM hoãn kế hoạch khảo sát'} className="mt-4" data-testid="survey-record-actions">
      <div className="rg-grid">
        {isTask && (
          <Field label="Thao tác nhiệm vụ khảo sát" span="col-span-12 md:col-span-6">
            <RgSelect
              hideLabel
              aria-label="Thao tác nhiệm vụ khảo sát"
              disabled={busy}
              value={act}
              onValueChange={(v) => setAct(v as TaskAct)}
              options={allowed.map(action => ({ value: action, label: TASK_LABEL[action] }))}
            />
          </Field>
        )}
        {needOperator && (
          <Field label="Người điều khiển thiết bị bay nhận nhiệm vụ" span="col-span-12 md:col-span-6">
            <RgSelect
              hideLabel
              aria-label="Người điều khiển thiết bị bay nhận nhiệm vụ"
              disabled={busy}
              {...fieldAttributes('operatorId')}
              placeholder="Chọn người điều khiển thiết bị bay"
              value={operatorId}
              onValueChange={setOperatorId}
              options={candidates.map((o) => ({ value: o.id, label: o.name }))}
            />
            {fieldFeedback('operatorId')}
          </Field>
        )}
        {reschedule && <Field label="Lịch mới (UTC+07:00)" span="col-span-12 md:col-span-6">
          <input aria-label="Lịch mới" type="datetime-local" disabled={busy || !!priorSchedule} {...fieldAttributes('plannedAt')} value={plannedAt} onChange={e => setPlannedAt(e.target.value)} className={cls} />{fieldFeedback('plannedAt')}
        </Field>}
        {reschedule && errorField === 'warrantyId' && <Field label="Hồ sơ bảo hành gắn với kế hoạch">{fieldFeedback('warrantyId')}</Field>}
        {isTask && act === 'reassign' && (
          <Field label="Hạn hoàn thành mới" span="col-span-12 md:col-span-6">
            <input aria-label="Hạn hoàn thành mới" type="datetime-local" disabled={busy} {...fieldAttributes('dueAt')} value={dueAt} onChange={(e) => setDueAt(e.target.value)} className={cls} />{fieldFeedback('dueAt')}
          </Field>
        )}
      </div>
      {isTask && act === 'supplement' && (
        <div className="rg-subcard" data-testid="supplement-scope">
          <SectionTitle icon="route">Phạm vi cần bổ sung (chọn phân đoạn của nhiệm vụ gốc)</SectionTitle>
          {(record.scope || []).map((s, i) => (
            <div key={i} className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2">
              <p className="text-[var(--foreground)]">Dải khảo sát: <b>{BAND_LABEL[s.targetBand] || s.targetBand}</b></p>
              <div className="flex flex-wrap gap-2">
                {s.segmentIds.map((id) => (
                  <div
                    key={id}
                    className={`rounded-full border px-2.5 py-1 transition-colors ${
                      picked[`${i}:${id}`]
                        ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                        : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <RgCheckbox
                      disabled={busy}
                      checked={!!picked[`${i}:${id}`]}
                      onCheckedChange={() => setPicked((p) => ({ ...p, [`${i}:${id}`]: !p[`${i}:${id}`] }))}
                      label="Chưa có thông tin tên"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <RgTextarea
        aria-label="Lý do thao tác khảo sát"
        label="Lý do thao tác khảo sát"
        rows={2}
        maxLength={2000}
        disabled={busy || !!priorSchedule}
        {...fieldAttributes('reason')}
        value={reason}
        onValueChange={setReason}
        placeholder="Lý do"
      />
      {fieldFeedback('reason')}
      {noOtherOperator && <p role="alert" className="rg-alert rg-alert-warn text-xs">Không có người điều khiển thiết bị bay nào khác trong dự án để giao lại. Nhiệm vụ vẫn giữ người điều khiển hiện tại; không thể xác nhận giao lại.</p>}
      <Feedback error={errorField ? undefined : error} message={message} />
      <div className="rg-footer">
        {childId && <PanelButton onClick={openChild}>Mở nhiệm vụ bổ sung #{childId.slice(0, 8)}</PanelButton>}
        <PanelButton variant={!isTask ? 'secondary' : act === 'cancel' ? 'danger' : 'primary'} className={isTask ? undefined : surveyPlanPrimaryClass} loading={busy} disabled={busy || !priorSchedule && (!reason.trim() || (reschedule && !plannedAt) || (needOperator && !operatorId) || noOtherOperator || (isTask && act === 'supplement' && !hasSupplementScope))} onClick={() => { void submit() }}>
          {busy ? 'Đang xử lý…' : priorSchedule ? 'Đối chiếu lệnh đã gửi' : reschedule ? 'Xác nhận dời lượt' : !isTask ? 'Xác nhận hoãn kế hoạch' : act === 'cancel' ? 'Xác nhận hủy nhiệm vụ' : act === 'supplement' ? 'Xác nhận tạo nhiệm vụ bổ sung' : 'Xác nhận giao lại'}
        </PanelButton>
      </div>
    </PanelShell>
  )
}
