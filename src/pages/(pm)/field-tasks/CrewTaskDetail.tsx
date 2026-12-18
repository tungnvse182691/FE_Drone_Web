import { businessLabel } from '../../../lib/businessLabel'
import type { CrewTaskRow } from '../../../api/services/crewTaskService'
import { ArrowRight, ClipboardList, FileText, Route } from 'lucide-react'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { confirmCrewOffer, crewProblem, crewTaskService, resultDetailPhoto, type AssignCrewTask } from '../../../api/services/crewTaskService'
import { ResultPhotoGallery } from '../fast-track/CrewResultEvidence'
import { CrewPreview } from '../../../components/ui/CrewPreview'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import { CrewError, CrewPolicyLink, crewInput, crewPolicyUrl, crewRevisionLabel, crewTaskUrl, crewDeadline, crewTime, crewTitle, routeName, taskKinds, taskStates, useCrewCommand } from './crewWorkflow'
import { clearFieldDraft, fieldDraftIssue, fieldTargets, readFieldDraft } from './fieldDraftIdentity'
import { CrewPinnedPolicy } from '../policy/FastTrackPolicy'
import { CrewActionDialog, CrewDialogActions } from './CrewActionDialog'
import { CrewIncidents } from '../fast-track/CrewResultEvidence'

type Detail = Awaited<ReturnType<typeof crewTaskService.detail>>
type Receipt = Awaited<ReturnType<typeof crewTaskService.assign>>

export function CrewAssignment({ projectId, scope, detail, blocked, onError, onAssigned }: {
  projectId: string; scope: string; detail: Detail; blocked: boolean
  onError: (failure: unknown) => Promise<void>; onAssigned: (id: string) => void
}) {
  const { task, etag } = detail
  const prefix = ['crew-workflow', scope, projectId]
  const [selection, setSelection] = useState({ crewId: '', revision: '' })
  const [reviewed, setReviewed] = useState<Detail>()
  const submit = useCrewCommand<AssignCrewTask, Receipt>([scope, projectId, task.taskId, 'assign'].join(':'))
  const policy = useQuery({
    queryKey: [...prefix, 'policy'], queryFn: ({ signal }) => crewTaskService.policy(projectId, signal), retry: false,
  })
  const crews = useQuery({
    queryKey: [...prefix, 'crews', task.routeId], queryFn: ({ signal }) => crewTaskService.crews(projectId, task.routeId, signal), retry: false,
  })
  const revision = policy.data?.current
  const pending = submit.entry?.command.body
  const localDraft = readFieldDraft(scope, projectId, task.taskId)
  const field = task.kind === 'FIELD' || !!localDraft
  const needsReview = field && localDraft === undefined
  const issue = field && !submit.entry?.receipt ? fieldDraftIssue(localDraft, task) : null
  const reviewedCurrent = !!reviewed && reviewed.etag === etag && !fieldDraftIssue(reviewed.task, task)
  const requestedCrew = pending?.crewId ?? selection.crewId
  const requestedRevision = pending?.expectedRevisionId ?? selection.revision
  const eligible = crews.data?.some(crew => crew.userId === requestedCrew)
  const ready = etag && !blocked && task.state === 'DRAFT' && task.actions.includes('ASSIGN')
    && policy.data?.ready && !policy.isFetching && !crews.isFetching && !policy.error && !crews.error
    && revision?.revisionId === requestedRevision && eligible && Date.parse(task.endsAt) > Date.now()
  const canSubmit = field
    ? !!submit.entry?.receipt || (!issue && ready && (!needsReview || reviewedCurrent))
    : pending || ready

  if (!task.actions.includes('ASSIGN') && !submit.entry) return null
  return <CrewActionDialog title="Giao việc cho đội" busy={submit.busy} primary label={pending ? 'Kiểm tra lại phân công' : 'Giao việc'}>
    {close => <form className="stack" onSubmit={async event => {
      event.preventDefault()
      if (!canSubmit) return
      const body = pending ?? { crewId: selection.crewId, expectedRevisionId: selection.revision }
      try {
        let verifiedETag: string | undefined
        if (field && !submit.entry?.receipt) {
          const fresh = await crewTaskService.detail(projectId, task.taskId)
          const currentLocal = readFieldDraft(scope, projectId, task.taskId)
          const mismatch = fieldDraftIssue(localDraft ?? reviewed?.task, fresh.task)
            || fieldDraftIssue(currentLocal, fresh.task)
          if (mismatch || !fresh.etag || fresh.etag !== (submit.entry?.command.etag ?? etag)) {
            setReviewed(undefined)
            throw new Error(mismatch ?? 'Bản nháp đã thay đổi. Hãy tải lại trước khi giao việc.')
          }
          verifiedETag = fresh.etag
        }
        await submit.run({ body, etag }, command => {
          if (field && command.etag !== verifiedETag) {
            throw new Error('Bản nháp đã thay đổi. Hãy tải lại trước khi giao việc.')
          }
          return crewTaskService.assign(projectId, task.taskId, command)
        }, async (receipt, command) => {
          await confirmCrewOffer(projectId, task.taskId, task.routeId, command, receipt)
          return () => {
            if (field) clearFieldDraft(scope, projectId, task.taskId)
            close()
            onAssigned(task.taskId)
          }
        })
      } catch (failure) {
        const problem = crewProblem(failure)
        if (problem.status === 412 || problem.issues.some(issue => issue.section === 'policy' || issue.section === 'crew')) {
          setSelection({ crewId: '', revision: '' })
          setReviewed(undefined)
        }
        await Promise.all([policy.refetch(), crews.refetch(), onError(failure)])
      }
    }}>
      {issue && <p role="alert" className="break-words">{issue}</p>}
      {needsReview && !issue && !submit.entry?.receipt && <label className="flex items-start gap-2">
        <input type="checkbox" checked={reviewedCurrent} disabled={!etag || blocked || submit.busy}
          onChange={event => setReviewed(event.target.checked ? detail : undefined)} />
        Tôi đã kiểm tra các điểm xác minh đã lưu.
      </label>}
      <CrewError error={submit.error || policy.error || crews.error} retry={() => { void policy.refetch(); void crews.refetch() }} />
      {policy.data && !policy.data.ready && <div className="flex flex-wrap items-center gap-2">
        <p role="status">Cần phát hành chính sách trước khi giao việc.</p>
        <CrewPolicyLink projectId={projectId}>Thiết lập chính sách</CrewPolicyLink>
      </div>}
      <p>{revision ? 'Chính sách hiện hành · V' + revision.revisionNo : 'Chưa có chính sách hiện hành'}</p>
      {selection.crewId && revision?.revisionId !== selection.revision && <p role="status">Chính sách đã đổi. Chọn lại đội để xác nhận phiên bản hiện hành.</p>}
      {!etag && <p role="alert">Chi tiết nhiệm vụ thiếu ETag để giao việc.</p>}
      <label className="grid max-w-md gap-1">Đội hiện trường
        <select className={crewInput} disabled={submit.busy || !!pending || crews.isFetching} value={pending?.crewId ?? (selection.revision === revision?.revisionId ? selection.crewId : '')}
          onChange={event => setSelection({ crewId: event.target.value, revision: revision?.revisionId ?? '' })}>
          <option value="">Chọn một đội</option>
          {crews.data?.map(crew => <option key={crew.userId} value={crew.userId}>{crew.displayName || 'Chưa có tên'} · {businessLabel(crew.userId, crew, 'userId')}</option>)}
          {pending && !crews.data?.some(crew => crew.userId === pending.crewId) && <option value={pending.crewId}>{businessLabel(pending.crewId, pending, 'crewId')}</option>}
        </select>
      </label>
      {crews.isPending && <p role="status">Đang tải danh sách đội…</p>}
      {crews.isSuccess && !crews.data.length && <p>Tuyến chưa có đội đủ điều kiện.</p>}
      <CrewDialogActions busy={submit.busy}>
        <button type="submit" className="btn btn-primary" disabled={submit.busy || !canSubmit}>
          {pending ? 'Kiểm tra lại phân công' : 'Xác nhận giao'}
        </button>
      </CrewDialogActions>
    </form>}
  </CrewActionDialog>
}

function CrewTaskChanges({ detail, projectId, scope, refresh, onChanged }: {
  detail: Detail; projectId: string; scope: string; refresh: () => Promise<unknown>; onChanged?: () => void
}) {
  const { task, etag } = detail
  const transfer = useCrewCommand<{ newCrewId: string; contactConfirmed: true }, Receipt>(scope + ':' + projectId + ':' + task.taskId + ':transfer')
  const extend = useCrewCommand<{ endsAt: string; reason: string }, Receipt>(scope + ':' + projectId + ':' + task.taskId + ':extend')
  const canTransfer = task.actions.includes('REASSIGN') && (!task.heldByTaskId || task.heldByTaskId === task.taskId)
  const canExtend = task.overdue && ['OFFERED', 'AWAITING_REPLACEMENT'].includes(task.state)
  const crews = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'crews', task.routeId],
    queryFn: ({ signal }) => crewTaskService.crews(projectId, task.routeId, signal),
    enabled: canTransfer, retry: false,
  })
  const [crew, setCrew] = useState('')
  const availableCrews = crews.data?.filter(row => row.userId !== task.crewId)
  const [confirmed, setConfirmed] = useState(false)
  const [due, setDue] = useState(() => fieldTimeInput(new Date(Date.now() + 86400000).toISOString()))
  const [reason, setReason] = useState('')
  const date = parseFieldDueAt(due)
  const transferReady = etag && confirmed && !crews.isFetching && !crews.isError && availableCrews?.some(row => row.userId === crew)
  const verify = async () => {
    const current = await crewTaskService.detail(projectId, task.taskId)
    if (!current.task.assignmentId) throw new Error('Chưa đọc được phân công.')
    await refresh()
    return onChanged
  }

  return <>
    {(canTransfer || transfer.entry) && <CrewActionDialog title="Đổi đội" busy={transfer.busy} primary>
      {close => <form className="stack" onSubmit={async event => {
        event.preventDefault()
        if (!transfer.entry && !transferReady) return
        try {
          await transfer.run({ body: { newCrewId: crew, contactConfirmed: true }, etag },
            command => crewTaskService.reassign(projectId, task.taskId, command), verify)
          setCrew('')
          setConfirmed(false)
          close()
        } catch { await refresh() }
      }}>
        <p>Hạn hiện tại · {crewDeadline(task.endsAt)}</p>
        <CrewError error={transfer.error || crews.error} projectId={projectId} />
        <label className="grid max-w-md gap-1">Đội mới<select className={crewInput} value={transfer.entry?.command.body.newCrewId ?? crew}
          disabled={transfer.busy || !!transfer.entry || crews.isFetching} onChange={event => { setCrew(event.target.value); setConfirmed(false) }}>
          <option value="">Chọn đội</option>
          {availableCrews?.map(row => <option key={row.userId} value={row.userId}>{row.displayName || businessLabel(row.userId, row, 'userId')}</option>)}
        </select></label>
        {canTransfer && crews.isPending && <p role="status">Đang tải danh sách đội…</p>}
        {crews.isSuccess && !availableCrews?.length && <p role="status">Không có đội khác đủ điều kiện trên tuyến.</p>}
        <label className="flex gap-2"><input type="checkbox" checked={confirmed || !!transfer.entry} disabled={transfer.busy || !!transfer.entry}
          onChange={event => setConfirmed(event.target.checked)} />Tôi đã liên hệ đội mới. Lệnh này dùng hết lượt chuyển.</label>
        <CrewDialogActions busy={transfer.busy}>
          <button type="submit" className="btn btn-primary" disabled={transfer.busy || (!transfer.entry && !transferReady)}>
            {transfer.entry ? 'Kiểm tra lại lệnh đổi đội' : 'Xác nhận đổi đội'}
          </button>
        </CrewDialogActions>
      </form>}
    </CrewActionDialog>}
    {(canExtend || extend.entry) && <CrewActionDialog title="Gia hạn công việc" busy={extend.busy} label="Gia hạn">
      {close => <form className="stack" onSubmit={async event => {
        event.preventDefault()
        if (!extend.entry && (!etag || !(date > Date.now()) || !reason.trim() || reason.trim().length > 500)) return
        const body = extend.entry?.command.body ?? { endsAt: new Date(date).toISOString(), reason: reason.trim() }
        try {
          await extend.run({ body, etag }, command => crewTaskService.extend(projectId, task.taskId, command), verify)
          setReason('')
          close()
        } catch { await refresh() }
      }}>
        <p>Hạn cũ · {crewDeadline(task.endsAt)}</p>
        <CrewError error={extend.error} projectId={projectId} />
        <label className="grid max-w-xs gap-1">Hạn mới (giờ Việt Nam)<input className={crewInput} type="datetime-local"
          disabled={extend.busy || !!extend.entry} value={extend.entry ? fieldTimeInput(extend.entry.command.body.endsAt) : due}
          onChange={event => setDue(event.target.value)} /></label>
        <label className="grid gap-1">Lý do<textarea className={crewInput} value={extend.entry?.command.body.reason ?? reason}
          disabled={extend.busy || !!extend.entry} maxLength={500} onChange={event => setReason(event.target.value)} /></label>
        <CrewDialogActions busy={extend.busy}>
          <button type="submit" className="btn btn-primary" disabled={extend.busy || (!extend.entry && (!etag || !(date > Date.now()) || !reason.trim()))}>
            {extend.entry ? 'Kiểm tra lại lệnh gia hạn' : 'Lưu hạn mới'}
          </button>
        </CrewDialogActions>
      </form>}
    </CrewActionDialog>}
  </>
}

function SupervisorTaskResults({ projectId, taskId, scope }: { projectId: string; taskId: string; scope: string }) {
  const { pathname, search } = useLocation()
  const [cursor, setCursor] = useState<string>()
  const results = useQuery({
    queryKey: ['crew-workflow', scope, projectId, 'task-results', taskId, cursor],
    queryFn: ({ signal }) => crewTaskService.taskResults(projectId, taskId, cursor, signal), retry: false,
  })
  const rows = results.isSuccess ? results.data.items.filter(row =>
    row.resultId && row.taskId === taskId && row.kind === 'FAST_TRACK' && row.state === 'ACCEPTED') : []
  const nextCursor = results.isSuccess ? results.data.nextCursor : undefined
  return <section className="panel">
    <div className="section-head"><h2>Kết quả sửa nhanh</h2></div>
    <CrewError error={results.error} retry={() => void results.refetch()} />
    {results.isPending && <p className="pad" role="status">Đang đọc kết quả…</p>}
    {results.isSuccess && !rows.length && <p className="pad">Không có kết quả đã được PM chấp nhận trên trang này.</p>}
    {rows.map(row => {
      const photo = (row.before ?? []).flatMap(entry => resultDetailPhoto(entry, row.evidenceRefs) ?? [])[0]
      const query = new URLSearchParams({ projectId, taskId, resultId: row.resultId })
      return <div className="item between" key={row.resultId}>
        <Link className="line" to={'/sup/fast-track?' + query} state={{ crewTaskBack: pathname + search }}>
          <CrewPreview projectId={projectId} evidence={photo} />
          <strong>{row.resultCode || 'Xem kết quả sửa nhanh'}</strong>
        </Link>
        {row.defectCode && <span>{row.defectCode}</span>}
        {row.acceptedAt && <time dateTime={row.acceptedAt}>{crewTime(row.acceptedAt)}</time>}
      </div>
    })}
    {(cursor || nextCursor) && <nav className="line pad" aria-label="Trang kết quả của nhiệm vụ">
      {cursor && <button type="button" className="btn" onClick={() => setCursor(undefined)}>Trang đầu</button>}
      {nextCursor && nextCursor !== cursor && <button type="button" className="btn" onClick={() => setCursor(nextCursor)}>Trang tiếp</button>}
    </nav>}
  </section>
}

export function CrewTaskDetails({ projectId, taskId, scope, onBack, onChanged, readOnly = false, basePath = '/pm' }: { projectId: string; taskId: string; scope: string; onBack: () => void; onChanged?: () => void; readOnly?: boolean; basePath?: '/pm' | '/sup' }) {
  const client = useQueryClient()
  const { pathname, search } = useLocation()
  const prefix = ['crew-workflow', scope, projectId]
  const detail = useQuery({ queryKey: [...prefix, 'detail', taskId], queryFn: ({ signal }) => crewTaskService.detail(projectId, taskId, signal), retry: false })
  const task = detail.data?.task
  const cachedTask = client.getQueriesData<{ items: CrewTaskRow[] }>({ queryKey: [...prefix, 'tasks'] })
    .flatMap(([, page]) => page?.items ?? []).find(row => row.taskId === taskId)
  const taskCode = detail.isSuccess && task?.taskId === taskId && task.projectId === projectId ? task.taskCode : undefined
  const preview = useQuery({
    queryKey: [...prefix, 'task-preview', taskId, taskCode, task?.routeId],
    enabled: !!taskCode && !cachedTask, retry: false,
    queryFn: async ({ signal }) => {
      const page = await crewTaskService.tasks(projectId, { search: taskCode!, routeId: task?.routeId }, signal)
      return page.items.find(row => row.taskId === taskId)?.previewEvidence ?? null
    },
  })
  const previewEvidence = cachedTask?.previewEvidence ?? preview.data
  const routeId = task?.routeId ?? ''
  const routes = useQuery({ queryKey: [...prefix, 'routes'], queryFn: ({ signal }) => crewTaskService.routes(projectId, signal), retry: false })
  const route = routes.data?.find(row => row.routeId === routeId)
  const geometry = useQuery({
    queryKey: [...prefix, 'route', routeId], queryFn: ({ signal }) => crewTaskService.route(projectId, routeId, signal),
    enabled: !readOnly && !!routeId && !!task?.actions.includes('ASSIGN'), retry: false,
  })
  const [error, setError] = useState<unknown>(null)
  const [requiresNewDraft, setRequiresNewDraft] = useState(false)
  const refresh = () => client.invalidateQueries({ queryKey: prefix })
  if (!task || !detail.data || detail.isError) return <>
    <header className="page-head"><h1>Công việc hiện trường</h1><button type="button" className="btn" onClick={onBack}>Danh sách công việc</button></header>
    {detail.isPending && <p role="status">Đang đọc công việc…</p>}
    <CrewError error={detail.error} retry={() => void detail.refetch()} />
  </>
  const holder = task.heldByTaskId === undefined ? route?.heldByTaskId : task.heldByTaskId
  const holderCode = task.heldByTaskCode || (route?.heldByTaskId === holder ? route?.heldByTaskCode : null)
  const savedPoints = task.kind === 'FIELD' ? fieldTargets(task.verificationTargets) : undefined
  const defectIssues = crewProblem(error).issues.filter(issue => issue.defectId)
  const policyLabel = task.revisionId && crewRevisionLabel(task.revisionId, task.policyRevisionNo)
  const routeStatus = holder === task.taskId ? 'Công việc này đang giữ tuyến' : holder ? 'Tuyến do công việc khác giữ'
    : task.routeReleased ? 'Đã nhả tuyến' : route?.locked ? 'Tuyến đang bận' : route ? 'Tuyến còn trống' : 'Chưa đọc được tình trạng tuyến'
  return <>
    <header className="page-head">
      <h1>{crewTitle(task) || [task.taskCode, taskKinds[task.kind] ?? task.kind].filter(Boolean).join(' – ')}</h1>
      <button type="button" className="btn" onClick={onBack}>Danh sách công việc</button>
    </header>
    <div className={readOnly ? 'stack crew-supervisor-detail' : 'split crew-layout crew-task-detail'}>
      <section className="panel">
        <div className="section-head"><h2>{readOnly ? 'Thông tin nhiệm vụ' : 'Thông tin công việc'}</h2></div>
        {previewEvidence && <div className="pad crew-task-preview">
          <ResultPhotoGallery projectId={projectId}
            groups={[{ label: 'Ảnh nhiệm vụ', photos: [{ photo: previewEvidence, label: 'Ảnh nhiệm vụ' }] }]} />
        </div>}
        <dl className="crew-facts">
          {readOnly && <>
            <div><dt>Tình trạng tuyến</dt><dd>{routeStatus}
              {holder && holder !== task.taskId && <Link className="btn" to={crewTaskUrl(projectId, holder, basePath)}>
                {holderCode ? 'Việc ' + holderCode + ' giữ tuyến' : 'Xem công việc giữ tuyến'}
              </Link>}
            </dd></div>
            <div><dt>Lượt chuyển đã dùng</dt><dd>{task.transferCount}</dd></div>
            <div><dt>Loại nhiệm vụ</dt><dd>{taskKinds[task.kind] ?? task.kind}</dd></div>
            <div><dt>Trạng thái</dt><dd><span className="pill">{taskStates[task.state] ?? task.state}</span></dd></div>
          </>}
          <div><dt>Tuyến</dt><dd>{route ? routeName(route) : businessLabel(task.routeId, task, 'routeId')}</dd></div>
          <div><dt>Đội được giao</dt><dd>{task.crewName || (task.crewId ? 'Chưa ghi nhận tên đội' : 'Chưa giao')}</dd></div>
          <div><dt>Hạn hoàn thành</dt><dd className="line">{crewDeadline(task.endsAt)} {task.overdue && <span className="pill bad">Trễ hạn</span>}</dd></div>
          <div><dt>Chính sách ghim</dt><dd>{task.revisionId && policyLabel ? (readOnly
            ? <CrewPinnedPolicy projectId={projectId} revisionId={task.revisionId} scope={scope} label={task.policyRevisionNo == null ? undefined : policyLabel} />
            : <CrewPolicyLink projectId={projectId} revisionId={task.revisionId}>{policyLabel}</CrewPolicyLink>)
            : 'Ghim khi giao'}</dd></div>
          {!readOnly && <div><dt>Hư hỏng</dt><dd>
            {task.defects.map(row => row.code || 'Hư hỏng').join(', ') || 'Chưa ghi nhận'}
            {!!defectIssues.length && <ul className="mt-2 space-y-1" role="alert">
              {defectIssues.map(({ defectId, field, reason }, index) => <li key={index}>
                {(task.defects.find(row => row.defectId === defectId)?.code || 'Hư hỏng ' + defectId)} · {field} · {reason}
              </li>)}
            </ul>}
          </dd></div>}
          {savedPoints && <div><dt>Điểm xác minh đã lưu</dt><dd>
            {savedPoints.rows.length > 0 && <ul className="space-y-1 font-mono break-words">
              {savedPoints.rows.map((point, index) => <li key={index}>{point}</li>)}
            </ul>}
            {savedPoints.issues.length > 0 && (!task.actions.includes('ASSIGN') || requiresNewDraft) && <p role="status" className="break-words">{savedPoints.issues.join(' ')}</p>}
          </dd></div>}
        </dl>
      </section>
      {readOnly ? <CrewError error={routes.error} retry={() => void routes.refetch()} /> : <aside className="stack" aria-label="Điều phối công việc">
        <section className="panel crew-dispatch">
          <div className="crew-dispatch-head">
            <div className="crew-title"><ClipboardList aria-hidden="true" /><h2>Điều phối công việc</h2></div>
            <span className={'pill ' + (task.state === 'ACCEPTED' || task.state === 'COMPLETED' ? 'good' : '')}>{taskStates[task.state] ?? task.state}</span>
          </div>
          <div className="crew-dispatch-status">
            <strong className="crew-dispatch-route"><Route aria-hidden="true" /> {routeStatus}</strong>
            {task.state !== 'DRAFT' && <dl className="crew-dispatch-quota"><dt>Lượt chuyển đã dùng</dt><dd>{task.transferCount}/1</dd></dl>}
          </div>
          <div className="crew-dispatch-actions">
            {!requiresNewDraft && <CrewAssignment projectId={projectId} scope={scope} detail={detail.data}
              blocked={detail.isFetching || routes.isFetching || geometry.isFetching || !route || route.locked || !!holder || !geometry.data || geometry.data.routeId !== routeId || geometry.data.sourceCurrent === false || !!geometry.error || detail.isError}
              onError={async failure => {
                setError(failure)
                if (['task_scope_changed', 'snapshot_outdated'].includes(crewProblem(failure).code ?? '')) setRequiresNewDraft(true)
                await refresh()
              }} onAssigned={() => { setError(null); onChanged?.(); void refresh() }} />}
            <CrewTaskChanges detail={detail.data} projectId={projectId} scope={scope} refresh={refresh} onChanged={onChanged} />
            {holder && holder !== task.taskId && <Link className="btn" to={crewTaskUrl(projectId, holder, basePath)}>
              {holderCode ? <>Việc <span className="mono">{holderCode}</span> giữ tuyến</> : 'Xem công việc giữ tuyến'}
            </Link>}
            {['SUBMITTED', 'COMPLETED', 'CLOSED'].includes(task.state) && <Link className="btn"
              to={basePath + '/fast-track?' + new URLSearchParams({ projectId, taskId, view: 'fast' })}>Xem kết quả sửa nhanh</Link>}
            {task.packageId && basePath === '/pm' && <Link className="btn"
              to={'/pm/repair-batches?' + new URLSearchParams({ projectId, repairPackageId: task.packageId })}>Mở gói sửa chữa</Link>}
          </div>
          {basePath === '/pm' && <Link className="crew-dispatch-policy" to={crewPolicyUrl(projectId)} state={{ crewPolicyBack: pathname + search }}>
            <FileText aria-hidden="true" /><span>Chính sách hiện hành</span><ArrowRight aria-hidden="true" />
          </Link>}
        </section>
        <CrewError error={error || detail.error || routes.error || geometry.error} projectId={projectId} basePath={basePath} retry={() => void refresh()} />
        {task.actions.includes('ASSIGN') && geometry.data?.sourceCurrent === false && <p role="status">Cần cập nhật nguồn hình học trước khi giao.</p>}
        {requiresNewDraft && <p role="alert">Phạm vi đã đổi. Kiểm tra kho lỗi và lập bản nháp mới.</p>}
      </aside>}
      <section className="panel">
        <div className="section-head"><h2>Lịch sử công việc</h2></div>
        <div className="crew-history">
          {task.history.length ? <ol className="space-y-2">{task.history.map((entry, index) =>
            <li key={index}>{crewTime(entry.occurredAt)} · {entry.action === 'Create' ? 'Tạo công việc' : entry.action || 'Cập nhật'} {entry.crewId && entry.crewId === task.crewId && task.crewName && '· ' + task.crewName}</li>)}</ol>
            : <p>Chưa ghi nhận lịch sử.</p>}
        </div>
      </section>
    </div>
    {readOnly && <section className="panel">
      <div className="section-head"><h2>Lỗi trong nhiệm vụ</h2></div>
      {task.defects.length ? <ul className="crew-task-defects">
        {task.defects.map((defect, index) => <li key={defect.defectId} className="item line">
          <span className="pm-stt">{index + 1}</span>
          <strong>{defect.code || 'Lỗi hiện trạng'}</strong>
          {defect.point && <span className="muted">{defect.point.latitude}, {defect.point.longitude}</span>}
        </li>)}
      </ul> : <p className="pad">Chưa ghi nhận lỗi.</p>}
    </section>}
    {readOnly && <SupervisorTaskResults key={JSON.stringify([scope, projectId, taskId])} {...{ projectId, taskId, scope }} />}
    {!!task.incidents?.length && !readOnly && <CrewIncidents incidents={task.incidents} projectId={projectId} taskId={taskId} scope={scope} refresh={refresh} />}
  </>
}
