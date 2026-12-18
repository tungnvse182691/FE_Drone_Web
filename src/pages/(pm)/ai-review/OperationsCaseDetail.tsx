import { businessLabel } from '../../../lib/businessLabel'
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, ImageIcon, Map as MapIcon, MapPin } from 'lucide-react'
import type { Pm12Session, ReporterRoutingPoint } from '../../../api/pm12'
import {
  caseProblem, isCaseId, verificationCaseService, verificationDispatchRoutes, verificationRouteProblem, type ReporterVerificationTarget, type RoutingCandidate, type VerificationPoint,
} from '../../../api/services/verificationCaseService'
import { readFlightRoute } from '../../../api/services/pm12FlightService'
import { refreshCaseReportProgress } from '../../../api/services/caseReportQueries'
import { defectTypeCatalog } from '../../../api/services/defectTypeCatalog'
import { Button } from '../../../components/ui/Button'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { activeVerificationPoint } from './verificationSelection'
import { PointEvidence } from './PointEvidence'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { CaseReportProgressPanel } from './CaseReportProgressPanel'
import { isMapPosition, operationsRouteGeometry } from '../alignment/operationsMapGeometry'

import { ReporterPhoto } from './ReporterPhoto'

const RoutingMapView = lazy(() => import('./RoutingMapView').then(module => ({ default: module.RoutingMapView })))
const OperationsMapCanvas = lazy(() => import('../project-overview/OperationsMapCanvas').then(module => ({ default: module.OperationsMapCanvas })))
const panel = 'case-panel space-y-3'
const outcomeLabels: Record<string, string> = {
  CONFIRMED: 'Có lỗi', NO_DEFECT: 'Không có lỗi', NEEDS_EVIDENCE: 'Cần bổ sung bằng chứng',
}
export const reasonLabels: Record<string, string> = {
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
  return candidate.eligible === true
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
  return <header className="case-page-head">
    <h1 ref={heading} tabIndex={-1} className="case-workspace-title">{title}</h1>
    <p className="case-code">{caseCode?.trim() ? `Hồ sơ ${caseCode}` : 'Hồ sơ'}</p>
  </header>
}

function ReadError({ error, retry }: { error: unknown; retry: () => void }) {
  return <div role="alert" className="space-y-2">
    <p>{caseProblem(error)}</p>
    <Button size="sm" variant="outline" onClick={retry}>Đọc lại</Button>
  </div>
}

function useRoutingAssessment(session: Pm12Session, caseId: string, reportId: string) {
  return useQuery({
    queryKey: ['case-operations', session, 'routing', caseId, reportId], retry: false, staleTime: 0, refetchOnWindowFocus: true,
    queryFn: ({ signal }) => verificationCaseService.routing(session, caseId, reportId, signal),
  })
}

export function RoutingCaseDetail({ session, caseId, reportId, reportPicker, onRefreshInbox }:
  DetailProps & { reportId: string; reportPicker: ReactNode }) {
  const assessment = useRoutingAssessment(session, caseId, reportId)
  return <>
    <CaseHeading caseCode={assessment.isError ? undefined : assessment.data?.data.caseCode} title="Định tuyến hồ sơ" />
    {reportPicker}
    <RoutingReportDetail key={reportId} session={session} caseId={caseId} reportId={reportId}
      onRefreshInbox={onRefreshInbox} assessment={assessment} />
  </>
}

function RoutingReportDetail({ session, caseId, reportId, onRefreshInbox, assessment }:
  DetailProps & { reportId: string; assessment: ReturnType<typeof useRoutingAssessment> }) {
  const queryClient = useQueryClient()
  const [route, setRoute] = useState<{ candidate: RoutingCandidate; evaluationVersion: string; etag: string }>()
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState<{ action: 'route' | 'supplement'; etag: string; evaluationVersion: string }>()
  const previewTrigger = useRef<HTMLButtonElement>(null)
  const supplementTrigger = useRef<HTMLButtonElement>(null)
  const [refreshError, setRefreshError] = useState<unknown>()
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
  function closePreview() {
    const trigger = confirm?.action === 'route' ? previewTrigger : supplementTrigger
    setConfirm(undefined)
    requestAnimationFrame(() => trigger.current?.focus())
  }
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
  const candidateVersion = selected && isCaseId(selected.roadSectionId) && isCaseId(selected.routeVersionId) &&
    selected.routeVersionId.toLowerCase() === selected.routeId.toLowerCase()
    ? { projectId: selected.projectId, roadSectionId: selected.roadSectionId, routeVersionId: selected.routeVersionId }
    : undefined
  const retryAssessment = () => {
    setRoute(undefined)
    setConfirm(undefined)
    void assessment.refetch()
  }

  return <>
    {command.isSuccess ? <div className={panel}>
      <p role="status">{reportName} · {command.variables === 'route' ? 'Đã định tuyến.' : 'Đã gửi yêu cầu bổ sung cho người báo.'}</p>
      {!!refreshError && <ReadError error={refreshError} retry={() => {
        void refreshRouting(command.variables).then(() => setRefreshError(undefined)).catch(setRefreshError)
      }} />}
    </div> : assessment.isError ? <ReadError error={assessment.error} retry={retryAssessment} />
      : !data ? <p role="status">Đang đọc hồ sơ…</p> : <div className="case-split">
        <section className={panel} aria-label="Ảnh người báo">
          <h2 className="font-semibold">Ảnh người báo</h2>
          <p className="break-all text-xs">{reportName}</p>
          {!assessment.isFetching && (data.photoFileIds.length ? <div className="flex flex-wrap gap-2">
            {data.photoFileIds.map((fileId, index) => <ReporterPhoto key={`${data.evaluationVersion}:${fileId}`} session={session}
              scope={{ kind: 'routing', caseId, reportId, fileId }} label={`Ảnh phản ánh ${index + 1}`} />)}
          </div> : <p>Không có ảnh trong báo cáo nguồn.</p>)}
        </section>
        <section className={panel} aria-label="Đối chiếu vị trí">
          <h2 className="font-semibold">Đối chiếu vị trí</h2>
          <CaseLocation point={data.point} />
          <Suspense fallback={<p className="case-map-empty" role="status">Đang tải bản đồ…</p>}>
            <RoutingMapView gps={gps} company w07
              selectionKey={JSON.stringify([caseId, reportId, data.evaluationVersion, candidateVersion])}
              focus={null} candidate={candidateVersion} />
          </Suspense>
          {selected && !candidateVersion && <p className="case-workspace-meta">Ứng viên chưa có đủ mã phiên bản để hiển thị bề rộng.</p>}
          <h2 className="font-semibold">Tuyến ứng viên</h2>
          {!data.candidates.length && <p>Máy chủ chưa trả tuyến ứng viên.</p>}
          <fieldset className="case-candidates" disabled={!enabled || !!confirm}>
            <legend className="case-workspace-meta pb-2">Chọn tuyến để đối chiếu</legend>
            {data.candidates.map(candidate => <label key={`${candidate.projectId}:${candidate.routeId}`}
              className="case-candidate">
              <input className="mt-1" name="routing-candidate" type="radio"
                checked={selected === candidate} onChange={() => {
                  if (assessment.data) setRoute({ candidate, etag: assessment.data.etag, evaluationVersion: data.evaluationVersion })
                }} />
              <span className="min-w-0">
                <span className="block break-words font-semibold">
                  {candidate.roadSectionName || candidate.roadSectionCode || 'Đoạn đường'}
                </span>
                <span className="block break-words text-xs">
                  {[candidate.projectName, candidate.roadSectionName && candidate.roadSectionCode].filter(Boolean).join(' · ')}
                </span>
                <span className="block text-sm">
                  {candidate.centerlineDistanceM == null ? 'Chưa đo được khoảng cách' : `${candidate.centerlineDistanceM.toFixed(1)} m đến tim tuyến`}
                  <br />{hasGps && routeIsEligible(candidate) ? 'Đủ điều kiện' : !hasGps ? 'Thiếu GPS hợp lệ' :
                    !candidate.insideEnds ? 'Ngoài hai đầu tuyến' :
                      (candidate.centerlineDistanceM ?? 0) > 60 ? 'Ngoài phạm vi 60 m' : 'Không đủ điều kiện'}
                </span>
              </span>
            </label>)}
          </fieldset>
          <button type="button" className="case-action case-action-primary" ref={previewTrigger}
            disabled={!enabled || !hasGps || !selected || !routeIsEligible(selected)}
            onClick={() => confirmAction('route')}>Kiểm tra trước khi định tuyến</button>
          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <RgTextarea label="Nội dung cần bổ sung" value={message} maxLength={1000} rows={3}
              disabled={!enabled} onValueChange={setMessage} />
            <button type="button" className="case-action" ref={supplementTrigger} disabled={!enabled || !message.trim()}
              onClick={() => confirmAction('supplement')}>Xem trước yêu cầu bổ sung</button>
          </div>
        </section>
      </div>}
    {confirm && <AppDialog open onOpenChange={open => { if (!open) closePreview() }} className="case-dialog"
      title={confirm.action === 'route' ? 'Xem trước định tuyến' : 'Nội dung người báo sẽ nhận'}
      preventClose={command.isPending} footer={<>
        <Button variant="outline" disabled={command.isPending} onClick={closePreview}>Quay lại</Button>
        <Button disabled={!enabled || !confirmationCurrent} onClick={() => command.mutate(confirm.action)}>
          {confirm.action === 'route' ? 'Xác nhận định tuyến' : 'Gửi yêu cầu bổ sung'}
        </Button>
      </>}>
      <p className="break-all text-xs">{reportName}</p>
      {confirm.action === 'supplement' ? <p className="whitespace-pre-wrap break-words">{message.trim()}</p> :
        selected && <div className="break-all text-xs">
          <p>Tuyến {businessLabel(selected.routeId, selected, 'routeId')}</p>
          <p>Dự án {businessLabel(selected.projectId, selected, 'projectId')}</p>
        </div>}
      {!confirmationCurrent && <p role="alert">Hồ sơ vừa thay đổi. Quay lại để kiểm tra trước khi xác nhận.</p>}
      {command.isError && <ReadError error={command.error} retry={retryAssessment} />}
      {command.isPending && <p role="status">Đang gửi lệnh…</p>}
    </AppDialog>}
    {command.isPending && !confirm && <p role="status">Đang đọc lại hàng chờ…</p>}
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

  return <div className="case-dispatch case-stack">
    {point.data?.routeId ? <p className="break-all">Tuyến {businessLabel(point.data.routeId, point.data, 'routeId')}</p> :
      <RgSelect label="Chọn tuyến xác minh" value={allowed ? chosenRoute : ''} onValueChange={setSelectedRouteId}
        placeholder="Chọn tuyến để xem trước" options={routeIds.map(id => ({ value: id, label: id }))} />}
    {allowed && preview.isFetching && <p role="status">Đang đọc hình học tuyến…</p>}
    {allowed && preview.isError && <ReadError error={preview.error} retry={() => void preview.refetch()} />}
    {allowed && routeProblem && <p role="alert">{routeProblem}</p>}
    {allowed && route && !map && <p role="alert">Tuyến chưa có tim tuyến hợp lệ để xem trước.</p>}
    {allowed && route && map && !preview.isError && <>
      <Suspense fallback={<p role="status">Đang tải bản đồ tuyến…</p>}>
        <OperationsMapCanvas data={map.data} focusLine={route.centerline} pins={map.pins} selectedId={target.pointId} onSelect={() => {}} />
      </Suspense>
      {!validatingCase && !preview.isFetching && !routeProblem && <div className="flex flex-wrap gap-2">
        <Link className="case-action case-action-primary" to={'/pm/field-tasks?' + new URLSearchParams({ ...params, view: 'create', geometryVersion: route.geometryVersion })}>
          Giao xác minh hiện trường
        </Link>
        <Link className="case-action" to={'/pm/surveys/create?' + new URLSearchParams({ ...params, mode: 'b6' })}>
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
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const [action, setAction] = useState<SourceAction>(point.defectIds.length ? 'SPLIT' : 'LINK')
  const [cursor, setCursor] = useState<string>()
  const [previous, setPrevious] = useState<(string | undefined)[]>([])
  const [target, setTarget] = useState('')
  const [type, setType] = useState('')
  const [severity, setSeverity] = useState('')
  const [reason, setReason] = useState('')
  const routeId = verification.routeId!
  const worklist = useQuery({
    queryKey: ['case-operations', session, 'worklist', verification.projectId, routeId, cursor], retry: false, staleTime: 0, enabled: open,
    queryFn: ({ signal }) => verificationCaseService.worklist(session, verification.projectId, routeId, cursor, signal),
  })
  const types = useQuery({
    queryKey: ['case-operations', session, 'defect-types'], enabled: open && action !== 'LINK', retry: false,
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
  useCaseNavigationState(open, mutation.isPending)
  const saving = mutation.isPending
  const disabled = saving || worklist.isFetching || worklist.isError || !worklist.data
  const incomplete = !reason.trim() || (action === 'LINK' ? !candidates.some(item => item.defectId === target) :
    !typeOptions.some(option => option.value === type) || !severity)

  if (mutation.isSuccess) return <p role="status">Máy chủ đã nhận quyết định nguồn.</p>

  function closeSource() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  return <>
    <button type="button" className={point.defectIds.length ? 'case-action' : 'case-action case-action-primary'}
      ref={trigger} onClick={() => setOpen(true)}>
      {point.defectIds.length ? 'Tách thành lỗi mới' : 'Gắn hoặc tạo lỗi'}
    </button>
    {open && <AppDialog open className="case-dialog" title="Xử lý điểm phản ánh"
      onOpenChange={next => { if (!next) closeSource() }} preventClose={saving}>
      <form className="case-stack" onSubmit={event => {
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
    {mutation.isError && <ReadError error={mutation.error} retry={() => void worklist.refetch()} />}
    <div className="case-dialog-actions">
      <Button variant="outline" disabled={saving} onClick={closeSource}>Quay lại</Button>
      <Button type="submit" disabled={disabled || incomplete}>Xác nhận xử lý</Button>
    </div>
      </form>
    </AppDialog>}
  </>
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
  const [confirm, setConfirm] = useState<{ etag: string; version: string }>()
  const conclusionTrigger = useRef<HTMLButtonElement>(null)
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
    queryKey: ['case-operations', session, 'active-points', projectId, caseId, verification.data?.data.version], retry: false, staleTime: 0,
    enabled: !historical && !verification.isError && !!verification.data,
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
      if (!verification.data || !status.data || !confirmationCurrent || !writable || !canConclude || !!sourceReadback ||
          verification.isFetching || status.isFetching || verification.isError || status.isError) {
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
  const confirmationCurrent = !!confirm && confirm.etag === verification.data?.etag && confirm.version === status.data?.version
  const conclusionLabel = data?.suggestedOutcome === 'NEEDS_EVIDENCE' ? 'Yêu cầu bổ sung' : 'Kết luận hồ sơ'
  const firstPendingReport = data?.reports.find(report => report.points.some(point => !point.ready))?.reportId

  function closeConclusion() {
    setConfirm(undefined)
    setReason('')
    requestAnimationFrame(() => conclusionTrigger.current?.focus())
  }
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
        <section className="case-panel case-list" aria-labelledby="case-reports">
          <header className="case-section-head">
            <h2 id="case-reports">Báo cáo trong hồ sơ</h2>
            <span className="case-workspace-meta">{data.reports.length} báo cáo</span>
          </header>
          {activePoints.isError && <ReadError error={activePoints.error} retry={() => void activePoints.refetch()} />}
          {sourceNotice && <p role="status">{sourceNotice}</p>}
          {historical && <p role="status">Hồ sơ lịch sử chỉ đọc.</p>}
          {!selectionMatches && <p role="alert">Không tìm thấy phản ánh hoặc điểm đã chọn trong hồ sơ.</p>}
          {data.reports.length ? <p className="case-report-columns">STT</p>
            : <p className="case-list-message">Hồ sơ chưa có báo cáo.</p>}
          {data.reports.map((report, index) => <details key={report.reportId}
            open={report.reportId === (reportId ?? firstPendingReport ?? data.reports[0]?.reportId) || undefined}
            className="case-report">
            <summary>
              <span className="case-list-stt pm-stt">{index + 1}</span>
              <span className="case-report-icon" aria-hidden="true"><ImageIcon size={18} /></span>
              <span className="case-report-label">
                <strong>{report.reportCode?.trim() ? 'Phản ánh ' + report.reportCode : 'Phản ánh'}</strong>
                <small>{report.points.length} điểm · {report.points.reduce((total, point) => total + point.evidenceRefs.length, 0)} ảnh xác minh</small>
              </span>
              <span className="case-state" data-state={!report.points.length ? undefined : report.points.every(point => point.ready) ? 'CONCLUDED' : 'AWAITING_EVIDENCE'}>
                {report.points.some(point => !point.ready) ? 'Chờ xác minh' : report.points.length ? 'Sẵn sàng' : 'Chưa có điểm'}
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            {report.points.map((point, pointIndex) => {
                const queuePoint = historical || activePoints.isError ? undefined :
                  activeVerificationPoint(activePoints.data, projectId, caseId, report.reportId, point.pointId)
                const sourceRouteId = data.routeId ?? queuePoint?.routeId
                const selectedPoint = report.reportId === reportId && point.pointId === pointId
                const canDispatch = writable && (!reportId || report.reportId === reportId) &&
                  (!pointId || selectedPoint) && point.ready === false &&
                  !point.taskId && !point.resultId && point.missingReason === 'missing_result'
                const dispatchOpen = dispatchPoint?.reportId === report.reportId && dispatchPoint.pointId === point.pointId
                return <article key={point.pointId} aria-current={selectedPoint ? 'true' : undefined}
                  className={`mt-3 space-y-2 border-t border-[var(--border)] pt-3${selectedPoint ? ' case-selected-point' : ''}`}>
                <h3 className="break-all text-xs">Điểm {pointIndex + 1}</h3>
                <div className="pm-case-location"><MapPin size={16} aria-hidden="true" /><CaseLocation point={point.point} /></div>
                <p>{point.ready ? 'Sẵn sàng kết luận' : reasonLabels[point.missingReason ?? ''] ?? point.missingReason ?? 'Chờ xác minh'}</p>
                {point.outcome && <p>{outcomeLabels[point.outcome] ?? point.outcome}</p>}
                {point.reason && <p className="break-words">{point.reason}</p>}
                <div className="proof-pair pm-case-proof">
                  <section>
                    <h4>Ảnh phản ánh</h4>
                    {activePoints.isFetching ? <p role="status">Đang kiểm tra ảnh…</p> :
                      isCaseId(queuePoint?.photoEvidenceId) ?
                        <ReporterPhoto key={JSON.stringify([session, data.version, queuePoint.photoEvidenceId])}
                          session={session} label={`Ảnh phản ánh ${report.reportCode ?? ''}`}
                          scope={{ kind: 'verification', projectId, caseId, reportId: report.reportId, evidenceId: queuePoint.photoEvidenceId }} />
                      : <p className="case-workspace-meta">Không có ảnh phản ánh để xem.</p>}
                  </section>
                  <PointEvidence key={JSON.stringify([session, projectId, caseId, data.version, report.reportId, point.pointId])}
                    session={session} projectId={projectId} reportId={report.reportId} point={point} />
                </div>
                {canDispatch && <Button type="button" variant="outline" aria-expanded={dispatchOpen} disabled={pending}
                  onClick={() => setDispatchPoint(dispatchOpen ? undefined : { caseId, reportId: report.reportId, pointId: point.pointId })}>
                  Chọn tuyến và giao xác minh
                </Button>}
                {canDispatch && dispatchOpen && <VerificationDispatch session={session} projectId={projectId}
                  target={dispatchPoint} validatingCase={pending} />}
                {point.defectIds.map(defectId => <Link key={defectId} className="rg-row-title block break-all text-xs"
                  state={{ from: location.pathname + location.search }} to={`/pm/defects/${defectId}/verify?projectId=${encodeURIComponent(projectId)}`}>Mở hồ sơ lỗi</Link>)}
                {writable && !sourceReadback && point.resultId && point.outcome === 'CONFIRMED' && !!point.evidenceRefs.length &&
                  (!point.missingReason || point.missingReason === 'needs_link') &&
                  (sourceRouteId ? <SourceDecisionForm key={`${data.version}:${point.pointId}`} session={session}
                    verification={{ ...data, routeId: sourceRouteId }} point={point}
                    onSaved={defectId => confirmSource(point.pointId, defectId, sourceRouteId)} /> : <p>Hồ sơ chưa xác định một tuyến nguồn. Chưa thể xử lý lỗi trên tuyến.</p>)}
              </article>
            })}
          </details>)}
        </section>
        <aside className="case-panel case-list" aria-labelledby="case-conclusion">
          <header className="case-section-head"><h2 id="case-conclusion">Kết luận hồ sơ</h2></header>
          <div className="case-panel-body space-y-3">
          <p className="case-score"><strong>{data.readyPoints} / {data.totalPoints}</strong> điểm sẵn sàng</p>
          <div className="case-point-meter pm-case-meter" aria-hidden="true">
            {data.reports.flatMap(report => report.points.map(point =>
              <i key={point.pointId} data-ready={point.ready || undefined} />))}
          </div>
          {!data.ready && !status.data?.conclusion && <p className="case-workspace-meta">Hoàn tất xác minh các điểm còn thiếu trước khi kết luận.</p>}
          {status.isError && <ReadError error={status.error} retry={() => void status.refetch()} />}
          {status.data?.conclusion && <>
            <p>{outcomeLabels[status.data.conclusion.outcome]}</p>
            <p className="break-words">{status.data.conclusion.reason}</p>
          </>}
          {!status.data?.conclusion && status.data?.status === 'AWAITING_EVIDENCE' && <p>Đang chờ bổ sung bằng chứng.</p>}
          {writable && !sourceReadback && <>
            <button type="button" className="case-action case-action-primary" ref={conclusionTrigger}
              disabled={pending || !canConclude} onClick={() => {
                if (verification.data && status.data) setConfirm({ etag: verification.data.etag, version: status.data.version })
              }}>{conclusionLabel}</button>
          </>}
          {confirm && <AppDialog open className="case-dialog" title={conclusionLabel}
            onOpenChange={open => { if (!open) closeConclusion() }} preventClose={conclusion.isPending}>
            <form className="case-stack" onSubmit={event => {
              event.preventDefault()
              if (!pending && confirmationCurrent && writable && canConclude && !sourceReadback && reason.trim()) conclusion.mutate()
            }}>
              <p>{outcomeLabels[data.suggestedOutcome]}</p>
              <RgTextarea label={data.suggestedOutcome === 'NEEDS_EVIDENCE' ? 'Bằng chứng cần bổ sung' : 'Lý do kết luận'}
                value={reason} onValueChange={setReason} rows={3} maxLength={1000} required disabled={pending || !confirmationCurrent} />
              {!confirmationCurrent && <p role="alert">Hồ sơ vừa thay đổi. Quay lại để kiểm tra trước khi xác nhận.</p>}
              {conclusion.isPending && <p role="status">Đang xử lý kết luận…</p>}
              {conclusion.isError && <ReadError error={conclusion.error} retry={() => void readback().catch(setReadbackError)} />}
              <div className="case-dialog-actions">
                <Button variant="outline" disabled={conclusion.isPending} onClick={closeConclusion}>Quay lại</Button>
                <Button type="submit" disabled={pending || !confirmationCurrent || !writable || !canConclude || !!sourceReadback || !reason.trim()}>
                  {data.suggestedOutcome === 'NEEDS_EVIDENCE' ? 'Gửi yêu cầu' : 'Xác nhận kết luận'}
                </Button>
              </div>
            </form>
          </AppDialog>}
          {conclusion.isPending && <p role="status">Đang xử lý kết luận…</p>}
          {!confirm && conclusion.isError && <ReadError error={conclusion.error} retry={() => void readback().catch(setReadbackError)} />}
          {conclusion.isSuccess && !readbackError && <p role="status">Đã đọc lại kết luận hồ sơ.</p>}
          {!!readbackError && <ReadError error={readbackError} retry={() => {
            const receipt = conclusion.data
            void (receipt ? completeConclusion(receipt) : readback().then(() => setReadbackError(undefined))).catch(setReadbackError)
          }} />}
          <div className="pm-case-path">
            <Link className="case-action" to={'/pm/map?' + new URLSearchParams(isCaseId(data.routeId) ? { projectId, routeId: data.routeId } : { projectId })}>
              <MapIcon size={16} aria-hidden="true" /> Mở bản đồ tuyến
            </Link>
          </div>
          </div>
        </aside>
      </div>}
    {!verification.isError && data && <CaseReportProgressPanel session={session} caseId={caseId} projectScope={projectId} />}
  </>
}
