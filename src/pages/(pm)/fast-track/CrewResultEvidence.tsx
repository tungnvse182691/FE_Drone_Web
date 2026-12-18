import { businessLabel } from '../../../lib/businessLabel'
import '../field-tasks/crewScreens.css'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import { Dialog, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session } from '../../../api/pm12'
import { useAuthStore } from '../../../store/authStore'
import { crewProblem, crewTaskService, resultETag, type CrewIncident, type CrewResultPhoto } from '../../../api/services/crewTaskService'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { CrewActionDialog, CrewDialogActions } from '../field-tasks/CrewActionDialog'
import { CrewError, crewInput, crewPanel, crewTime, useCrewCommand } from '../field-tasks/crewWorkflow'

type LoadPhoto = typeof crewTaskService.resultPhoto

type PhotoLoad = { attempt: number; blob?: Blob; error?: unknown }

function useResultPhoto(projectId: string, { fileId, sourceId }: CrewResultPhoto, thumbnail: boolean, enabled: boolean, loadPhoto: LoadPhoto) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<PhotoLoad>()
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void loadPhoto(projectId, { fileId, sourceId }, thumbnail, controller.signal)
      .then(blob => { if (!controller.signal.aborted) setLoaded({ attempt, blob }) })
      .catch(error => { if (!controller.signal.aborted) setLoaded({ attempt, error }) })
    return () => {
      controller.abort()
      setLoaded(undefined)
    }
  }, [attempt, enabled, fileId, loadPhoto, projectId, sourceId, thumbnail])
  const current = enabled && loaded?.attempt === attempt ? loaded : undefined
  return {
    blob: current?.blob, error: current?.error,
    retry: () => setAttempt(value => value + 1),
    imageError: () => setLoaded({ attempt, error: new Error('Trình duyệt không hiển thị được ảnh.') }),
  }
}

interface GalleryPhoto { photo: CrewResultPhoto; label: string }
interface PhotoGroup { label: string; photos: GalleryPhoto[] }

function isPhotoDenied(error: unknown) {
  return [401, 403, 404, 410].includes(crewProblem(error).status ?? 0)
}

function ResultThumbnail({ projectId, entry, loadPhoto, onOpen, onDenied }: {
  projectId: string; entry: GalleryPhoto; loadPhoto: LoadPhoto; onOpen: (button: HTMLButtonElement) => void; onDenied: () => void
}) {
  const anchor = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!anchor.current || visible) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true)
    })
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [visible])
  const thumbnail = useResultPhoto(projectId, entry.photo, true, visible, loadPhoto)
  const denied = isPhotoDenied(thumbnail.error)
  useEffect(() => { if (denied) onDenied() }, [denied, onDenied])
  const url = useBlobUrl(denied ? undefined : thumbnail.blob)
  if (denied) return null
  return <figure className="crew-result-evidence" ref={anchor}>
    <figcaption className="crew-label">{entry.label}</figcaption>
    <button type="button" className="crew-photo-trigger crew-result-preview" aria-label={'Mở ảnh gốc · ' + entry.label}
      aria-haspopup="dialog" onClick={event => onOpen(event.currentTarget)}>
      {url ? <img alt="" src={url} onError={thumbnail.imageError} /> : <span>{thumbnail.error ? 'Chưa có ảnh thu nhỏ' : 'Mở ảnh'}</span>}
    </button>
    {thumbnail.error != null && <div role="status">
      <p>{crewProblem(thumbnail.error).message}</p>
      <button type="button" className="btn" onClick={thumbnail.retry}>Thử lại ảnh thu nhỏ</button>
    </div>}
  </figure>
}

function ResultOriginal({ projectId, entry, loadPhoto, onDenied }: { projectId: string; entry: GalleryPhoto; loadPhoto: LoadPhoto; onDenied: () => void }) {
  const image = useResultPhoto(projectId, entry.photo, false, true, loadPhoto)
  const denied = isPhotoDenied(image.error)
  useEffect(() => { if (denied) onDenied() }, [denied, onDenied])
  const url = useBlobUrl(denied ? undefined : image.blob)
  return image.error != null ? <CrewError error={image.error} retry={denied ? undefined : image.retry} />
    : url ? <img className="mx-auto max-h-[60vh] max-w-full rounded-lg object-contain" alt={entry.label} src={url} onError={image.imageError} />
      : <p role="status">Đang tải ảnh…</p>
}

const photoKey = ({ photo }: GalleryPhoto) => photo.fileId + ':' + photo.sourceId

export function ResultPhotoGallery({
  projectId, groups, showAll = false, loadPhoto = crewTaskService.resultPhoto,
}: { projectId: string; groups: PhotoGroup[]; showAll?: boolean; loadPhoto?: LoadPhoto }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const scopedLoad = useCallback<LoadPhoto>(async (id, photo, thumbnail, signal) => {
    const ensureCurrent = () => {
      const current = selectPm12Session(useAuthStore.getState())
      if (!session || !current || !current.every((value, index) => value === session[index])) {
        throw new Error('Phiên làm việc đã thay đổi.')
      }
    }
    ensureCurrent()
    const blob = await loadPhoto(id, photo, thumbnail, signal)
    ensureCurrent()
    return blob
  }, [loadPhoto, session])
  if (!session || (session[2] !== 'PROJECT_MANAGER' && session[2] !== 'SUPERVISOR')) return null
  return <ScopedPhotoGallery key={JSON.stringify([session, projectId])} {...{ projectId, groups, showAll }} loadPhoto={scopedLoad} />
}

function ScopedPhotoGallery({ projectId, groups, showAll, loadPhoto }: {
  projectId: string; groups: PhotoGroup[]; showAll: boolean; loadPhoto: LoadPhoto
}) {
  const [denied, setDenied] = useState<Set<string>>(() => new Set())
  const [selected, setSelected] = useState<GalleryPhoto>()
  const trigger = useRef<HTMLButtonElement | null>(null)
  const galleryButton = useRef<HTMLButtonElement>(null)
  const photos = groups.flatMap(group => group.photos).filter(entry => !denied.has(photoKey(entry)))
  const index = selected ? photos.findIndex(entry => photoKey(entry) === photoKey(selected)) : -1
  const hide = (entry: GalleryPhoto) => setDenied(current => {
    const key = photoKey(entry)
    return current.has(key) ? current : new Set([...current, key])
  })
  const open = (entry: GalleryPhoto, button: HTMLButtonElement) => {
    trigger.current = button
    setSelected(entry)
  }
  if (!photos.length && !selected) return null
  return <Dialog open={!!selected} onOpenChange={value => { if (!value) setSelected(undefined) }}>
    <div className="crew-card-photos">
      {groups.map(({ label, photos: group }) => {
        const previews = showAll ? group : group.slice(0, 1)
        return previews.filter(entry => !denied.has(photoKey(entry))).map(entry =>
          <ResultThumbnail key={label + ':' + photoKey(entry)} projectId={projectId} entry={entry} loadPhoto={loadPhoto}
            onOpen={button => open(entry, button)} onDenied={() => hide(entry)} />)
      })}
    </div>
    {photos.length > 1 && !showAll && <button ref={galleryButton} type="button" className="crew-result-action" aria-haspopup="dialog"
      onClick={event => open(photos[0], event.currentTarget)}>
      <Images aria-hidden="true" /> Xem {photos.length} ảnh
    </button>}
    <DialogContent title="Ảnh hiện trường" description={selected?.label} className="crew-dialog"
      onCloseAutoFocus={event => {
        event.preventDefault()
        if (trigger.current?.isConnected) trigger.current.focus()
        else galleryButton.current?.focus()
      }}>
      <div className="pm-crew stack">
        {selected && <ResultOriginal key={photoKey(selected)} projectId={projectId} entry={selected} loadPhoto={loadPhoto}
          onDenied={() => hide(selected)} />}
        {(photos.length > 1 || (index < 0 && photos.length > 0)) && <nav className="between" aria-label="Chuyển ảnh">
          <button type="button" className="btn" disabled={index <= 0} onClick={() => setSelected(photos[index - 1])}>
            <ChevronLeft aria-hidden="true" /> Ảnh trước
          </button>
          <span className="crew-label" aria-live="polite">{index >= 0 ? (index + 1) + ' / ' + photos.length : 'Ảnh không khả dụng'}</span>
          <button type="button" className="btn" disabled={index >= photos.length - 1} onClick={() => setSelected(photos[index + 1])}>
            Ảnh tiếp <ChevronRight aria-hidden="true" />
          </button>
        </nav>}
      </div>
    </DialogContent>
  </Dialog>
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
        <button type="button" className={hasPreview ? 'crew-photo-trigger' : 'btn'} aria-label={'Mở ảnh ' + label}>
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
    <h4 className="font-semibold">{incident.state} · {businessLabel(incident.incidentId, incident, 'incidentId')}</h4>
    <p>{incident.code ?? businessLabel(incident.defectId, incident, 'defectId')} · {incident.reason}</p>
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
    {(canRequest || canConclude || pending) && <CrewActionDialog title="Xử lý sự cố" busy={submit.busy}
      label={pending ? 'Kiểm tra lại lệnh xử lý' : 'Xử lý sự cố'} primary>
      {close => <form className="stack" onSubmit={async event => {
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
          close()
        } catch { await refresh() }
      }}>
        <p>{incident.code ?? businessLabel(incident.incidentId, incident, 'incidentId')} · {incident.reason}</p>
        <CrewError error={submit.error} projectId={projectId} />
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
        <CrewDialogActions busy={submit.busy}>
          <button type="submit" className="btn btn-primary" disabled={submit.busy || (!pending && invalid)}>
            {pending ? 'Kiểm tra lại lệnh xử lý' : 'Xác nhận xử lý'}
          </button>
        </CrewDialogActions>
      </form>}
    </CrewActionDialog>}
  </article>
}

export function CrewIncidents({ incidents, projectId, taskId, scope, refresh }: {
  incidents: CrewIncident[]; projectId: string; taskId: string; scope: string; refresh: () => Promise<unknown>
}) {
  return <section className="stack crew-incidents">
    <h2>Sự cố sửa nhanh</h2>
    {incidents.map(incident => <CrewIncidentCard key={incident.incidentId} incident={incident} projectId={projectId}
      taskId={taskId} scope={scope} refresh={refresh} />)}
  </section>
}
