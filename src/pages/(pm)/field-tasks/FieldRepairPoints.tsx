import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { EmptyState, ErrorState } from '@/components/ui/StateBlocks'
import { FIELD_OBSERVATION_STATE_LABEL, formatObservationReasonCode, type FieldObservationState } from '@/api/services/fieldObservationService'
import { measurementEnumLabel } from '@/api/services/fieldMeasurementTypes'
import { pointPath, unifiedError, unifiedField, type Point, type PointEntry } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, FieldPhotoButton, fieldCode, fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

import { PointSourceCorrection } from './PointSourceCorrection'
import styles from './FieldRepairPoints.module.css'

export const pointStates: Record<string, string> = {
  NORMAL_REFERRED: 'Chuyển xét số đo NORMAL', RECORDED: 'Đã ghi nhận', ASSESSED: 'Đã đánh giá', IN_PROGRESS: 'Đang sửa',
  FINISHED: 'Đã ghi nhận kết thúc', PENDING_REVIEW: 'Chờ hậu kiểm', SUPPLEMENT_REQUIRED: 'Chờ bổ sung',
  INCIDENT_REVIEW: 'Xử lý sự cố', NORMAL_REQUIRED: 'Chuyển sang NORMAL', SOURCE_REJECTED: 'Nguồn bị từ chối', CONFIRMED: 'Đã xác nhận hoàn tất',
}
const entryLabels: Record<string, string> = {
  ASSESSMENT: 'Đánh giá điều kiện sửa', START: 'Bắt đầu sửa', FINISH: 'Kết thúc sửa', SUBMISSION: 'Nộp kết quả',
  REVIEWED: 'PM chấp nhận kết quả', SUPPLEMENT_REQUIRED: 'Yêu cầu bổ sung', INCIDENT: 'Báo sự cố',
  STOP_ORDER: 'Lệnh dừng', RESULT_REJECTED: 'Từ chối kết quả', DISPOSITION: 'Quyết định xử lý', CONFIRMED: 'Xác nhận hoàn tất',
}
const timeBasis: Record<string, string> = {
  NOT_STARTED: 'Chưa bắt đầu', ONLINE_SERVER_OBSERVED: 'Máy chủ quan sát trực tuyến',
  OFFLINE_UNCERTAIN: 'Thời gian hiện trường chưa được xác minh', MIXED_UNVERIFIED: 'Thời gian chưa xác minh do kết hợp nhiều chế độ',
}
type PointAction = 'ACCEPT' | 'REQUEST_SUPPLEMENT' | 'REJECT' | 'FINAL' | 'STOP' | 'DISPOSITION'
const actionTitles: Record<PointAction, string> = {
  ACCEPT: 'Chấp nhận kết quả', REQUEST_SUPPLEMENT: 'Yêu cầu bổ sung', REJECT: 'Từ chối kết quả',
  FINAL: 'Xác nhận hoàn tất', STOP: 'Dừng sửa tại điểm', DISPOSITION: 'Kết luận xử lý sự cố',
}
const actionRoutes: Record<PointAction, string> = {
  ACCEPT: 'reviews', REQUEST_SUPPLEMENT: 'reviews', REJECT: 'reviews', FINAL: 'final-confirmation',
  STOP: 'stop-orders', DISPOSITION: 'dispositions',
}
const sourceLabel = (value: string) => value === 'PENDING_PM' ? 'Nguồn chờ xác minh'
  : FIELD_OBSERVATION_STATE_LABEL[value as FieldObservationState] ?? 'Chưa xác định'
const pointLabel = (value: string) => pointStates[value] ?? 'Chưa xác định'
import { MeasurementReview, acceptedSource, referralLabels } from './MeasurementReview'

export function FieldRepairPoints({ projectId, taskId, queue }: { projectId: string; taskId?: string; queue?: 'sources' | 'referrals' }) {
  const [policy, setPolicy] = useState(true)
  const scope = useFieldScope()
  const [, , role] = scope
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState('')
  const [cursor, setCursor] = useState<string | undefined>()
  const [previous, setPrevious] = useState<(string | undefined)[]>([])
  const selected = taskId ? '' : params.get('pointId') ?? ''
  const isSupervisor = role === 'SUPERVISOR'
  const result = useQuery({
    queryKey: ['unified-points', ...scope, projectId, taskId, policy, queue, state, cursor],
    queryFn: async ({ signal }) => {
      const page = await unifiedField.points(projectId, { parentTaskId: taskId,
        ...(policy ? { flowVersion: 3, limit: 50 } : {}),
        state: isSupervisor ? 'CONFIRMED' : queue === 'referrals' ? 'NORMAL_REFERRED' : queue ? undefined : state || undefined, cursor }, signal)
      const items = page.items.filter(row => (!policy || row.flowVersion === 3 && row.authorityMode === 'PROJECT_POLICY') &&
        (!taskId || row.parentTaskId === taskId) && (!isSupervisor || row.state === 'CONFIRMED') &&
        (queue === 'sources' ? row.subjectKind === 'DISCOVERED_SOURCE' && row.sourceState === 'PENDING_PM' :
          queue === 'referrals' ? row.normalReferral && (!state || row.normalReferral.state === state) : true))
      return { ...page, items }
    },
    enabled: Boolean(projectId) && !selected && (role === 'PROJECT_MANAGER' || isSupervisor), retry: false,
  })
  if (!projectId) return null
  const select = (id?: string) => setParams(old => {
    const next = new URLSearchParams(old)
    if (id) next.set('pointId', id)
    else next.delete('pointId')
    return next
  })
  if (selected) return <PointDetail key={selected} projectId={projectId} pointId={selected} close={() => select()} />
  return <section className={fieldPanel} aria-label={taskId ? 'Điểm phát hiện trong nhiệm vụ' : 'Điểm sửa hiện trường'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{queue === 'sources' ? 'Nguồn phát sinh chờ xác minh' : queue === 'referrals' ? 'Hồ sơ đo chuyển NORMAL' : taskId ? 'Kết quả hiện trường theo điểm' : 'Điểm sửa hiện trường'}</h2>
      {!queue && <Button variant="secondary" onClick={() => { setPolicy(!policy); setState(''); setCursor(undefined); setPrevious([]) }}>{policy ? 'Xem điểm quy trình cũ' : 'Xem điểm theo chính sách'}</Button>}
      {!taskId && !isSupervisor && queue !== 'sources' && <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">{queue ? 'Kết quả xét đo' : 'Tiến độ sửa'} <select
        className="rg-field min-w-0 max-w-full"
        value={state} onChange={e => { setState(e.target.value); setCursor(undefined); setPrevious([]) }}>
        <option value="">Tất cả</option>
        {Object.entries(queue ? referralLabels : pointStates).filter(([key]) => policy || key !== 'NORMAL_REFERRED').map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
    </div>
    {result.isPending && <p role="status" className={fieldText}>Đang tải điểm hiện trường…</p>}
    {result.isError && <ErrorState message={unifiedError(result.error)} onRetry={() => void result.refetch()} />}
    {result.data && !result.data.items.length && <EmptyState title="Chưa có điểm trong phạm vi này" />}
    {!!result.data?.items.length && <div className={`${styles.list} overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border)]`}>
      <div className={styles.header} aria-hidden="true">
        <span>Điểm sửa</span>
        <span>Xác minh nguồn</span>
        <span>Trạng thái</span>
        <span className="text-right">Thao tác</span>
      </div>
      <ul className="rg-list-divide">
        {result.data.items.map(row => <li key={row.id} className={`${styles.row} hover:bg-[var(--rg-row-hover)]`}>
          <div className={`${styles.point} min-w-0`}>
            <strong title={row.id}>Điểm {fieldCode(row.id)}</strong>
            {!taskId && <p className="mt-0.5 text-xs text-[var(--text-secondary)]" title={row.parentTaskId}>
              Nhiệm vụ gốc {role === 'PROJECT_MANAGER' ? <Link className="font-semibold text-[var(--accent-ink)] underline"
                to={'/pm/field-tasks?' + new URLSearchParams({ projectId, taskId: row.parentTaskId })}>{fieldCode(row.parentTaskId)}</Link>
                : fieldCode(row.parentTaskId)}
            </p>}
          </div>
          <dl className="min-w-0 text-sm">
            <dt className={`${styles.label} text-xs text-[var(--text-secondary)]`}>Xác minh nguồn</dt>
            <dd className="break-words font-medium">{row.subjectKind === 'ASSIGNED_DEFECT' ? 'Lỗi đã giao' : sourceLabel(row.sourceState)}</dd>
          </dl>
          <dl className="min-w-0 text-sm">
            <dt className={`${styles.label} text-xs text-[var(--text-secondary)]`}>Trạng thái</dt>
            {row.normalReferral && <dd className="font-semibold">Crew đã nộp số đo</dd>}
            <dd className="break-words font-medium">{row.normalReferral ? referralLabels[row.normalReferral.state] : row.latestReviewId && row.state === 'PENDING_REVIEW' ? 'Chờ xác nhận hoàn tất' : pointLabel(row.state)}</dd>
          </dl>
          <div className={styles.action}>
            {role === 'PROJECT_MANAGER' && row.state === 'NORMAL_REFERRED' && queue !== 'referrals'
              ? <Link className="rg-btn" to={'/pm/defect-stock?' + new URLSearchParams({ projectId, tab: 'referrals', pointId: row.id })}>Xem số đo</Link>
              : taskId ? <Link className="rg-btn" to={'/pm/fast-track?' + new URLSearchParams({ projectId, pointId: row.id })}>Mở điểm</Link>
              : <Button variant="secondary" size="sm" onClick={() => select(row.id)}>Mở điểm</Button>}
          </div>
        </li>)}
      </ul>
    </div>}
    {(previous.length > 0 || result.data?.nextCursor) && <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" disabled={!previous.length} onClick={() => {
        setCursor(previous.at(-1)); setPrevious(previous.slice(0, -1))
      }}>Trang trước</Button>
      <Button variant="secondary" size="sm" disabled={!result.data?.nextCursor} onClick={() => {
        setPrevious([...previous, cursor]); setCursor(result.data?.nextCursor)
      }}>Trang sau</Button>
    </div>}
  </section>
}

function PointDetail({ projectId, pointId, close }: { projectId: string; pointId: string; close: () => void }) {
  const scope = useFieldScope()
  const client = useQueryClient()
  const isPm = scope[2] === 'PROJECT_MANAGER'
  const [correcting, setCorrecting] = useState(false)
  const [action, setAction] = useState<PointAction | null>(null)
  const [acknowledgments, setAcknowledgments] = useState<string[]>([])
  const [extraEntries, setExtraEntries] = useState<PointEntry[]>([])
  const [historyCursor, setHistoryCursor] = useState<string>()
  const [historyError, setHistoryError] = useState('')
  const [moreBusy, setMoreBusy] = useState(false)
  const point = useQuery({
    queryKey: ['unified-point', ...scope, projectId, pointId],
    queryFn: async ({ signal }) => {
      const response = await unifiedField.point(projectId, pointId, signal)
      const row = response.data
      if (row.id !== pointId || row.projectId && row.projectId !== projectId ||
        row.flowVersion === 3 && (row.authorityMode !== 'PROJECT_POLICY' || !['ASSIGNED_DEFECT','DISCOVERED_SOURCE'].includes(row.subjectKind ?? '')))
        throw new Error('Điểm không khớp dự án hoặc phiên bản xử lý.')
      return response
    },
    retry: false,
  })
  const history = useQuery({
    queryKey: ['unified-point-history', ...scope, projectId, pointId],
    queryFn: ({ signal }) => unifiedField.history(projectId, pointId, undefined, signal),
    enabled: isPm && point.isSuccess, retry: false,
  })
  const p = point.data?.data
  const r2 = p?.flowVersion === 3 && p.authorityMode === 'PROJECT_POLICY'
  const observationId = r2 ? p.subjectKind === 'DISCOVERED_SOURCE' ? p.subjectVersion?.id : undefined : pointId
  const all = [...(history.data?.entries ?? []), ...extraEntries]
  const entries = [...new Map(all.map(entry => [entry.id, entry])).values()]
  const nextHistory = historyCursor ?? history.data?.nextAfterEntryId
  const currentHistory = history.isSuccess && history.data.point.version === p?.version
  const review = r2 ? (p.latestReviewId ? { id: p.latestReviewId } : undefined) : entries.find(entry => entry.kind === 'REVIEWED' && entry.resultVersion === p?.version &&
    entry.payload?.decision === 'ACCEPT' && entry.payload.submissionId === p?.latestSubmissionId)
  const evidence = [...(p?.measurement?.photos ?? []), ...entries.filter(entry => [p?.latestAssessmentId, p?.latestSubmissionId].includes(entry.id))
    .flatMap(entry => entry.photos ?? (Array.isArray(entry.payload?.photos) ? entry.payload.photos as import('@/api/services/unifiedFieldService').PointPhoto[] : []))]
  const latestOf = (...kinds: string[]) => entries.filter(entry => kinds.includes(entry.kind))
    .sort((a, b) => b.serverRecordedAt.localeCompare(a.serverRecordedAt))[0]
  const assessment = entries.find(entry => entry.kind === 'ASSESSMENT' && entry.id === p?.latestAssessmentId)
  const assessmentSource = assessment?.payload?.source as {
    measurements?: { sampleId: string; type: string; value?: number; unit?: string; unknownReason?: string }[]
    stopConditions?: Record<string, boolean | null>
  } | undefined
  const start = r2 ? (p.startOriginId ? { originId: p.startOriginId } : undefined) : latestOf('START')
  const incident = latestOf('INCIDENT', 'STOP_ORDER', 'RESULT_REJECTED')
  const offline = p?.executionTimeBasis === 'OFFLINE_UNCERTAIN'
  const windowStart = p?.originalStartedAt ?? history.data?.originalWindowStartedAt
  const time = (value?: string) => value ? Date.parse(value) : Number.NaN
  const boundsValid = offline && time(windowStart) <= time(p?.claimedStartedAt) &&
    time(p?.claimedStartedAt) <= time(p?.claimedFinishedAt) && time(p?.claimedFinishedAt) <= time(p?.windowExpiresAt) &&
    time(windowStart) <= time(p?.startedAt) && time(p?.startedAt) <= time(p?.windowExpiresAt) &&
    time(p?.startedAt) <= time(p?.finishedAt)
  const lateFinish = boundsValid && time(p?.finishedAt) > time(p?.windowExpiresAt)
  const checkLabels = [
    ['evidenceReviewed', 'Đã đối chiếu bằng chứng'],
    ['originalTimeUnverifiedAcknowledged', 'Đã hiểu giờ thi công gốc chưa được xác minh'],
    ['afterEvidenceConfirmed', 'Đã đối chiếu ảnh sau sửa'],
    ['authorizationWindowReviewed', 'Đã kiểm tra cửa sổ được phép'],
    ...(lateFinish ? [['timingExceptionAcknowledged', 'Đã kiểm tra ngoại lệ máy chủ nhận kết thúc muộn']] : []),
  ]
  function refresh() {
    void client.invalidateQueries({ queryKey: ['unified-points', ...scope, projectId] })
    setExtraEntries([])
    setHistoryCursor(undefined)
    void point.refetch()
    if (isPm) void history.refetch()
  }
  async function loadMore() {
    const cursor = historyCursor ?? history.data?.nextAfterEntryId
    if (!cursor || moreBusy) return
    setMoreBusy(true); setHistoryError('')
    try {
      const data = await unifiedField.history(projectId, pointId, cursor)
      setExtraEntries(old => [...old, ...data.entries])
      setHistoryCursor(data.nextAfterEntryId ?? '')
    } catch (error) { setHistoryError(unifiedError(error)) }
    finally { setMoreBusy(false) }
  }
  function command(reason: string) {
    if (!p || !action) throw new Error('Hồ sơ chưa sẵn sàng.')
    const body = { originId: crypto.randomUUID(), reason }
    if (action === 'FINAL' && review) return { ...body, reviewId: review.id }
    if (action === 'STOP' && start) return { ...body, startOriginId: start.originId }
    if (action === 'DISPOSITION' && incident && p.sourceVersion) return {
      ...body, incidentId: incident.id, disposition: acceptedSource(p) ? 'NORMAL_REQUIRED' : 'SOURCE_REJECTED', sourceVersion: p.sourceVersion,
    }
    if (!['ACCEPT', 'REQUEST_SUPPLEMENT', 'REJECT'].includes(action) || !p.latestSubmissionId) throw new Error('Không tìm thấy mục nghiệp vụ hiện hành.')
    if (action === 'ACCEPT' && offline) {
      if (checkLabels.some(([key]) => !acknowledgments.includes(key))) throw new Error('Xác nhận đầy đủ các điều kiện hậu kiểm ngoại tuyến.')
      if ((reason.match(/[\p{L}\p{N}]/gu) ?? []).length < 10) throw new Error('Lý do cần ít nhất 10 chữ cái hoặc chữ số.')
      return { ...body, submissionId: p.latestSubmissionId, decision: action, offlineAcceptance: {
        basis: lateFinish ? 'FT_RECONCILED_EVIDENCE_REVIEW_V2' : 'FT_SIGNED_EVIDENCE_REVIEW_V1',
        ...Object.fromEntries(checkLabels.map(([key]) => [key, true])),
      } }
    }
    return { ...body, submissionId: p.latestSubmissionId, decision: action }
  }
  const openAction = (next: PointAction) => { setAcknowledgments([]); setAction(next) }
  return <section className={fieldPanel}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold" title={pointId}>Chi tiết điểm {fieldCode(pointId)}</h2>
      <Button variant="secondary" size="sm" onClick={close}>Danh sách điểm</Button></div>
    {point.isPending && <p role="status">Đang tải hồ sơ điểm…</p>}
    {point.isError && <ErrorState message={unifiedError(point.error)} onRetry={refresh} />}
    {p && !isPm && p.state !== 'CONFIRMED' && <ErrorState message="Điểm này chưa được xác nhận hoàn tất." />}
    {p && (isPm || p.state === 'CONFIRMED') && <>
      {p.state !== 'NORMAL_REFERRED' && <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {[
          ['Tiến độ sửa', review && p.state === 'PENDING_REVIEW' ? 'Chờ xác nhận hoàn tất' : pointLabel(p.state)], ['Xác minh nguồn', p.subjectKind === 'ASSIGNED_DEFECT' ? 'Lỗi đã giao' : sourceLabel(p.sourceState)],
          ['Căn cứ thời gian', p.executionTimeBasis ? timeBasis[p.executionTimeBasis] : undefined],
          ['Hết hạn quyền thực thi', p.windowExpiresAt && fieldDate(p.windowExpiresAt)],
          ['Máy chủ ghi nhận bắt đầu', p.startedAt && fieldDate(p.startedAt)],
          ['Máy chủ ghi nhận kết thúc', p.finishedAt && fieldDate(p.finishedAt)],
          ['Thiết bị khai báo bắt đầu', p.claimedStartedAt && fieldDate(p.claimedStartedAt)],
          ['Thiết bị khai báo kết thúc', p.claimedFinishedAt && fieldDate(p.claimedFinishedAt)],
          ['Xác nhận hoàn tất', p.confirmedAt && fieldDate(p.confirmedAt)],
        ].map(([label, value]) => value && <div key={label}><dt className={fieldText}>{label}</dt><dd>{value}</dd></div>)}
      </dl>}
      {r2 && <MeasurementReview key={p.version} project={projectId} point={p} refresh={refresh} etag={point.data?.headers.etag} />}
      {isPm && <div className="space-y-3">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="text-[var(--accent)]" to={'/pm/field-tasks?' + new URLSearchParams({ projectId, taskId: p.parentTaskId })}>Nhiệm vụ gốc</Link>
          {observationId && <Link className="text-[var(--accent)]" to={'/pm/defect-stock?' + new URLSearchParams({ projectId, observationId, tab: 'pending' })}>{p.sourceState === 'PENDING_PM' ? 'Xác minh nguồn Crew' : 'Xem nguồn Crew'}</Link>}
        </div>
        {history.isPending && <p role="status">Đang tải lịch sử điểm…</p>}
        {history.isError && <ErrorState message={unifiedError(history.error)} onRetry={() => void history.refetch()} />}
        {review && p.state === 'PENDING_REVIEW' && <p role="status">Đã chấp nhận kết quả, đang chờ xác nhận hoàn tất.</p>}
        {p.state === 'PENDING_REVIEW' && !acceptedSource(p) && <p className={fieldText}>Xác minh nguồn Crew trước khi chấp nhận kết quả.</p>}
        <div className="flex flex-wrap gap-2">
          {!point.isFetching && !history.isFetching && currentHistory && p.state === 'PENDING_REVIEW' && p.latestSubmissionId && <>
            {acceptedSource(p) && (!r2 || evidence.some(photo => photo.purpose === 'AFTER')) && !review && !nextHistory && p.executionTimeBasis !== 'MIXED_UNVERIFIED' && (!offline || boundsValid) && <Button variant="primary" onClick={() => openAction('ACCEPT')}>Chấp nhận kết quả</Button>}
            {review && <Button variant="primary" onClick={() => openAction('FINAL')}>Xác nhận hoàn tất</Button>}
            <Button variant="secondary" onClick={() => openAction('REQUEST_SUPPLEMENT')}>Yêu cầu bổ sung</Button>
            <Button variant="secondary" onClick={() => openAction('REJECT')}>Từ chối kết quả</Button>
          </>}
          {['IN_PROGRESS', 'FINISHED', 'PENDING_REVIEW', 'SUPPLEMENT_REQUIRED'].includes(p.state) && start && <Button variant="secondary" onClick={() => openAction('STOP')}>Dừng sửa tại điểm</Button>}
          {observationId && acceptedSource(p) && p.state !== 'CONFIRMED' && (p.state === 'INCIDENT_REVIEW' || !p.startedAt) &&
            <Button variant="secondary" onClick={() => setCorrecting(true)}>Hiệu chỉnh liên kết nguồn</Button>}
          {p.state === 'INCIDENT_REVIEW' && incident && p.sourceVersion && (acceptedSource(p) || p.sourceState === 'REJECT' && !p.defectId) &&
            <Button variant="secondary" onClick={() => openAction('DISPOSITION')}>{acceptedSource(p) ? 'Chuyển sang NORMAL' : 'Kết luận nguồn bị từ chối'}</Button>}
        </div>
        {offline && p.state === 'PENDING_REVIEW' && !boundsValid && <p role="alert" className={fieldText}>Dữ liệu thời gian chưa đủ hoặc nằm ngoài cửa sổ để hậu kiểm kết quả ngoại tuyến.</p>}
        {p.executionTimeBasis === 'MIXED_UNVERIFIED' && <p role="alert" className={fieldText}>Không thể chấp nhận kết quả khi lần bắt đầu và kết thúc có căn cứ ghi nhận hỗn hợp.</p>}
        {assessment && <p className={fieldText}>Đánh giá hiện hành được ghi nhận lúc {fieldDate(assessment.serverRecordedAt)}.</p>}
        {!!assessment?.reasonCodes?.length && <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-sm">
          <h3 className="font-semibold">Lý do từ kết quả đánh giá</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {[...new Set(assessment.reasonCodes)].map(code => <li key={code}>{formatObservationReasonCode(code)}</li>)}
          </ul>
        </div>}
        {!!assessmentSource?.measurements?.length && <ul className={fieldText}>{assessmentSource.measurements.map(sample =>
          <li key={sample.sampleId}>{measurementEnumLabel(sample.type)} · {sample.value == null ? sample.unknownReason || 'Chưa có số đo' : [sample.value, sample.unit].join(' ')}</li>)}</ul>}
        {assessmentSource?.stopConditions && <details className={fieldText}>
          <summary>Điều kiện dừng được ghi nhận</summary>
          <ul>{Object.entries(assessmentSource.stopConditions).map(([code, value]) =>
            <li key={code}>{code} · {value == null ? 'Chưa ghi nhận' : value ? 'Có' : 'Không'}</li>)}</ul>
        </details>}
        <h3 className="font-semibold">Bằng chứng của lần nộp hiện hành</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {[['BEFORE', 'Ảnh hiện trạng'], ['MEASUREMENT', 'Ảnh đo đạc'], ['AFTER', 'Ảnh sau sửa']].map(([purpose, name]) => {
            const photos = [...new Map(evidence.filter(photo => photo.purpose === purpose).map(photo => [photo.fileId, photo])).values()]
            return <section key={purpose} className="space-y-2">
              <h4 className="text-sm font-medium">{name} · {photos.length}</h4>
              <div className="flex flex-wrap gap-2">{photos.map((photo, index) => <FieldPhotoButton key={photo.fileId} projectId={projectId} fileId={photo.fileId} name={'Ảnh ' + (index + 1)} />)}</div>
            </section>
          })}
        </div>
        <h3 className="font-semibold">Lịch sử điểm</h3>
        {[...entries].sort((a,b) => a.serverRecordedAt.localeCompare(b.serverRecordedAt)).map(entry => <div key={entry.id} className="border-t border-[var(--border)] py-2">
          <p>{entryLabels[entry.kind] || 'Cập nhật hồ sơ'} · {fieldDate(entry.serverRecordedAt)}</p>
          {typeof entry.payload?.reason === 'string' && <p className={fieldText}>{entry.payload.reason}</p>}
        </div>)}
        {historyError && <p role="alert" className="text-[var(--danger)]">{historyError}</p>}
        {nextHistory && <Button variant="secondary" loading={moreBusy} onClick={() => void loadMore()}>Tải thêm lịch sử</Button>}
      </div>}
      {correcting && <PointSourceCorrection projectId={projectId} point={p} etag={point.data?.headers.etag ?? null}
        close={() => setCorrecting(false)} refresh={refresh} />}
      {action && <FieldCommandDialog key={action + p.version} title={actionTitles[action]} path={pointPath(projectId, pointId) + '/' + actionRoutes[action]}
        etag={point.data?.headers.etag ?? null} close={() => setAction(null)} payload={command} refresh={refresh}
        completed={() => { setAction(null); refresh() }}>
        {action === 'ACCEPT' && offline && <fieldset className="space-y-2">
          <legend className="font-medium">Xác nhận căn cứ hậu kiểm ngoại tuyến</legend>
          {checkLabels.map(([key, text]) => <label key={key} className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={acknowledgments.includes(key)} onChange={event =>
              setAcknowledgments(old => event.target.checked ? [...old, key] : old.filter(value => value !== key))} />{text}
          </label>)}
        </fieldset>}
      </FieldCommandDialog>}
    </>}
  </section>
}
