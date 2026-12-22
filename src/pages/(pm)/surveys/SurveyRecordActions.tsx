import { AppDialog } from '../../../components/ui/OverlayKit'
import { surveyScopeProblem, type SurveyScopeIssue } from '../../../utils/surveyScope'
import { SurveyScopeLinks } from './SurveyScopeLinks'
import { surveyScheduleIssue } from '../../../api/services/surveyWarrantySchedule'
import React, { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { canRescheduleSurvey, pendingSurveyOccurrence, pendingSurveySupplement, surveyActions, surveySupplementScope, SurveyOccurrenceRefreshRequired } from '../../../api/services/surveyActions'
import { useAuthStore } from '../../../store/authStore'
import { surveyPlanningService, surveyStatusLabel, type SurveyPresentation, type SurveyRecord, type SurveyScope } from '../../../api/services/surveyPlanningService'
import { surveySegmentLabel } from './surveySegmentLabel'
import { useToastStore } from '../../../store/toastStore'
import { surveyPlanPrimaryClass } from './surveyPlanAppearance'
import { Feedback, Field, PanelButton, SectionTitle } from '../../../components/ui/PanelKit'
import { RgCheckbox, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import type { DatasetDetail } from '../../../api/services/surveyDatasetService'
import { normalizeAppError } from '../../../utils/errorNormalizer'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { validateSurveyDueAt, validateSurveyPlannedAt, validateSurveyReason } from '../../../utils/surveyDateTimeValidation'
import { canPostpone, taskActions, type TaskAct } from './surveyActionAvailability'

const TASK_LABEL: Record<TaskAct, string> = { reassign: 'Giao lại cho người điều khiển thiết bị bay khác', cancel: 'Hủy nhiệm vụ', supplement: 'Tạo nhiệm vụ bổ sung' }
const BAND_LABEL: Record<string, string> = { SURFACE: 'Mặt đường', LEFT_EDGE: 'Lề trái', RIGHT_EDGE: 'Lề phải' }

/** PM-06: hoãn kế hoạch khảo sát; giao lại, hủy hoặc tạo nhiệm vụ bổ sung cho nhiệm vụ khảo sát. Hiển thị sau khi đã đọc chi tiết từ BE. */
export const SurveyRecordActions: React.FC<{ record: SurveyRecord; description: SurveyPresentation | null; selectedDataset: DatasetDetail | null; supplementRequest: number; onDone: () => void; onOpenRelated?: (id: string) => void }> = ({ record, description, selectedDataset, supplementRequest, onDone, onOpenRelated }) => {
  const [selectedAct, setAct] = useState<TaskAct>('reassign')
  const [open, setOpen] = useState(false)
  const actionPanel = useRef<HTMLDivElement>(null)
  const lastRequest = useRef(supplementRequest)
  const priorSupplement = record.recordKind === 'TASK' ? pendingSurveySupplement(record.projectId, record.id) : null
  useEffect(() => {
    if (supplementRequest === lastRequest.current) return
    lastRequest.current = supplementRequest
    setAct('supplement')
    setOpen(true)
  }, [supplementRequest])
  useEffect(() => {
    if (open && supplementRequest) actionPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [open, supplementRequest])
  const reschedule = record.recordKind === 'PLAN' && !!record.warrantyId
  const pending = reschedule ? pendingSurveyOccurrence(record.projectId,record.id,null,'postpone') : null
  const priorSchedule = pending && 'plannedAt' in pending ? pending : null
  const [plannedAt, setPlannedAt] = useState(priorSchedule?.plannedAt ?? '')
  const [reason, setReason] = useState(priorSchedule?.reason ?? '')
  const [operatorId, setOperatorId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  // Giữ kết quả thao tác khi người dùng quay lại hồ sơ.
  const actorId = useAuthStore(state => state.user?.id)
  const memo = `rg_survey_action:${actorId}:${record.projectId}:${record.id}`
  const saved = (() => { try { return JSON.parse(sessionStorage.getItem(memo) || '{}') as { message?: string; childId?: string } } catch { return {} } })()
  const [childId, setChildId] = useState(saved.childId || '')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const showToast = useToastStore(state => state.show)
  const [error, setError] = useState('')
  const [scopeIssue, setScopeIssue] = useState<SurveyScopeIssue | null>(null)
  const [errorField, setErrorField] = useState('')
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const clearFieldError = (field: string) => {
    if (errorField === field) { setError(''); setErrorField('') }
  }
  const [message, setMessage] = useState(saved.message || '')
  const isTask = record.recordKind === 'TASK'
  const allowed = isTask ? taskActions(record.status, record.supplementTaskId) : []
  const act = priorSupplement ? 'supplement' : allowed.includes(selectedAct) ? selectedAct : allowed[0]
  const closed = isTask ? !act : reschedule ? !priorSchedule && !canRescheduleSurvey(record.status) : !canPostpone(record.status)
  const epoch = useAuthStore(state => state.authEpoch)
  const needOperator = isTask && (act === 'reassign' || act === 'supplement')
  const isReplay = Boolean(priorSchedule || priorSupplement)
  const plannedCheck = reschedule
    ? validateSurveyPlannedAt(plannedAt, { required: true, isReplay, label: 'Lịch mới' })
    : { error: '', warning: '' }
  const dueCheck = isTask && (act === 'reassign' || act === 'supplement')
    ? validateSurveyDueAt(dueAt, {
        required: false,
        plannedAt: record.plannedAt ?? undefined,
        isReplay,
        label: 'Hạn hoàn thành mới',
      })
    : { error: '' }
  const reasonCheck = validateSurveyReason(reason, { required: true, maxLength: 2000, label: 'Lý do thao tác khảo sát' })
  const clientFieldErrors: Record<string, string> = isReplay ? {} : {
    operatorId: needOperator && (submitAttempted || touched.operatorId) && !operatorId ? 'Vui lòng chọn người điều khiển thiết bị bay.' : '',
    plannedAt: reschedule && (submitAttempted || touched.plannedAt || !!plannedAt) ? plannedCheck.error : '',
    dueAt: isTask && (act === 'reassign' || act === 'supplement') && (submitAttempted || touched.dueAt || !!dueAt) ? dueCheck.error : '',
    reason: (submitAttempted || touched.reason) ? reasonCheck : '',
  }
  const resolvedInlineError = (field: string) => (errorField === field && error) || clientFieldErrors[field] || ''
  const fieldFeedback = (field: string) => {
    const msg = resolvedInlineError(field)
    return msg ? <small id={'survey-action-error-' + field} role="alert" className="block text-[var(--danger)]">{msg}</small> : null
  }
  const fieldAttributes = (field: string) => {
    const hasErr = Boolean(resolvedInlineError(field))
    return {
      'aria-invalid': hasErr,
      'aria-describedby': hasErr ? 'survey-action-error-' + field : undefined,
    }
  }
  const operators = useQuery({
    queryKey: ['survey-occurrence-operators', epoch, record.projectId],
    queryFn: ({ signal }) => surveyPlanningService.operators(record.projectId, signal),
    enabled: open && !closed && needOperator && !priorSupplement,
    retry: false,
  })
  useCaseNavigationState(!closed && !priorSchedule && !!(reason.trim() || operatorId || dueAt || plannedAt || Object.values(picked).some(Boolean)), busy)

  const openChild = childId && onOpenRelated &&
    <PanelButton onClick={() => onOpenRelated(childId)}>Mở nhiệm vụ bổ sung #{childId.slice(0, 8)}</PanelButton>
  if (closed && message) return <div className="rg-alert rg-alert-ok flex-wrap">
    <Icon name="check_circle" size={16} className="mt-px" /><p role="status" className="min-w-0">{message}</p>{openChild}
  </div>
  if (closed) return null

  const actionTitle = isTask ? 'Thao tác nhiệm vụ' : reschedule ? 'Dời lượt khảo sát' : 'Hoãn kế hoạch'

  const availableScope = surveySupplementScope(record.scope ?? [], selectedDataset?.scope ?? [])
  const scopeKey = (scope: SurveyScope, segmentId: string) => JSON.stringify([selectedDataset?.id, scope.routeVersionId, scope.segmentSetId, scope.targetBand, segmentId])
  const supplementScope = (): SurveyScope[] => availableScope
    .map((s) => ({ routeVersionId: s.routeVersionId, segmentSetId: s.segmentSetId, targetBand: s.targetBand, segmentIds: s.segmentIds.filter((id) => picked[scopeKey(s, id)]) }))
    .filter((s) => s.segmentIds.length > 0)
  const hasSupplementScope = supplementScope().length > 0

  const submit = async () => {
    if (closed || !guard.acquire()) return
    const epoch = useAuthStore.getState().authEpoch
    if (!isReplay) {
      setSubmitAttempted(true)
      const nowMs = Date.now()
      const freshPlanned = reschedule ? validateSurveyPlannedAt(plannedAt, { required: true, nowMs, label: 'Lịch mới' }) : { error: '', warning: '' }
      const freshDue = isTask && (act === 'reassign' || act === 'supplement')
        ? validateSurveyDueAt(dueAt, { required: false, plannedAt: record.plannedAt ?? undefined, nowMs, label: 'Hạn hoàn thành mới' })
        : { error: '' }
      const freshReason = validateSurveyReason(reason, { required: true, maxLength: 2000, label: 'Lý do thao tác khảo sát' })
      const missingOp = needOperator && (!operatorId || operators.isFetching || operators.isError)
      const missingScope = isTask && act === 'supplement' && !hasSupplementScope
      if (freshPlanned.error || freshDue.error || freshReason || missingOp || noOtherOperator || missingScope) {
        if (missingScope) {
          setErrorField('scope')
          setError('Vui lòng chọn ít nhất một phân đoạn cần bay bổ sung.')
        }
        guard.release()
        requestAnimationFrame(() => {
          const invalidEl = actionPanel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
          invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          invalidEl?.focus?.()
        })
        return
      }
    }
    setScopeIssue(null); setBusy(true); setError(''); setErrorField(''); setMessage(''); setChildId('')
    try { sessionStorage.removeItem(memo) } catch { /* không bắt buộc */ }
    let createdChild = ''
    try {
      if (reschedule) await surveyActions.scheduleOccurrence(record.projectId, record.id, null, {plannedAt,reason})
      else if (!isTask) await surveyActions.postponePlan(record.projectId, record.id, reason)
      else if (act === 'cancel') await surveyActions.cancelTask(record.projectId, record.id, reason)
      else if (act === 'supplement') {
        const r = await surveyActions.supplementTask(record.projectId, record.id,
          priorSupplement?.datasetId ?? selectedDataset?.id ?? '',
          priorSupplement?.body ?? { operatorId, reason, scope: supplementScope(), dueAt: dueAt || undefined })
        createdChild = r.supplementTaskId
        if (useAuthStore.getState().authEpoch === epoch) setChildId(createdChild)
      } else await surveyActions.reassignTask(record.projectId, record.id, { operatorId, reason, dueAt: dueAt || undefined })
      if (useAuthStore.getState().authEpoch !== epoch) return
      const done = reschedule ? 'Đã dời lượt khảo sát.' : !isTask ? 'Đã hoãn kế hoạch khảo sát.' : act === 'cancel' ? 'Đã hủy nhiệm vụ khảo sát.' : act === 'supplement' ? 'Đã tạo nhiệm vụ bổ sung; nhiệm vụ gốc chuyển sang chờ bổ sung.' : 'Đã giao lại nhiệm vụ khảo sát.'
      setMessage(done)
      showToast('success', done, 'amber')
      try { sessionStorage.setItem(memo, JSON.stringify({ message: done, childId: act === 'supplement' && isTask ? createdChild : '' })) } catch { /* không bắt buộc */ }
      setReason('')
      setOperatorId('')
      setDueAt('')
      setPlannedAt('')
      setPicked({})
      setSubmitAttempted(false)
      setTouched({})
      onDone()
    } catch (e) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      const { status, code, correlationId } = normalizeAppError(e)
      if (act === 'supplement' && status === 422 && code === 'survey_supplement_due_at_required') {
        setErrorField('dueAt')
        setError(['Nhập hạn hoàn thành mới trong cửa sổ khảo sát được phép.', correlationId && 'Mã tham chiếu ' + correlationId].filter(Boolean).join(' · '))
        return
      }
      if (act === 'supplement' && (status === 412 || code === 'survey_invalid_state_transition' || e instanceof SurveyOccurrenceRefreshRequired)) {
        setError('Nhiệm vụ đã thay đổi. Đang đọc lại phiên bản và lượt bay bổ sung.')
        onDone()
        return
      }
      const scopeProblem = surveyScopeProblem(e)
      setScopeIssue(scopeProblem)
      const issue = surveyScheduleIssue(e)
      const serverFields = extractServerFieldErrors(e, {
        operatorId: ['operatorId'],
        plannedAt: ['plannedAt'],
        dueAt: ['dueAt'],
        reason: ['reason'],
        scope: ['scope'],
      })
      const firstServerKey = (Object.keys(serverFields) as Array<keyof typeof serverFields>).find(k => serverFields[k])
      const fields = reschedule ? ['plannedAt', 'reason', 'warrantyId'] : act === 'reassign' ? ['dueAt', 'operatorId', 'reason'] : ['dueAt', 'operatorId', 'reason', 'scope']
      const resolvedField = issue?.field && fields.includes(issue.field) ? issue.field : (firstServerKey ?? '')
      setErrorField(resolvedField)
      const notice = scopeProblem?.message || (firstServerKey && serverFields[firstServerKey]) || (e instanceof SurveyOccurrenceRefreshRequired && !e.refreshed
        ? `${issue?.hint || 'Lệnh đã bị từ chối.'} Chưa đọc lại được lịch. Hãy thử đối chiếu lại.`
        : issue?.hint || (isTask ? 'Chưa xác nhận được kết quả cập nhật nhiệm vụ.' : 'Chưa xác nhận được kết quả cập nhật kế hoạch.'))
      setError(notice)
      showToast('error', notice, 'amber')
      if (e instanceof SurveyOccurrenceRefreshRequired && e.refreshed) onDone()
    } finally {
      setBusy(false); guard.release()
    }
  }
  // Giao lại: không cho chọn lại Operator đang giữ nhiệm vụ (lịch sử Operator cũ vẫn do BE giữ).
  const candidates = (operators.data ?? []).filter((o) => !(isTask && act === 'reassign' && o.id === record.operatorId))
  const noOtherOperator = isTask && act === 'reassign' && operators.isSuccess && candidates.length === 0
  const cls = 'rg-field w-full'

  return (
    <>
    <PanelButton onClick={() => setOpen(true)}>{priorSchedule ? 'Mở yêu cầu đang chờ đối chiếu' : actionTitle}</PanelButton>
    <AppDialog open={open} onOpenChange={next => { if (!next) setOpen(false) }} title={actionTitle} preventClose={busy} size="md">
    <div ref={actionPanel} className="space-y-4" data-testid="survey-record-actions">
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
        {needOperator && !priorSupplement && (
          <Field label="Người điều khiển thiết bị bay nhận nhiệm vụ" required span="col-span-12 md:col-span-6">
            <RgSelect
              hideLabel
              aria-label="Người điều khiển thiết bị bay nhận nhiệm vụ"
              disabled={busy}
              {...fieldAttributes('operatorId')}
              placeholder={operators.isPending ? 'Đang tải người điều khiển…' : 'Chọn người điều khiển thiết bị bay'}
              value={operatorId}
              onValueChange={(v) => { setOperatorId(v); clearFieldError('operatorId') }}
              options={candidates.map((o) => ({ value: o.id, label: o.name }))}
            />
            {fieldFeedback('operatorId')}
            {operators.isError && (
              <p role="alert" className="text-[var(--danger)] text-xs mt-1">
                Không đọc được danh sách người điều khiển thiết bị bay.{' '}
                <button type="button" className="underline text-[var(--accent-ink)]" onClick={() => void operators.refetch()}>
                  Thử lại
                </button>
              </p>
            )}
          </Field>
        )}
        {reschedule && <Field label="Lịch mới (UTC+07:00)" required span="col-span-12 md:col-span-6">
          <input aria-label="Lịch mới" type="datetime-local" disabled={busy || !!priorSchedule} {...fieldAttributes('plannedAt')} value={plannedAt} onBlur={() => setTouched((p) => ({ ...p, plannedAt: true }))} onChange={e => { setPlannedAt(e.target.value); clearFieldError('plannedAt') }} className={cls} />{fieldFeedback('plannedAt')}
          {!resolvedInlineError('plannedAt') && plannedCheck.warning && <small role="status" className="block text-[var(--warning)] mt-1">{plannedCheck.warning}</small>}
        </Field>}
        {reschedule && errorField === 'warrantyId' && <Field label="Hồ sơ bảo hành gắn với kế hoạch">{fieldFeedback('warrantyId')}</Field>}
        {isTask && (act === 'reassign' || act === 'supplement') && !priorSupplement && (
          <Field label="Hạn hoàn thành mới (UTC+07:00) (tùy chọn)" span="col-span-12 md:col-span-6">
            <input aria-label="Hạn hoàn thành mới" type="datetime-local" disabled={busy} {...fieldAttributes('dueAt')} value={dueAt} onBlur={() => setTouched((p) => ({ ...p, dueAt: true }))} onChange={(e) => { setDueAt(e.target.value); clearFieldError('dueAt') }} className={cls} />{fieldFeedback('dueAt')}
          </Field>
        )}
      </div>
      {isTask && act === 'supplement' && !priorSupplement && (
        <div className="rg-subcard" data-testid="supplement-scope">
          <SectionTitle icon="route">Phạm vi cần bổ sung (chọn phân đoạn của nhiệm vụ gốc)</SectionTitle>
          {fieldFeedback('scope')}
          {!availableScope.length && <p>Chọn bản nộp mới nhất để xác định phạm vi bay bổ sung.</p>}
          {availableScope.map((s, i) => (
            <div key={i} className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2">
              <p className="text-[var(--foreground)]">Dải khảo sát: <b>{BAND_LABEL[s.targetBand] || s.targetBand}</b></p>
              <div className="flex flex-wrap gap-2">
                {s.segmentIds.map((id) => (
                  <div
                    key={id}
                    className={`rounded-full border px-2.5 py-1 transition-colors ${
                      picked[scopeKey(s, id)]
                        ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent-ink)]'
                        : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <RgCheckbox
                      disabled={busy}
                      checked={!!picked[scopeKey(s, id)]}
                      onCheckedChange={() => { setPicked((p) => ({ ...p, [scopeKey(s, id)]: !p[scopeKey(s, id)] })); clearFieldError('scope') }}
                      label={surveySegmentLabel(description, { ...s, segmentId: id })}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {!priorSupplement && <RgTextarea
        aria-label="Lý do thao tác khảo sát"
        label="Lý do thao tác khảo sát"
        required
        description="Tối đa 2.000 ký tự."
        rows={2}
        maxLength={2000}
        disabled={busy || !!priorSchedule}
        {...fieldAttributes('reason')}
        error={resolvedInlineError('reason') || undefined}
        value={reason}
        onBlur={() => setTouched((p) => ({ ...p, reason: true }))}
        onValueChange={(v) => { setReason(v); clearFieldError('reason') }}
        placeholder="Nhập lý do thực hiện thao tác…"
      />}
      {noOtherOperator && <p role="alert" className="rg-alert rg-alert-warn text-xs">Không có người điều khiển thiết bị bay nào khác trong dự án để giao lại. Nhiệm vụ vẫn giữ người điều khiển hiện tại; không thể xác nhận giao lại.</p>}
      <SurveyScopeLinks issue={scopeIssue} />
      <Feedback error={errorField ? undefined : error} message={message} />
      <div className="rg-footer">
        <PanelButton disabled={busy} onClick={() => setOpen(false)}>Hủy</PanelButton>
        {openChild}
        <PanelButton variant={!isTask ? 'secondary' : act === 'cancel' ? 'danger' : 'primary'} className={isTask ? undefined : surveyPlanPrimaryClass} loading={busy} disabled={busy || (!isReplay && noOtherOperator)} onClick={() => { void submit() }}>
          {busy ? 'Đang xử lý…' : priorSchedule || priorSupplement ? 'Đối chiếu lệnh đã gửi' : reschedule ? 'Xác nhận dời lượt' : !isTask ? 'Xác nhận hoãn kế hoạch' : act === 'cancel' ? 'Xác nhận hủy nhiệm vụ' : act === 'supplement' ? 'Xác nhận tạo nhiệm vụ bổ sung' : 'Xác nhận giao lại'}
        </PanelButton>
      </div>
    </div>
    </AppDialog>
    </>
  )
}
