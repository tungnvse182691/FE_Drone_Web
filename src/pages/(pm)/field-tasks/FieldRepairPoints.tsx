import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { EmptyState, ErrorState } from '@/components/ui/StateBlocks'
import { FIELD_OBSERVATION_STATE_LABEL, type FieldObservationState } from '@/api/services/fieldObservationService'
import { measurementEnumLabel } from '@/api/services/fieldMeasurementTypes'
import { pointPath, unifiedError, unifiedField, type Point, type PointEntry } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, FieldPhotoButton, fieldCode, fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

import { PointSourceCorrection } from './PointSourceCorrection'

export const pointStates: Record<string, string> = {
  RECORDED: 'Đã ghi nhận', ASSESSED: 'Đã đánh giá', IN_PROGRESS: 'Đang sửa',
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
const sourceLabel = (value: string) => FIELD_OBSERVATION_STATE_LABEL[value as FieldObservationState] ?? 'Chưa xác định'
const pointLabel = (value: string) => pointStates[value] ?? 'Chưa xác định'
const acceptedSource = (p: Point) => ['KEEP_NEW', 'LINK_EXISTING'].includes(p.sourceState)

export function FieldRepairPoints({ projectId, taskId }: { projectId: string; taskId?: string }) {
  const scope = useFieldScope()
  const [, , role] = scope
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState('')
  const [cursor, setCursor] = useState<string | undefined>()
  const [previous, setPrevious] = useState<(string | undefined)[]>([])
  const selected = taskId ? '' : params.get('pointId') ?? ''
  const isSupervisor = role === 'SUPERVISOR'
  const result = useQuery({
    queryKey: ['unified-points', ...scope, projectId, taskId, state, cursor],
    queryFn: ({ signal }) => unifiedField.points(projectId, { parentTaskId: taskId, state: isSupervisor ? 'CONFIRMED' : state || undefined, cursor }, signal),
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
  return <section className={fieldPanel} aria-label={taskId ? 'Điểm phát hiện trong nhiệm vụ' : 'Kết quả Fast Track tại điểm'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">{taskId ? 'Điểm phát hiện trong nhiệm vụ' : 'Kết quả Fast Track tại điểm'}</h2>
      {!taskId && !isSupervisor && <label className={fieldText}>Trạng thái <select
        className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] p-2"
        value={state} onChange={e => { setState(e.target.value); setCursor(undefined); setPrevious([]) }}>
        <option value="">Tất cả</option>
        {Object.entries(pointStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
    </div>
    {result.isPending && <p role="status" className={fieldText}>Đang tải điểm hiện trường…</p>}
    {result.isError && <ErrorState message={unifiedError(result.error)} onRetry={() => void result.refetch()} />}
    {result.data && !result.data.items.length && <EmptyState title="Chưa có điểm trong phạm vi này" />}
    {result.data?.items.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] py-3">
      <div><strong title={row.id}>Điểm {fieldCode(row.id)}</strong><p className={fieldText}>{pointLabel(row.state)} · {sourceLabel(row.sourceState)}</p></div>
      {taskId ? <Link className="text-[var(--accent)]" to={'/pm/fast-track?' + new URLSearchParams({ projectId, pointId: row.id })}>Mở điểm</Link>
        : <Button variant="secondary" size="sm" onClick={() => select(row.id)}>Mở điểm</Button>}
    </div>)}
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
    queryFn: ({ signal }) => unifiedField.point(projectId, pointId, signal),
    retry: false,
  })
  const history = useQuery({
    queryKey: ['unified-point-history', ...scope, projectId, pointId],
    queryFn: ({ signal }) => unifiedField.history(projectId, pointId, undefined, signal),
    enabled: isPm && point.isSuccess, retry: false,
  })
  const p = point.data?.data
  const all = [...(history.data?.entries ?? []), ...extraEntries]
  const entries = [...new Map(all.map(entry => [entry.id, entry])).values()]
  const nextHistory = historyCursor ?? history.data?.nextAfterEntryId
  const currentHistory = history.isSuccess && history.data.point.version === p?.version
  const review = entries.find(entry => entry.kind === 'REVIEWED' && entry.resultVersion === p?.version &&
    entry.payload?.decision === 'ACCEPT' && entry.payload.submissionId === p?.latestSubmissionId)
  const evidence = entries.filter(entry => [p?.latestAssessmentId, p?.latestSubmissionId].includes(entry.id)).flatMap(entry => entry.photos ?? [])
  const latestOf = (...kinds: string[]) => entries.filter(entry => kinds.includes(entry.kind))
    .sort((a, b) => b.serverRecordedAt.localeCompare(a.serverRecordedAt))[0]
  const assessment = entries.find(entry => entry.kind === 'ASSESSMENT' && entry.id === p?.latestAssessmentId)
  const assessmentSource = assessment?.payload?.source as {
    measurements?: { sampleId: string; type: string; value?: number; unit?: string; unknownReason?: string }[]
    stopConditions?: Record<string, boolean | null>
  } | undefined
  const start = latestOf('START')
  const incident = latestOf('INCIDENT', 'STOP_ORDER', 'RESULT_REJECTED')
  const offline = p?.executionTimeBasis === 'OFFLINE_UNCERTAIN'
  const windowStart = history.data?.originalWindowStartedAt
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
    {p && (isPm || p.state === 'CONFIRMED') && <>
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {[
          ['Kết quả sửa', pointLabel(p.state)], ['Xác minh nguồn', sourceLabel(p.sourceState)],
          ['Căn cứ thời gian', p.executionTimeBasis ? timeBasis[p.executionTimeBasis] : undefined],
          ['Hết hạn quyền thực thi', p.windowExpiresAt && fieldDate(p.windowExpiresAt)],
          ['Máy chủ ghi nhận bắt đầu', p.startedAt && fieldDate(p.startedAt)],
          ['Máy chủ ghi nhận kết thúc', p.finishedAt && fieldDate(p.finishedAt)],
          ['Thiết bị khai báo bắt đầu', p.claimedStartedAt && fieldDate(p.claimedStartedAt)],
          ['Thiết bị khai báo kết thúc', p.claimedFinishedAt && fieldDate(p.claimedFinishedAt)],
          ['Xác nhận hoàn tất', p.confirmedAt && fieldDate(p.confirmedAt)],
        ].map(([label, value]) => value && <div key={label}><dt className={fieldText}>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {isPm && <div className="space-y-3">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="text-[var(--accent)]" to={'/pm/field-tasks?' + new URLSearchParams({ projectId, taskId: p.parentTaskId })}>Nhiệm vụ gốc</Link>
          <Link className="text-[var(--accent)]" to={'/pm/ai-inbox?' + new URLSearchParams({ projectId, observationId: pointId, tab: 'field-observations' })}>Nguồn Crew</Link>
        </div>
        {history.isPending && <p role="status">Đang tải lịch sử điểm…</p>}
        {history.isError && <ErrorState message={unifiedError(history.error)} onRetry={() => void history.refetch()} />}
        {review && p.state === 'PENDING_REVIEW' && <p role="status">Đã chấp nhận kết quả, đang chờ xác nhận hoàn tất.</p>}
        {p.state === 'PENDING_REVIEW' && !acceptedSource(p) && <p className={fieldText}>Xác minh nguồn Crew trước khi chấp nhận kết quả.</p>}
        <div className="flex flex-wrap gap-2">
          {!history.isFetching && currentHistory && p.state === 'PENDING_REVIEW' && p.latestSubmissionId && <>
            {acceptedSource(p) && !review && !nextHistory && p.executionTimeBasis !== 'MIXED_UNVERIFIED' && (!offline || boundsValid) && <Button variant="primary" onClick={() => openAction('ACCEPT')}>Chấp nhận kết quả</Button>}
            {review && <Button variant="primary" onClick={() => openAction('FINAL')}>Xác nhận hoàn tất</Button>}
            <Button variant="secondary" onClick={() => openAction('REQUEST_SUPPLEMENT')}>Yêu cầu bổ sung</Button>
            <Button variant="secondary" onClick={() => openAction('REJECT')}>Từ chối kết quả</Button>
          </>}
          {['IN_PROGRESS', 'FINISHED', 'PENDING_REVIEW', 'SUPPLEMENT_REQUIRED'].includes(p.state) && start && <Button variant="secondary" onClick={() => openAction('STOP')}>Dừng sửa tại điểm</Button>}
          {acceptedSource(p) && p.state !== 'CONFIRMED' && (p.state === 'INCIDENT_REVIEW' || !p.startedAt) &&
            <Button variant="secondary" onClick={() => setCorrecting(true)}>Hiệu chỉnh liên kết nguồn</Button>}
          {p.state === 'INCIDENT_REVIEW' && incident && p.sourceVersion && (acceptedSource(p) || p.sourceState === 'REJECT') &&
            <Button variant="secondary" onClick={() => openAction('DISPOSITION')}>{acceptedSource(p) ? 'Chuyển sang NORMAL' : 'Kết luận nguồn bị từ chối'}</Button>}
        </div>
        {offline && p.state === 'PENDING_REVIEW' && !boundsValid && <p role="alert" className={fieldText}>Dữ liệu thời gian chưa đủ hoặc nằm ngoài cửa sổ để hậu kiểm kết quả ngoại tuyến.</p>}
        {p.executionTimeBasis === 'MIXED_UNVERIFIED' && <p role="alert" className={fieldText}>Không thể chấp nhận kết quả khi lần bắt đầu và kết thúc có căn cứ ghi nhận hỗn hợp.</p>}
        {assessment && <p className={fieldText}>Đánh giá hiện hành được ghi nhận lúc {fieldDate(assessment.serverRecordedAt)}.</p>}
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
        {entries.map(entry => <div key={entry.id} className="border-t border-[var(--border)] py-2">
          <p>{entryLabels[entry.kind] || 'Cập nhật hồ sơ'} · {fieldDate(entry.serverRecordedAt)}</p>
          {typeof entry.payload?.reason === 'string' && <p className={fieldText}>{entry.payload.reason}</p>}
        </div>)}
        {historyError && <p role="alert" className="text-[var(--danger)]">{historyError}</p>}
        {nextHistory && <Button variant="secondary" loading={moreBusy} onClick={() => void loadMore()}>Tải thêm lịch sử</Button>}
      </div>}
      {correcting && <PointSourceCorrection projectId={projectId} point={p} etag={point.data?.headers.etag ?? null}
        close={() => setCorrecting(false)} refresh={refresh} />}
      {action && <FieldCommandDialog key={action} title={actionTitles[action]} path={pointPath(projectId, pointId) + '/' + actionRoutes[action]}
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
