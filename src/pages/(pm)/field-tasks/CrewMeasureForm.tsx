import { businessLabel } from '../../../lib/businessLabel'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { confirmCrewOffer, crewProblem, crewTaskService, type AssignCrewTask, type CreateCrewTask, type CrewDefect, type RouteReservation } from '../../../api/services/crewTaskService'
import { verificationCaseService, type ReporterVerificationTarget } from '../../../api/services/verificationCaseService'
import type { Pm12Session } from '../../../api/pm12'
import { clearFieldDraft, fieldDraftIssue, saveFieldDraft } from './fieldDraftIdentity'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import { CrewError, CrewPolicyLink, crewInput, crewTaskUrl, routeName, useCrewCommand, useCrewSession } from './crewWorkflow'
import { CrewActionDialog, CrewDialogActions } from './CrewActionDialog'

type DraftReceipt = Awaited<ReturnType<typeof crewTaskService.create>>
type OfferReceipt = Awaited<ReturnType<typeof crewTaskService.assign>>

export function selectableDefect(row: CrewDefect) {
  return row.canAssignMeasurement === true && row.state === 'VERIFIED' && row.point != null
    && Number.isFinite(row.point.latitude) && Math.abs(row.point.latitude) <= 90
    && Number.isFinite(row.point.longitude) && Math.abs(row.point.longitude) <= 180
}

export function matchesDraft(expected: CreateCrewTask, detail: Awaited<ReturnType<typeof crewTaskService.detail>>['task']) {
  const expectedIds = new Set(expected.defectIds)
  const defects = detail.defects ?? []
  return detail.state === 'DRAFT' && detail.kind === expected.kind && detail.routeId === expected.routeId
    && Date.parse(detail.endsAt) === Date.parse(expected.endsAt)
    && defects.length === expectedIds.size
    && new Set(defects.map(row => row.defectId)).size === expectedIds.size
    && defects.every(row => expectedIds.has(row.defectId))
}

export function CrewMeasureForm({ projectId, scope, route, followUp, reporter, onAssigned }: {
  projectId: string; scope: string; route: RouteReservation
  followUp?: { sourceResultId: string; pointId: string }
  reporter?: { session: Pm12Session; target: ReporterVerificationTarget; geometryVersion?: string }
  onAssigned: (id: string) => void
}) {
  const client = useQueryClient()
  const prefix = ['crew-workflow', scope, projectId]
  const routeId = route.routeId
  const formScope = [scope, projectId, routeId, followUp?.sourceResultId, followUp?.pointId,
    ...(reporter ? [reporter.target.caseId, reporter.target.reportId, reporter.target.pointId] : [])].join(':')
  const field = !!followUp || !!reporter
  const form = useCrewSession<{
    picks: Record<string, string>; due: string; crewId: string; revisionId: string
    draft?: { taskId: string; expected: CreateCrewTask }
  }>(formScope, () => ({
    picks: {}, crewId: '', revisionId: '', due: fieldTimeInput(new Date(Date.now() + 3 * 86400000).toISOString()),
  }))
  const { picks, due, draft, crewId, revisionId } = form.value
  const setPicks = (update: (previous: Record<string, string>) => Record<string, string>) =>
    form.update(previous => ({ ...previous, picks: update(previous.picks) }))
  const setDraft = (next?: typeof draft) => form.update(previous => ({ ...previous, draft: next }))
  const [assignError, setAssignError] = useState<unknown>(null)
  const [restart, setRestart] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const mounted = useRef(false)
  const inFlight = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const deadline = useRef<HTMLInputElement>(null)
  const scheduleIssue = crewProblem(assignError).issues.some(issue => issue.section === 'schedule')
  useLayoutEffect(() => {
    if (restart && scheduleIssue) deadline.current?.focus()
  }, [restart, scheduleIssue])
  const create = useCrewCommand<CreateCrewTask, DraftReceipt>(formScope + ':create')
  const offer = useCrewCommand<AssignCrewTask, OfferReceipt>(formScope + ':offer')
  const worklist = useInfiniteQuery({
    queryKey: [...prefix, 'worklist', routeId],
    queryFn: ({ pageParam, signal }) => crewTaskService.defects(projectId, routeId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last, _pages, _lastParam, seen) => last.nextCursor && !seen.includes(last.nextCursor) ? last.nextCursor : undefined,
    enabled: !field, retry: false,
  })
  const geometry = useQuery({
    queryKey: [...prefix, 'route', routeId], queryFn: ({ signal }) => crewTaskService.route(projectId, routeId, signal), enabled: !reporter || !!draft, retry: false,
  })
  const source = useQuery({
    queryKey: [...prefix, 'verification-dispatch', routeId, reporter?.target], enabled: !!reporter && !draft, retry: false,
    queryFn: ({ signal }) => verificationCaseService.dispatchRoute(reporter!.session, projectId, reporter!.target, routeId, signal),
  })
  const policy = useQuery({
    queryKey: [...prefix, 'policy'], queryFn: ({ signal }) => crewTaskService.policy(projectId, signal), retry: false,
  })
  const crews = useQuery({
    queryKey: [...prefix, 'crews', routeId], queryFn: ({ signal }) => crewTaskService.crews(projectId, routeId, signal), retry: false,
  })
  const detail = useQuery({
    queryKey: [...prefix, 'detail', draft?.taskId], queryFn: ({ signal }) => crewTaskService.detail(projectId, draft!.taskId, signal),
    enabled: !!draft, retry: false,
  })
  const rows = new Map((worklist.data?.pages.flatMap(page => page.items) ?? []).map(row => [row.defectId, row]))
  const eligible = [...rows.values()].filter(selectableDefect)
  const ids = Object.keys(picks)
  const changed = ids.filter(id => {
    const row = rows.get(id)
    return !row || !selectableDefect(row) || picks[id] !== row.version
  })
  const reporterDraft = !!reporter && !draft
  const routeRead = reporterDraft ? source.data : geometry.data
  const routeError = reporterDraft ? source.error : geometry.error
  const reviewedGeometry = reporter?.geometryVersion ?? source.data?.geometryVersion
  const routeChanged = reporterDraft && source.data && source.data.geometryVersion !== reviewedGeometry
  const blocked = route.locked || !!routeError || !!policy.error || !!routeChanged || routeRead?.routeId !== routeId || routeRead.sourceCurrent === false || !policy.data?.ready
  const issueList = crewProblem(assignError || offer.error || create.error).issues
  const knownDraft = detail.data?.task
  const fieldIssue = field && draft && knownDraft ? fieldDraftIssue(draft.expected, knownDraft) : null
  const match = !!draft && !!knownDraft && matchesDraft(draft.expected, knownDraft) && !fieldIssue
  const pendingCreate = create.entry?.command.body
  const pendingOffer = offer.entry?.command.body
  const selectedIds = pendingCreate?.defectIds ?? ids
  const revision = policy.data?.current
  const requestedCrew = pendingOffer?.crewId ?? crewId
  const requestedRevision = pendingOffer?.expectedRevisionId ?? revisionId
  const currentCrew = revision?.revisionId === requestedRevision && crews.data?.some(crew => crew.userId === requestedCrew)
  const readyToOffer = !!currentCrew && !crews.isFetching && !crews.error
    && !geometry.isFetching && !source.isFetching && !policy.isFetching && !blocked
    && (field || (!changed.length && !worklist.error && !worklist.isFetching))
  const dueAt = parseFieldDueAt(due)
  const draftExpired = !!draft && Date.parse(draft.expected.endsAt) <= Date.now()
  const canCreate = !blocked && !geometry.isFetching && !source.isFetching && !policy.isFetching && dueAt > Date.now()
    && (field || (ids.length && !changed.length && !worklist.error && !worklist.isFetching))

  async function reload() {
    await Promise.all([
      client.invalidateQueries({ queryKey: [...prefix, 'routes'] }),
      reporterDraft ? source.refetch() : geometry.refetch(), policy.refetch(), crews.refetch(),
      ...(draft ? [detail.refetch()] : []),
      ...(field ? [] : [worklist.refetch()]),
    ])
  }

  async function dispatch(step: 'draft' | 'offer', close?: () => void) {
    if (inFlight.current) return
    if (step === 'draft' && (draft || (!pendingCreate && !canCreate))) return
    if (step === 'offer' && (!draft || (!pendingOffer && (!readyToOffer || !match || draftExpired || restart))
      || (field && !offer.entry?.receipt && (fieldIssue || (pendingOffer && !readyToOffer))))) return
    inFlight.current = true
    setSubmitting(true)
    setAssignError(null)
    try {
      if (step === 'draft') {
        const body: CreateCrewTask = pendingCreate ?? {
          kind: field ? 'FIELD' : 'MEASURE', routeId, defectIds: field ? [] : ids,
          verificationTargets: reporter ? [reporter.target] : followUp ? [followUp] : [], endsAt: new Date(dueAt).toISOString(),
        }
        if (reporter && !create.entry?.receipt) {
          const fresh = await verificationCaseService.dispatchRoute(reporter.session, projectId, reporter.target, routeId)
          if (!mounted.current) return
          if (reviewedGeometry && fresh.geometryVersion !== reviewedGeometry) {
            throw new Error('Hình học tuyến đã thay đổi. Kiểm tra lại tuyến trước khi tạo bản nháp.')
          }
        }
        await create.run({ body }, command => crewTaskService.create(projectId, command), async (receipt, command) => {
          if (!receipt?.taskId || receipt.state !== 'DRAFT') throw new Error('Máy chủ chưa xác nhận đã tạo bản nháp.')
          return () => {
            if (command.body.kind === 'FIELD') saveFieldDraft(scope, projectId, receipt.taskId, command.body)
            setDraft({ taskId: receipt.taskId, expected: command.body })
          }
        })
        void client.invalidateQueries({ queryKey: [...prefix, 'tasks'] })
        return
      }
      if (!draft || !mounted.current) return
      const { taskId, expected } = draft
      const detail = pendingOffer && (!field || offer.entry?.receipt) ? undefined : await crewTaskService.detail(projectId, taskId)
      if (!mounted.current) return
      if (detail && field) {
        const issue = fieldDraftIssue(expected, detail.task)
        if (issue) throw new Error(issue)
        if (!detail.etag) throw new Error('Chi tiết nhiệm vụ thiếu ETag để giao việc.')
        if (pendingOffer && detail.etag !== offer.entry?.command.etag) throw new Error('Bản nháp đã đổi phiên bản. Kiểm tra lại phân công trước khi tiếp tục.')
      }
      if (detail && (!matchesDraft(expected, detail.task) || !detail.task.actions.includes('ASSIGN'))) {
        setRestart(true)
        throw new Error('Phạm vi hoặc quyền giao bản nháp đã thay đổi.')
      }
      if (!pendingOffer && !detail?.etag) throw new Error('Chi tiết nhiệm vụ thiếu ETag để giao việc.')
      await offer.run({ body: pendingOffer ?? { crewId, expectedRevisionId: revisionId }, etag: detail?.etag },
        command => crewTaskService.assign(projectId, taskId, command), async (receipt, command) => {
          await confirmCrewOffer(projectId, taskId, routeId, command, receipt)
          return () => {
            if (reporter) {
              void client.invalidateQueries({ queryKey: ['case-operations', reporter.session] })
              void client.invalidateQueries({ queryKey: ['pm12', ...reporter.session, 'searchProjectVerificationInbox'] })
            }
            if (field) clearFieldDraft(scope, projectId, taskId)
            form.clear()
            close?.()
            onAssigned(taskId)
          }
        })
    } catch (error) {
      if (!mounted.current) return
      const problem = crewProblem(error)
      setAssignError(error)
      if (draft) {
        if (['task_scope_changed', 'snapshot_outdated'].includes(problem.code ?? '') || problem.issues.some(issue => issue.section === 'schedule')) {
          setRestart(true)
        }
        if (problem.status === 412 || problem.issues.some(issue => issue.section === 'policy' || issue.section === 'crew')) {
          form.update(previous => ({ ...previous, crewId: '', revisionId: '' }))
        }
      }
      await reload()
    } finally {
      inFlight.current = false
      if (mounted.current) setSubmitting(false)
    }
  }

  function toggle(row: CrewDefect, checked: boolean) {
    setPicks(previous => {
      const next = { ...previous }
      if (checked) next[row.defectId] = row.version
      else delete next[row.defectId]
      return next
    })
  }

  const selectionLocked = !!draft || !!create.entry || submitting
  return <div className="stack">
    {route.locked && <p role="status">Tuyến đang bận. {route.heldByTaskId &&
      <Link className="btn" to={crewTaskUrl(projectId, route.heldByTaskId)}>
        {route.heldByTaskCode ? <>Việc <span className="mono">{route.heldByTaskCode}</span> giữ tuyến</> : 'Xem công việc giữ tuyến'}
      </Link>}</p>}
    {geometry.data?.sourceCurrent === false && <p role="status">Nguồn hình học đã thay đổi. Cần cập nhật tuyến trước khi giao.</p>}
    {reporterDraft && source.isFetching && <p role="status">Đang đối chiếu điểm xác minh…</p>}
    {routeChanged && <p role="alert">Hình học tuyến đã thay đổi. Hãy xem lại tuyến của điểm xác minh.</p>}
    {policy.data && !policy.data.ready && <div className="crew-callout between">
      <p role="status">Cần phát hành chính sách trước khi tạo và giao việc. {policy.data.missingCodes.join(', ')}</p>
      <CrewPolicyLink projectId={projectId}>Thiết lập chính sách</CrewPolicyLink>
    </div>}
    <CrewError error={routeError || policy.error || worklist.error || crews.error} retry={() => void reload()} />
    <CrewError error={create.error || assignError || offer.error} projectId={projectId} />
    {reporter ? <>
      <dl className="crew-target-identity">
        <div><dt>Hồ sơ</dt><dd>{businessLabel(reporter.target.caseId, reporter.target, 'caseId')}</dd></div>
        <div><dt>Phản ánh</dt><dd>{businessLabel(reporter.target.reportId, reporter.target, 'reportId')}</dd></div>
        <div><dt>Điểm xác minh</dt><dd>{businessLabel(reporter.target.pointId, reporter.target, 'pointId')}</dd></div>
      </dl>
      <Link className="btn" to={'/pm/ai-inbox?' + new URLSearchParams({ projectId, ...reporter.target, record: 'operations' })}>
        Về điểm xác minh
      </Link>
    </>
      : followUp ? <p>Điểm {businessLabel(followUp.pointId, followUp, 'pointId')}<br />Kết quả {businessLabel(followUp.sourceResultId, followUp, 'sourceResultId')}</p> : <>
      <div className="flex flex-wrap items-center gap-3">
        <strong aria-live="polite">Đã chọn {selectedIds.length} lỗi</strong>
        <button type="button" className="btn" disabled={selectionLocked || !eligible.length}
          onClick={() => setPicks(previous => ({ ...previous, ...Object.fromEntries(eligible.map(row => [row.defectId, row.version])) }))}>
          Chọn tất cả lỗi đủ điều kiện đã tải
        </button>
      </div>
      {worklist.isPending && !worklist.isError && <p>Đang đọc kho lỗi…</p>}
      {worklist.isSuccess && !rows.size && <p>Tuyến chưa có hư hỏng.</p>}
      <div className="divide-y divide-[var(--line)]">
        {[...new Set([...rows.keys(), ...selectedIds])].map(id => {
          const row = rows.get(id)
          const issues = issueList.filter(issue => issue.defectId === id)
          const needsReview = changed.includes(id)
          return <div key={id} className="py-2">
            <label className="flex gap-2">
              <input type="checkbox" checked={selectedIds.includes(id)}
                disabled={selectionLocked || (!selectedIds.includes(id) && (!row || !selectableDefect(row)))}
                onChange={event => row ? toggle(row, event.target.checked) : setPicks(previous => {
                  const next = { ...previous }; delete next[id]; return next
                })} />
              {row?.code || id}
              {row && !selectableDefect(row) && <span>{row.measurementBlockReason || 'Chưa đủ điều kiện giao đo'}</span>}
            </label>
            {needsReview && <p role="status">Dữ liệu dòng đã thay đổi. Bỏ chọn rồi kiểm tra lại trước khi đưa vào nháp mới.</p>}
            {issues.map((issue, index) => <p key={index} role="status"><strong>{issue.field}</strong> {issue.reason}</p>)}
          </div>
        })}
      </div>
      {worklist.hasNextPage && <button type="button" className="btn" disabled={worklist.isFetching} onClick={() => void worklist.fetchNextPage()}>Tải thêm hư hỏng</button>}
    </>}
    <label className="grid max-w-xs gap-1">Hạn hoàn thành (giờ Việt Nam)
      <input className={crewInput} ref={deadline} type="datetime-local" required disabled={selectionLocked && !(restart && scheduleIssue)}
        value={pendingCreate ? fieldTimeInput(pendingCreate.endsAt) : due} onChange={event => { const value = event.target.value; form.update(previous => ({ ...previous, due: value })) }} />
    </label>
    {!draft && <div className="actions"><button type="button" className="btn btn-primary"
      disabled={submitting || (!pendingCreate && !canCreate)} onClick={() => void dispatch('draft')}>
      {pendingCreate ? 'Khôi phục bản nháp' : 'Tạo bản nháp'}
    </button></div>}
    {draft && <>
      <div className="crew-callout between">
        <strong>Bản nháp đã lưu</strong>
        {!pendingOffer && !submitting && <Link className="btn" to={crewTaskUrl(projectId, draft.taskId)}>
          {knownDraft?.taskCode ? 'Mở ' + knownDraft.taskCode : 'Mở bản nháp'}
        </Link>}
      </div>
      {detail.isPending && <p role="status">Đang đối chiếu bản nháp…</p>}
      {(pendingOffer || (match && !restart && !draftExpired)) &&
        <div className="actions"><CrewActionDialog primary busy={submitting} title="Giao việc cho đội"
          label={pendingOffer ? 'Kiểm tra lại phân công' : 'Giao việc'}>
          {close => <form className="stack" onSubmit={event => { event.preventDefault(); void dispatch('offer', close) }}>
            <p>{routeName(route)}</p>
            <CrewError error={offer.error || assignError || crews.error} projectId={projectId} />
            <label className="grid max-w-md gap-1">Đội đủ điều kiện
              <select className={crewInput} disabled={submitting || !!pendingOffer || crews.isFetching}
                value={pendingOffer?.crewId ?? (revision?.revisionId === revisionId ? crewId : '')}
                onChange={event => {
                  const value = event.target.value
                  form.update(previous => ({ ...previous, crewId: value, revisionId: revision?.revisionId ?? '' }))
                }}>
                <option value="">Chọn một đội</option>
                {crews.data?.map(crew => <option key={crew.userId} value={crew.userId}>{crew.displayName || businessLabel(crew.userId, crew, 'userId')}</option>)}
                {pendingOffer && !crews.data?.some(crew => crew.userId === pendingOffer.crewId)
                  && <option value={pendingOffer.crewId}>{businessLabel(pendingOffer.crewId, pendingOffer, 'crewId')}</option>}
              </select>
            </label>
            {revision && <p>Chính sách hiện hành V{revision.revisionNo}</p>}
            {crewId && revision?.revisionId !== revisionId && <p role="status">Chính sách đã đổi. Chọn lại đội để xác nhận.</p>}
            {crews.isSuccess && !crews.data.length && <p>Tuyến chưa có đội đủ điều kiện.</p>}
            <CrewDialogActions busy={submitting}>
              <button type="submit" className="btn btn-primary"
                disabled={submitting || (field && !offer.entry?.receipt && (!!fieldIssue || (!!pendingOffer && !readyToOffer)))
                  || (!pendingOffer && (!readyToOffer || restart || !match || draftExpired))}>
                {pendingOffer ? 'Kiểm tra lại phân công' : 'Xác nhận giao'}
              </button>
            </CrewDialogActions>
          </form>}
        </CrewActionDialog></div>}
      <CrewError error={detail.error} retry={() => void detail.refetch()} />
      {knownDraft && !match && !offer.entry?.receipt && <p role="alert" className="break-words">{fieldIssue || 'Phạm vi hoặc hạn trên bản nháp đã thay đổi. Kiểm tra lại trước khi giao.'}</p>}
      {field && <button type="button" className="btn" disabled={detail.isFetching} onClick={() => void reload()}>Đọc lại bản nháp</button>}
      {draftExpired && <p role="status">Bản nháp đã quá hạn. Chọn hạn mới trước khi giao.</p>}
      {!field && !pendingOffer && (!match && knownDraft || restart || draftExpired || (changed.length > 0 && !field)) && <button className="btn" type="button" disabled={submitting} onClick={() => {
        setDraft(undefined)
        setAssignError(null)
        setRestart(false)
      }}>Kiểm tra lựa chọn để lập nháp mới</button>}
    </>}
  </div>
}
