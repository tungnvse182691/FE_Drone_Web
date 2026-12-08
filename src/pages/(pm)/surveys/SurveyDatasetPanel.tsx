import { Activity, Archive, Bot, ChartPie, ClipboardCheck, Clock, Cpu, Database, FolderX, ListChecks, MapPin, TriangleAlert, VideoOff } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { surveyBaselineKey } from './surveyMissionQuery'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { surveyDatasetService, type AssessmentItem, type AssessmentView, type DatasetCoverage, type DatasetDetail, type DatasetListItem, type ProcessingJob, type Verdict, type VideoGpsCheck } from '../../../api/services/surveyDatasetService'
import type { SurveyPresentation, SurveyRecord } from '../../../api/services/surveyPlanningService'
import { surveySegmentLabel } from './surveySegmentLabel'
import { useToastStore } from '../../../store/toastStore'
import { surveyDetailLabel } from './surveyPlanAppearance'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { Empty, Feedback, Field, KV, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { RgCheckbox, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { SourceVideoPanel } from './SourceVideoPanel'
import { AiRunTracker } from './AiRunTracker'
import { sourceVideosOf } from '../../../api/services/sourceVideoService'
import { useSearchParams } from 'react-router-dom'
import { normalizeAppError } from '../../../utils/errorNormalizer'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'
import { formatAccessPointDisplay, type SurveyAccessPoint } from '../../../utils/accessPoint'
import { isValidUuid } from '../../../utils/surveyDateTimeValidation'

const formatMediaLabel = (mediaType?: string | null) => {
  if (!mediaType) return 'Chưa rõ định dạng'
  const lower = mediaType.toLowerCase()
  if (lower.includes('mp4')) return 'MP4'
  if (lower.includes('webm')) return 'WebM'
  if (lower.includes('quicktime') || lower.includes('mov')) return 'MOV'
  if (lower.includes('srt') || lower.includes('subrip')) return 'SRT'
  if (lower.includes('json')) return 'JSON'
  if (lower.includes('csv')) return 'CSV'
  return mediaType
}

const VERDICT_LABEL: Record<Verdict, string> = { PASS: 'Đạt', FAIL: 'Không đạt', UNKNOWN: 'Chưa rõ' }
const GPS_STATUS: Record<VideoGpsCheck['status'], string> = {
  PENDING: 'Đang kiểm tra GPS',
  PASSED: 'GPS đạt yêu cầu',
  SUPPLEMENT_REQUIRED: 'Cần bay bổ sung',
  SYSTEM_RETRY: 'Đang thử kiểm GPS lại',
  SYSTEM_ERROR: 'Lỗi kiểm GPS trên hệ thống',
}
const GPS_TONE: Record<VideoGpsCheck['status'], 'ok' | 'bad' | 'warn' | 'info' | 'neutral'> = {
  PENDING: 'info',
  PASSED: 'ok',
  SUPPLEMENT_REQUIRED: 'warn',
  SYSTEM_RETRY: 'info',
  SYSTEM_ERROR: 'bad',
}
const GPS_REASON: Record<NonNullable<VideoGpsCheck['reasonCode']>, string> = {
  NO_SUBTITLE_STREAM: 'Video thiếu luồng phụ đề GPS.',
  INVALID_TELEMETRY: 'Dữ liệu GPS trong video không hợp lệ.',
  GPS_COVERAGE_GAP: 'Dữ liệu GPS chưa phủ đủ phạm vi khảo sát.',
  SRT_CHECK_RETRY: 'Hệ thống đang thử đọc lại dữ liệu GPS.',
  SRT_CHECK_FAILED: 'Hệ thống không đọc được dữ liệu GPS.',
}
const GPS_POLL_LIMIT = 30
type GpsRecheck = { datasetId: string; videoFileId: string; afterCount: number; sawProgress: boolean }

export function gpsPollState(status: VideoGpsCheck['status'] | undefined, count: number, afterCount?: number, sawProgress = false) {
  const pending = !status || status === 'PENDING' || status === 'SYSTEM_RETRY'
  // A read immediately after HTTP 202 can still show the pre-retry SYSTEM_ERROR.
  const awaitingRecheck = afterCount !== undefined && (count <= afterCount || (status === 'SYSTEM_ERROR' && !sawProgress))
  if (!pending && !awaitingRecheck) return 'complete'
  return count - (afterCount ?? 1) >= GPS_POLL_LIMIT ? 'limit' : 'waiting'
}

const evidenceRangeError = 'Hãy chọn tệp bằng chứng và nhập khoảng thời gian hợp lệ.'
const BAND_LABEL: Record<string, string> = { SURFACE: 'Mặt đường', LEFT_EDGE: 'Lề trái', RIGHT_EDGE: 'Lề phải' }
type Row = { routeVersionId: string; segmentSetId: string; segmentId: string; targetBand: string; positionStatus: Verdict; qualityStatus: Verdict; coverageStatus: Verdict }

/**
 * PM-06/PM-07: bộ dữ liệu của nhiệm vụ khảo sát — độ phủ, đánh giá, khóa baseline, processing-jobs.
 * Danh sách bản nộp lấy theo nhiệm vụ: GET /survey-tasks/{taskId}/datasets (mới nhất trước, phân trang cursor); mặc định mở bản đầu.
 */
export const SurveyDatasetPanel: React.FC<{ record: SurveyRecord; description: SurveyPresentation | null; onSelectedDataset: (dataset: DatasetDetail | null) => void; onRequestSupplement?: () => void }> = ({ record, description, onSelectedDataset, onRequestSupplement }) => {
  const queryClient = useQueryClient()
  const authEpoch = useAuthStore(state => state.authEpoch)
  const [params] = useSearchParams()
  const linkedDatasetId = params.get('surveyRecordId') === record.id ? params.get('datasetId') : null
  const linkedAssessmentId = linkedDatasetId ? params.get('assessmentId') : null
  const [datasetId, setDatasetId] = useState('')
  const [gpsRecheck, setGpsRecheck] = useState<GpsRecheck | null>(null)
  const datasetKey = (id: string) => ['survey-dataset-detail', authEpoch, record.projectId, record.id, id] as const
  const [gpsGateError, setGpsGateError] = useState('')
  const gpsPanel = useRef<HTMLDivElement>(null)
  const detail = useQuery({
    queryKey: datasetKey(datasetId),
    queryFn: ({ signal }) => surveyDatasetService.dataset(datasetId, { taskId: record.id, projectId: record.projectId }, signal),
    enabled: !!datasetId,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => {
      const data = state.data?.dataset
      if (!data || state.status === 'error') return false
      return sourceVideosOf(data.sourceFiles).some(video =>
        readGpsState(data, video.fileId, state.dataUpdateCount) === 'waiting'
      ) ? 4000 : false
    },
  })
  function readGpsState(data: DatasetDetail, videoFileId: string, count: number) {
    const check = data.videoGpsChecks?.find(result => result.videoFileId === videoFileId)
    const recheck = gpsRecheck?.datasetId === data.id && gpsRecheck.videoFileId === videoFileId ? gpsRecheck : null
    return gpsPollState(check?.status, count, recheck?.afterCount, recheck?.sawProgress)
  }
  const dataset = detail.data?.dataset ?? null
  const gpsReadCount = queryClient.getQueryState(datasetKey(datasetId))?.dataUpdateCount ?? 0
  useEffect(() => {
    if (!gpsRecheck || dataset?.id !== gpsRecheck.datasetId || detail.isError || gpsReadCount <= gpsRecheck.afterCount) return
    const status = dataset.videoGpsChecks?.find(check => check.videoFileId === gpsRecheck.videoFileId)?.status
    if (gpsPollState(status, gpsReadCount, gpsRecheck.afterCount, gpsRecheck.sawProgress) === 'complete') {
      setGpsRecheck(null)
    } else if ((status === 'PENDING' || status === 'SYSTEM_RETRY') && !gpsRecheck.sawProgress) {
      setGpsRecheck({ ...gpsRecheck, sawProgress: true })
    }
  }, [dataset, detail.isError, gpsReadCount, gpsRecheck])
  const etag = detail.data?.etag ?? ''
  const [readingCoverage, setReadingCoverage] = useState(false)
  const [coverageResult, setCoverage] = useState<DatasetCoverage | null>(null)
  const [assessmentResult, setAssessment] = useState<AssessmentView | null>(null)
  const coverage = coverageResult?.datasetId === dataset?.id ? coverageResult : null
  const assessment = assessmentResult?.datasetId === dataset?.id ? assessmentResult : null
  const [sourceAssessment, setSourceAssessment] = useState<AssessmentView | null>(null)
  const [sourceAssessmentError, setSourceAssessmentError] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [fileId, setFileId] = useState('')
  const [fromMs, setFromMs] = useState('0')
  const [toMs, setToMs] = useState('5000')
  const [reason, setReason] = useState('')
  const [baselineReason, setBaselineReason] = useState('')
  const [lockPick, setLockPick] = useState<Record<string, boolean>>({})
  const [current, setCurrent] = useState<{
    assessment: AssessmentView
    entries: Record<string, { selectionId: string; datasetId: string }>
  } | null>(null)
  const [jobId, setJobId] = useState('')
  const [jobIdError, setJobIdError] = useState('')
  const [job, setJob] = useState<ProcessingJob | null>(null)
  const [jobReason, setJobReason] = useState('')
  const [workPackage, setWorkPackage] = useState<{
    dueAt?: string
    accessPoint?: SurveyAccessPoint | null
    geometryRefs?: { routeVersionId: string; segmentSetId: string; segmentIds: string[] }[]
  } | null>(null)
  const [dsList, setDsList] = useState<DatasetListItem[] | null>(null)
  const [dsNext, setDsNext] = useState<string | null>(null)
  const [aiStage, setAiStage] = useState<'VIDEO_ANALYSIS' | 'DUPLICATE_MATCHING'>('VIDEO_ANALYSIS')
  const [aiFixture, setAiFixture] = useState('')
  const [aiError, setAiError] = useState('') // lỗi POST ai-mock-runs hiện ngay tại form (code/reasonCode/step/field/recovery/correlationId)
  const [aiFixtures, setAiFixtures] = useState<string[]>([])
  const [aiGeometry, setAiGeometry] = useState('')
  const [jobList, setJobList] = useState<ProcessingJob[]>([])
  const [baselineId, setBaselineId] = useState('')
  const [baselineIdError, setBaselineIdError] = useState('')
  const [baselineInfo, setBaselineInfo] = useState('')
  const [mode, setMode] = useState<'MOCK' | 'REAL'>('MOCK')
  const [pre, setPre] = useState('')
  const [cfg, setCfg] = useState('')
  const [modelVersionId, setModelVersionId] = useState('')
  const [scopeIndex, setScopeIndex] = useState(0)
  const [lastRunId, setLastRunId] = useState('') // lần chạy AI vừa tạo (runId), để làm nổi bật trong AiRunTracker
  const [trackKey, setTrackKey] = useState(0)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    onSelectedDataset(dataset && dataset.id === dsList?.[0]?.id && !detail.isError ? dataset : null)
  }, [dataset, dsList, detail.isError, onSelectedDataset])
  useEffect(() => () => onSelectedDataset(null), [onSelectedDataset])

  useEffect(() => {
    if (gpsRecheck?.datasetId === dataset?.id) gpsPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [gpsRecheck, dataset?.id])

  const saving = ['assess', 'lock', 'create-job', 'retry', 'ai-run'].includes(busy)
  const assessmentDraft = !assessment && (reason.trim() || fromMs !== '0' || toMs !== '5000' ||
    fileId !== (sourceVideosOf(dataset?.sourceFiles ?? [])[0]?.fileId || '') ||
    rows.some(row => row.positionStatus !== 'UNKNOWN' || row.qualityStatus !== 'UNKNOWN' || row.coverageStatus !== 'UNKNOWN'))
  const guard = useSubmitGuard()
  const showToast = useToastStore(state => state.show)
  const notify = (text: string) => { setMessage(text); showToast('success', text, 'amber') }
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [formErrors, setFormErrors] = useState<FieldErrorMap<'reason' | 'baselineReason' | 'jobReason'>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  const fromMsNum = Number(fromMs)
  const toMsNum = Number(toMs)
  const msRangeError =
    (touched.fromMs || touched.toMs) &&
    (!fromMs.trim() || !toMs.trim() || !Number.isInteger(fromMsNum) || !Number.isInteger(toMsNum) || fromMsNum < 0 || toMsNum <= fromMsNum)
      ? 'Khoảng thời gian phải là số nguyên không âm và mốc kết thúc lớn hơn mốc bắt đầu.'
      : undefined
  const assessReasonError = formErrors.reason || (touched.reason ? (!reason.trim() ? 'Vui lòng nhập lý do đánh giá.' : reason.length > 2000 ? 'Lý do đánh giá tối đa 2.000 ký tự.' : undefined) : undefined)
  const baselineReasonError = formErrors.baselineReason || (touched.baselineReason ? (!baselineReason.trim() ? 'Vui lòng nhập lý do khóa baseline.' : baselineReason.length > 2000 ? 'Lý do khóa baseline tối đa 2.000 ký tự.' : undefined) : undefined)
  const retryReasonError = formErrors.jobReason || (touched.jobReason ? (!jobReason.trim() ? 'Vui lòng nhập lý do xử lý lại.' : jobReason.length > 1000 ? 'Lý do xử lý lại tối đa 1.000 ký tự.' : undefined) : undefined)

  const run = async (name: string, fn: () => Promise<void>) => {
    if (!guard.acquire()) return
    setBusy(name); setError(''); setMessage(''); setFormErrors({})
    if (name === 'assess' || name === 'lock') setGpsGateError('')
    try { await fn() } catch (e) {
      if (name === 'assess') setFormErrors(extractServerFieldErrors(e, { reason: ['reason'] }))
      else if (name === 'lock') setFormErrors(extractServerFieldErrors(e, { baselineReason: ['reason'] }))
      else if (name === 'retry') setFormErrors(extractServerFieldErrors(e, { jobReason: ['reason'] }))
      const { status, code } = normalizeAppError(e)
      if ((name === 'assess' || name === 'lock') && status === 409 &&
          (code === 'survey_gps_not_ready' || code === 'survey_gps_supplement_required')) {
        setGpsGateError(aiApiErrorText(e, code === 'survey_gps_not_ready' ? 'GPS chưa sẵn sàng.' : 'Bản nộp cần bay bổ sung.'))
        gpsPanel.current?.scrollIntoView({ block: 'nearest' })
        void detail.refetch({ cancelRefetch: false })
        return
      }
      const notice = e instanceof Error && e.message === evidenceRangeError ? evidenceRangeError : ({ load: 'Không đọc được bản nộp.', dsmore: 'Không tải được thêm bản nộp.', assess: 'Chưa xác nhận được kết quả lưu đánh giá.', lock: 'Chưa xác nhận được kết quả chọn mốc.', baseline: 'Không đọc được mốc tham chiếu.', jobs: 'Không đọc được danh sách xử lý.', job: 'Không đọc được thông tin xử lý.', retry: 'Chưa xác nhận được yêu cầu chạy lại.', wp: 'Không đọc được gói công việc.' } as Record<string, string>)[name] || 'Không hoàn tất được thao tác.'
      setError(notice); showToast('error', notice, 'amber')
    } finally { setBusy(''); guard.release() }
  }
  useEffect(() => {
    setGpsGateError('')
    setReadingCoverage(!!dataset)
    setCoverage(null)
    setAssessment(null)
    setRows([])
    setScopeIndex(0)
    setAiGeometry('')
    if (!dataset) return
    const d = dataset
    let current = true
    setFileId(sourceVideosOf(d.sourceFiles)[0]?.fileId || '') // chỉ mặc định theo video nguồn; telemetry/tệp khác phải do PM chọn
    setRows(d.scope.flatMap((s) => s.segmentIds.map((segmentId) => ({ routeVersionId: s.routeVersionId, segmentSetId: s.segmentSetId, segmentId, targetBand: s.targetBand, positionStatus: 'UNKNOWN' as Verdict, qualityStatus: 'UNKNOWN' as Verdict, coverageStatus: 'UNKNOWN' as Verdict }))))
    async function readCoverage() {
      const value = await surveyDatasetService.coverage(d.id)
      if (current) setCoverage(value)
      if (value.assessmentId && current) {
        const saved = await surveyDatasetService.assessment(d.id, value.assessmentId)
        if (current) setAssessment(saved)
      }
    }
    void readCoverage()
      .catch(() => { if (current) setError('Không đọc được độ phủ hoặc đánh giá của bản nộp.') })
      .finally(() => { if (current) setReadingCoverage(false) })
    return () => { current = false }
  }, [dataset?.id, authEpoch]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = () => run('load', async () => {
    const result = await detail.refetch({ cancelRefetch: false })
    if (result.isError) throw result.error
    if (!result.data) return
    const d = result.data.dataset
    const value = await surveyDatasetService.coverage(d.id)
    setCoverage(value)
    setAssessment(value.assessmentId ? await surveyDatasetService.assessment(d.id, value.assessmentId) : null)
  })
  useEffect(() => {
    setSourceAssessment(null)
    setSourceAssessmentError('')
    if (!linkedAssessmentId || !linkedDatasetId || dataset?.id !== linkedDatasetId || datasetId !== linkedDatasetId) return
    let current = true
    surveyDatasetService.assessment(linkedDatasetId, linkedAssessmentId)
      .then(result => { if (current) setSourceAssessment(result) })
      .catch(() => { if (current) setSourceAssessmentError('Không đọc được đánh giá từ thông báo.') })
    return () => { current = false }
  }, [dataset?.id, datasetId, linkedAssessmentId, linkedDatasetId])
  // Tải danh sách bản nộp khi mở nhiệm vụ (và khi tải lại trang): mặc định mở bản đầu tiên.
  useEffect(() => {
    let alive = true
    setDsList(null); setDsNext(null); setDatasetId(''); setCoverage(null); setAssessment(null); setGpsRecheck(null)
    surveyDatasetService.listDatasets(record.id).then((p) => {
      if (!alive) return
      setDsList(p.items); setDsNext(p.nextCursor || null)
      const selectedId = linkedDatasetId || p.items[0]?.id
      if (selectedId) setDatasetId(selectedId)
    }).catch((e) => { if (alive) { setDsList([]); setError('Không đọc được danh sách bản nộp.') } })
    return () => { alive = false }
  }, [record.id, linkedDatasetId, authEpoch]) // eslint-disable-line react-hooks/exhaustive-deps
  const more = () => run('dsmore', async () => { if (!dsNext) return; const p = await surveyDatasetService.listDatasets(record.id, dsNext); setDsList((l) => [...(l || []), ...p.items]); setDsNext(p.nextCursor || null) })
  const pick = (id: string) => {
    setError('')
    if (id !== datasetId) setGpsRecheck(null)
    setDatasetId(id)
  }
  const setRow = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const createAssessment = () => run('assess', async () => {
    if (!dataset) return
    const from = Number(fromMs), to = Number(toMs)
    if (!fileId || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from) throw new Error(evidenceRangeError)
    const items: AssessmentItem[] = rows.map((r) => ({ ...r, targetBand: r.targetBand, reason: reason.trim(), evidence: [{ fileId, fromMilliseconds: from, toMilliseconds: to }] }))
    const created = await surveyDatasetService.createAssessment(dataset.id, etag, items)
    setAssessment(created)
    setCoverage(await surveyDatasetService.coverage(dataset.id))
    notify('Đã tạo đánh giá bộ dữ liệu.')
  })
  // Điều kiện khóa baseline theo BE: phương pháp pm-evidence-review.v1 và CẢ BA kết quả (vị trí, chất lượng, độ phủ) của đúng đoạn/dải đều PASS.
  const eligibility = (a: AssessmentItem) => {
    const bad = [a.positionStatus !== 'PASS' && `vị trí ${VERDICT_LABEL[a.positionStatus]}`, a.qualityStatus !== 'PASS' && `chất lượng ${VERDICT_LABEL[a.qualityStatus]}`, a.coverageStatus !== 'PASS' && `độ phủ ${VERDICT_LABEL[a.coverageStatus]}`].filter(Boolean) as string[]
    if (assessment?.methodVersion !== 'pm-evidence-review.v1') bad.unshift('phương pháp đánh giá chưa phù hợp')
    return { ok: bad.length === 0, reason: bad.join(', ') }
  }
  const key = (a: { segmentSetId: string; segmentId: string; targetBand: string }) =>
    JSON.stringify([a.segmentSetId, a.segmentId, a.targetBand])
  const lockDraft = assessment?.items.some(item => (lockPick[key(item)] ?? eligibility(item).ok) !== eligibility(item).ok)
  const processingDraft = pre.trim() || cfg.trim() || modelVersionId.trim() || mode !== 'MOCK' || aiStage !== 'VIDEO_ANALYSIS' || aiFixture.trim()
  useCaseNavigationState(!!dataset && !!(assessmentDraft || lockDraft || baselineReason.trim() || jobReason.trim() || processingDraft), saving)
  useEffect(() => {
    setCurrent(null)
    if (!assessment) { setLockPick({}); return }
    const controller = new AbortController()
    setLockPick(Object.fromEntries(assessment.items.map((a) => [key(a), eligibility(a).ok])))
    const setIds = Array.from(new Set(assessment.items.map((a) => a.segmentSetId)))
    Promise.all(setIds.map(async segmentSetId => {
      const results = await surveyDatasetService.currentBaselines(record.projectId, segmentSetId, controller.signal)
      return results.map(result => [key({ ...result, segmentSetId }), result] as const)
    })).then(lists => {
      if (!controller.signal.aborted) setCurrent({ assessment, entries: Object.fromEntries(lists.flat()) })
    }).catch(() => {
      if (!controller.signal.aborted) setError('Không đọc được mốc tham chiếu hiện tại.')
    })
    return () => controller.abort()
  }, [assessment, authEpoch, record.projectId]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickedItems = assessment ? assessment.items.filter((a) => lockPick[key(a)] && eligibility(a).ok) : []
  const notLatest = !!dsList && dsList.length > 0 && datasetId !== dsList[0].id
  const lock = () => run('lock', async () => {
    if (!dataset || !assessment) return
    const locked = await surveyDatasetService.lockBaseline(record.projectId, dataset, assessment.id, baselineReason, pickedItems) as { id?: string }
    if (useAuthStore.getState().authEpoch !== authEpoch) return
    void queryClient.invalidateQueries({ queryKey: surveyBaselineKey(authEpoch, record.projectId) })
    if (locked?.id) setBaselineId(locked.id)
    notify('Đã cập nhật mốc tham chiếu.')
    setAssessment((x) => (x ? { ...x } : x)) // nạp lại baseline hiện hành sau khi khóa
  })
  const readBaseline = () => {
    const trimmed = baselineId.trim()
    if (!trimmed) { setBaselineIdError('Vui lòng nhập mã lần khóa baseline.'); return }
    if (!isValidUuid(trimmed)) { setBaselineIdError('Mã lần khóa baseline phải đúng định dạng UUID.'); return }
    setBaselineIdError('')
    return run('baseline', async () => {
      const v = await surveyDatasetService.baselineView(record.projectId, trimmed)
      setBaselineInfo(`Mốc tham chiếu · ${v.items.length} phân đoạn · ${dt(v.selectedAt)}`)
    })
  }
  const listJobs = () => run('jobs', async () => { setJobList(await surveyDatasetService.jobs(record.projectId)) })
  const readJob = () => {
    const trimmed = jobId.trim()
    if (!trimmed) { setJobIdError('Vui lòng nhập mã xử lý.'); return }
    if (!isValidUuid(trimmed)) { setJobIdError('Mã xử lý phải đúng định dạng UUID.'); return }
    setJobIdError('')
    return run('job', async () => { const r = await surveyDatasetService.job(trimmed); setJob(r.job) })
  }
  const createJob = () => run('create-job', async () => {
    if (!dataset) return
    const created = await surveyDatasetService.createJob(dataset, { scopeIndex, mode, preprocessingVersion: pre, configVersion: cfg, modelVersionId })
    setJobId(created.id || ''); notify('Đã nhận yêu cầu xử lý.')
    if (created.id) setJob((await surveyDatasetService.job(created.id)).job)
  })
  const retry = () => run('retry', async () => {
    if (job?.id !== jobId) return
    const result = await surveyDatasetService.retryJob(jobId, jobReason)
    if (useAuthStore.getState().authEpoch !== authEpoch) return
    if (result.kind === 'gps-recheck') {
      const key = datasetKey(result.datasetId)
      await queryClient.cancelQueries({ queryKey: key, exact: true })
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      setGpsRecheck({
        ...result,
        afterCount: queryClient.getQueryState(key)?.dataUpdateCount ?? 0,
        sawProgress: false,
      })
      if (result.datasetId === datasetId) void detail.refetch({ cancelRefetch: false })
      else setDatasetId(result.datasetId)
      notify('Đã yêu cầu kiểm tra lại GPS của video nguồn.')
      return
    }
    setJob((await surveyDatasetService.job(jobId)).job); notify('Đã yêu cầu xử lý lại.')
  })

  const cls = 'rg-field w-full'
  const dt = (v?: string | null) => (v ? new Date(v).toLocaleString('vi-VN') : '—')
  return (
    <PanelShell icon={<Database aria-hidden="true" size={18} />} title="Bộ dữ liệu khảo sát của nhiệm vụ" className="mt-4" data-testid="survey-dataset-panel"
      actions={<PanelButton disabled={!!busy} loading={busy === 'wp'} onClick={() => { void run('wp', async () => { const w = await surveyDatasetService.workPackage(record.id); setWorkPackage({ dueAt: w.dueAt, accessPoint: w.accessPoint ?? null, geometryRefs: w.geometryRefs }) }) }}>{busy === 'wp' ? 'Đang đọc…' : 'Xem gói công việc'}</PanelButton>}>
      {workPackage && (() => {
        const apInfo = formatAccessPointDisplay(workPackage.accessPoint)
        const refCount = workPackage.geometryRefs?.length ?? 0
        const segCount = (workPackage.geometryRefs || []).reduce((n, g) => n + g.segmentIds.length, 0)
        return (
          <div className="rg-alert bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--foreground)] items-start">
            <Archive aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0 mt-0.5" />
            <div data-testid="work-package-info" className="min-w-0 flex-1 space-y-1 text-xs break-words">
              <div>
                Gói công việc: hạn {workPackage.dueAt ? new Date(workPackage.dueAt).toLocaleString('vi-VN') : '—'} · {refCount} tham chiếu hình học ({segCount} phân đoạn)
              </div>
              <div data-testid="work-package-access-point" className="flex flex-wrap items-center gap-1.5 text-[var(--text-secondary)]">
                <MapPin aria-hidden="true" size={14} className="text-[#7C3AED] shrink-0" />
                <span className="font-medium text-[var(--foreground)]">Điểm tiếp cận:</span>
                {apInfo.status === 'present' ? (
                  <span className="font-mono tabular-nums text-[var(--foreground)]">
                    Vĩ độ {apInfo.latText} · Kinh độ {apInfo.lonText}
                    <span className="font-sans text-[var(--text-muted)] ml-1">({apInfo.sourceText})</span>
                  </span>
                ) : (
                  <span className={apInfo.status === 'invalid' ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}>
                    {apInfo.text}
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      })()}
      <div className="space-y-2" data-testid="dataset-list">
        {dsList === null && <Loading>Đang tải danh sách bản nộp…</Loading>}
        {dsList && dsList.length === 0 && !error && <Empty icon={<FolderX aria-hidden="true" size={18} className="text-[var(--accent-ink)] shrink-0" />}>Chưa có bộ dữ liệu cho nhiệm vụ này.</Empty>}
        {dsList && dsList.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[16rem] flex-1">
              <RgSelect
                label="Bản nộp bộ dữ liệu"
                aria-label="Bản nộp bộ dữ liệu"
                value={datasetId}
                disabled={!!busy}
                onValueChange={pick}
                options={[
                  ...(gpsRecheck && !dsList.some(row => row.id === gpsRecheck.datasetId) && gpsRecheck.datasetId !== linkedDatasetId
                    ? [{ value: gpsRecheck.datasetId, label: 'Bản nộp đang được kiểm lại GPS' }]
                    : []),
                  ...(linkedDatasetId && !dsList?.some(row => row.id === linkedDatasetId)
                    ? [{ value: linkedDatasetId, label: 'Bản nộp từ thông báo' }]
                    : []),
                  ...dsList.map((d) => ({
                    value: d.id,
                    label: `Bản ${d.versionNo} · ${d.submittedAt ? new Date(d.submittedAt).toLocaleString('vi-VN') : '—'} · ${surveyDetailLabel(d.integrityStatus)}${d.assessmentId ? ' · đã đánh giá' : ''}`,
                  })),
                ]}
              />
            </div>
            {dsNext && <PanelButton disabled={!!busy} loading={busy === 'dsmore'} onClick={() => { void more() }}>{busy === 'dsmore' ? 'Đang tải…' : 'Tải thêm bản nộp'}</PanelButton>}
            <PanelButton disabled={!!busy || !datasetId || detail.isPending || readingCoverage} loading={busy === 'load'} onClick={() => { void load() }}>{busy === 'load' ? 'Đang đọc…' : 'Đọc lại bản đang chọn'}</PanelButton>
          </div>
        )}
      </div>
      <Feedback error={error} message={message} />
      {datasetId && detail.isPending && <Loading>Đang đọc bản nộp…</Loading>}
      {datasetId && detail.isError && !dataset && <Feedback error={aiApiErrorText(detail.error, 'Không đọc được bản nộp.')} />}
      {dataset && (
        <div className="space-y-3">
          <div className="rg-subcard">
            <KV items={[
              { k: 'Toàn vẹn', v: surveyDetailLabel(dataset.integrityStatus) },
              { k: 'Nộp lúc', v: dt(dataset.submittedAt) },
              { k: 'Tệp nguồn', v: dataset.sourceFiles.length },
            ]} />
          </div>
          <div className="rg-subcard">
            <SourceVideoPanel key={dataset.id} sourceFiles={dataset.sourceFiles} versionNo={dsList?.find((d) => d.id === dataset.id)?.versionNo} />
          </div>
          <div ref={gpsPanel} className="rg-subcard space-y-2" data-testid="dataset-video-gps">
            <SectionTitle icon={<MapPin aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Kiểm tra GPS video nguồn</SectionTitle>
            <Feedback error={gpsGateError || (detail.isError ? aiApiErrorText(detail.error, 'Không cập nhật được kết quả GPS.') : undefined)} />
            {!sourceVideosOf(dataset.sourceFiles).length && <Empty icon={<VideoOff aria-hidden="true" size={18} className="text-[var(--accent-ink)] shrink-0" />}>Bản nộp chưa có video nguồn.</Empty>}
            {sourceVideosOf(dataset.sourceFiles).map((video, index) => {
              const check = dataset.videoGpsChecks?.find(result => result.videoFileId === video.fileId)
              const gpsState = readGpsState(dataset, video.fileId, gpsReadCount)
              const checkingAgain = gpsRecheck?.datasetId === dataset.id && gpsRecheck.videoFileId === video.fileId &&
                gpsState === 'waiting' && !detail.isError
              const canSupplement = dataset.id === dsList?.[0]?.id && check?.status === 'SUPPLEMENT_REQUIRED' && !detail.isError && onRequestSupplement
              const statusTone = checkingAgain ? 'info' : check ? (GPS_TONE[check.status] ?? 'neutral') : 'neutral'
              const statusText = checkingAgain
                ? (detail.isFetching ? 'Đang đọc kết quả kiểm GPS mới…' : 'Đang chờ kết quả kiểm GPS mới…')
                : check ? GPS_STATUS[check.status] || 'Trạng thái GPS chưa được hỗ trợ' : 'Chưa có bản ghi kiểm tra GPS'
              return <div key={video.fileId} data-video-file-id={video.fileId} className="rg-row space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--foreground)]">Video nguồn #{index + 1}</span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]" title={video.fileId}>#{video.fileId.slice(0, 8)}</span>
                  </div>
                  <div role={check?.status === 'SYSTEM_ERROR' ? 'alert' : 'status'} aria-live="polite">
                    <Pill tone={statusTone}>{statusText}</Pill>
                  </div>
                </div>
                {!checkingAgain && check?.reasonCode && GPS_REASON[check.reasonCode] && (
                  <p className="text-xs text-[var(--text-secondary)]">{GPS_REASON[check.reasonCode]}</p>
                )}
                {check?.status === 'SYSTEM_ERROR' && detail.data?.correlationId && (
                  <p role="alert" className="font-mono text-[11px] text-[var(--danger)] break-all">Mã tham chiếu: {detail.data.correlationId}</p>
                )}
                {gpsState === 'limit' && !detail.isError && (
                  <div role="status" className="rg-alert rg-alert-warn flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <Clock aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                      <p className="min-w-0 text-xs">Đã tạm dừng tự cập nhật GPS. Bạn có thể đọc lại thủ công để kiểm tra kết quả mới.</p>
                    </div>
                    <PanelButton disabled={!!busy || detail.isFetching} onClick={() => { void load() }}>Kiểm tra lại GPS</PanelButton>
                  </div>
                )}
                {canSupplement && <div className="pt-0.5"><PanelButton onClick={onRequestSupplement}>Yêu cầu bay bổ sung</PanelButton></div>}
              </div>
            })}
            {gpsRecheck?.datasetId === dataset.id && !sourceVideosOf(dataset.sourceFiles).some(video => video.fileId === gpsRecheck.videoFileId) &&
              <Feedback error="Video cần kiểm lại GPS không thuộc danh sách video nguồn của bản nộp." />}
          </div>
          <div className="rg-subcard" data-testid="dataset-coverage">
            <SectionTitle icon={<ChartPie aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Độ phủ</SectionTitle>
            {readingCoverage && <Loading>Đang đọc độ phủ và đánh giá…</Loading>}
            <div className="space-y-1.5">
              {coverage?.items.map((c, i) => (
                <div key={i} className="grid grid-cols-12 items-center gap-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2">
                  <span className="col-span-12 sm:col-span-3 font-semibold text-[var(--foreground)]">{BAND_LABEL[c.scope.targetBand] || c.scope.targetBand}:</span>
                  <span className="col-span-4 sm:col-span-3">vị trí <b className="font-mono">{surveyDetailLabel(c.positionCoverage)}</b></span>
                  <span className="col-span-4 sm:col-span-3">chất lượng <b className="font-mono">{surveyDetailLabel(c.qualityCoverage)}</b></span>
                  <span className="col-span-4 sm:col-span-3">tổng <b className="font-mono">{surveyDetailLabel(c.overallCoverage)}</b></span>
                  {c.reasons?.length ? <span className="col-span-12 text-[var(--text-secondary)]">{c.reasons.map(surveyDetailLabel).join(' · ')}</span> : null}
                </div>
              ))}
            </div>
          </div>
          {datasetId === linkedDatasetId && linkedAssessmentId && sourceAssessmentError && <Feedback error={sourceAssessmentError} />}
          {datasetId === linkedDatasetId && sourceAssessment?.id === linkedAssessmentId && <div className="rg-subcard">
            <SectionTitle icon={<ListChecks aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Đánh giá từ thông báo</SectionTitle>
            {sourceAssessment.reviewedAt && <p>{new Date(sourceAssessment.reviewedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
            {sourceAssessment.items.map((item, index) => <p className="rg-row" key={index}>
              {BAND_LABEL[item.targetBand] || 'Dải khảo sát'} · Vị trí {VERDICT_LABEL[item.positionStatus]} · Chất lượng {VERDICT_LABEL[item.qualityStatus]} · Độ phủ {VERDICT_LABEL[item.coverageStatus]}
            </p>)}
          </div>}
          {assessment ? (
            <div className="rg-subcard" data-testid="dataset-assessment">
              <SectionTitle icon={<ListChecks aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Đánh giá bộ dữ liệu · {assessment.reviewedAt ? new Date(assessment.reviewedAt).toLocaleString('vi-VN') : ''}</SectionTitle>
              {notLatest && <div className="rg-alert rg-alert-warn"><TriangleAlert aria-hidden="true" size={16} /><p role="note" className="min-w-0" data-testid="not-latest-warning">Bạn đang chọn bản nộp không phải bản mới nhất (bản mới nhất: {dsList![0].versionNo}). BE vẫn cho khóa baseline từ bản này nếu đoạn/dải đủ điều kiện; bản mới không tự thay baseline đang áp dụng.</p></div>}
              <p className="font-semibold text-[var(--text-secondary)]">Chọn đoạn/dải để khóa baseline (chỉ đoạn/dải có đủ vị trí, chất lượng, độ phủ = Đạt)</p>
              <div className="space-y-1.5">
                {assessment.items.map((a, i) => { const el = eligibility(a); const cur = current?.assessment === assessment ? current.entries[key(a)] : undefined; return (
                  <div key={i} className="rg-row flex flex-wrap items-start gap-2" data-testid="baseline-candidate">
                    <div className="min-w-0 flex-1 break-words">
                      <RgCheckbox
                        disabled={!!busy || !el.ok}
                        checked={!!lockPick[key(a)] && el.ok}
                        onCheckedChange={() => setLockPick((p) => ({ ...p, [key(a)]: !p[key(a)] }))}
                        label={`${surveySegmentLabel(description, a)} · ${BAND_LABEL[a.targetBand] || a.targetBand}: vị trí ${VERDICT_LABEL[a.positionStatus]} · chất lượng ${VERDICT_LABEL[a.qualityStatus]} · độ phủ ${VERDICT_LABEL[a.coverageStatus]} — ${a.reason}`}
                      />
                    </div>
                    {!el.ok && <span className="rg-pill rg-pill-bad whitespace-normal leading-snug">Không đủ điều kiện khóa: {el.reason}</span>}
                    {cur && <span className="rg-pill rg-pill-info whitespace-normal leading-snug">{cur.datasetId === dataset?.id ? 'Bản nộp này đang được chọn làm mốc' : 'Đã có mốc tham chiếu; thao tác này sẽ thay thế mốc hiện tại'}</span>}
                  </div>) })}
              </div>
              <RgTextarea
                aria-label="Lý do khóa baseline"
                label="Lý do khóa baseline"
                required
                description="Tối đa 2.000 ký tự."
                error={baselineReasonError}
                rows={2}
                maxLength={2000}
                disabled={!!busy}
                value={baselineReason}
                onBlur={() => setTouched(p => ({ ...p, baselineReason: true }))}
                onValueChange={(v) => { setBaselineReason(v); if (formErrors.baselineReason) setFormErrors(p => ({ ...p, baselineReason: undefined })) }}
                placeholder="Lý do khóa baseline"
              />
              <div className="rg-footer">
                <PanelButton variant="primary" disabled={!!busy || !baselineReason.trim() || pickedItems.length === 0} loading={busy === 'lock'} onClick={() => { void lock() }}>{busy === 'lock' ? 'Đang gửi…' : `Khóa baseline (${pickedItems.length} đoạn/dải)`}</PanelButton>
              </div>
              <div className="flex items-end gap-2 border-t border-[var(--border)] pt-3">
                <div className="flex-1">
                  <span className="rg-label">Mã lần khóa baseline</span>
                  <input aria-label="Mã lần khóa baseline" aria-invalid={Boolean(baselineIdError)} aria-describedby={baselineIdError ? 'baseline-id-error' : undefined} disabled={!!busy} value={baselineId} onChange={(e) => { setBaselineId(e.target.value); if (baselineIdError) setBaselineIdError('') }} placeholder="Mã lần khóa baseline (GUID)" className={`${cls} font-mono`} />
                  {baselineIdError && <small id="baseline-id-error" role="alert" className="block text-[var(--danger)] mt-1">{baselineIdError}</small>}
                </div>
                <PanelButton className="whitespace-nowrap" disabled={!!busy || !baselineId.trim()} onClick={() => { void readBaseline() }}>Xem lần khóa</PanelButton>
              </div>
              {baselineInfo && <p data-testid="baseline-view" className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2 break-words">{baselineInfo}</p>}
            </div>
          ) : (
            <div className="rg-subcard" data-testid="dataset-assessment-form">
              <SectionTitle icon={<ClipboardCheck aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Tạo đánh giá bộ dữ liệu</SectionTitle>
              <div className="hidden sm:grid grid-cols-12 gap-2 px-2 rg-label !mb-0">
                <span className="col-span-3">Phân đoạn</span><span className="col-span-3">Vị trí</span><span className="col-span-3">Chất lượng</span><span className="col-span-3">Độ phủ</span>
              </div>
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-2 py-1.5 transition-colors hover:bg-[var(--surface-muted)]">
                  <span className="col-span-12 sm:col-span-3 min-w-0 break-words font-semibold text-[var(--foreground)]">{surveySegmentLabel(description, r)} · {BAND_LABEL[r.targetBand] || r.targetBand}</span>
                  {(['positionStatus', 'qualityStatus', 'coverageStatus'] as const).map((k) => (
                    <div key={k} className="col-span-4 sm:col-span-3">
                      <RgSelect
                        hideLabel
                        aria-label={`${k === 'positionStatus' ? 'Vị trí' : k === 'qualityStatus' ? 'Chất lượng' : 'Độ phủ'} · ${surveySegmentLabel(description, r)} · ${BAND_LABEL[r.targetBand] || r.targetBand}`}
                        disabled={!!busy}
                        value={r[k]}
                        onValueChange={(v) => setRow(i, { [k]: v as Verdict })}
                        options={(Object.keys(VERDICT_LABEL) as Verdict[]).map((v) => ({ value: v, label: VERDICT_LABEL[v] }))}
                      />
                    </div>
                  ))}
                </div>
              ))}
              <div className="rg-grid">
                <Field label="Tệp bằng chứng" required span="col-span-12 md:col-span-6">
                  <RgSelect
                    hideLabel
                    aria-label="Tệp bằng chứng"
                    placeholder="Chọn tệp bằng chứng"
                    disabled={!!busy}
                    value={fileId}
                    onValueChange={setFileId}
                    options={dataset.sourceFiles.map((f) => ({
                      value: f.fileId,
                      label: `${f.purpose === 'SURVEY_VIDEO' ? 'Video nguồn' : f.purpose === 'SURVEY_TELEMETRY' ? 'Dữ liệu hành trình' : 'Tệp bằng chứng'} · ${formatMediaLabel(f.mediaType)}`,
                    }))}
                  />
                </Field>
                <Field label="Từ mili-giây" required error={msRangeError} span="col-span-6 md:col-span-3"><input aria-label="Từ mili-giây" aria-invalid={Boolean(msRangeError) || undefined} inputMode="numeric" disabled={!!busy} value={fromMs} onBlur={() => setTouched(p => ({ ...p, fromMs: true }))} onChange={(e) => setFromMs(e.target.value)} className={`${cls} font-mono`} /></Field>
                <Field label="Đến mili-giây" required span="col-span-6 md:col-span-3"><input aria-label="Đến mili-giây" aria-invalid={Boolean(msRangeError) || undefined} inputMode="numeric" disabled={!!busy} value={toMs} onBlur={() => setTouched(p => ({ ...p, toMs: true }))} onChange={(e) => setToMs(e.target.value)} className={`${cls} font-mono`} /></Field>
                <Field label="Lý do đánh giá" required hint="Tối đa 2.000 ký tự." error={assessReasonError}><textarea aria-label="Lý do đánh giá" aria-invalid={Boolean(assessReasonError) || undefined} rows={2} maxLength={2000} disabled={!!busy} value={reason} onBlur={() => setTouched(p => ({ ...p, reason: true }))} onChange={(e) => { setReason(e.target.value); if (formErrors.reason) setFormErrors(p => ({ ...p, reason: undefined })) }} placeholder="Lý do đánh giá" className={cls} /></Field>
              </div>
              <div className="rg-footer">
                <PanelButton variant="primary" disabled={!!busy || !coverage || readingCoverage || !!coverage.assessmentId || !rows.length || !reason.trim() || !fileId} loading={busy === 'assess'} onClick={() => { void createAssessment() }}>{busy === 'assess' ? 'Đang gửi…' : 'Lưu đánh giá'}</PanelButton>
              </div>
            </div>
          )}
          {Boolean(false) && <><div className="rg-subcard" data-testid="processing-job-create">
            <SectionTitle icon={<Cpu aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Tạo job xử lý AI</SectionTitle>
            <div className="rg-grid">
              <Field label="Phạm vi xử lý" span="col-span-12 md:col-span-6">
                <select aria-label="Phạm vi xử lý" disabled={!!busy} value={scopeIndex} onChange={(e) => { setScopeIndex(Number(e.target.value)); setAiGeometry('') }} className={cls}>
                  {dataset.scope.map((s, i) => (<option key={i} value={i}>{BAND_LABEL[s.targetBand] || s.targetBand} · {s.segmentIds.length} phân đoạn</option>))}
                </select>
              </Field>
              <Field label="Chế độ xử lý" span="col-span-12 md:col-span-6">
                <select aria-label="Chế độ xử lý" disabled={!!busy} value={mode} onChange={(e) => setMode(e.target.value as 'MOCK' | 'REAL')} className={cls}><option value="MOCK">MOCK</option><option value="REAL">REAL</option></select>
              </Field>
              <Field label="Mã phiên bản mô hình"><input aria-label="Mã phiên bản mô hình" disabled={!!busy} value={modelVersionId} onChange={(e) => setModelVersionId(e.target.value)} placeholder="modelVersionId (GUID)" className={`${cls} font-mono`} /></Field>
              <Field label="Phiên bản tiền xử lý" span="col-span-12 md:col-span-6"><input aria-label="Phiên bản tiền xử lý" disabled={!!busy} value={pre} onChange={(e) => setPre(e.target.value)} placeholder="preprocessingVersion" className={cls} /></Field>
              <Field label="Phiên bản cấu hình" span="col-span-12 md:col-span-6"><input aria-label="Phiên bản cấu hình" disabled={!!busy} value={cfg} onChange={(e) => setCfg(e.target.value)} placeholder="configVersion" className={cls} /></Field>
            </div>
            <div className="rg-footer">
              <PanelButton variant="primary" disabled={!!busy || !pre.trim() || !cfg.trim() || !modelVersionId.trim()} loading={busy === 'create-job'} onClick={() => { void createJob() }}>{busy === 'create-job' ? 'Đang gửi…' : 'Tạo job xử lý'}</PanelButton>
            </div>
          </div>
          <div className="rg-subcard" data-testid="ai-run-create">
            <SectionTitle icon={<Bot aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Chạy AI mock trên bộ dữ liệu</SectionTitle>
            <p className="text-slate-500">Dùng phạm vi, mô hình, phiên bản tiền xử lý và cấu hình đã nhập ở khung trên.</p>
            <div className="rg-grid">
              <Field label="Giai đoạn AI" span="col-span-12 md:col-span-4"><select aria-label="Giai đoạn AI" disabled={!!busy} value={aiStage} onChange={(e) => setAiStage(e.target.value as 'VIDEO_ANALYSIS' | 'DUPLICATE_MATCHING')} className={cls}><option value="VIDEO_ANALYSIS">VIDEO_ANALYSIS</option><option value="DUPLICATE_MATCHING">DUPLICATE_MATCHING</option></select></Field>
              <Field label="Phiên bản fixture" span="col-span-12 md:col-span-4"><input aria-label="Phiên bản fixture" list="ai-fixtures" disabled={!!busy} value={aiFixture} onChange={(e) => setAiFixture(e.target.value)} placeholder="fixtureVersion" className={cls} /></Field>
              <Field label="Phiên bản hình học kỳ vọng" span="col-span-12 md:col-span-4"><input aria-label="Phiên bản hình học kỳ vọng" readOnly value={aiGeometry} placeholder="Đọc từ BE theo phạm vi đã chọn" className={cls} /></Field>
            </div>
            {aiError && <p role="alert" data-testid="ai-run-create-error" className="rg-alert rg-alert-error text-xs break-words">{aiError}</p>}
            <datalist id="ai-fixtures">{aiFixtures.map((f) => (<option key={f} value={f} />))}</datalist>
            <div className="rg-footer">
              <PanelButton disabled={!!busy || !dataset.scope[scopeIndex]} loading={busy === 'hints'} onClick={() => { void run('hints', async () => { const h = await surveyDatasetService.aiRunHints(record.projectId, dataset.scope[scopeIndex]); setAiFixtures(h.fixtures); setAiGeometry(h.geometryVersion); setMessage('Đã đọc phiên bản hình học của phạm vi đã chọn từ BE.') }) }}>{busy === 'hints' ? 'Đang lấy…' : 'Đọc phiên bản hình học và fixture'}</PanelButton>
              <PanelButton variant="primary" disabled={!!busy || !pre.trim() || !cfg.trim() || !modelVersionId.trim() || !aiFixture.trim() || !dataset.scope[scopeIndex]} loading={busy === 'ai-run'} onClick={() => { void run('ai-run', async () => { setAiError(''); try { const r = await surveyDatasetService.createAiRun(record.projectId, dataset, { scopeIndex, stage: aiStage, modelVersionId, preprocessingVersion: pre, configVersion: cfg, fixtureVersion: aiFixture }); setLastRunId(r.id); setTrackKey((n) => n + 1); setMessage(`Đã tạo lần chạy AI (runId ${r.id}, trạng thái ${r.status || '—'}). Theo dõi ngay bên dưới.`) } catch (e) { setAiError(aiApiErrorText(e, 'Không tạo được lần chạy AI (POST ai-mock-runs)')) } }) }}>{busy === 'ai-run' ? 'Đang gửi…' : 'Chạy AI mock'}</PanelButton>
            </div>
          </div></>}
            <AiRunTracker projectId={record.projectId} taskId={record.id} datasetId={dataset.id} refreshKey={trackKey} highlightRunId={lastRunId}
              gpsPassedKey={(dataset.videoGpsChecks ?? []).filter(check => check.status === 'PASSED').map(check => check.videoFileId).sort().join(',')}
              onViewJob={(id) => { setJobId(id); void run('job', async () => { setJob((await surveyDatasetService.job(id)).job) }) }} />
        </div>
      )}
      <div className="rg-subcard" data-testid="processing-job-view">
        <SectionTitle icon={<Activity aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Theo dõi xử lý</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <PanelButton disabled={!!busy} loading={busy === 'jobs'} onClick={() => { void listJobs() }}>{busy === 'jobs' ? 'Đang tải…' : 'Danh sách xử lý của dự án'}</PanelButton>
        </div>
        {jobList.length > 0 && <div data-testid="job-list" className="space-y-1">{jobList.map((j) => (<button key={j.id} type="button" onClick={() => setJobId(j.id)} className={`rg-row block w-full text-left text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${jobId === j.id ? '!border-[var(--accent)]' : ''}`}>{surveyDetailLabel(j.jobType)} · {surveyDetailLabel(j.status)} · lần {j.attemptNumber ?? '—'}</button>))}</div>}
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">Nâng cao: tra cứu mã xử lý thủ công</summary>
          <div className="flex items-end gap-2 mt-2">
            <div className="flex-1">
              <span className="rg-label">Mã xử lý</span>
              <input aria-label="Mã job xử lý" aria-invalid={Boolean(jobIdError)} aria-describedby={jobIdError ? 'job-id-error' : undefined} disabled={!!busy} value={jobId} onChange={(e) => { setJobId(e.target.value); if (jobIdError) setJobIdError('') }} placeholder="Mã xử lý (UUID)" className={`${cls} font-mono`} />
              {jobIdError && <small id="job-id-error" role="alert" className="block text-[var(--danger)] mt-1">{jobIdError}</small>}
            </div>
            <PanelButton className="whitespace-nowrap" disabled={!!busy || !jobId.trim()} loading={busy === 'job'} onClick={() => { void readJob() }}>{busy === 'job' ? 'Đang đọc…' : 'Đọc thông tin xử lý'}</PanelButton>
          </div>
        </details>
        {jobId && job?.id !== jobId && <PanelButton disabled={!!busy} loading={busy === 'job'} onClick={() => { void readJob() }}>Đọc thông tin xử lý đang chọn</PanelButton>}
        {job?.id === jobId && (
          <div className="space-y-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] p-3">
            <KV items={[
              { k: 'Trạng thái', v: <Pill tone={/FAIL|ERROR/i.test(String(job.status)) ? 'bad' : /SUCCE|DONE|COMPLET/i.test(String(job.status)) ? 'ok' : 'info'}>{surveyDetailLabel(job.status)}</Pill> },
              { k: 'Loại', v: surveyDetailLabel(job.jobType) },
              { k: 'Lần chạy', v: job.attemptNumber ?? '—' },
              ...(job.resultId ? [{ k: 'Kết quả', v: 'Đã có kết quả' }] : []),
            ]} />
            <Field label="Lý do xử lý lại" required hint="Tối đa 1.000 ký tự." error={retryReasonError}><textarea aria-label="Lý do xử lý lại" aria-invalid={Boolean(retryReasonError) || undefined} rows={2} maxLength={1000} disabled={!!busy} value={jobReason} onBlur={() => setTouched(p => ({ ...p, jobReason: true }))} onChange={(e) => { setJobReason(e.target.value); if (formErrors.jobReason) setFormErrors(p => ({ ...p, jobReason: undefined })) }} placeholder="Lý do chạy lại" className={cls} /></Field>
            <div className="rg-footer"><PanelButton variant="primary" disabled={!!busy || !jobReason.trim() || jobReason.length > 1000} loading={busy === 'retry'} onClick={() => { void retry() }}>{busy === 'retry' ? 'Đang gửi…' : 'Xử lý lại'}</PanelButton></div>
          </div>
        )}
      </div>
    </PanelShell>
  )
}
