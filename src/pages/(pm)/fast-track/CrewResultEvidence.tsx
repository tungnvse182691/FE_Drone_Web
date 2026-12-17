import { Dialog, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { useEffect, useRef, useState } from 'react'
import { crewProblem, crewTaskService, resultETag, type CrewIncident, type CrewResultPhoto } from '../../../api/services/crewTaskService'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { CrewError, crewInput, crewPanel, crewTime, useCrewCommand } from '../field-tasks/crewWorkflow'

type PhotoLoad = { attempt: number; blob?: Blob; error?: unknown }

function useResultPhoto(projectId: string, { fileId, sourceId }: CrewResultPhoto, thumbnail: boolean, enabled: boolean) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<PhotoLoad>()
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void crewTaskService.resultPhoto(projectId, { fileId, sourceId }, thumbnail, controller.signal)
      .then(blob => { if (!controller.signal.aborted) setLoaded({ attempt, blob }) })
      .catch(error => { if (!controller.signal.aborted) setLoaded({ attempt, error }) })
    return () => {
      controller.abort()
      setLoaded(undefined)
    }
  }, [attempt, enabled, fileId, projectId, sourceId, thumbnail])
  const current = enabled && loaded?.attempt === attempt ? loaded : undefined
  return {
    blob: current?.blob, error: current?.error,
    retry: () => setAttempt(value => value + 1),
    imageError: () => setLoaded({ attempt, error: new Error('Trình duyệt không hiển thị được ảnh.') }),
  }
}

export function ResultSourcePhoto({ projectId, photo, label, preview = false }: {
  projectId: string; photo: CrewResultPhoto; label: string; preview?: boolean
}) {
  const anchor = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!preview || !anchor.current || visible) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true)
    })
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [preview, visible])

  const thumbnail = useResultPhoto(projectId, photo, true, preview && visible)
  const original = useResultPhoto(projectId, photo, false, open)
  const denied = [thumbnail.error, original.error].some(error =>
    [401, 403, 404, 410].includes(crewProblem(error).status ?? 0))
  const thumbnailUrl = useBlobUrl(denied ? undefined : thumbnail.blob)
  const originalUrl = useBlobUrl(denied ? undefined : original.blob)
  if (denied) return null

  return <figure ref={anchor} className="crew-result-evidence" aria-label={label}>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={preview ? 'crew-photo-trigger crew-result-preview' : 'rg-btn'} aria-label={'Mở ảnh gốc · ' + label}>
          {thumbnailUrl ? <img src={thumbnailUrl} alt="" onError={thumbnail.imageError} />
            : <span>{preview ? label : 'Mở ảnh · ' + label}</span>}
        </button>
      </DialogTrigger>
      {thumbnailUrl && <figcaption className="muted">{label}</figcaption>}
      {thumbnail.error != null && <div role="status">
        <p>{crewProblem(thumbnail.error).message}</p>
        <button type="button" className="rg-btn" onClick={thumbnail.retry}>Thử lại ảnh thu nhỏ</button>
      </div>}
      <DialogContent title={label} description="Ảnh hiện trường">
        {original.error != null ? <CrewError error={original.error} retry={original.retry} /> : originalUrl
          ? <img className="mx-auto max-h-[65vh] max-w-full rounded-lg object-contain" src={originalUrl} alt={label} onError={original.imageError} />
          : <p role="status">Đang tải ảnh…</p>}
      </DialogContent>
    </Dialog>
  </figure>
}

export function CrewEvidence({ projectId, taskId, fileId, label, preview = false }: {
  projectId: string; taskId: string; fileId: string; label: string; preview?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [retry, setRetry] = useState(0)
  const load = preview || open
  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    let objectUrl = ''
    setUrl('')
    setError(null)
    void crewTaskService.evidence(projectId, taskId, fileId, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    }).catch(failure => { if (!controller.signal.aborted) setError(failure) })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [projectId, taskId, fileId, load, retry])

  const imageError = () => setError(new Error('Trình duyệt không hiển thị được ảnh.'))
  const hasPreview = preview && !!url && !error
  return <figure className="crew-result-evidence">
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={hasPreview ? 'crew-photo-trigger' : 'rg-btn'} aria-label={'Mở ảnh ' + label}>
          {hasPreview ? <img src={url} alt="" onError={imageError} /> : 'Mở ảnh · ' + label}
        </button>
      </DialogTrigger>
      {hasPreview && <figcaption className="muted">{label}</figcaption>}
      <DialogContent title={label} description="Ảnh hiện trường">
        {error ? <CrewError error={error} retry={() => setRetry(value => value + 1)} /> : url
          ? <img className="mx-auto max-h-[65vh] max-w-full rounded-lg object-contain" src={url} alt={label} onError={imageError} />
          : <p role="status">Đang tải ảnh…</p>}
      </DialogContent>
    </Dialog>
  </figure>
}

type IncidentBody = { reason: string; severity?: string; decision?: 'NEEDS_NORMAL' | 'CONDITION_REPAIRED' }

function CrewIncidentCard({ projectId, taskId, scope, incident, refresh }: {
  projectId: string; taskId: string; scope: string; incident: CrewIncident; refresh: () => Promise<unknown>
}) {
  const [reason, setReason] = useState('')
  const [severity, setSeverity] = useState('')
  const [decision, setDecision] = useState<'' | NonNullable<IncidentBody['decision']>>('')
  const submit = useCrewCommand<IncidentBody, CrewIncident>([scope, projectId, taskId, incident.incidentId, 'incident'].join(':'))
  const pending = submit.entry?.command.body
  const canRequest = incident.actions.includes('REQUEST_VERIFICATION')
  const canConclude = incident.actions.includes('CONCLUDE')
  const needsSeverity = (pending?.decision ?? decision) === 'NEEDS_NORMAL' && (!incident.defectId || !!incident.localDefectId)
  const invalid = !reason.trim() || (!canRequest && !decision) || (needsSeverity && !severity)
  return <article className={crewPanel}>
    <h4 className="font-semibold">{incident.state} · {incident.incidentId}</h4>
    <p>{incident.code ?? incident.defectId} · {incident.reason}</p>
    {!incident.beforeLockProven && <p>Chưa chứng minh được bộ ảnh trước sửa đã khóa.</p>}
    {incident.conditionEvidence.map((photo, index) => <CrewEvidence key={photo.fileId} projectId={projectId}
      taskId={taskId} fileId={photo.fileId} label={'Hiện trạng ' + (index + 1)} />)}
    {!!incident.history?.length && <ol className="space-y-2">
      {incident.history.map((event, index) => <li key={index}>
        {crewTime(event.at)} · {event.state}
        {event.detail?.evidence?.filter(photo => !incident.conditionEvidence.some(current => current.fileId === photo.fileId))
          .map(photo => <CrewEvidence key={photo.fileId} projectId={projectId} taskId={taskId} fileId={photo.fileId} label="Ảnh xác minh" />)}
      </li>)}
    </ol>}
    <CrewError error={submit.error} projectId={projectId} />
    {(canRequest || canConclude || pending) && <form className="grid gap-2" onSubmit={async event => {
      event.preventDefault()
      const body = pending ?? { reason: reason.trim(), ...(decision && { decision }), ...(needsSeverity && { severity }) }
      if (!pending && (invalid || (body.decision ? !canConclude : !canRequest))) return
      try {
        await submit.run({ body, etag: resultETag(incident.version) },
          command => crewTaskService.incident(projectId, taskId, incident.incidentId, command.body.decision ? 'conclude' : 'request-verification', command),
          async () => { await crewTaskService.detail(projectId, taskId); await refresh() })
        setReason('')
        setDecision('')
        setSeverity('')
      } catch { await refresh() }
    }}>
      <label className="grid gap-1">Xử lý sự cố<select className={crewInput} value={pending?.decision ?? decision} disabled={submit.busy || !!pending}
        onChange={event => setDecision(event.target.value as typeof decision)}>
        {canRequest && <option value="">Yêu cầu đội chụp 3–5 ảnh hiện trạng</option>}
        {!canRequest && <option value="">Chọn kết luận</option>}
        {canConclude && <><option value="NEEDS_NORMAL">Cần sửa theo kế hoạch</option><option value="CONDITION_REPAIRED">Hiện trạng đã sửa</option></>}
      </select></label>
      {needsSeverity && <label className="grid gap-1">Mức độ
        <select className={crewInput} required disabled={submit.busy || !!pending} value={pending?.severity ?? severity}
          onChange={event => setSeverity(event.target.value)}>
          <option value="">Chọn mức độ</option>
          <option value="LOW">Nhẹ</option>
          <option value="MEDIUM">Trung bình</option>
          <option value="HIGH">Nặng</option>
          <option value="CRITICAL">Nghiêm trọng</option>
        </select>
      </label>}
      <label className="grid gap-1">Lý do<textarea className={crewInput} required maxLength={2000}
        disabled={submit.busy || !!pending} value={pending?.reason ?? reason} onChange={event => setReason(event.target.value)} /></label>
      <button type="submit" className="rg-btn" disabled={submit.busy || (!pending && invalid)}>
        {pending ? 'Kiểm tra lại lệnh xử lý' : 'Xác nhận xử lý'}
      </button>
    </form>}
  </article>
}

export function CrewIncidents({ incidents, projectId, taskId, scope, refresh }: {
  incidents: CrewIncident[]; projectId: string; taskId: string; scope: string; refresh: () => Promise<unknown>
}) {
  return <section className="space-y-3">
    <h3 className="text-lg font-semibold">Sự cố sửa nhanh</h3>
    {incidents.map(incident => <CrewIncidentCard key={incident.incidentId} incident={incident} projectId={projectId}
      taskId={taskId} scope={scope} refresh={refresh} />)}
  </section>
}
