import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import type { Pm12Session, ReporterRoutingPoint } from '../../../api/pm12'
import {
  caseProblem, verificationCaseService, verificationDispatchRoutes, verificationRouteProblem, type ReporterVerificationTarget, type RoutingCandidate, type VerificationPoint,
} from '../../../api/services/verificationCaseService'
import { readFlightRoute } from '../../../api/services/pm12FlightService'
import { refreshCaseReportProgress } from '../../../api/services/caseReportQueries'
import { defectTypeCatalog } from '../../../api/services/defectTypeCatalog'
import { Button } from '../../../components/ui/Button'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { PmEvidenceGallery } from '../../../components/ui/PmDetailControls'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { CaseReportProgressPanel } from './CaseReportProgressPanel'
import { isMapPosition, operationsRouteGeometry } from '../alignment/operationsMapGeometry'

const RoutingMapView = lazy(() => import('./RoutingMapView').then(module => ({ default: module.RoutingMapView })))
const OperationsMapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas').then(module => ({ default: module.OperationsMapCanvas })))
const panel = 'case-panel space-y-3'
const outcomeLabels: Record<string, string> = {
  CONFIRMED: 'Có lỗi', NO_DEFECT: 'Không có lỗi', NEEDS_EVIDENCE: 'Cần bổ sung bằng chứng',
}
const reasonLabels: Record<string, string> = {
  needs_link: 'Chưa gắn lỗi', missing_result: 'Chưa có kết quả xác minh', pending_review: 'Chờ hậu kiểm',
  missing_evidence: 'Thiếu bằng chứng hợp lệ', verification_required: 'Cần xác minh lại',
  source_changed: 'Nguồn đã thay đổi', source_conflict: 'Nguồn đang xung đột',
}

interface DetailProps {
  session: Pm12Session
  caseId: string
  onRefreshInbox: (message?: string) => Promise<void>
}

function routeIsEligible(candidate: RoutingCandidate) {
  return candidate.eligible && candidate.insideEnds &&
    candidate.centerlineDistanceM != null && Number.isFinite(candidate.centerlineDistanceM) &&
    candidate.centerlineDistanceM >= 0 && candidate.centerlineDistanceM <= 60
}

function reportHasGps(point?: ReporterRoutingPoint): point is ReporterRoutingPoint & { latitude: number; longitude: number } {
  return typeof point?.latitude === 'number' && typeof point.longitude === 'number' &&
    Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180
}

export function CaseLocation({ point }: { point?: ReporterRoutingPoint }) {
  if (!reportHasGps(point)) return <span className="block text-xs">Thiếu GPS hợp lệ</span>
  return <span className="block break-words text-xs tabular-nums">
    {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
    {point.accuracyMeters != null && ` (±${point.accuracyMeters} m)`}
  </span>
}

function CaseHeading({ caseCode, title }: { caseCode?: string | null; title: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])
  return <header>
    <h1 ref={heading} tabIndex={-1} className="case-workspace-title">{title}</h1>
    <p className="break-all font-mono text-xs text-[var(--text-secondary)]">{caseCode?.trim() ? `Hồ sơ ${caseCode}` : 'Hồ sơ'}</p>
  </header>
}

function ReadError({ error, retry }: { error: unknown; retry: () => void }) {
  return <div role="alert" className="space-y-2">
    <p>{caseProblem(error)}</p>
    <Button size="sm" variant="outline" onClick={retry}>Đọc lại</Button>
  </div>
}

function CasePhoto({ session, scope, fileId, label }: {
  session: Pm12Session
  scope: Parameters<typeof verificationCaseService.preview>[1]
  fileId: string
  label: string
}) {
  const [open, setOpen] = useState(false)
  const photo = useQuery({
    queryKey: ['case-operations', session, 'photo', scope, fileId],
    enabled: open, gcTime: 0, staleTime: 0, retry: false,
    queryFn: ({ signal }) => verificationCaseService.preview(session, scope, fileId, signal),
  })
  const url = useBlobUrl(open && !photo.isError ? photo.data : undefined)
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{label}</Button>
  return <div className="min-w-0 space-y-2">
    {photo.isError ? <ReadError error={photo.error} retry={() => void photo.refetch()} />
      : url ? <PmEvidenceGallery label={label} photos={[{ id: fileId, src: url, label }]} />
      : <p role="status">Đang tải ảnh…</p>}
    <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Ẩn {label.toLowerCase()}</Button>
  </div>
}

export function RoutingCaseDetail({ session, caseId, reportId, onRefreshInbox }: DetailProps & { reportId: string }) {
  const queryClient = useQueryClient()
  const [route, setRoute] = useState<{ candidate: RoutingCandidate; evaluationVersion: string; etag: string }>()
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState<{ action: 'route' | 'supplement'; etag: string; evaluationVersion: string }>()
  const [showMap, setShowMap] = useState(false)
  const [refreshError, setRefreshError] = useState<unknown>()
  const assessment = useQuery({
    queryKey: ['case-operations', session, 'routing', caseId, reportId], retry: false, staleTime: 0,
    queryFn: ({ signal }) => verificationCaseService.routing(session, caseId, reportId, signal),
  })
  async function refreshRouting(action: 'route' | 'supplement') {
    await Promise.all([
      refreshCaseReportProgress(queryClient, session[0], [caseId]),
      onRefreshInbox(action === 'route' ? 'Đã định tuyến phản ánh.' : 'Đã gửi yêu cầu bổ sung cho người báo.'),
    ])
  }
  const command = useMutation({
    mutationFn: async (action: 'route' | 'supplement') => {
      if (!assessment.data || assessment.isFetching || assessment.isError || !confirmationCurrent) throw new Error('Hãy đọc lại hồ sơ.')
      if (action === 'route' && hasGps && selected && routeIsEligible(selected)) {
        return verificationCaseService.route(session, assessment.data, selected)
      }
      if (action === 'supplement') return verificationCaseService.supplement(session, assessment.data, message)
      throw new Error('Chọn tuyến đủ điều kiện.')
    },
    onSuccess: async (_, action) => {
      setMessage('')
      setConfirm(undefined)
      try {
        await refreshRouting(action)
      } catch (error) {
        setRefreshError(error)
      }
    },
  })
  useCaseNavigationState(!!message.trim() || !!confirm, command.isPending, reportId)
  const data = assessment.data?.data
  const hasGps = reportHasGps(data?.point)
  const position = [data?.point.longitude, data?.point.latitude]
  const gps = isMapPosition(position) ? { lat: position[1], lng: position[0] } : null
  const reportName = data?.reportCode?.trim() ? 'Phản ánh ' + data.reportCode : 'Phản ánh'
  const enabled = !assessment.isError && !assessment.isFetching && !command.isPending
  const confirmationCurrent = confirm && confirm.etag === assessment.data?.etag && confirm.evaluationVersion === data?.evaluationVersion
  function confirmAction(action: 'route' | 'supplement') {
    if (action === 'route' && (!hasGps || !selected || !routeIsEligible(selected))) return
    if (assessment.data) {
      command.reset()
      setConfirm({ action, etag: assessment.data.etag, evaluationVersion: assessment.data.data.evaluationVersion })
    }
  }
  const selected = route && route.etag === assessment.data?.etag && route.evaluationVersion === data?.evaluationVersion
    ? data?.candidates.find(candidate => candidate.routeId === route.candidate.routeId && candidate.projectId === route.candidate.projectId)
    : undefined
  const retryAssessment = () => {
    setRoute(undefined)
    setConfirm(undefined)
    void assessment.refetch()
  }

  return <>
    <CaseHeading caseCode={assessment.isError ? undefined : data?.caseCode} title="Định tuyến hồ sơ" />
    {command.isSuccess ? <div className={panel}>
      <p role="status">{reportName} · {command.variables === 'route' ? 'Đã định tuyến.' : 'Đã gửi yêu cầu bổ sung cho người báo.'}</p>
      {!!refreshError && <ReadError error={refreshError} retry={() => {
        void refreshRouting(command.variables).then(() => setRefreshError(undefined)).catch(setRefreshError)
      }} />}
    </div> : assessment.isError ? <ReadError error={assessment.error} retry={retryAssessment} />
      : !data ? <p role="status">Đang đọc hồ sơ…</p> : <div className="case-split">
        <section className={panel} aria-label="Nguồn phản ánh">
          <h2 className="font-semibold">Báo cáo nguồn</h2>
          <p className="break-all font-mono text-xs">{reportName}</p>
          <CaseLocation point={data.point} />
          {data.photoFileIds.length ? <div className="flex flex-wrap gap-2">
            {data.photoFileIds.map((fileId, index) => <CasePhoto key={fileId} session={session}
              scope={{ caseId, reportId }} fileId={fileId} label={`Ảnh phản ánh ${index + 1}`} />)}
          </div> : <p>Không có ảnh trong báo cáo nguồn.</p>}
          <Button variant="outline" size="sm" aria-expanded={showMap} onClick={() => setShowMap(value => !value)}>
            {showMap ? 'Ẩn bản đồ' : 'Mở bản đồ'}
          </Button>
          {showMap && <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
            <RoutingMapView gps={gps} company
              selectionKey={`${caseId}:${reportId}:${data.evaluationVersion}:${selected?.routeId ?? ''}`}
              focus={null} candidate={selected} />
          </Suspense>}
        </section>
        <section className={panel} aria-label="Quyết định định tuyến">
          <h2 className="font-semibold">Tuyến ứng viên</h2>
          {!data.candidates.length && <p>Máy chủ chưa trả tuyến ứng viên.</p>}
          <fieldset className="space-y-2" disabled={!enabled || !!confirm}>
            <legend className="case-workspace-meta pb-2">Chọn tuyến đủ điều kiện</legend>
            {data.candidates.map(candidate => <label key={`${candidate.projectId}:${candidate.routeId}`}
              className="flex items-start gap-2 rounded-lg border border-[var(--border)] p-2">
              <input className="mt-1" name="routing-candidate" type="radio" disabled={!hasGps || !routeIsEligible(candidate)}
                checked={selected === candidate} onChange={() => {
                  if (assessment.data) setRoute({ candidate, etag: assessment.data.etag, evaluationVersion: data.evaluationVersion })
                }} />
              <span className="min-w-0">
                <span className="block break-all font-mono text-xs">Tuyến {candidate.routeId}</span>
                <span className="block break-all font-mono text-xs">Dự án {candidate.projectId}</span>
                <span className="block text-sm">
                  {candidate.centerlineDistanceM == null ? 'Chưa đo được khoảng cách' : `${candidate.centerlineDistanceM.toFixed(1)} m đến tim tuyến`}
                  <br />{hasGps && routeIsEligible(candidate) ? 'Đủ điều kiện' : !hasGps ? 'Thiếu GPS hợp lệ' :
                    !candidate.insideEnds ? 'Ngoài hai đầu tuyến' :
                      (candidate.centerlineDistanceM ?? 0) > 60 ? 'Ngoài phạm vi 60 m' : 'Không đủ điều kiện'}
                </span>
              </span>
            </label>)}
          </fieldset>
          <Button disabled={!enabled || !hasGps || !selected || !routeIsEligible(selected)} onClick={() => confirmAction('route')}>Kiểm tra trước khi định tuyến</Button>
          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <RgTextarea label="Nội dung bổ sung gửi người báo" value={message} maxLength={1000} rows={3}
              disabled={!enabled} onValueChange={setMessage} />
            <Button variant="outline" disabled={!enabled || !message.trim()} onClick={() => confirmAction('supplement')}>Xem trước yêu cầu bổ sung</Button>
          </div>
        </section>
      </div>}
    {confirm && <AppDialog open onOpenChange={open => { if (!open) setConfirm(undefined) }} size="sm"
      title={confirm.action === 'route' ? 'Xem trước định tuyến' : 'Xem trước yêu cầu bổ sung'}
      preventClose={command.isPending} footer={<>
        <Button variant="outline" disabled={command.isPending} onClick={() => setConfirm(undefined)}>Quay lại</Button>
        <Button disabled={!enabled || !confirmationCurrent} onClick={() => command.mutate(confirm.action)}>Xác nhận</Button>
      </>}>
      <p className="break-all font-mono text-xs">{reportName}</p>
      {confirm.action === 'supplement' ? <p className="whitespace-pre-wrap break-words">{message.trim()}</p> :
        selected && <div className="break-all font-mono text-xs">
          <p>Tuyến {selected.routeId}</p>
          <p>Dự án {selected.projectId}</p>
        </div>}
      {!confirmationCurrent && <p role="alert">Hồ sơ vừa thay đổi. Quay lại để kiểm tra trước khi xác nhận.</p>}
      {command.isError && <ReadError error={command.error} retry={retryAssessment} />}
      {command.isPending && <p role="status">Đang gửi lệnh…</p>}
    </AppDialog>}
    {command.isPending && !confirm && <p role="status">Đang đọc lại hàng chờ…</p>}
    {!assessment.isError && data && <CaseReportProgressPanel session={session} caseId={caseId} />}
  </>
}

function VerificationDispatch({ session, projectId, target, validatingCase }: {
  session: Pm12Session; projectId: string; target: ReporterVerificationTarget; validatingCase: boolean
}) {
  const [selectedRouteId, setSelectedRouteId] = useState('')
  const key = ['case-operations', session, 'dispatch', projectId, target.caseId, target.reportId, target.pointId]
  const point = useQuery({ queryKey: key, retry: false, refetchOnMount: 'always',
    queryFn: ({ signal }) => verificationCaseService.dispatchPoint(session, projectId, target, signal) })
  const routeIds = point.data ? verificationDispatchRoutes(point.data) : []
  const chosenRoute = point.data?.routeId ?? selectedRouteId
  const allowed = routeIds.includes(chosenRoute)
  const preview = useQuery({ queryKey: [...key, 'route', chosenRoute], enabled: allowed && !point.isError && !point.isFetching, retry: false,
    queryFn: ({ signal }) => readFlightRoute(projectId, chosenRoute, signal) })
  const route = preview.data
  const gps = point.data?.point
  const routeProblem = point.data && route && verificationRouteProblem(point.data, route)
  const map = useMemo(() => {
    if (!route || route.centerline.length < 2 || !route.centerline.every(isMapPosition)) return
    const position = [gps?.longitude, gps?.latitude]
    return { data: operationsRouteGeometry(route.centerline, route.sections).data,
      pins: isMapPosition(position) ? [{ id: target.pointId, label: 'Điểm xác minh', number: 1, position }] : [] }
  }, [route, gps, target.pointId])
  const params = { projectId, routeId: chosenRoute, ...target }

  if (point.isError) return <ReadError error={point.error} retry={() => void point.refetch()} />
  if (point.isPending || point.isFetching) return <p role="status">Đang đọc điểm trong hàng chờ…</p>
  if (!routeIds.length) return <p role="status">Điểm chưa có tuyến đủ điều kiện giao xác minh.</p>

  return <div className="space-y-2">
    {point.data?.routeId ? <p className="break-all">Tuyến {point.data.routeId}</p> :
      <RgSelect label="Chọn tuyến xác minh" value={allowed ? chosenRoute : ''} onValueChange={setSelectedRouteId}
        placeholder="Chọn một tuyến để xem bản đồ" options={routeIds.map(id => ({ value: id, label: id }))} />}
    {allowed && preview.isFetching && <p role="status">Đang đọc hình học tuyến…</p>}
    {allowed && preview.isError && <ReadError error={preview.error} retry={() => void preview.refetch()} />}
    {allowed && routeProblem && <p role="alert">{routeProblem}</p>}
    {allowed && route && !map && <p role="alert">Tuyến chưa có tim tuyến hợp lệ để xem trước.</p>}
    {allowed && route && map && !preview.isError && <>
      <Suspense fallback={<p role="status">Đang tải bản đồ tuyến…</p>}>
        <OperationsMapCanvas data={map.data} focusLine={route.centerline} pins={map.pins} selectedId={target.pointId} onSelect={() => {}} />
      </Suspense>
      {!validatingCase && !preview.isFetching && !routeProblem && <div className="flex flex-wrap gap-2">
        <Link className="rg-btn" to={'/pm/field-tasks?' + new URLSearchParams({ ...params, view: 'create', geometryVersion: route.geometryVersion })}>
          Giao xác minh hiện trường
        </Link>
        <Link className="rg-btn" to={'/pm/surveys/create?' + new URLSearchParams({ ...params, mode: 'b6' })}>
          Giao chuyến bay xác minh
        </Link>
      </div>}
    </>}
  </div>
}

type VerificationRead = Awaited<ReturnType<typeof verificationCaseService.verification>>
type SourceAction = 'LINK' | 'CREATE' | 'SPLIT'

function SourceDecisionForm({ session, verification, point, onSaved }: {
  session: Pm12Session
  verification: VerificationRead['data']
  point: VerificationPoint
  onSaved: (defectId: string) => Promise<void>
}) {
  const [action, setAction] = useState<SourceAction>(point.defectIds.length ? 'SPLIT' : 'LINK')
  const [cursor, setCursor] = useState<string>()
  const [previous, setPrevious] = useState<(string | undefined)[]>([])
  const [target, setTarget] = useState('')
  const [type, setType] = useState('')
  const [severity, setSeverity] = useState('')
  const [reason, setReason] = useState('')
  const routeId = verification.routeId!
  const worklist = useQuery({
    queryKey: ['case-operations', session, 'worklist', verification.projectId, routeId, cursor], retry: false, staleTime: 0,
    queryFn: ({ signal }) => verificationCaseService.worklist(session, verification.projectId, routeId, cursor, signal),
  })
  const types = useQuery({
    queryKey: ['case-operations', session, 'defect-types'], enabled: action !== 'LINK', retry: false,
    queryFn: ({ signal }) => defectTypeCatalog.read(signal),
  })
  const candidates = worklist.data?.data.items ?? []
  const typeOptions = (types.data ?? []).filter(item => item.code !== 'REPAIR_PATCH')
    .map(item => ({ value: item.code, label: item.name }))
  const mutation = useMutation({
    mutationFn: async () => {
      if (!worklist.data || worklist.isFetching || worklist.isError) throw new Error('Hãy đọc lại kho lỗi.')
      return verificationCaseService.decideSource(session, verification, point.pointId, worklist.data,
        action === 'LINK' ? { action, targetDefectId: target } :
          { action, targetDefectId: null, classification: { defectTypeCode: type, severity } }, reason)
    },
    onSuccess: async receipt => {
      setReason('')
      await onSaved(receipt.defectId)
    },
  })
  useCaseNavigationState(!!reason.trim(), mutation.isPending)
  const saving = mutation.isPending
  const disabled = saving || worklist.isFetching || worklist.isError || !worklist.data
  const incomplete = !reason.trim() || (action === 'LINK' ? !candidates.some(item => item.defectId === target) :
    !typeOptions.some(option => option.value === type) || !severity)

  if (mutation.isSuccess) return <p role="status">Máy chủ đã nhận quyết định nguồn.</p>

  return <form className="space-y-2" onSubmit={event => {
    event.preventDefault()
    if (!disabled && !incomplete) mutation.mutate()
  }}>
    <RgSelect label="Xử lý nguồn lỗi" disabled={saving} value={action}
      options={point.defectIds.length ? [{ value: 'SPLIT', label: 'Tách thành lỗi mới' }] :
        [{ value: 'LINK', label: 'Gắn vào lỗi hiện có' }, { value: 'CREATE', label: 'Tạo lỗi mới' }]}
      onValueChange={value => setAction(value as SourceAction)} />
    {worklist.isError && <ReadError error={worklist.error} retry={() => void worklist.refetch()} />}
    {action === 'LINK' ? <>
      <RgSelect label="Lỗi trên tuyến" disabled={disabled || !candidates.length} value={target}
        options={candidates.map(defect => ({ value: defect.defectId, label: `${defect.code} (${defect.state})` }))}
        onValueChange={setTarget} />
      {worklist.data && !candidates.length && <p>Không có lỗi để chọn trên trang này.</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={saving || worklist.isFetching || !previous.length} onClick={() => {
          setTarget(''); setCursor(previous[previous.length - 1]); setPrevious(value => value.slice(0, -1))
        }}>Lỗi trang trước</Button>
        <Button size="sm" variant="outline" disabled={disabled || !worklist.data?.data.nextCursor ||
          previous.includes(worklist.data?.data.nextCursor) || worklist.data?.data.nextCursor === cursor} onClick={() => {
          setTarget(''); setPrevious(value => [...value, cursor]); setCursor(worklist.data?.data.nextCursor ?? undefined)
        }}>Lỗi trang sau</Button>
      </div>
    </> : <>
      {types.isError && <ReadError error={types.error} retry={() => void types.refetch()} />}
      <RgSelect label="Loại lỗi" value={type} options={typeOptions} disabled={saving || types.isFetching} onValueChange={setType} />
      <RgSelect label="Mức độ" value={severity} disabled={saving} onValueChange={setSeverity}
        options={[{ value: 'LOW', label: 'Nhẹ' }, { value: 'MEDIUM', label: 'Trung bình' },
          { value: 'HIGH', label: 'Nghiêm trọng' }, { value: 'CRITICAL', label: 'Khẩn cấp' }]} />
    </>}
    <RgTextarea label="Lý do xử lý nguồn" value={reason} onValueChange={setReason} maxLength={1000} rows={2} required disabled={saving} />
    <Button type="submit" disabled={disabled || incomplete}>Lưu quyết định nguồn</Button>
    {mutation.isError && <ReadError error={mutation.error} retry={() => void worklist.refetch()} />}
  </form>
}

export function VerificationCaseDetail({ session, projectId, caseId, pointId, reportId, historical, onRefreshInbox }: DetailProps & {
  projectId: string
  pointId: string | null
  reportId: string | null
  historical: boolean
}) {
  const queryClient = useQueryClient()
  const location = useLocation()
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState<string>()
  const [readbackError, setReadbackError] = useState<unknown>()
  const [sourceNotice, setSourceNotice] = useState('')
  const [dispatchPoint, setDispatchPoint] = useState<ReporterVerificationTarget>()
  const [sourceReadback, setSourceReadback] = useState<{ pointId: string; defectId: string; routeId: string; error?: unknown }>()
  const verification = useQuery({
    queryKey: ['case-operations', session, 'verification', projectId, caseId], retry: false, staleTime: 0,
    queryFn: ({ signal }) => verificationCaseService.verification(session, projectId, caseId, signal),
  })
  const status = useQuery({
    queryKey: ['case-operations', session, 'status', projectId, caseId], retry: false, staleTime: 0,
    queryFn: ({ signal }) => verificationCaseService.caseStatus(session, projectId, caseId, signal),
  })
  const activePoints = useQuery({
    queryKey: ['case-operations', session, 'active-points', projectId, caseId], retry: false,
    enabled: !historical && !!verification.data && !verification.data.data.routeId,
    queryFn: ({ signal }) => verificationCaseService.activePoints(session, projectId, caseId, signal),
  })
  const readback = async () => {
    const [, state] = await Promise.all([
      verification.refetch({ throwOnError: true }), status.refetch({ throwOnError: true }),
      refreshCaseReportProgress(queryClient, session[0], [caseId]),
    ])
    await onRefreshInbox()
    return state.data
  }
  const completeConclusion = async (receipt: { version: string; status: string }) => {
    const current = await readback()
    if (!current || current.version !== receipt.version || current.status !== receipt.status) {
      throw new Error('Trạng thái hiện tại khác biên nhận kết luận. Hãy đối chiếu hồ sơ đã tải lại.')
    }
    setReadbackError(undefined)
  }
  const conclusion = useMutation({
    mutationFn: async () => {
      if (!verification.data || !status.data || verification.isFetching || status.isFetching || verification.isError || status.isError) {
        throw new Error('Hãy đọc lại hồ sơ.')
      }
      return verificationCaseService.conclude(session, verification.data, status.data, reason)
    },
    onSuccess: async receipt => {
      setConfirm(undefined)
      setReason('')
      try { await completeConclusion(receipt) }
      catch (error) { setReadbackError(error) }
    },
  })
  useCaseNavigationState(!!reason.trim() || !!confirm, conclusion.isPending || (!!sourceReadback && !sourceReadback.error), reportId ?? undefined)
  const data = verification.data?.data
  const selectionMatches = !reportId || !!data?.reports.some(report =>
    report.reportId === reportId && (!pointId || report.points.some(point => point.pointId === pointId)))
  const writable = selectionMatches && !historical && status.data?.status === 'OPEN' && !status.isError && !conclusion.isSuccess
  const canConclude = data && (data.suggestedOutcome === 'NEEDS_EVIDENCE' || data.ready &&
    !!data.evidenceIds.length && (data.suggestedOutcome === 'NO_DEFECT' || !!data.defectIds.length))
  const pending = conclusion.isPending || verification.isFetching || status.isFetching
  async function confirmSource(pointId: string, defectId: string, routeId: string) {
    const receipt = { pointId, defectId, routeId }
    setSourceReadback(receipt)
    setSourceNotice('')
    try {
      const { data: fresh } = await verification.refetch({ throwOnError: true })
      await queryClient.invalidateQueries({ queryKey: ['case-operations', session, 'worklist', projectId, routeId] })
      await onRefreshInbox()
      if (!fresh?.data.reports.some(group => group.points.some(item => item.pointId === pointId && item.defectIds.includes(defectId)))) {
        throw new Error('Chưa đọc lại được liên kết của điểm với lỗi đã xử lý.')
      }
      setSourceReadback(undefined)
      setSourceNotice('Đã cập nhật nguồn và đọc lại hồ sơ.')
    } catch (error) {
      setSourceReadback({ ...receipt, error })
    }
  }

  return <>
    <CaseHeading caseCode={verification.isError ? undefined : data?.caseCode ?? status.data?.caseCode} title="Chi tiết xác minh phản ánh" />
    {sourceReadback && (sourceReadback.error ? <ReadError error={sourceReadback.error} retry={() => {
      void confirmSource(sourceReadback.pointId, sourceReadback.defectId, sourceReadback.routeId)
    }} /> : <p role="status">Đang đối chiếu quyết định nguồn…</p>)}
    {verification.isError ? <ReadError error={verification.error} retry={() => void verification.refetch()} />
      : !data ? <p role="status">Đang đọc hồ sơ…</p>
      : <div className="case-split">
        <section className={panel} aria-label="Báo cáo trong hồ sơ">
          <h2 className="font-semibold">Báo cáo trong hồ sơ ({data.reports.length})</h2>
          {activePoints.isError && <ReadError error={activePoints.error} retry={() => void activePoints.refetch()} />}
          {sourceNotice && <p role="status">{sourceNotice}</p>}
          {historical && <p role="status">Hồ sơ lịch sử chỉ đọc.</p>}
          {!selectionMatches && <p role="alert">Không tìm thấy phản ánh hoặc điểm đã chọn trong hồ sơ.</p>}
          {data.reports.map((report, index) => <details key={report.reportId}
            open={reportId ? report.reportId === reportId || undefined : index === 0 || undefined}
            className="case-report">
            <summary className="cursor-pointer break-all text-sm">
              <span className="case-list-stt mr-2">{index + 1}.</span>
              <span className="font-mono">{report.reportCode?.trim() ? `Phản ánh ${report.reportCode}` : 'Phản ánh'}</span>
            </summary>
            {report.points.map(point => {
                const queuePoint = activePoints.isError ? undefined : activePoints.data?.find(item =>
                  item.pointId === point.pointId && item.reportId === report.reportId)
                const sourceRouteId = data.routeId ?? queuePoint?.routeId
                const selectedPoint = report.reportId === reportId && point.pointId === pointId
                const canDispatch = writable && (!reportId || report.reportId === reportId) &&
                  (!pointId || selectedPoint) && point.ready === false &&
                  !point.taskId && !point.resultId && point.missingReason === 'missing_result'
                const dispatchOpen = dispatchPoint?.reportId === report.reportId && dispatchPoint.pointId === point.pointId
                return <article key={point.pointId} aria-current={selectedPoint ? 'true' : undefined}
                  className={`mt-3 space-y-2 border-t border-[var(--border)] pt-3${selectedPoint ? ' case-selected-point' : ''}`}>
                <h3 className="break-all font-mono text-xs">Điểm {point.pointId}</h3>
                <CaseLocation point={point.point} />
                <p>{point.ready ? 'Sẵn sàng kết luận' : reasonLabels[point.missingReason ?? ''] ?? point.missingReason ?? 'Chờ xác minh'}</p>
                {point.outcome && <p>{outcomeLabels[point.outcome] ?? point.outcome}</p>}
                {point.reason && <p className="break-words">{point.reason}</p>}
                {canDispatch && <Button type="button" variant="outline" aria-expanded={dispatchOpen} disabled={pending}
                  onClick={() => setDispatchPoint(dispatchOpen ? undefined : { caseId, reportId: report.reportId, pointId: point.pointId })}>
                  Chọn tuyến và giao xác minh
                </Button>}
                {canDispatch && dispatchOpen && <VerificationDispatch session={session} projectId={projectId}
                  target={dispatchPoint} validatingCase={pending} />}
                {point.evidenceRefs.length > 0 ? <div className="flex flex-wrap gap-2">
                  {point.evidenceRefs.map((ref, i) => <CasePhoto key={ref.evidenceId} session={session}
                    scope={{ projectId, sourceId: ref.sourceId }} fileId={ref.fileId} label={`Ảnh xác minh ${i + 1}`} />)}
                </div> : <p className="case-workspace-meta">Chưa có ảnh xác minh cho điểm này.</p>}
                {point.defectIds.map(defectId => <Link key={defectId} className="rg-row-title block break-all font-mono text-xs"
                  state={{ from: location.pathname + location.search }} to={`/pm/defects/${defectId}/verify?projectId=${encodeURIComponent(projectId)}`}>Lỗi {defectId}</Link>)}
                {writable && !sourceReadback && point.resultId && point.outcome === 'CONFIRMED' && !!point.evidenceRefs.length &&
                  (!point.missingReason || point.missingReason === 'needs_link') &&
                  (sourceRouteId ? <SourceDecisionForm key={`${data.version}:${point.pointId}`} session={session}
                    verification={{ ...data, routeId: sourceRouteId }} point={point}
                    onSaved={defectId => confirmSource(point.pointId, defectId, sourceRouteId)} /> : <p>Hồ sơ chưa xác định một tuyến nguồn. Chưa thể xử lý lỗi trên tuyến.</p>)}
              </article>
            })}
          </details>)}
        </section>
        <aside className={panel} aria-label="Kết luận hồ sơ">
          <h2 className="font-semibold">Kết luận hồ sơ</h2>
          <p>{data.readyPoints} / {data.totalPoints} điểm sẵn sàng</p>
          {status.isError && <ReadError error={status.error} retry={() => void status.refetch()} />}
          {status.data?.conclusion && <>
            <p>{outcomeLabels[status.data.conclusion.outcome]}</p>
            <p className="break-words">{status.data.conclusion.reason}</p>
          </>}
          {!status.data?.conclusion && status.data?.status === 'AWAITING_EVIDENCE' && <p>Đang chờ bổ sung bằng chứng.</p>}
          {writable && !sourceReadback && canConclude && <form className="space-y-3" onSubmit={event => {
            event.preventDefault()
            if (!pending && reason.trim() && verification.data && (!confirm || confirm === verification.data.etag)) {
              if (confirm) conclusion.mutate()
              else setConfirm(verification.data.etag)
            }
          }}>
            <p>{outcomeLabels[data.suggestedOutcome]}</p>
            <RgTextarea label="Lý do" value={reason} onValueChange={setReason} rows={3} maxLength={1000}
              required disabled={pending || !!confirm} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending || !reason.trim() || !!confirm && confirm !== verification.data?.etag}>
                {confirm ? 'Xác nhận gửi' : data.suggestedOutcome === 'NEEDS_EVIDENCE' ? 'Yêu cầu bổ sung' : 'Lưu kết luận'}
              </Button>
              {confirm && <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirm(undefined)}>Quay lại</Button>}
            </div>
            {confirm && confirm !== verification.data?.etag && <p role="alert">Bằng chứng vừa thay đổi. Quay lại để kiểm tra trước khi xác nhận.</p>}
          </form>}
          {conclusion.isPending && <p role="status">Đang xử lý kết luận…</p>}
          {conclusion.isError && <ReadError error={conclusion.error} retry={() => void readback().catch(setReadbackError)} />}
          {conclusion.isSuccess && !readbackError && <p role="status">Đã đọc lại kết luận hồ sơ.</p>}
          {!!readbackError && <ReadError error={readbackError} retry={() => {
            const receipt = conclusion.data
            void (receipt ? completeConclusion(receipt) : readback().then(() => setReadbackError(undefined))).catch(setReadbackError)
          }} />}
        </aside>
      </div>}
    {!verification.isError && data && <CaseReportProgressPanel session={session} caseId={caseId} projectScope={projectId} />}
  </>
}
