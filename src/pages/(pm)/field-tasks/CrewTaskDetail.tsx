import { ArrowRight, ClipboardList, FileText, Route } from 'lucide-react'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { confirmCrewOffer, crewProblem, crewTaskService, type AssignCrewTask } from '../../../api/services/crewTaskService'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import { CrewError, CrewPolicyLink, crewInput, crewPanel, crewPolicyUrl, crewTaskUrl, crewTime, routeName, taskKinds, taskStates, useCrewCommand } from './crewWorkflow'
import { clearFieldDraft, fieldDraftIssue, fieldTargets, readFieldDraft } from './fieldDraftIdentity'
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
  return <form className={crewPanel} onSubmit={async event => {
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
    <h3 className="font-semibold">Giao việc cho đội hiện trường</h3>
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
        {crews.data?.map(crew => <option key={crew.userId} value={crew.userId}>{crew.displayName || 'Chưa có tên'} · {crew.userId}</option>)}
        {pending && !crews.data?.some(crew => crew.userId === pending.crewId) && <option value={pending.crewId}>{pending.crewId}</option>}
      </select>
    </label>
    {crews.isSuccess && !crews.data.length && <p>Tuyến chưa có đội đủ điều kiện.</p>}
    <button type="submit" className="rg-btn rg-btn-primary" disabled={submit.busy || !canSubmit}>
      {pending ? 'Kiểm tra lại phân công' : 'Giao việc'}
    </button>
  </form>
}

function CrewTaskChanges({ detail, projectId, scope, refresh }: {
  detail: Detail; projectId: string; scope: string; refresh: () => Promise<unknown>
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
  const [confirmed, setConfirmed] = useState(false)
  const [due, setDue] = useState(() => fieldTimeInput(new Date(Date.now() + 86400000).toISOString()))
  const [reason, setReason] = useState('')
  const date = parseFieldDueAt(due)
  const verify = async () => {
    const current = await crewTaskService.detail(projectId, task.taskId)
    if (!current.task.assignmentId) throw new Error('Chưa đọc được phân công.')
    await refresh()
  }

  return <>
    {(canTransfer || transfer.entry) && <form className={crewPanel} onSubmit={async event => {
      event.preventDefault()
      if (!transfer.entry && (!etag || !confirmed || !crews.data?.some(row => row.userId === crew) || crew === task.crewId)) return
      try {
        await transfer.run({ body: { newCrewId: crew, contactConfirmed: true }, etag },
          command => crewTaskService.reassign(projectId, task.taskId, command), verify)
        setCrew('')
        setConfirmed(false)
      } catch { await refresh() }
    }}>
      <h3 className="font-semibold">Đổi đội</h3>
      <CrewError error={transfer.error || crews.error} projectId={projectId} />
      <label className="grid max-w-md gap-1">Đội mới<select className={crewInput} value={transfer.entry?.command.body.newCrewId ?? crew}
        disabled={transfer.busy || !!transfer.entry} onChange={event => setCrew(event.target.value)}>
        <option value="">Chọn đội</option>
        {crews.data?.filter(row => row.userId !== task.crewId).map(row => <option key={row.userId} value={row.userId}>{row.displayName || row.userId}</option>)}
      </select></label>
      <label className="flex gap-2"><input type="checkbox" checked={confirmed || !!transfer.entry} disabled={transfer.busy || !!transfer.entry}
        onChange={event => setConfirmed(event.target.checked)} />Tôi đã liên hệ đội mới. Lệnh này dùng hết lượt chuyển.</label>
      <button type="submit" className="rg-btn" disabled={transfer.busy || (!transfer.entry && (!etag || !crew || !confirmed))}>
        {transfer.entry ? 'Kiểm tra lại lệnh đổi đội' : 'Xác nhận đổi đội'}
      </button>
    </form>}
    {(canExtend || extend.entry) && <form className={crewPanel} onSubmit={async event => {
      event.preventDefault()
      if (!extend.entry && (!etag || !(date > Date.now()) || !reason.trim() || reason.trim().length > 500)) return
      const body = extend.entry?.command.body ?? { endsAt: new Date(date).toISOString(), reason: reason.trim() }
      try {
        await extend.run({ body, etag }, command => crewTaskService.extend(projectId, task.taskId, command), verify)
        setReason('')
      } catch { await refresh() }
    }}>
      <h3 className="font-semibold">Gia hạn công việc</h3>
      <CrewError error={extend.error} projectId={projectId} />
      <label className="grid max-w-xs gap-1">Hạn mới (giờ Việt Nam)<input className={crewInput} type="datetime-local"
        disabled={extend.busy || !!extend.entry} value={extend.entry ? fieldTimeInput(extend.entry.command.body.endsAt) : due}
        onChange={event => setDue(event.target.value)} /></label>
      <label className="grid gap-1">Lý do<textarea className={crewInput} value={extend.entry?.command.body.reason ?? reason}
        disabled={extend.busy || !!extend.entry} maxLength={500} onChange={event => setReason(event.target.value)} /></label>
      <button type="submit" className="rg-btn" disabled={extend.busy || (!extend.entry && (!etag || !(date > Date.now()) || !reason.trim()))}>
        {extend.entry ? 'Kiểm tra lại lệnh gia hạn' : 'Gia hạn'}
      </button>
    </form>}
  </>
}

export function CrewTaskDetails({ projectId, taskId, scope, onBack }: { projectId: string; taskId: string; scope: string; onBack: () => void }) {
  const client = useQueryClient()
  const { pathname, search } = useLocation()
  const prefix = ['crew-workflow', scope, projectId]
  const detail = useQuery({ queryKey: [...prefix, 'detail', taskId], queryFn: ({ signal }) => crewTaskService.detail(projectId, taskId, signal), retry: false })
  const task = detail.data?.task
  const routeId = task?.routeId ?? ''
  const routes = useQuery({ queryKey: [...prefix, 'routes'], queryFn: ({ signal }) => crewTaskService.routes(projectId, signal), retry: false })
  const route = routes.data?.find(row => row.routeId === routeId)
  const geometry = useQuery({
    queryKey: [...prefix, 'route', routeId], queryFn: ({ signal }) => crewTaskService.route(projectId, routeId, signal),
    enabled: !!routeId && !!task?.actions.includes('ASSIGN'), retry: false,
  })
  const [error, setError] = useState<unknown>(null)
  const [requiresNewDraft, setRequiresNewDraft] = useState(false)
  const refresh = () => client.invalidateQueries({ queryKey: prefix })
  if (!task || !detail.data || detail.isError) return <>
    <header className="page-head"><h1>Công việc hiện trường</h1><button type="button" className="rg-btn" onClick={onBack}>Danh sách công việc</button></header>
    {detail.isPending && <p role="status">Đang đọc công việc…</p>}
    <CrewError error={detail.error} retry={() => void detail.refetch()} />
  </>
  const holder = task.heldByTaskId === undefined ? route?.heldByTaskId : task.heldByTaskId
  const holderCode = task.heldByTaskCode || (route?.heldByTaskId === holder ? route?.heldByTaskCode : null)
  const savedPoints = task.kind === 'FIELD' ? fieldTargets(task.verificationTargets) : undefined
  const defectIssues = crewProblem(error).issues.filter(issue => issue.defectId)
  const routeStatus = holder === task.taskId ? 'Công việc này đang giữ tuyến' : holder ? 'Tuyến do công việc khác giữ'
    : task.routeReleased ? 'Đã nhả tuyến' : route?.locked ? 'Tuyến đang bận' : route ? 'Tuyến còn trống' : 'Chưa đọc được tình trạng tuyến'
  return <>
    <header className="page-head">
      <h1>{task.taskCode && <><span className="mono">{task.taskCode}</span> – </>}{taskKinds[task.kind] ?? task.kind}</h1>
      <button type="button" className="rg-btn" onClick={onBack}>Danh sách công việc</button>
    </header>
    <div className="split crew-layout crew-task-detail">
      <section className="panel">
        <div className="section-head"><h2>Thông tin công việc</h2></div>
        <dl className="crew-facts">
          <div><dt>Tuyến</dt><dd>{route ? routeName(route) : task.routeId}</dd></div>
          <div><dt>Đội được giao</dt><dd>{task.crewId ?? 'Chưa giao'}</dd></div>
          <div><dt>Hạn hoàn thành</dt><dd className="line">{crewTime(task.endsAt)} {task.overdue && <span className="pill bad">Trễ hạn</span>}</dd></div>
          <div><dt>Chính sách ghim</dt><dd>{task.revisionId ? <CrewPolicyLink projectId={projectId} revisionId={task.revisionId}>{task.revisionId}</CrewPolicyLink> : 'Ghim khi giao'}</dd></div>
          <div><dt>Hư hỏng</dt><dd>
            {task.defects.map(row => row.code || 'Hư hỏng').join(', ') || 'Chưa ghi nhận'}
            {!!defectIssues.length && <ul className="mt-2 space-y-1" role="alert">
              {defectIssues.map(({ defectId, field, reason }, index) => <li key={index}>
                {(task.defects.find(row => row.defectId === defectId)?.code || 'Hư hỏng ' + defectId)} · {field} · {reason}
              </li>)}
            </ul>}
          </dd></div>
          {savedPoints && <div><dt>Điểm xác minh đã lưu</dt><dd>
            {savedPoints.rows.length > 0 && <ul className="space-y-1 font-mono break-words">
              {savedPoints.rows.map((point, index) => <li key={index}>{point}</li>)}
            </ul>}
            {savedPoints.issues.length > 0 && (!task.actions.includes('ASSIGN') || requiresNewDraft) && <p role="status" className="break-words">{savedPoints.issues.join(' ')}</p>}
          </dd></div>}
        </dl>
      </section>
      <aside className="stack" aria-label="Điều phối công việc">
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
            {holder && holder !== task.taskId && <Link className="rg-btn" to={crewTaskUrl(projectId, holder)}>
              {holderCode ? <>Việc <span className="mono">{holderCode}</span> giữ tuyến</> : 'Xem công việc giữ tuyến'}
            </Link>}
            <Link className="rg-btn" to={'/pm/fast-track?' + new URLSearchParams({ projectId, taskId, view: 'results' })}>Xem kết quả</Link>
          </div>
          <Link className="crew-dispatch-policy" to={crewPolicyUrl(projectId)} state={{ crewPolicyBack: pathname + search }}>
            <FileText aria-hidden="true" /><span>Chính sách hiện hành</span><ArrowRight aria-hidden="true" />
          </Link>
        </section>
      <CrewError error={error || detail.error || routes.error || geometry.error} projectId={projectId} retry={() => void refresh()} />
      {task.actions.includes('ASSIGN') && geometry.data?.sourceCurrent === false && <p role="status">Cần cập nhật nguồn hình học trước khi giao.</p>}
      {requiresNewDraft && <p role="alert">Phạm vi đã đổi. Kiểm tra kho lỗi và lập bản nháp mới.</p>}
      {!requiresNewDraft && <CrewAssignment projectId={projectId} scope={scope} detail={detail.data}
        blocked={!route || route.locked || !!holder || !geometry.data || geometry.data.routeId !== routeId || geometry.data.sourceCurrent === false || !!geometry.error || detail.isError}
        onError={async failure => {
          setError(failure)
          if (['task_scope_changed', 'snapshot_outdated'].includes(crewProblem(failure).code ?? '')) setRequiresNewDraft(true)
          await refresh()
        }} onAssigned={() => { setError(null); void refresh() }} />}
      <CrewTaskChanges detail={detail.data} projectId={projectId} scope={scope} refresh={refresh} />
      </aside>
      <section className="panel">
        <div className="section-head"><h2>Lịch sử công việc</h2></div>
        <div className="crew-history">
          {task.history.length ? <ol className="space-y-2">{task.history.map((entry, index) =>
            <li key={index}>{crewTime(entry.occurredAt)} · {entry.action || 'Cập nhật'} {entry.crewId && '· ' + entry.crewId}</li>)}</ol>
            : <p>Chưa ghi nhận lịch sử.</p>}
        </div>
      </section>
    </div>
    {!!task.incidents?.length && <CrewIncidents incidents={task.incidents} projectId={projectId} taskId={taskId} scope={scope} refresh={refresh} />}
  </>
}
