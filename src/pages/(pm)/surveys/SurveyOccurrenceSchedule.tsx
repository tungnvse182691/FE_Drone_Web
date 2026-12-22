import { surveyScopeProblem, type SurveyScopeIssue } from '../../../utils/surveyScope'
import { SurveyScopeLinks } from './SurveyScopeLinks'
import { useState } from 'react'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { useQuery } from '@tanstack/react-query'
import { canMoveUnmaterializedOccurrence, canRescheduleSurvey, pendingSurveyOccurrence, surveyActions, SurveyOccurrenceRefreshRequired } from '../../../api/services/surveyActions'
import { surveyPlanningService, surveyPlannedAtLabel, surveyStatusLabel, type SurveyRecord } from '../../../api/services/surveyPlanningService'
import { surveyScheduleIssue, surveyTimeAtVietnam, warrantyScheduleContains } from '../../../api/services/surveyWarrantySchedule'
import { projectWarrantyService } from '../../../api/services/projectWarrantyService'
import { useToastStore } from '../../../store/toastStore'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { Button as ArcButton } from '@/components/arc/button/button'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import { validateSurveyDueAt, validateSurveyPlannedAt, validateSurveyReason } from '../../../utils/surveyDateTimeValidation'
import { surveyWarrantyKey } from './surveyMissionQuery'

export function SurveyOccurrenceSchedule({ record, editable, onDone }: { record: SurveyRecord; editable: boolean; onDone: () => void }) {
  const [selection, setSelection] = useState<{ id: string; action: 'assign' | 'postpone' }>()
  const [operator, setOperator] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [plannedAt, setPlannedAt] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [scopeIssue, setScopeIssue] = useState<SurveyScopeIssue | null>(null)
  const [errorField, setErrorField] = useState('')
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const clearField = (field: string) => {
    if (errorField === field) { setError(''); setErrorField('') }
  }
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const showToast = useToastStore(state => state.show)
  const epoch = useAuthStore(state => state.authEpoch)
  const operators = useQuery({
    queryKey: ['survey-occurrence-operators', epoch, record.projectId],
    queryFn: ({ signal }) => surveyPlanningService.operators(record.projectId, signal),
    enabled: editable && selection?.action === 'assign', retry: false,
  })
  const warranties = useQuery({
    queryKey: surveyWarrantyKey(epoch, record.projectId),
    queryFn: ({ signal }) => projectWarrantyService.read(record.projectId, signal),
    enabled: editable && !!selection && !!record.warrantyId, retry: false,
  })
  const warranty = warranties.data?.warranties.find(row => row.warrantyId === record.warrantyId)
  const inputAt = selection?.action === 'postpone' ? plannedAt : dueAt
  const selectedRow = record.occurrences?.find(row => row.id === selection?.id)
  const durationMs = selectedRow ? Date.parse(selectedRow.plannedEndAt) - Date.parse(selectedRow.plannedStartAt) : NaN
  const heldSelection = editable && selection && pendingSurveyOccurrence(record.projectId, record.id, selection.id, selection.action)
  useCaseNavigationState(editable && !!selection && !heldSelection && !!(operator || dueAt || plannedAt || reason.trim()), busy)
  const isReplay = Boolean(heldSelection)
  const occPlannedCheck = selection?.action === 'postpone'
    ? validateSurveyPlannedAt(plannedAt, {
        required: true,
        warrantyStart: warranty?.warrantyStartDate,
        warrantyEnd: warranty?.warrantyEndDate,
        durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 3_600_000,
        isReplay,
        label: 'Lịch mới',
      })
    : { error: '', warning: '' }
  const occDueCheck = selection?.action === 'assign'
    ? validateSurveyDueAt(dueAt, {
        required: false,
        plannedAt: selectedRow?.plannedStartAt,
        warrantyStart: warranty?.warrantyStartDate,
        warrantyEnd: warranty?.warrantyEndDate,
        isReplay,
        label: 'Hạn hoàn thành',
      })
    : { error: '' }
  const occReasonCheck = selection?.action === 'postpone'
    ? validateSurveyReason(reason, { required: true, maxLength: 2000, label: 'Lý do dời lịch' })
    : ''
  const outside = !heldSelection && inputAt && warranty?.warrantyStartDate && warranty.warrantyEndDate &&
    !warrantyScheduleContains(warranty.warrantyStartDate, warranty.warrantyEndDate, surveyTimeAtVietnam(inputAt),
      selection?.action === 'postpone' ? (Number.isFinite(durationMs) ? durationMs : 0) : 0)
  const clientFieldErrors: Record<string, string> = isReplay ? {} : {
    operatorId: selection?.action === 'assign' && (submitAttempted || touched.operatorId) && !operator ? 'Vui lòng chọn người điều khiển thiết bị bay.' : '',
    dueAt: selection?.action === 'assign' && (submitAttempted || touched.dueAt || !!dueAt) ? occDueCheck.error : '',
    plannedAt: selection?.action === 'postpone' && (submitAttempted || touched.plannedAt || !!plannedAt) ? occPlannedCheck.error : '',
    reason: selection?.action === 'postpone' && (submitAttempted || touched.reason) ? occReasonCheck : '',
  }
  const resolvedErr = (field: string) => (errorField === field && error) || clientFieldErrors[field] || ''
  const fieldFeedback = (field: string) => {
    const msg = resolvedErr(field)
    return msg ? <small id={'survey-action-error-' + field} role="alert" className="block text-[var(--danger)]">{msg}</small> : null
  }
  const fieldAttributes = (field: string) => {
    const hasErr = Boolean(resolvedErr(field))
    return {
      'aria-invalid': hasErr,
      'aria-describedby': hasErr ? 'survey-action-error-' + field : undefined,
    }
  }

  async function submit() {
    if (!editable || !selection || !guard.acquire()) return
    if (!isReplay) {
      setSubmitAttempted(true)
      const nowMs = Date.now()
      if (selection.action === 'assign') {
        const freshDue = validateSurveyDueAt(dueAt, {
          required: false,
          plannedAt: selectedRow?.plannedStartAt,
          warrantyStart: warranty?.warrantyStartDate,
          warrantyEnd: warranty?.warrantyEndDate,
          nowMs,
          label: 'Hạn hoàn thành',
        })
        if (!operator || !operators.isSuccess || freshDue.error || outside) {
          guard.release()
          return
        }
      } else {
        const freshPlanned = validateSurveyPlannedAt(plannedAt, {
          required: true,
          warrantyStart: warranty?.warrantyStartDate,
          warrantyEnd: warranty?.warrantyEndDate,
          durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 3_600_000,
          nowMs,
          label: 'Lịch mới',
        })
        const freshReason = validateSurveyReason(reason, { required: true, maxLength: 2000, label: 'Lý do dời lịch' })
        if (freshPlanned.error || freshReason || outside) {
          guard.release()
          return
        }
      }
    }
    setError(''); setErrorField(''); setScopeIssue(null); setBusy(true)
    try {
      await surveyActions.scheduleOccurrence(record.projectId, record.id, selection.id, selection.action === 'assign'
        ? { operatorId: operator, dueAt: dueAt || undefined }
        : { plannedAt, reason })
      if (useAuthStore.getState().authEpoch !== epoch) return
      showToast('success', selection.action === 'assign' ? 'Đã giao lượt khảo sát.' : 'Đã cập nhật lịch khảo sát.', 'amber')
      setSelection(undefined)
      onDone()
    } catch (err) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      const scopeProblem = surveyScopeProblem(err)
      setScopeIssue(scopeProblem)
      const issue = surveyScheduleIssue(err)
      const serverFields = extractServerFieldErrors(err, { operatorId: ['operatorId'], dueAt: ['dueAt'], plannedAt: ['plannedAt'], reason: ['reason'] })
      const firstServerKey = (Object.keys(serverFields) as Array<keyof typeof serverFields>).find(k => serverFields[k])
      const fields = selection.action === 'assign' ? ['dueAt', 'operatorId'] : ['plannedAt', 'reason']
      setErrorField(issue?.field && [...fields, 'warrantyId', 'occurrenceId'].includes(issue.field) ? issue.field : (firstServerKey ?? ''))
      const notice = scopeProblem?.message || (firstServerKey && serverFields[firstServerKey]) || (err instanceof SurveyOccurrenceRefreshRequired && !err.refreshed
        ? `${issue?.hint || 'Lệnh đã bị từ chối.'} Chưa đọc lại được lịch. Hãy thử đối chiếu lại.`
        : issue?.hint || 'Chưa xác nhận được kết quả cập nhật lượt khảo sát.')
      setError(notice)
      if (err instanceof SurveyOccurrenceRefreshRequired && err.refreshed) {
        showToast('error', notice, 'amber')
        setSelection(undefined)
        if (record.warrantyId) void warranties.refetch()
        onDone()
      }
    } finally {
      setBusy(false); guard.release()
    }
  }

  function select(id: string, action: 'assign' | 'postpone') {
    const held = pendingSurveyOccurrence(record.projectId, record.id, id, action)
    const assignment = held && 'operatorId' in held ? held : null
    const postponement = held && 'plannedAt' in held ? held : null
    setOperator(assignment?.operatorId ?? '')
    setDueAt(assignment?.dueAt ?? '')
    setPlannedAt(postponement?.plannedAt ?? '')
    setReason(postponement?.reason ?? '')
    setSelection({id,action}); setError(''); setErrorField(''); setScopeIssue(null); setTouched({}); setSubmitAttempted(false)
  }

  if (!record.occurrences?.length) return null
  const missingMoveVersion = editable && !!record.warrantyId && record.occurrences.some(row =>
    row.surveyPlanId === null && row.status.toUpperCase() === 'SCHEDULED' && !canMoveUnmaterializedOccurrence(row))
  return <section className="rounded-xl border border-brand-border p-3 text-xs">
    <h3 className="font-semibold">Các lượt khảo sát{record.occurrenceCount != null && ' · ' + record.occurrenceCount}</h3>
    {record.firstPlannedAt && record.lastPlannedAt && <p>{surveyPlannedAtLabel(record.firstPlannedAt)} – {surveyPlannedAtLabel(record.lastPlannedAt)} (UTC+07:00)</p>}
    <ul className="mt-2 divide-y">
      {record.occurrences.map(row => {
        const status = row.status.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()
        const pendingAssign = editable && pendingSurveyOccurrence(record.projectId,record.id,row.id,'assign')
        const pendingPostpone = editable && pendingSurveyOccurrence(record.projectId,record.id,row.id,'postpone')
        const label = status === 'SCHEDULED' ? 'Chờ kích hoạt' : surveyStatusLabel(status)
        return <li className="py-2" key={row.id}>
          <p>{surveyPlannedAtLabel(row.plannedStartAt)} – {surveyPlannedAtLabel(row.plannedEndAt)} · {label}</p>
          {editable && record.warrantyId && <div className="flex gap-2">
            {(pendingAssign || ['SCHEDULED','PLANNED'].includes(status)) && <button type="button" className="rg-btn" disabled={busy} onClick={() => select(row.id,'assign')}>{pendingAssign ? 'Đối chiếu lệnh giao' : 'Giao người điều khiển'}</button>}
            {(pendingPostpone || (row.surveyPlanId ? canRescheduleSurvey(status) : canMoveUnmaterializedOccurrence(row))) && <button type="button" className="rg-btn" disabled={busy} onClick={() => select(row.id,'postpone')}>{pendingPostpone ? 'Đối chiếu dời lượt' : 'Dời lượt khảo sát'}</button>}
          </div>}
          {selection?.id === row.id && <AppDialog
            open
            title={selection.action === 'assign' ? 'Giao người điều khiển' : 'Dời lượt khảo sát'}
            size="sm"
            preventClose={busy}
            onOpenChange={open => { if (!open) setSelection(undefined) }}
            footer={<>
              <ArcButton variant="secondary" disabled={busy} onClick={() => setSelection(undefined)}>Hủy</ArcButton>
              <ArcButton variant="primary" {...fieldAttributes('occurrenceId')} disabled={busy} loading={busy} onClick={() => { void submit() }}>
                {heldSelection ? 'Đối chiếu lệnh đã gửi' : selection.action === 'assign' ? 'Xác nhận giao nhiệm vụ' : 'Xác nhận dời lượt'}
              </ArcButton>
            </>}
          >
          <div className="space-y-3 text-sm">
            {selection.action === 'assign' ? <>
              <div className="grid gap-1">
                <RgSelect
                  label="Người điều khiển thiết bị bay"
                  required
                  aria-label="Người điều khiển thiết bị bay"
                  placeholder="Chọn người điều khiển"
                  {...fieldAttributes('operatorId')}
                  value={operator}
                  disabled={busy || !!pendingAssign}
                  onValueChange={(v) => { setOperator(v); clearField('operatorId') }}
                  options={(operators.data ?? []).map(person => ({ value: person.id, label: person.name }))}
                />
                {fieldFeedback('operatorId')}
              </div>
              {operators.error && <p role="alert" className="text-[var(--danger)]">Không đọc được danh sách người điều khiển thiết bị bay.</p>}
              <label className="grid gap-1">Hạn hoàn thành (UTC+07:00) (tùy chọn)
                <input className="rg-input" type="datetime-local" {...fieldAttributes('dueAt')} value={dueAt} disabled={busy || !!pendingAssign} onBlur={() => setTouched(p => ({ ...p, dueAt: true }))} onChange={event => { setDueAt(event.target.value); clearField('dueAt') }} />{fieldFeedback('dueAt')}
              </label>
            </> : <>
              <label className="grid gap-1"><span>Lịch mới (UTC+07:00) <span aria-hidden="true" className="text-[var(--danger)] font-bold">*</span></span>
                <input className="rg-input" type="datetime-local" {...fieldAttributes('plannedAt')} value={plannedAt} disabled={busy || !!pendingPostpone} onBlur={() => setTouched(p => ({ ...p, plannedAt: true }))} onChange={event => { setPlannedAt(event.target.value); clearField('plannedAt') }} />{fieldFeedback('plannedAt')}
                {!resolvedErr('plannedAt') && occPlannedCheck.warning && <small role="status" className="block text-[var(--warning)]">{occPlannedCheck.warning}</small>}
              </label>
              <div className="grid gap-1">
                <RgTextarea
                  label="Lý do dời lịch"
                  required
                  description="Tối đa 2.000 ký tự."
                  rows={2}
                  {...fieldAttributes('reason')}
                  value={reason}
                  disabled={busy || !!pendingPostpone}
                  maxLength={2000}
                  onBlur={() => setTouched(p => ({ ...p, reason: true }))}
                  onValueChange={(v) => { setReason(v); clearField('reason') }}
                />
                {fieldFeedback('reason')}
              </div>
            </>}
            {outside && !resolvedErr(selection.action === 'postpone' ? 'plannedAt' : 'dueAt') && <p role="alert" className="text-[var(--danger)]">Thời gian vượt giới hạn của hồ sơ bảo hành đã gắn.</p>}
            {errorField === 'warrantyId' && <div>Hồ sơ bảo hành gắn với lượt{fieldFeedback('warrantyId')}</div>}
            {fieldFeedback('occurrenceId')}
            <SurveyScopeLinks issue={scopeIssue} />
            {error && !errorField && <p role="alert" className="text-[var(--danger)]">{error}</p>}
          </div>
          </AppDialog>}
        </li>
      })}
    </ul>
    {missingMoveVersion && <p role="status">Một số lượt chưa có phiên bản hợp lệ từ máy chủ để dời lịch.</p>}
  </section>
}
