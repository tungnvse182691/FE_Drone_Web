import React, { useEffect, useState } from 'react'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { normalizeAppError } from '../../../utils/errorNormalizer'
import { surveyActions } from '../../../api/services/surveyActions'
import { surveyDatasetService, type DatasetCoverage, type DatasetListItem } from '../../../api/services/surveyDatasetService'
import { surveyPlanningService, surveyStatusLabel, type SurveyRecord } from '../../../api/services/surveyPlanningService'
import { useToastStore } from '../../../store/toastStore'
import { surveyDetailLabel } from './surveyPlanAppearance'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { Feedback, Field, KV, PanelButton } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'

const cls = 'rg-field w-full'
const METHOD = 'pm-evidence-review.v1'

/**
 * PM xác nhận hoàn thành nhiệm vụ khảo sát: POST /survey-tasks/{taskId}/complete {datasetId, assessmentId, reason}.
 * Chỉ hiện khi nhiệm vụ đã nộp (SUBMITTED). Bản nộp do PM chọn rõ ràng (không tự lấy bản mới nhất); assessmentId là đánh giá hiện hành của bản nộp đó.
 * "Đã nộp", "upload VERIFIED", "AI SUCCEEDED" đều KHÔNG phải hoàn thành: chỉ trạng thái COMPLETED đọc lại từ BE mới tính.
 */
export const SurveyCompleteCard: React.FC<{ record: SurveyRecord; onDone?: () => void }> = ({ record, onDone }) => {
  const [open, setOpen] = useState(false)
  const [datasets, setDatasets] = useState<DatasetListItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [datasetId, setDatasetId] = useState('')
  const [coverage, setCoverage] = useState<DatasetCoverage | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'datasetId' | 'reason'>>({})
  const [touched, setTouched] = useState<{ datasetId?: boolean; reason?: boolean }>({})
  const guard = useSubmitGuard()
  const showToast = useToastStore(state => state.show)
  useCaseNavigationState(record.status === 'SUBMITTED' && !!(datasetId || reason.trim()), busy)

  useEffect(() => {
    if (!open || record.status !== 'SUBMITTED') return
    setLoaded(false)
    let alive = true
    surveyDatasetService.listDatasets(record.id)
      .then((page) => { if (alive) { setDatasets(page.items); setLoaded(true) } })
      .catch((e) => { if (alive) { setError('Không đọc được các bản nộp của nhiệm vụ.'); setLoaded(true) } })
    return () => { alive = false }
  }, [open, record.id, record.status])

  useEffect(() => {
    setCoverage(null)
    if (!datasetId) return
    let alive = true
    surveyDatasetService.coverage(datasetId)
      .then((c) => { if (alive) { setCoverage(c); setError('') } })
      .catch((e) => { if (alive) setError('Không đọc được độ phủ và đánh giá của bản nộp.') })
    return () => { alive = false }
  }, [datasetId])

  if (record.status !== 'SUBMITTED') return null

  const hasAssessment = !!coverage?.assessmentId && coverage.methodVersion === METHOD
  const summary = coverage?.items?.map((i, idx) => ({ idx, band: i.scope.targetBand, overall: i.overallCoverage || i.coverageStatus || 'UNKNOWN' })) || []

  const datasetError = fieldErrors.datasetId || (touched.datasetId && !datasetId ? 'Vui lòng chọn bản nộp bộ dữ liệu dùng để xác nhận.' : undefined)
  const reasonError = fieldErrors.reason || (touched.reason ? (!reason.trim() ? 'Vui lòng nhập lý do xác nhận hoàn tất nhiệm vụ.' : reason.length > 2000 ? 'Lý do xác nhận tối đa 2.000 ký tự.' : undefined) : undefined)

  async function submit() {
    setTouched({ datasetId: true, reason: true })
    if (!coverage?.assessmentId || !reason.trim() || reason.length > 2000 || !guard.acquire()) return
    setBusy(true); setError(''); setMessage(''); setFieldErrors({})
    try {
      await surveyActions.completeTask(record.projectId, record.id, { datasetId, assessmentId: coverage.assessmentId, reason })
      const now = await surveyPlanningService.detail(record.projectId, record.id, 'TASK')
      const notice = 'Trạng thái nhiệm vụ: ' + surveyStatusLabel(now.status) + '.'
      setMessage(notice)
      showToast('success', notice, 'amber')
      setReason(''); setTouched({})
      setOpen(false)
      onDone?.()
    } catch (e) {
      setFieldErrors(extractServerFieldErrors(e, { datasetId: ['datasetId'], reason: ['reason'] }))
      const { code } = normalizeAppError(e)
      const notice = aiApiErrorText(e, code === 'survey_gps_not_ready' ? 'GPS của bản nộp chưa sẵn sàng.'
        : code === 'survey_gps_supplement_required' ? 'Bản nộp cần bay bổ sung trước khi hoàn tất nhiệm vụ.'
        : 'Chưa xác nhận được kết quả hoàn tất nhiệm vụ.')
      setError(notice)
      showToast('error', notice, 'amber')
    } finally {
      setBusy(false); guard.release()
    }
  }

  return (
    <>
      <PanelButton onClick={() => setOpen(true)}>Hoàn tất nhiệm vụ</PanelButton>
      <AppDialog open={open} onOpenChange={setOpen} preventClose={busy} size="sm"
        title="Xác nhận hoàn tất nhiệm vụ khảo sát"
        footer={<>
          <PanelButton disabled={busy} onClick={() => setOpen(false)}>Hủy</PanelButton>
          <PanelButton variant="primary" loading={busy} disabled={busy || !datasetId || !hasAssessment || !reason.trim()} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Xác nhận hoàn tất nhiệm vụ'}</PanelButton>
        </>}>
        <div className="space-y-4">
      <div className="rg-grid">
        <Field label="Bản nộp bộ dữ liệu dùng để xác nhận" required error={datasetError} span="col-span-12 md:col-span-8">
          <select aria-label="Bản nộp xác nhận hoàn tất" aria-invalid={Boolean(datasetError) || undefined} className={cls} disabled={busy || !loaded} value={datasetId} onBlur={() => setTouched(p => ({ ...p, datasetId: true }))} onChange={(e) => { setDatasetId(e.target.value); if (error) setError(''); if (fieldErrors.datasetId) setFieldErrors(p => ({ ...p, datasetId: undefined })) }}>
            <option value="">{loaded ? (datasets.length ? 'Chọn bản nộp' : 'Nhiệm vụ chưa có bản nộp') : 'Đang đọc…'}</option>
            {datasets.map((d) => (<option key={d.id} value={d.id}>{`Bản ${d.versionNo} · ${d.submittedAt ? new Date(d.submittedAt).toLocaleString('vi-VN') : 'chưa rõ giờ nộp'}`}</option>))}
          </select>
        </Field>
      </div>
      {datasetId && coverage && (
        <div className="rg-subcard space-y-1 text-xs" data-testid="survey-complete-assessment">
          <KV items={[
            { k: 'Đánh giá hiện hành', v: coverage.assessmentId ? 'Đã có' : 'Chưa có' },
            { k: 'Phương pháp', v: coverage.methodVersion === METHOD ? 'Đánh giá bằng chứng' : 'Chưa xác định' },
          ]} />
          {summary.map((s) => (<p key={s.idx}>Dải <b>{surveyDetailLabel(s.band)}</b>: độ phủ <b>{surveyDetailLabel(s.overall)}</b></p>))}
          {!hasAssessment && <p role="alert" className="text-[var(--warning)]">Bản nộp chưa có đánh giá bằng chứng hiện hành. Tạo đánh giá bằng chứng cho bản nộp trước khi hoàn tất.</p>}
        </div>
      )}
      <Field label="Lý do xác nhận" required hint="Tối đa 2.000 ký tự." error={reasonError}>
        <textarea aria-label="Lý do xác nhận hoàn tất nhiệm vụ" aria-invalid={Boolean(reasonError) || undefined} rows={2} maxLength={2000} className={cls} disabled={busy} value={reason} onBlur={() => setTouched(p => ({ ...p, reason: true }))} onChange={(e) => { setReason(e.target.value); if (error) setError(''); if (fieldErrors.reason) setFieldErrors(p => ({ ...p, reason: undefined })) }} placeholder="Ví dụ: hồ sơ đáp ứng đủ phạm vi nhiệm vụ" />
      </Field>
      <Feedback error={error} message={message} />
        </div>
      </AppDialog>
    </>
  )
}
