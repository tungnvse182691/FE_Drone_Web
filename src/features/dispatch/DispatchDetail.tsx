import { businessLabel } from '../../lib/businessLabel'
import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { ArrowLeft, ArrowUpRight, LocateFixed, MessageSquarePlus } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session, type Pm12Session } from '../../api/pm12'
import { caseProblem, isCaseId, verificationCaseService } from '../../api/services/verificationCaseService'
import { Dialog, DialogContent } from '../../components/arc/dialog/dialog'
import { useCaseNavigationState } from '../../pages/(pm)/ai-review/CaseNavigationGuard'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { DispatchDetailPhoto } from './DispatchDetailPhoto'
import { chooseCandidate, readDecisionRecovery, reporterLocation, selectedCandidate, type DispatchReading } from './dispatchDetailSelection'
import './DispatchDetail.css'

const DispatchMap = lazy(() => import('./DispatchDetailMap').then(module => ({ default: module.DispatchDetailMap })))

type DetailProps = { caseId: string; reportId: string; onDone: () => void; onBack: () => void }
type Action = 'route' | 'supplement'
type Confirmation = { action: Action; reading: DispatchReading }

export function DispatchDetail(props: DetailProps) {
  const session = useAuthStore(useShallow(selectPm12Session))
  if (session?.[2] !== RoleCode.SUPERVISOR || !isCaseId(props.caseId) || !isCaseId(props.reportId)) {
    return <section className="dispatch-detail" aria-label="Chi tiết phản ánh">
      <header className="dispatch-detail__header">
        <BackButton onBack={props.onBack} />
        <h2>Chi tiết phản ánh</h2>
      </header>
      <p className="dispatch-detail__empty" role="alert">Không thể mở phản ánh này.</p>
    </section>
  }
  return <ScopedDetail key={JSON.stringify([session, props.caseId, props.reportId])} {...props} session={session} />
}

function BackButton({ onBack, disabled }: { onBack: () => void; disabled?: boolean }) {
  return <button type="button" className="dispatch-detail__button dispatch-detail__back" onClick={onBack} disabled={disabled}>
    <ArrowLeft size={18} aria-hidden="true" /> Hàng chờ
  </button>
}

function ScopedDetail({ session, caseId, reportId, onDone, onBack }: DetailProps & { session: Pm12Session }) {
  const client = useQueryClient()
  const heading = useRef<HTMLHeadingElement>(null)
  const routeButton = useRef<HTMLButtonElement>(null)
  const supplementButton = useRef<HTMLButtonElement>(null)
  const focusReturn = useRef<HTMLButtonElement | null>(null)
  const sending = useRef(false)
  const mounted = useRef(false)
  const notifiedDone = useRef(false)
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState<Action>()
  const [photoBlocked, setPhotoBlocked] = useState(false)
  const [choice, setChoice] = useState<ReturnType<typeof chooseCandidate>>()
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const radioGroup = useId()
  const actionHintId = useId()
  const queryKey = ['dispatch-detail', session, caseId, reportId] as const
  const assessment = useQuery({
    queryKey,
    queryFn: ({ signal }) => verificationCaseService.routing(session, caseId, reportId, signal),
    enabled: !finished,
    refetchOnMount: 'always',
    retry: false,
    gcTime: 0,
  })
  const reading = assessment.isError || finished ? undefined : assessment.data
  const data = reading?.data
  const reportLabel = data?.reportCode ? `Phản ánh ${data.reportCode}` : 'Chi tiết phản ánh'
  const location = reporterLocation(data?.point)
  const selected = selectedCandidate(reading, choice)
  const readReady = !!reading && !assessment.isFetching && !busy
  const fresh = !!reading && confirmation?.reading.etag === reading.etag &&
    confirmation.reading.data.evaluationVersion === reading.data.evaluationVersion

  useLayoutEffect(() => {
    mounted.current = true
    heading.current?.focus({ preventScroll: true })
    return () => { mounted.current = false }
  }, [])
  useCaseNavigationState(!finished && (!!confirmation || !!message.trim()), busy, reportId)
  useLayoutEffect(() => {
    if (confirmation || finished || !focusReturn.current) return
    const trigger = focusReturn.current
    const target = trigger.isConnected && !trigger.disabled ? trigger : heading.current
    target?.focus({ preventScroll: true })
  }, [confirmation, finished])

  useEffect(() => {
    if (!finished || busy || notifiedDone.current) return
    // The navigation guard reads the state registered during this commit.
    notifiedDone.current = true
    onDone()
  }, [finished, busy, onDone])

  const purgePhotos = useCallback(() => {
    client.removeQueries({
      predicate: ({ queryKey: [resource, epoch, keyCaseId, , scope] }) =>
        resource === 'case-reporter-photo' && epoch === session[0] && keyCaseId === caseId &&
        (scope as { reportId?: string } | undefined)?.reportId === reportId,
    })
  }, [client, session, caseId, reportId])

  useEffect(() => {
    if (assessment.isError) purgePhotos()
  }, [assessment.isError, purgePhotos])

  const refetchAssessment = assessment.refetch
  const recheckPhotoPermission = useCallback(() => {
    setPhotoBlocked(true)
    purgePhotos()
    void refetchAssessment()
  }, [purgePhotos, refetchAssessment])
  function refresh() {
    setChoice(undefined)
    setConfirmation(undefined)
    void refetchAssessment().then(result => {
      if (mounted.current && result.isSuccess) setPhotoBlocked(false)
    })
  }
  function open(action: Action) {
    if (!readReady || !reading || (action === 'route' && (!selected || !location))) return
    focusReturn.current = action === 'route' ? routeButton.current : supplementButton.current
    setProblem('')
    setConfirmation({ action, reading })
  }

  async function submit() {
    if (sending.current || !readReady || !confirmation || !fresh || !reading) return
    const current = client.getQueryState<DispatchReading>(queryKey)
    if (current?.fetchStatus !== 'idle' || current.status !== 'success' || current.data !== reading) return
    const { action } = confirmation
    if (action === 'route' && (!selected || !location)) return
    if (action === 'supplement' && !message.trim()) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      if (action === 'route' && selected) await verificationCaseService.route(session, reading, selected)
      if (action === 'supplement') await verificationCaseService.supplement(session, reading, message)
    } catch (error) {
      if (!mounted.current) return
      const recovery = readDecisionRecovery(isAxiosError(error) ? error.response?.status : undefined)
      setProblem(caseProblem(error))
      if (recovery !== 'retry') {
        if (recovery === 'access') {
          setPhotoBlocked(true)
          purgePhotos()
        }
        setChoice(undefined)
        setConfirmation(undefined)
        await refetchAssessment()
      }
      return
    } finally {
      sending.current = false
      if (mounted.current) setBusy(false)
    }

    purgePhotos()
    if (!mounted.current) {
      const [epoch, userId, role] = session
      void client.invalidateQueries({ queryKey: ['pm12', epoch, userId, role, 'searchRoutingInbox'] })
      return
    }
    setMessage('')
    setFinished(action)
    setConfirmation(undefined)
  }

  const routeHint = !location ? 'Cần tọa độ hợp lệ để chuyển dự án.'
    : !data?.candidates.some(candidate => candidate.eligible === true) ? 'Chưa có tuyến đủ điều kiện.'
    : !selected ? 'Chọn một tuyến đủ điều kiện để chuyển.' : undefined

  return <section className="dispatch-detail" aria-labelledby={radioGroup + '-heading'}>
    <header className="dispatch-detail__header">
      <BackButton onBack={onBack} disabled={busy} />
      <div className="dispatch-detail__identity">
        <h2 ref={heading} tabIndex={-1} id={radioGroup + '-heading'}>{reportLabel}</h2>
        {data?.caseCode && <p>Hồ sơ {data.caseCode}</p>}
      </div>
    </header>
    {finished ? <p className="dispatch-detail__empty" role="status">
      {finished === 'route' ? 'Đã chuyển phản ánh đến dự án.' : 'Đã gửi yêu cầu bổ sung.'}
    </p> : assessment.isError ? <div className="dispatch-detail__empty" role="alert">
      <p>{caseProblem(assessment.error)}</p>
      <button type="button" className="dispatch-detail__button" onClick={refresh}>Đọc lại phản ánh</button>
    </div> : !data ? <div className="dispatch-detail__empty" role="status">Đang đọc phản ánh…</div> : <>
      <Suspense fallback={<div className="dispatch-detail__map dispatch-detail__map--loading" role="status">Đang tải bản đồ…</div>}>
        <DispatchMap session={session} location={location} selected={selected} reportLabel={reportLabel} />
      </Suspense>
      <div className="dispatch-detail__body">
        <section className="dispatch-detail__evidence" aria-label="Ảnh phản ánh">
          <h3>Ảnh phản ánh</h3>
          {photoBlocked ? <p className="dispatch-detail__meta" role="status">Không thể xem ảnh với quyền hiện tại.</p>
            : !data.photoFileIds.length ? <p className="dispatch-detail__meta">Phản ánh chưa có ảnh.</p>
            : <div className="dispatch-detail__photos">
              {data.photoFileIds.map((fileId, index) => <DispatchDetailPhoto
                key={`${data.evaluationVersion}:${fileId}`} session={session} label={`Ảnh phản ánh ${index + 1}`}
                scope={{ kind: 'routing', caseId, reportId, fileId }} onPermissionLost={recheckPhotoPermission} />)}
            </div>}
          {location && <p className="dispatch-detail__coordinates">
            <LocateFixed size={15} aria-hidden="true" /><span className="sr-only">Tọa độ phản ánh </span>
            {location[1].toFixed(6)}, {location[0].toFixed(6)}
            {data.point.accuracyMeters != null && ` · ±${data.point.accuracyMeters} m`}
          </p>}
        </section>
        <fieldset className="dispatch-detail__candidates" disabled={!readReady || !!confirmation}>
          <legend>Tuyến ứng viên
            {data.candidates.length > 0 && <span className="dispatch-detail__distance-heading" aria-hidden="true">Đến tim tuyến</span>}
          </legend>
          {!data.candidates.length && <p className="dispatch-detail__meta">Máy chủ chưa trả tuyến ứng viên.</p>}
          {data.candidates.map(candidate => {
            const eligible = !!location && candidate.eligible === true
            const reason = eligible ? undefined : !location ? 'Thiếu tọa độ hợp lệ'
              : candidate.insideEnds === false ? 'Ngoài hai đầu tuyến' : 'Không đủ điều kiện'
            return <label className="dispatch-detail__candidate" key={`${candidate.projectId}:${candidate.routeId}`}>
              <input name={radioGroup} type="radio" disabled={!eligible} checked={selected === candidate}
                onChange={() => { if (reading && eligible) setChoice(chooseCandidate(reading, candidate)) }} />
              <span className="dispatch-detail__candidate-copy">
                <strong>{candidate.projectName || businessLabel(candidate.projectId, candidate, 'projectId')}</strong>
                <span className="dispatch-detail__meta">
                  {candidate.roadSectionName || candidate.roadSectionCode || candidate.roadSectionId || 'Chưa có thông tin đoạn đường'}
                </span>
                {reason && <small className="dispatch-detail__candidate-reason">{reason}</small>}
              </span>
              <span className="dispatch-detail__distance">
                {Number.isFinite(candidate.centerlineDistanceM) ? <>
                  <strong>{`${candidate.centerlineDistanceM!.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m`}</strong>
                  <span className="sr-only">đến tim tuyến</span>
                </> : <small>Chưa có khoảng cách</small>}
              </span>
            </label>
          })}
        </fieldset>
      </div>
      <footer className="dispatch-detail__footer">
        <div className="dispatch-detail__feedback">
          {!confirmation && problem && <p role="alert">{problem}</p>}
          {routeHint && <p id={actionHintId}>{routeHint}</p>}
        </div>
        <div className="dispatch-detail__actions">
          <button type="button" ref={supplementButton} className="dispatch-detail__button" disabled={!readReady}
            onClick={() => open('supplement')}><MessageSquarePlus size={18} aria-hidden="true" /> Yêu cầu bổ sung</button>
          <button type="button" ref={routeButton} className="dispatch-detail__button dispatch-detail__button--primary"
            aria-describedby={routeHint ? actionHintId : undefined} disabled={!readReady || !selected || !location}
            onClick={() => open('route')}><ArrowUpRight size={18} aria-hidden="true" /> Chuyển dự án</button>
        </div>
      </footer>
    </>}
    <Dialog open={!!confirmation} onOpenChange={open => { if (!open && !sending.current) setConfirmation(undefined) }}>
      <DialogContent title={confirmation?.action === 'supplement' ? 'Yêu cầu bổ sung' : 'Xác nhận chuyển dự án'}
        className="dispatch-detail-dialog" onCloseAutoFocus={event => {
          event.preventDefault()
          const trigger = focusReturn.current
          const target = trigger?.isConnected && !trigger.disabled ? trigger : heading.current
          target?.focus({ preventScroll: true })
        }}>
        {confirmation && <form className="dispatch-detail-dialog__form" onSubmit={event => { event.preventDefault(); void submit() }}>
          <p>{reportLabel}</p>
          {confirmation.action === 'supplement' ? <>
            <p>Lý do · Cần bổ sung vị trí hoặc ảnh</p>
            <label>Lời nhắn gửi người báo
              <textarea value={message} rows={4} maxLength={1000} required disabled={busy}
                onChange={event => setMessage(event.target.value)} />
            </label>
          </> : selected && <p><strong>{selected.projectName || businessLabel(selected.projectId, selected, 'projectId')}</strong>
            {(selected.roadSectionName || selected.roadSectionCode) && ` · ${selected.roadSectionName || selected.roadSectionCode}`}
          </p>}
          {!fresh && <p role="alert">Phản ánh đã thay đổi. Hãy quay lại và xác nhận lại.</p>}
          {problem && <p role="alert">{problem}</p>}
          <div className="dispatch-detail__actions">
            <button type="button" className="dispatch-detail__button" disabled={busy} onClick={() => setConfirmation(undefined)}>Quay lại</button>
            <button type="submit" className="dispatch-detail__button dispatch-detail__button--primary"
              disabled={!readReady || !fresh || (confirmation.action === 'route' ? !selected || !location : !message.trim())}>
              {busy ? 'Đang gửi…' : confirmation.action === 'route' ? 'Xác nhận chuyển' : 'Gửi yêu cầu'}
            </button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>
  </section>
}
