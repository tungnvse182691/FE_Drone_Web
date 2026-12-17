import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { pm12InfiniteQueryOptions } from '../../../api/pm12'
import {
  pmRepairPackageService as service, repairId, reviewBody, reviewVersion,
  type ExecutionRow, type PmRepairExecution, type PmRepairPlan, type ReviewDecision,
} from '../../../api/services/pmRepairPackageService'
import { crewTaskService } from '../../../api/services/crewTaskService'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { PmRepairEditor } from './PmRepairEditor'
import {
  control, dateLabel, displayCode, Evidence, Failure, futureDate, Heading, mono, muted, panel, split,
  Status, TaskLink, type RepairScope, useRepairWrite,
} from './pmRepairControls'

type Action = { kind: 'dispatch' | 'withdraw' } | { kind: 'review'; row: ExecutionRow }
const reviews: Record<ReviewDecision, string> = { ACCEPT: 'Xác nhận đạt', REWORK: 'Yêu cầu làm lại', VERIFY_AGAIN: 'Xác minh lại' }
const withdrawable = (plan: PmRepairPlan) => ['SUBMITTED', 'RETURNED', 'APPROVED'].includes(plan.state)
const dispatchable = (plan: PmRepairPlan) => plan.state === 'APPROVED' && plan.kind === 'NORMAL' &&
  !!plan.items.length && plan.items.every(item => item.feasible)

export function PmRepairDetail({ session, project, id, onBack, onChange, taskId, revision, packageCode }: RepairScope & {
  id: string; onBack: () => void; onChange: () => void; taskId?: string | null; revision?: number; packageCode?: string | null
}) {
  const scope = { session, project }
  const [params] = useSearchParams()
  const [view, setView] = useState<'plan' | 'execution' | 'edit'>('plan')
  const [action, setAction] = useState<Action>()
  const [nextDate, setNextDate] = useState<{ round?: number; value: string }>()
  const planQuery = useQuery({
    queryKey: ['pm-repair-plan', ...session, project, id], retry: false,
    queryFn: ({ signal }) => service.plan(session, project, id, signal),
  })
  const plan = planQuery.data
  const detailCode = displayCode(packageCode)
  const hasExecution = plan?.kind === 'NORMAL' && ['DISPATCHED', 'CLOSED'].includes(plan.state)
  const executionQuery = useQuery({
    queryKey: ['pm-repair-execution', ...session, project, id], enabled: !!hasExecution && view === 'execution', retry: false,
    queryFn: ({ signal }) => service.execution(session, project, id, signal),
  })
  const execution = executionQuery.data
  if (planQuery.error) {
    const legacy = new URLSearchParams(params)
    legacy.set('legacy', '1')
    return <><Button variant="secondary" onClick={onBack}>Về danh sách</Button>
      <Failure error={planQuery.error} retry={() => void planQuery.refetch()} />
      <Link className="inline-block text-sm underline" to={'?' + legacy}>Mở hồ sơ theo luồng cũ</Link>
    </>
  }
  if (!plan) return <p role="status">Đang tải kế hoạch…</p>
  if (view === 'edit') return <PmRepairEditor {...scope} previous={plan} onCancel={() => setView('plan')}
    onSuccess={() => { void planQuery.refetch(); onChange(); setView('plan') }} />

  const showExecution = view === 'execution' && hasExecution
  const matchingExecution = execution?.planRevisionId === plan.planRevisionId ? execution : undefined

  return <div className="repair-stack">
    <Heading title={showExecution ? 'Thi công và nghiệm thu' : 'Chi tiết gói sửa chữa'}
      actions={<Button variant="secondary" onClick={onBack}>Về danh sách</Button>}>
      {detailCode && <p className={mono}>{detailCode}</p>}<p className={muted}>Tuyến <span className={mono}>{plan.routeId}</span>{revision ? ' · Bản ' + revision : ''}</p>
    </Heading>
    {hasExecution && <div className="flex flex-wrap gap-2" aria-label="Nội dung gói">
      <Button variant={showExecution ? 'secondary' : 'primary'} aria-pressed={!showExecution} onClick={() => setView('plan')}>Kế hoạch</Button>
      <Button variant={showExecution ? 'primary' : 'secondary'} aria-pressed={!!showExecution} onClick={() => setView('execution')}>Thi công</Button>
    </div>}
    {showExecution ? executionQuery.error ? <Failure error={executionQuery.error} retry={() => void executionQuery.refetch()} />
      : matchingExecution ? <ExecutionView {...scope} plan={plan} execution={matchingExecution}
        onReview={row => setAction({ kind: 'review', row })} />
        : execution ? <Failure error={new Error('Phiên bản thi công không khớp kế hoạch.')} retry={() => {
          void planQuery.refetch(); void executionQuery.refetch()
        }} /> : <p role="status">Đang tải vòng thi công…</p>
      : <div className={split}>
        <section className="repair-panel">
          <div className="repair-section-head"><h2>Phương án kỹ thuật</h2><span className="repair-muted">{plan.items.length} lỗi</span></div>
          {plan.items.length > 0 && <div className="repair-sequence">STT</div>}
          {plan.items.map((item, index) => {
            const defect = plan.defects.find(row => row.defectId === item.defectId)
            return <article key={item.defectId} className="repair-item repair-technical">
              <div className="repair-stack">
                <div className="repair-row-title"><span className="repair-stt">{String(index + 1).padStart(2, '0')}</span><div>
                  <h3 className="repair-id">{defect?.code || 'Lỗi hiện trạng'}</h3>
                  {defect?.point && <p className="repair-muted">{defect.point.latitude}, {defect.point.longitude}</p>}
                </div></div>
                <div><p className="repair-muted">Cách xử lý</p><p className="whitespace-pre-wrap">{item.method}</p></div>
                <div><span className="repair-badge" data-tone={item.feasible ? 'good' : 'warn'}>{item.feasible ? 'Khả thi' : 'Chưa xác nhận khả thi'}</span></div>
              </div>
              <Evidence {...scope} label="Ảnh hiện trạng" refs={plan.evidenceRefs} files={defect?.photoFileIds ?? []} />
            </article>
          })}
          {plan.fastTrackSummary.length > 0 && <section className="repair-item space-y-3">
            <h3 className="font-semibold">Kết quả sửa nhanh</h3>
            {plan.fastTrackSummary.map(result => <div key={result.resultId} className="space-y-2">
              <p>Kết quả sửa nhanh</p>
              <Evidence {...scope} label="Bằng chứng sửa nhanh" refs={result.evidenceRefs ?? []} />
            </div>)}
          </section>}
        </section>
        <aside className="repair-stack">
          <section className={panel}><h2 className="font-semibold">Xử lý kế hoạch</h2><div><Status value={plan.state} /></div>
            {plan.state === 'SUBMITTED' && <p className={muted}>Đang chờ Giám sát xem xét.</p>}
            {plan.kind === 'FAST_TRACK_ONLY' && <p className={muted}>Gói chỉ gồm kết quả sửa nhanh.</p>}
            <div className="flex flex-wrap gap-2">
              {plan.state === 'RETURNED' && plan.kind === 'NORMAL' && <Button onClick={() => setView('edit')}>Chỉnh và trình lại</Button>}
              {dispatchable(plan) && <Button onClick={() => setAction({ kind: 'dispatch' })}>Giao thi công</Button>}
              {withdrawable(plan) && <Button variant="secondary" onClick={() => setAction({ kind: 'withdraw' })}>Rút kế hoạch</Button>}
            </div>
            {taskId && <TaskLink task={taskId} project={project} />}
          </section>
          <section className={panel}><h2 className="font-semibold">Lịch sử kế hoạch</h2>
            {plan.comments.map(comment => <div className="border-l border-[var(--border)] pl-3"
              key={comment.planRevisionId + comment.defectId}>
              <p className={mono}>{comment.defectId}</p><p className="break-words">{comment.reason}</p>
              <p className={mono}>{comment.planRevisionId}</p>
            </div>)}
            {plan.withdrawal?.reason && <p className="break-words">Lý do rút · {plan.withdrawal.reason}</p>}
            <p className={mono}>{plan.planRevisionId}</p>
          </section>
        </aside>
      </div>}
    {action && <RepairAction {...scope} plan={plan} execution={matchingExecution} action={action}
      nextDate={nextDate?.round === matchingExecution?.round ? nextDate?.value ?? '' : ''}
      onDateChange={value => setNextDate({ round: matchingExecution?.round, value })}
      onClose={() => setAction(undefined)} onChange={() => {
        void planQuery.refetch()
        if (action.kind === 'review') void executionQuery.refetch()
        onChange()
      }} />}
  </div>
}

function ExecutionView({ session, project, plan, execution, onReview }: RepairScope & {
  plan: PmRepairPlan; execution: PmRepairExecution; onReview: (row: ExecutionRow) => void
}) {
  const scope = { session, project }
  const currentRound = execution.rounds.find(round => round.round === execution.round)
  const details = (row: ExecutionRow) => <>
    <div className="grid gap-3 sm:grid-cols-2">
      <Evidence {...scope} label="Trước sửa" refs={row.evidenceRefs ?? []} files={row.beforeFileIds ?? []} />
      <Evidence {...scope} label="Sau sửa" refs={row.evidenceRefs ?? []} files={row.afterFileIds ?? []} />
    </div>
    {row.gpsStatus && <p className={muted}>GPS · {row.gpsStatus}{row.distanceM != null ? ' · ' + row.distanceM + ' m' : ''}</p>}
    {row.inherited && <p className={muted}>Giữ kết quả đạt từ vòng trước.</p>}
    {(row.timing?.workLate || row.timing?.syncLate) && <p className={muted}>
      {[row.timing.workLate && 'Thi công trễ', row.timing.syncLate && 'Đồng bộ trễ', row.timing.lateReason].filter(Boolean).join(' · ')}
    </p>}
    {row.reason && <p className="break-words">{row.reason}</p>}
  </>
  return <div className={split}>
    <div className="repair-stack">
      <section className={panel}>
        <div className="repair-between"><h2>Tiến độ vòng {execution.round}</h2><Status value={execution.state} /></div>
        <div className="repair-progress">
          <div><span className="repair-muted">Lỗi đạt</span><strong>{execution.acceptedCount}/{execution.total}</strong>
            <progress className="repair-meter" aria-label="Lỗi đạt" value={execution.acceptedCount} max={Math.max(1, execution.total)} /></div>
          <div><span className="repair-muted">Đã nộp vòng này</span><strong>{execution.currentRoundReceivedCount}/{execution.currentRoundRequiredCount}</strong>
            <progress className="repair-meter repair-meter-received" aria-label="Đã nộp vòng này" value={execution.currentRoundReceivedCount}
              max={Math.max(1, execution.currentRoundRequiredCount)} /></div>
        </div>
        <div className="repair-date-grid">
          <div><p className="repair-muted">Hạn hoàn thành</p><p>{dateLabel(currentRound?.dueAt ?? execution.dueAt)}</p></div>
          {(currentRound?.submittedAt || execution.submittedAt) && <div><p className="repair-muted">Đã nộp</p><p>{dateLabel(currentRound?.submittedAt ?? execution.submittedAt)}</p></div>}
        </div>
      </section>
      {execution.rows.map((row, index) => <article className="repair-panel" key={row.attemptId ?? row.defectId}>
        <div className="repair-section-head">
          <div className="repair-row-title"><span className="repair-stt">{String(index + 1).padStart(2, '0')}</span><div>
            <h3>{plan.defects.find(defect => defect.defectId === row.defectId)?.code ?? 'Hạng mục'}</h3>
          </div></div>
          {row.state === 'SUBMITTED' ? <span className={muted}>Đã nộp bằng chứng</span> : <Status value={row.state} />}
        </div>

        <div className="repair-pad repair-stack">
          {details(row)}
          {reviewVersion(execution, row) && <div><Button onClick={() => onReview(row)}>Đánh giá hạng mục</Button></div>}
        </div>
      </article>)}
    </div>
    <aside className="repair-stack">
      <section className={panel}><h2 className="font-semibold">Bước tiếp theo</h2>
        <p>{execution.routeReleased ? 'Đã nhả tuyến.' : execution.canConfirm ? 'Chờ Giám sát xác nhận hoàn tất.'
          : execution.normalReviewReady ? 'Kiểm tra từng hạng mục đã nộp.' : 'Chờ đội nộp đủ bằng chứng của vòng.'}</p>
        {execution.nextEndsAt && <p className={muted}>Hạn vòng sau · {dateLabel(execution.nextEndsAt)}</p>}
        <TaskLink task={execution.taskId} project={project} />
      </section>
      <section className={panel}><h2 className="font-semibold">Lịch sử các vòng</h2>
        {execution.rounds.filter(round => round.round !== execution.round).map(round => <p key={round.round} className={muted}>
          Vòng {round.round} · Hạn {dateLabel(round.dueAt)} · Nộp {dateLabel(round.submittedAt)}</p>)}
        {execution.history.map(row => <details key={row.attemptId ?? row.defectId + row.round} className="space-y-2 border-t border-[var(--border)] pt-2">
          <summary className="cursor-pointer">Vòng {row.round} · <Status value={row.state} /> <span className={mono}>{row.defectId}</span></summary>
          {details(row)}
        </details>)}
        {execution.rounds.length < 2 && !execution.history.length && <p className={muted}>Chưa có vòng trước.</p>}
      </section>
    </aside>
  </div>
}

function RepairAction({ session, project, plan, execution, action, nextDate, onDateChange, onChange, onClose }: RepairScope & {
  plan: PmRepairPlan; execution?: PmRepairExecution; action: Action; nextDate: string
  onDateChange: (value: string) => void; onChange: () => void; onClose: () => void
}) {
  const [crew, setCrew] = useState('')
  const [crewSearch, setCrewSearch] = useState('')
  const [ends, setEnds] = useState('')
  const [reason, setReason] = useState('')
  const [decision, setDecision] = useState<ReviewDecision>('ACCEPT')
  const [dirty, setDirty] = useState(false)
  const write = useRepairWrite<boolean>()
  useCaseNavigationState(!write.done && dirty, write.busy || (write.interrupted && !write.readbackOnly))
  useEffect(() => {
    if (write.done) { onChange(); onClose() }
  }, [write.done, onChange, onClose])

  const dispatch = action.kind === 'dispatch'
  const context = useQuery({
    queryKey: ['pm-repair-dispatch', ...session, project, plan.routeId], enabled: dispatch, retry: false,
    queryFn: ({ signal }) => service.dispatchContext(session, project, plan.routeId, signal),
  })
  const crews = useInfiniteQuery(pm12InfiniteQueryOptions(dispatch ? session : null, 'W40', {
    projectId: project, routeId: plan.routeId, role: 'CREW', search: crewSearch, limit: 25,
  }))
  const members = Array.from(new Map(crews.data?.pages.flatMap(page => page.items ?? []).filter(row => repairId(row.userId))
    .map(row => [row.userId!, row])).values())
  const id = plan.packageId
  const readPlan = () => service.plan(session, project, id)
  const readExecution = () => service.execution(session, project, id)
  const day = execution?.nextEndsAt
  const ready = !!context.data?.revision && !context.data.locked
  const commandBase = () => ({ key: crypto.randomUUID(), etag: plan.etag })
  const unchangedPlan = async () => {
    const fresh = await readPlan()
    if (fresh.etag !== plan.etag || fresh.planRevisionId !== plan.planRevisionId) throw new Error('Kế hoạch đã thay đổi. Tải lại để kiểm tra.')
    return fresh
  }
  const submit = () => {
    try {
      if (action.kind === 'review') {
        const row = execution?.rows.find(item => item.attemptId === action.row.attemptId)
        const etag = row && execution && reviewVersion(execution, row)
        if (!row?.attemptId || !etag || row.version !== action.row.version) throw new Error('Hạng mục đã thay đổi. Mở lại dòng hiện hành.')
        const attempt = row.attemptId
        const sharedDeadline = day || (nextDate ? futureDate(nextDate) : undefined)
        const body = reviewBody(decision, reason, sharedDeadline ?? undefined)
        const command = { body, etag, key: crypto.randomUUID() }
        void write.run({
          send: async () => { await service.review(session, project, id, attempt, command); return true },
          verify: async () => {
            const current = await readExecution()
            const expected = decision === 'ACCEPT' ? 'ACCEPTED' : decision
            if (![...current.rows, ...current.history].some(entry => entry.attemptId === attempt && entry.state === expected)) {
              throw new Error('Chưa đọc lại được quyết định của hạng mục.')
            }
          },
        })
      } else if (action.kind === 'dispatch') {
        if (!dispatchable(plan) || !ready || !repairId(crew)) throw new Error('Gói hoặc đội chưa đủ điều kiện giao.')
        const body = { planRevisionId: plan.planRevisionId, crewId: crew, expectedRevisionId: context.data!.revision!, endsAt: futureDate(ends) }
        const command = { ...commandBase(), body }
        let task = ''
        void write.run({
          prepare: async () => {
            const [, fresh] = await Promise.all([unchangedPlan(), service.dispatchContext(session, project, plan.routeId)])
            if (fresh.locked || fresh.revision !== body.expectedRevisionId) throw new Error('Khóa tuyến hoặc chính sách đã đổi. Kiểm tra lại trước khi giao.')
          },
          send: async () => {
            const receipt = await service.dispatch(session, project, id, command)
            task = receipt?.packageId === id && receipt.state === 'OFFERED' ? receipt.taskId : ''
            return true
          },
          verify: async () => {
            if (!repairId(task)) throw new Error('Phản hồi giao gói thiếu mã nhiệm vụ.')
            const [current, detail] = await Promise.all([readExecution(), crewTaskService.detail(project, task)])
            if (current.taskId !== task || current.planRevisionId !== plan.planRevisionId ||
                detail.task.crewId !== crew || detail.task.kind !== 'NORMAL') {
              throw new Error('Chưa đối soát được phân công của gói.')
            }
          },
        })
      } else {
        if (!withdrawable(plan) || !reason.trim()) throw new Error('Nhập lý do rút toàn bộ kế hoạch.')
        const command = { ...commandBase(), body: { planRevisionId: plan.planRevisionId, reason: reason.trim() } }
        void write.run({
          prepare: async () => { await unchangedPlan() },
          send: async () => { await service.withdraw(session, project, id, command); return true },
          verify: async () => {
            const current = await readPlan()
            if (current.state !== 'WITHDRAWN' || current.planRevisionId !== plan.planRevisionId) throw new Error('Chưa đọc lại được trạng thái đã rút.')
          },
        })
      }
    } catch (error) { write.setError(error) }
  }
  const close = () => { if (!dirty || window.confirm('Bỏ nội dung đang nhập?')) onClose() }
  const refresh = async () => {
    if (action.kind === 'review') await readExecution()
    else await readPlan()
    onChange()
    if (dispatch) void context.refetch()
  }
  return <AppDialog open title={dispatch ? 'Giao thi công cả gói' : action.kind === 'review' ? 'Đánh giá hạng mục' : 'Rút toàn bộ kế hoạch'}
    onOpenChange={open => { if (!open) close() }} preventClose={write.busy || (write.interrupted && !write.readbackOnly)}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); submit() }}>
      <fieldset className="min-w-0 space-y-3" disabled={write.busy || write.interrupted} onChange={() => setDirty(true)}>
        {dispatch && <>
          {context.error && <Failure error={context.error} retry={() => void context.refetch()} />}
          {context.isLoading && <p role="status">Đang kiểm tra chính sách và khóa tuyến…</p>}
          {context.data?.locked && <div role="status">Tuyến đang được giữ.
            {context.data.holder && <TaskLink task={context.data.holder} project={project} />}</div>}
          {context.data && !context.data.revision && <p role="status">Chưa có chính sách hiện hành đủ điều kiện giao.</p>}
          <label className="block">Tìm đội<input className={control} maxLength={255} value={crewSearch} onChange={event => setCrewSearch(event.target.value)} /></label>
          {crews.error && <Failure error={crews.error} retry={() => void crews.refetch()} />}
          <label className="block">Đội thi công<select className={control} required value={crew} onChange={event => setCrew(event.target.value)}>
            <option value="">{crews.isLoading ? 'Đang tải đội…' : 'Chọn một đội'}</option>
            {crew && !members.some(member => member.userId === crew) && <option value={crew}>{crew}</option>}
            {members.map(member => <option key={member.userId} value={member.userId}>{member.displayName || member.userId}</option>)}
          </select></label>
          {crews.hasNextPage && <Button type="button" variant="secondary" disabled={crews.isFetching}
            onClick={() => void crews.fetchNextPage()}>Tải thêm đội</Button>}
          <label className="block">Hạn hoàn thành (giờ Việt Nam)<input required type="datetime-local" className={control}
            value={ends} onChange={event => setEnds(event.target.value)} /></label>
        </>}
        {action.kind === 'review' && <>
          <p>{plan.defects.find(defect => defect.defectId === action.row.defectId)?.code ?? 'Lỗi hiện trạng'}</p>
          <label className="block">Kết quả<select className={control} value={decision} onChange={event => setDecision(event.target.value as ReviewDecision)}>
            {Object.entries(reviews).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {day ? <p>Hạn vòng sau · {dateLabel(day)}</p> : <label className="block">Hạn vòng sau nếu cần (giờ Việt Nam)
            <input type="datetime-local" className={control} value={nextDate} onChange={event => onDateChange(event.target.value)} /></label>}
        </>}
        {!dispatch && <label className="block">Lý do<textarea className={control} maxLength={2000}
          required={action.kind === 'withdraw' || decision !== 'ACCEPT'} value={reason} onChange={event => setReason(event.target.value)} /></label>}
      </fieldset>
      {write.error != null && <><Failure error={write.error} />
        {!write.interrupted && <Button type="button" variant="secondary" onClick={() => void refresh().catch(write.setError)}>Tải lại dữ liệu</Button>}</>}
      <div className="flex flex-wrap justify-end gap-2">
        {write.interrupted ? <>
          {write.readbackOnly && <Button type="button" variant="secondary" disabled={write.busy} onClick={() => { onChange(); onClose() }}>
            Đóng và tải lại gói
          </Button>}
          <Button type="button" onClick={() => void write.run(undefined, refresh)} disabled={write.busy}>
            {write.readbackOnly ? 'Đọc lại kết quả' : 'Đối soát và thử lại'}
          </Button>
        </> : <>
          <Button type="button" variant="secondary" onClick={close} disabled={write.busy}>Hủy</Button>
          <Button type="submit" disabled={write.busy || (dispatch && (!ready || !!context.error || !!crews.error))}>
            {write.busy ? 'Đang gửi…' : dispatch ? 'Giao cả gói' : action.kind === 'withdraw' ? 'Xác nhận rút' : 'Ghi đánh giá'}
          </Button>
        </>}
      </div>
    </form>
  </AppDialog>
}
