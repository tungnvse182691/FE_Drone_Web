import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../../components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState, PermissionDeniedState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { selectPm12Session } from '../../../api/pm12'
import { control, displayCode } from '../../(pm)/repair-proposals/pmRepairControls'
import { useShallow } from 'zustand/react/shallow'
import { RoleCode } from '../../../types/enums'
import {
  finalConfirmation, packageKey, planDecision, submissionKey, supervisorPackageService,
  type PackagePlan, type Versioned,
} from '../../../api/services/supervisorPackageService'
import { packageKind, packageStates, SupervisorPackageStatus } from '../evidence-closeout/SupervisorAcceptanceList'
import { PackageExecutionPanel, PackagePhotos } from '../evidence-closeout/PackageExecutionPanel'
import { beErrorText, fmtTime } from '../evidence-closeout/acceptanceLabels'

type Decision = 'PASS' | 'RETURN'
type Draft = { decision?: Decision; reason: string }
type Command = ReturnType<typeof planDecision>
type Screen = 'approval' | 'closeout'

function PlanContents({ project, plan, editable, disabled, draft, change }: {
  project: string; plan: PackagePlan; editable: boolean; disabled: boolean
  draft: Record<string, Draft>; change: (id: string, row: Draft) => void
}) {
  return (
    <>
      {plan.items.length > 0 && <section className="repair-panel">
        <div className="repair-section-head"><h2>Phương án kỹ thuật</h2><span className="repair-muted">{plan.items.length} lỗi</span></div>
        <div className="repair-sequence">STT</div>
        {plan.items.map((item, index) => {
          const defect = plan.defects.find(row => row.defectId === item.defectId)
          const row = draft[item.defectId] ?? { reason: '' }
          const evidence = plan.evidenceRefs.filter(ref => defect?.photoFileIds.includes(ref.fileId))
          return <article key={item.defectId} className="repair-item repair-technical">
            <div className="repair-stack">
              <div className="repair-row-title"><span className="repair-stt">{String(index + 1).padStart(2, '0')}</span><div>
                <h3 className="repair-id">{defect?.code || 'Lỗi hiện trạng'}</h3>
                {defect?.severity && <p className="repair-muted">Mức độ {defect.severity}</p>}
                {defect?.point && <p className="repair-muted">Vị trí {defect.point.latitude}, {defect.point.longitude}</p>}
              </div></div>
              <div><p className="repair-muted">Cách xử lý</p><p className="whitespace-pre-wrap">{item.method}</p></div>
              <div><span className="repair-badge" data-tone={item.feasible ? 'good' : 'warn'}>{item.feasible ? 'Khả thi' : 'Chưa xác nhận khả thi'}</span></div>
              {item.checkIds.length > 0 && <p className="repair-muted">Hạng mục kiểm tra {item.checkIds.join(', ')}</p>}
              {editable && <fieldset className="space-y-2" disabled={disabled}>
                <legend className="text-sm font-medium">Đánh giá {defect?.code || 'lỗi ' + (index + 1)}</legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label><input type="radio" name={item.defectId} checked={row.decision === 'PASS'} onChange={() => change(item.defectId, { ...row, decision: 'PASS' })} /> Đạt</label>
                  <label><input type="radio" name={item.defectId} checked={row.decision === 'RETURN'} onChange={() => change(item.defectId, { ...row, decision: 'RETURN' })} /> Trả lại</label>
                </div>
                {row.decision === 'RETURN' && <label className="block text-sm">Lý do trả lại
                  <textarea className={control + " mt-1"} rows={3} maxLength={2000}
                    value={row.reason} onChange={e => change(item.defectId, { ...row, reason: e.target.value })} />
                </label>}
              </fieldset>}
            </div>
            <PackagePhotos project={project} evidence={evidence} label="Ảnh hiện trạng" />
          </article>
        })}
      </section>}
      {plan.fastTrackResultIds.length > 0 && <section className="repair-panel">
        <div className="repair-section-head"><h2>Kết quả Fast Track</h2><span className="repair-muted">{plan.fastTrackResultIds.length} kết quả</span></div>
        <div className="repair-sequence">STT</div>
        {plan.fastTrackResultIds.map((id, index) => {
          const row = plan.fastTrackSummary.find(result => result.resultId === id)
          const defectCode = plan.defects.find(defect => defect.defectId === row?.defectId)?.code
          return <article key={id} className="repair-item space-y-2 text-sm">
            <h3 className="repair-row-title"><span className="repair-stt">{String(index + 1).padStart(2, '0')}</span><span>Kết quả sửa nhanh</span></h3>
            <p>{row?.state === 'ACCEPTED' ? 'PM đã duyệt' : row?.state ?? 'Chưa tải được kết quả'}</p>
            {defectCode && <p>Mã lỗi {defectCode}</p>}
            {row?.point && <p>Vị trí {row.point.latitude}, {row.point.longitude}</p>}
            <PackagePhotos project={project} evidence={row?.evidenceRefs ?? []} label="Bằng chứng Fast Track" />
          </article>
        })}
      </section>}
    </>
  )
}

function PackageDocument({ project, screen, plan, execution, pending, busy, send, executionError }: {
  project: string; screen: Screen; plan: Versioned<PackagePlan>
  execution?: Awaited<ReturnType<typeof supervisorPackageService.execution>>
  pending: boolean; busy: boolean; send: (command: Command) => Promise<void>; executionError: boolean
}) {
  const [draft, setDraft] = useState<Record<string, Draft>>({})
  const [confirmed, setConfirmed] = useState<Command>()
  const editable = screen === 'approval' && plan.data.kind === 'NORMAL' && plan.data.state === 'SUBMITTED'
  let command: Command | undefined
  try {
    if (editable) {
      const decisions = plan.data.items.flatMap(({ defectId }) => {
        const row = draft[defectId]
        return row?.decision ? [{ defectId, decision: row.decision, reason: row.reason }] : []
      })
      command = planDecision(plan, decisions)
    } else if (screen === 'closeout' && !executionError) {
      command = finalConfirmation(plan, execution)
    }
  } catch { /* Form remains inactive until its requirements are met. */ }
  const title = screen === 'closeout' ? 'Xác nhận cuối'
    : confirmed?.state === 'RETURNED' ? 'Trả cả đợt' : 'Duyệt cả đợt'
  const reviewLabel = editable ? 'Xem lại quyết định'
    : plan.data.kind === 'FAST_TRACK_ONLY' ? 'Xác nhận đợt sửa nhanh' : 'Xác nhận cuối'
  const close = () => { if (!busy) setConfirmed(undefined) }

  return (
    <>
      <div className="repair-layout">
        <div className="repair-stack">
          {execution && <PackageExecutionPanel project={project} execution={execution.data} defects={plan.data.defects} />}
          <PlanContents project={project} plan={plan.data} editable={editable} disabled={busy || pending} draft={draft}
            change={(id, row) => setDraft(previous => ({ ...previous, [id]: row }))} />
        </div>
        <aside className="repair-stack">
          <section className="repair-panel repair-pad repair-stack">
            <h2>{editable || screen === 'closeout' ? 'Quyết định toàn đợt' : 'Trạng thái bản trình'}</h2>
            <div><SupervisorPackageStatus value={plan.data.state} /></div>
            {(editable || (screen === 'closeout' && plan.data.state !== 'CLOSED')) && !pending && <>
              <p className="text-sm">{editable
                ? command ? (command.state === 'RETURNED' ? 'Có lỗi cần trả lại. Quyết định sẽ trả cả đợt.' : 'Tất cả lỗi sửa thường đã đạt.') : 'Chấm đủ lỗi sửa thường và nhập lý do cho mỗi lỗi trả lại.'
                : command ? 'Kết quả được công bố cho các phản ánh đủ điều kiện khi xác nhận.' : 'Hồ sơ hiện hành chưa đủ điều kiện xác nhận cuối.'}</p>
              <div><Button disabled={!command || busy} onClick={() => setConfirmed(command)}>{reviewLabel}</Button></div>
            </>}
          </section>
          {plan.data.comments.length > 0 && <section className="repair-panel repair-pad repair-stack">
            <h2>Lịch sử trả bản trình</h2>
            <ul className="space-y-2">{plan.data.comments.map(comment => <li key={`${comment.planRevisionId}:${comment.defectId}`} className="text-sm">
              <p className="repair-muted">{comment.planRevisionId} · {comment.defectId}</p>
              <p className="whitespace-pre-wrap">{comment.reason}</p>
            </li>)}</ul>
          </section>}
        </aside>
      </div>
      <PageModalSlot title={title} isOpen={!!confirmed} onClose={close} presentation="dialog" preventClose={busy}>
        <div className="space-y-4">
          <p className="break-all text-sm">Bản trình <span className="font-mono">{plan.data.planRevisionId}</span></p>
          {confirmed?.body.items && <p className="text-sm">
            {confirmed.body.items.filter(row => row.decision === 'PASS').length} đạt · {confirmed.body.items.filter(row => row.decision === 'RETURN').length} trả lại
          </p>}
          {confirmed?.action === 'final-confirmation' && <p className="text-sm">
            {confirmed.body.round !== undefined ? `Chốt vòng ${confirmed.body.round} và nhả tuyến. ` : 'Đóng đợt chỉ Fast Track. '}
            Kết quả được công bố cho các phản ánh đủ điều kiện.
          </p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={close}>Quay lại</Button>
            <Button disabled={!confirmed || !command || busy || pending} onClick={() => {
              if (!confirmed || !command || JSON.stringify(command) !== JSON.stringify(confirmed)) return
              const requested = confirmed
              setConfirmed(undefined)
              void send(requested)
            }}>{title}</Button>
          </div>
        </div>
      </PageModalSlot>
    </>
  )
}

export function SupervisorPackageDetail({ project, id, screen }: { project: string | null; id: string; screen: Screen }) {
  const session = useAuthStore(useShallow(selectPm12Session))
  if (session?.[2] !== RoleCode.SUPERVISOR) return <PermissionDeniedState />
  if (!project || !id) return <ErrorState title="Thiếu mã dự án hoặc mã đợt" message="Mở hồ sơ từ danh sách bản trình." />
  const scope = `${session[0]}:${session[1]}`
  return <PackageDetail key={JSON.stringify([scope, project, id, screen])} {...{ scope, project, id, screen, session }} />
}

function PackageDetail({ scope, project, id, screen, session }: {
  scope: string; project: string; id: string; screen: Screen; session: NonNullable<ReturnType<typeof selectPm12Session>>
}) {
  const { state } = useLocation()
  const queryClient = useQueryClient()
  const guard = useSubmitGuard()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [reset, setReset] = useState(0)
  const key = packageKey(scope, project, id)
  const plan = useQuery({
    queryKey: [...key, 'plan'], queryFn: ({ signal }) => supervisorPackageService.plan(project, id, signal), retry: false,
  })
  const data = plan.data?.data
  const readExecution = screen === 'closeout' && data?.kind === 'NORMAL' && ['DISPATCHED', 'CLOSED'].includes(data.state)
  const execution = useQuery({
    queryKey: [...key, 'execution', data?.planRevisionId, data?.version],
    enabled: readExecution,
    queryFn: ({ signal }) => supervisorPackageService.execution(project, id, signal), retry: false,
  })
  const action = screen === 'approval' ? 'decision' : 'final-confirmation'
  const pending = supervisorPackageService.pending(project, id, action)
  const send = async (command?: Command) => {
    if (!guard.acquire()) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await supervisorPackageService.submit(project, id, action, command)
      setMessage(packageStates[result] ?? result)
      setReset(value => value + 1)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: submissionKey(scope, project), refetchType: 'none' }),
        queryClient.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsPackages'] }),
        queryClient.invalidateQueries({ queryKey: ['pm12', ...session, 'GetPortfolioOperationsSummary'] }),
        queryClient.invalidateQueries({ queryKey: ['pm13-dashboard-counter', ...session, project] }),
      ])
    } catch (reason) {
      const issue = reason as { response?: { status?: number; data?: { code?: string } } }
      const status = issue.response?.status
      const code = issue.response?.data?.code
      const stale = status === 412 || status === 428 || code === 'plan_revision_conflict' || code === 'package_incomplete'
      if (stale) {
        setReset(value => value + 1)
        await queryClient.invalidateQueries({ queryKey: key })
      }
      setError(`${beErrorText(reason)}${stale ? ' · Hãy xem lại hồ sơ vừa tải.' : ''}`)
    } finally {
      setBusy(false)
      guard.release()
    }
  }
  const search = typeof state?.acceptanceListSearch === 'string' ? state.acceptanceListSearch : new URLSearchParams({ projectId: project }).toString()
  const listRecord = state?.repairPackage
  const sameRecord = listRecord?.id === id && listRecord.projectId === project
  const packageCode = sameRecord ? displayCode(listRecord.code) : undefined
  const revision = sameRecord && data?.planRevisionId === listRecord.planRevisionId &&
    Number.isSafeInteger(listRecord.revision) ? listRecord.revision : undefined
  const peerParams = new URLSearchParams({ projectId: project, source: 'r4' })
  const other = screen === 'approval' ? 'acceptance' : 'proposals'
  const executionMismatch = !!execution.data && (execution.data.etag !== plan.data?.etag ||
    execution.data.data.planRevisionId !== data?.planRevisionId || execution.data.data.state !== data?.state)

  return (
    <div className="repair-package repair-stack">
      <header className="repair-heading">
        <div className="space-y-1">
          <h1>{screen === 'approval' ? 'Xét bản trình sửa chữa' : 'Nghiệm thu đợt sửa chữa'}</h1>
          {data && <p className="repair-muted">
            {packageCode && <><span className="font-mono">{packageCode}</span> · </>}
            {packageKind(data, data.fastTrackResultIds.length)}{revision ? ` · Bản ${revision}` : ''}
          </p>}
          {data && <dl className="repair-muted">
            <div><dt className="inline">Bản trình </dt><dd className="inline">{data.planRevisionId}</dd></div>
            <div><dt className="inline">Tuyến </dt><dd className="inline">{data.routeId}</dd></div>
            {data.closedAt && <div><dt className="inline">Thời điểm đóng </dt><dd className="inline">{fmtTime(data.closedAt)}</dd></div>}
          </dl>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="repair-button" to={`/sup/acceptance?${search}`} state={{ acceptanceCursor: state?.acceptanceCursor }}>Về danh sách</Link>
          {data && <Link className="repair-button" state={state} to={`/sup/${other}/${encodeURIComponent(id)}?${peerParams}`}>
            {screen === 'approval' ? 'Mở nghiệm thu' : 'Xem bản trình'}
          </Link>}
        </div>
      </header>
      {error && <p role="alert" className="rg-holo-card rounded-2xl p-4 text-sm">{error}</p>}
      {message && <p role="status" className="rg-holo-card rounded-2xl p-4 text-sm">{message}</p>}
      {pending && <section className="rg-holo-card space-y-2 rounded-2xl p-4">
        <p>{pending.received ? 'Đã nhận phản hồi ghi. Cần đọc lại để đối soát.' : 'Cần đối soát lệnh đang chờ bằng khóa đã gửi.'}</p>
        <Button variant="secondary" disabled={busy} onClick={() => void send()}>{pending.received ? 'Đọc lại hồ sơ' : 'Đối soát lệnh'}</Button>
      </section>}
      {plan.error ? <ErrorState title="Không tải được bản trình" message={beErrorText(plan.error)} onRetry={() => void plan.refetch()} />
        : plan.isPending ? <SkeletonLayout variant="detail" />
        : plan.data && <PackageDocument key={`${plan.data.data.planRevisionId}:${plan.data.etag}:${reset}`}
          project={project} plan={plan.data} screen={screen} execution={readExecution && !executionMismatch ? execution.data : undefined}
          pending={!!pending} busy={busy || plan.isFetching || (readExecution && execution.isFetching)} send={send}
          executionError={readExecution && (execution.isError || executionMismatch)} />}
      {readExecution && execution.isPending && <p role="status">Đang tải các vòng thi công…</p>}
      {readExecution && (execution.error || executionMismatch) && <ErrorState title="Không tải được vòng thi công hiện hành"
        message={execution.error ? beErrorText(execution.error) : 'Bản trình và thi công khác phiên bản.'}
        onRetry={() => void (executionMismatch ? plan.refetch() : execution.refetch())} />}
    </div>
  )
}
