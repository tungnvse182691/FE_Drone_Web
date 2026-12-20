
import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '@/components/ui/OverlayKit'
import { EmptyState, ErrorState, SkeletonLayout } from '@/components/ui/StateBlocks'
import { Icon } from '@/components/ui/Icon'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { defectGroupService as service, groupError, type DefectGroup, type GroupCommand, type GroupHistoryEvent, type PointChoice } from '@/api/services/defectGroupService'
import { useAuthStore } from '@/store/authStore'
import { RoleCode } from '@/types/enums'
import { fieldTaskStatusLabel } from '@/api/services/fieldTaskService'
import { fieldTime } from './FieldSubmissionBlock'
import { BatchDispatchDialog } from './BatchDispatchDialog'

export function useGroupScope(projectId: string) {
  const epoch = useAuthStore(state => state.authEpoch)
  const user = useAuthStore(state => state.user)
  return { key: ['defect-groups', epoch, user?.id, user?.role, projectId] as const, canWrite: user?.role === RoleCode.PROJECT_MANAGER }
}

export function useGroupCommand(projectId: string) {
  const { key, canWrite } = useGroupScope(projectId)
  const client = useQueryClient()
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const mutation = useMutation({
    mutationFn: (command?: GroupCommand) => service.send(projectId, command),
    onSettled: (_receipt, error) => {
      const state = useAuthStore.getState()
      if (state.authEpoch !== key[1] || state.user?.id !== key[2]) return
      if (!error || error instanceof Error && 'response' in error) void client.invalidateQueries({ queryKey: key })
      if (_receipt?.batchId) void client.invalidateQueries({ queryKey: ['field-task-page'] })
    },
  })
  let pending = false
  let journalError = ''
  try { pending = canWrite && !!service.pending(projectId) } catch (error) { journalError = groupError(error) }

  return {
    busy: mutation.isPending, pending, journalError,
    error: mutation.error ? groupError(mutation.error) : '',
    reset: mutation.reset,
    async run(command?: GroupCommand) {
      try {
        const receipt = await mutation.mutateAsync(command)
        const state = useAuthStore.getState()
        if (alive.current && state.authEpoch === key[1] && state.user?.id === key[2]) return receipt
      } catch { /* this mutation owns the inline failure state */ }
    },
  }
}

const endPage = (page: { nextCursor?: string | null }, _pages: unknown, _cursor: unknown, cursors: (string | undefined)[]) =>
  page.nextCursor && !cursors.includes(page.nextCursor) ? page.nextCursor : undefined
const marker = (id: string) => id.slice(0, 8).toUpperCase()
const stockHref = (projectId: string, values: Record<string, string>) =>
  '/pm/defect-stock?' + new URLSearchParams({ projectId, ...values })
const fieldHref = (projectId: string, readonly: boolean, taskId: string) =>
  (readonly ? '/sup' : '/pm') + '/field-tasks?' + new URLSearchParams({ projectId, taskProjectId: projectId, taskId })
const defectHref = (projectId: string, defectId: string) =>
  '/pm/defect-stock/' + encodeURIComponent(defectId) + '?' + new URLSearchParams({ projectId })

function GroupStatus({ status }: { status: DefectGroup['status'] }) {
  return <StatusBadge status={status === 'ACTIVE' ? 'IN_PROGRESS' : 'DRAFT'}
    label={status === 'ACTIVE' ? 'Đang theo dõi' : 'Đã đóng'} />
}

export function DefectGroupsWorkspace({ projectId, groupId, batchId, onSelection }: {
  projectId: string
  groupId?: string
  batchId?: string
  onSelection: (groupId?: string, batchId?: string) => void
}) {
  const { key, canWrite } = useGroupScope(projectId)
  const command = useGroupCommand(projectId)
  const list = useInfiniteQuery({
    queryKey: [...key, 'list'], initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => service.groups(projectId, pageParam, signal),
    getNextPageParam: endPage, retry: false,
    enabled: !groupId,
  })
  const detail = useQuery({
    queryKey: [...key, 'group', groupId],
    queryFn: ({ signal }) => service.group(projectId, groupId!, signal),
    enabled: !!groupId, retry: false, staleTime: 0,
  })
  const [selected, setSelected] = useState<string[]>([])
  const [choosingPoints, setChoosingPoints] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [reasonFor, setReasonFor] = useState<{ defectId?: string; ifMatch: string }>()
  const [reason, setReason] = useState('')
  const [dispatch, setDispatch] = useState<{ points: PointChoice[]; parent: string | null }>()
  const [message, setMessage] = useState('')
  const group = detail.data?.data
  const tag = detail.data?.ifMatch
  const canChange = canWrite && group?.status === 'ACTIVE' && !!tag && !command.pending && !command.journalError
  const groupRows = list.data?.pages.flatMap(page => page.items) ?? []
  const active = group?.members.filter(member => !member.removedAt) ?? []
  const removed = group?.members.filter(member => !!member.removedAt) ?? []
  const selection = active.filter(member => selected.includes(member.defectId))
  const batchCount = group?.batchIds.length ?? 0
  const canDispatchAll = batchCount === 0 && active.length > 0 && active.length <= 100
  const basePath = canWrite ? '/pm' : '/sup'

  async function submit(input?: GroupCommand) {
    setMessage('')
    const result = await command.run(input)
    if (!result) return false
    setReasonFor(undefined)
    setDispatch(undefined)
    setSelected([])
    setChoosingPoints(false)
    setMessage(result.batchId ? 'Đã giao lô đo đạc.' : 'Đã cập nhật nhóm.')
    onSelection(result.groupId, result.batchId)
    return true
  }

  function openDispatch(parent: string | null, members = selection) {
    command.reset()
    setDispatch({ parent, points: members.map(member => ({
      defectId: member.defectId, defectVersion: member.currentDefectVersion,
      purpose: 'PRE_MEASUREMENT', requiredMeasurementType: 0, instructions: '',
    })) })
  }

  return <section className="min-w-0 space-y-4" aria-label="Nhóm lỗi và lô đo">
    {message && <p role="status" className="text-sm">{message}</p>}
    {command.journalError && <p role="alert" className="text-sm text-[var(--danger)]">{command.journalError}</p>}
    {command.pending && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] p-3 text-sm">
      <p>Chưa xác nhận kết quả yêu cầu trước. Hãy đối soát trước khi gửi thao tác mới.</p>
      <Button variant="secondary" disabled={command.busy} onClick={() => void submit()}>Đối soát yêu cầu đang chờ</Button>
    </div>}
    {command.error && !reasonFor && !dispatch && <p role="alert" className="text-sm text-[var(--danger)]">{command.error}</p>}
    {!groupId && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Nhóm lỗi và lô đo</h2>
        {canWrite && list.isSuccess && <Link className="rg-btn rg-btn-primary gap-2 font-semibold" to={stockHref(projectId, { tab: 'stock' })}>
          <span aria-hidden="true"><Icon name="add" size={18} /></span> Chọn lỗi để tạo nhóm
        </Link>}
      </div>
      {list.isPending && <SkeletonLayout />}
      {list.isError && <ErrorState message={groupError(list.error)} onRetry={() => void list.refetch()} />}
      {list.isSuccess && !groupRows.length && <EmptyState embedded title="Dự án chưa có nhóm lỗi" />}
      {!!groupRows.length && <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
        {groupRows.map(item => <li key={item.id}
          className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(9rem,auto)_auto]">
          <div className="min-w-0">
            <p className="break-words font-semibold">{item.displayName}</p>
            <p className="text-xs text-[var(--text-secondary)]" title={item.id}>Mã nhóm {marker(item.id)}</p>
          </div>
          <div><GroupStatus status={item.status} /></div>
          <p className="text-sm text-[var(--text-secondary)]">Tạo {fieldTime(item.createdAt)}</p>
          <div><Button variant="secondary" size="sm" onClick={() => onSelection(item.id)}
            aria-label={'Xem nhóm ' + item.displayName + ' ' + marker(item.id)}>
            Xem nhóm <span aria-hidden="true"><Icon name="arrow_forward" size={16} /></span>
          </Button></div>
        </li>)}
      </ul>}
      {list.hasNextPage && <Button variant="secondary" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Tải thêm nhóm</Button>}
    </>}
    {groupId && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" onClick={() => onSelection()} disabled={command.busy}>
          <span aria-hidden="true"><Icon name="arrow_back" size={18} /></span> Danh sách nhóm
        </Button>
        <Button variant="secondary" onClick={() => void detail.refetch()} disabled={detail.isFetching}>
          <span aria-hidden="true"><Icon name="refresh" size={18} /></span> Tải lại nhóm
        </Button>
      </div>
      {detail.isPending && <SkeletonLayout />}
      {detail.isError && <ErrorState message={groupError(detail.error)} onRetry={() => void detail.refetch()} />}
    </>}
    {group && <>
      <header className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 break-words text-lg font-semibold">{group.displayName}</h2>
          <GroupStatus status={group.status} />
        </div>
        <p className="text-sm text-[var(--text-secondary)]" title={group.id}>
          Mã nhóm {marker(group.id)} · Tạo {fieldTime(group.createdAt)}
          {group.closedAt && ' · Đóng ' + fieldTime(group.closedAt)}
        </p>
        <p className="text-sm font-medium">
          {active.length} lỗi trong nhóm · {batchCount ? batchCount + ' lô đo đã giao' : 'Chưa giao lô đo'}
        </p>
      </header>
      {canWrite && !tag && group.status === 'ACTIVE' && <p role="alert" className="text-sm text-[var(--danger)]">
        Không xác nhận được phiên bản nhóm để chỉnh sửa. Hãy tải lại.
      </p>}
      {!batchId && <>
        <section className="overflow-hidden rounded-xl border border-[var(--border)]" aria-label="Lỗi trong nhóm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3">
            <h3 className="font-semibold">Lỗi trong nhóm ({active.length})</h3>
            {canChange && <div className="flex flex-wrap items-center gap-2">
              <Link className={active.length ? 'rg-btn gap-2' : 'rg-btn rg-btn-primary gap-2 font-semibold'}
                to={stockHref(projectId, { tab: 'stock', addTo: group.id })}>
                <span aria-hidden="true"><Icon name="add" size={18} /></span> Thêm lỗi
              </Link>
              {!!active.length && <>
                <Button variant={choosingPoints || canDispatchAll ? 'secondary' : 'primary'} disabled={command.busy}
                  aria-expanded={choosingPoints}
                  onClick={() => { setChoosingPoints(value => !value); setSelected([]) }}>
                  <span aria-hidden="true"><Icon name={choosingPoints ? 'close' : 'checklist'} size={18} /></span>
                  {choosingPoints ? 'Hủy chọn điểm' : canDispatchAll ? 'Chọn một phần' : 'Chọn điểm giao đo'}
                </Button>
                {choosingPoints
                  ? <Button disabled={command.busy || !selection.length} onClick={() => openDispatch(null)}>
                    <span aria-hidden="true"><Icon name="assignment_ind" size={18} /></span> Giao đo {selection.length} điểm đã chọn
                  </Button>
                  : canDispatchAll && <Button disabled={command.busy} onClick={() => openDispatch(null, active)}>
                    <span aria-hidden="true"><Icon name="assignment_ind" size={18} /></span> Giao đo cả nhóm ({active.length} điểm)
                  </Button>}
              </>}
            </div>}
          </div>
          {canChange && choosingPoints && <p role="status" className="px-4 pt-3 text-sm text-[var(--text-secondary)]">
            Đã chọn {selection.length} điểm. Mỗi lô giao tối đa 100 điểm.
          </p>}
          {!active.length && <div className="p-4"><EmptyState embedded title="Nhóm chưa có lỗi đang theo dõi" /></div>}
          <ul className="divide-y divide-[var(--border)] px-4">
            {active.map(member => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <div className="flex items-center gap-3">
                {canChange && choosingPoints && <input type="checkbox" aria-label={'Chọn điểm ' + marker(member.defectId)}
                  checked={selected.includes(member.defectId)} disabled={command.busy || (!selected.includes(member.defectId) && selection.length >= 100)}
                  onChange={event => {
                    const checked = event.target.checked
                    setSelected(old => checked ? [...old, member.defectId] : old.filter(id => id !== member.defectId))
                  }} />}
                {canWrite ? <Link className="rg-link" to={defectHref(projectId, member.defectId)}
                  state={{ from: stockHref(projectId, { tab: 'measurement', groupId: group.id }) }} title={member.defectId}>Hồ sơ {marker(member.defectId)}</Link> :
                  <span title={member.defectId}>Hồ sơ {marker(member.defectId)}</span>}
              </div>
              {canChange && <Button variant="secondary" size="sm" disabled={command.busy} onClick={() => {
                command.reset(); setReason(''); setReasonFor({ defectId: member.defectId, ifMatch: tag! })
              }}><span aria-hidden="true"><Icon name="link_off" size={16} /></span> Gỡ khỏi nhóm</Button>}
            </li>)}
          </ul>
        </section>
        {!!removed.length && <details className="rounded-lg border border-[var(--border)] p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Đã gỡ ({removed.length})</summary>
          <ul className="space-y-2 pt-3">{removed.map(member => <li key={member.id}>
            {marker(member.defectId)} · {fieldTime(member.removedAt)}{member.removalReason && ' · ' + member.removalReason}
          </li>)}</ul>
        </details>}
        <BatchList projectId={projectId} group={group} onOpen={id => onSelection(group.id, id)}
          onSupplement={canChange && selection.length ? openDispatch : undefined} />
        <WorkflowLinks group={group} base={basePath} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setHistoryOpen(open => !open)}>
            <span aria-hidden="true"><Icon name="history" size={18} /></span>
            {historyOpen ? 'Ẩn lịch sử nhóm' : 'Xem lịch sử nhóm'}
          </Button>
          {canChange && <Button variant="danger" disabled={command.busy}
            onClick={() => { command.reset(); setReason(''); setReasonFor({ ifMatch: tag! }) }}>
            <span aria-hidden="true"><Icon name="lock" size={18} /></span> Đóng nhóm
          </Button>}
        </div>
        {historyOpen && <History projectId={projectId} id={group.id} kind="group" />}
      </>}
      {batchId && <BatchDetail key={batchId} projectId={projectId} batchId={batchId} groupId={group.id} readonly={!canWrite}
        onSelection={id => onSelection(group.id, id)}
        onSupplement={canChange && selection.length ? () => openDispatch(batchId) : undefined} />}
    </>}
    {reasonFor && group && <AppDialog open title={reasonFor.defectId ? 'Gỡ lỗi khỏi nhóm' : 'Đóng nhóm lỗi'} preventClose={command.busy}
      onOpenChange={open => { if (!open) { setReasonFor(undefined); command.reset() } }}
      description={reasonFor.defectId ? 'Lô đo, nhiệm vụ và hồ sơ đã giao vẫn được giữ.' : 'Các nhiệm vụ trong nhóm cần hoàn thành hoặc được hủy trước khi đóng.'}
      footer={<>
        <Button variant="secondary" disabled={command.busy} onClick={() => { setReasonFor(undefined); command.reset() }}>Hủy</Button>
        <Button variant="danger" type="submit" form="defect-group-reason" loading={command.busy}
          disabled={!canChange || tag !== reasonFor.ifMatch || !reason.trim() || command.busy}>
          {reasonFor.defectId ? 'Gỡ khỏi nhóm' : 'Đóng nhóm'}
        </Button>
      </>}>
      <form id="defect-group-reason" className="space-y-3" onSubmit={event => {
        event.preventDefault()
        if (!canChange || tag !== reasonFor.ifMatch || !reason.trim() || command.busy) return
        const input = { groupId: group.id, ifMatch: reasonFor.ifMatch, body: { reason: reason.trim() } }
        void submit(reasonFor.defectId ? { ...input, action: 'remove', defectId: reasonFor.defectId } : { ...input, action: 'close' })
      }}>
        <label className="grid gap-1 text-sm font-medium">Lý do
          <textarea className="rg-field min-h-20" required value={reason} disabled={command.busy || command.pending}
            onChange={event => setReason(event.target.value)} />
        </label>
        {tag !== reasonFor.ifMatch ? <p role="alert" className="text-sm text-[var(--danger)]">Nhóm vừa thay đổi. Đóng hộp thoại và kiểm tra lại nhóm.</p> :
          command.error && <p role="alert" className="text-sm text-[var(--danger)]">{command.error}</p>}
      </form>
    </AppDialog>}
    {dispatch && group && tag && <BatchDispatchDialog projectId={projectId} groupId={group.id} ifMatch={tag}
      initial={dispatch.points} parent={dispatch.parent} busy={command.busy} pending={command.pending}
      errorMessage={command.error}
      onClose={() => { setDispatch(undefined); command.reset() }}
      onDispatch={body => submit({ action: 'dispatch', groupId: group.id, ifMatch: tag, body })} />}
  </section>
}

function BatchList({ projectId, group, onOpen, onSupplement }: {
  projectId: string
  group: DefectGroup
  onOpen: (id: string) => void
  onSupplement?: (id: string) => void
}) {
  const { key } = useGroupScope(projectId)
  const list = useInfiniteQuery({
    queryKey: [...key, 'batches', group.id], initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => service.batches(projectId, group.id, pageParam, signal),
    getNextPageParam: endPage, staleTime: 0, retry: false,
  })
  const rows = list.data?.pages.flatMap(page => page.items) ?? []
  return <section className="space-y-2 rounded-xl border border-[var(--border)] p-4" aria-label="Lô đo đã giao">
    <h3 className="font-semibold">Lô đo đã giao</h3>
    {list.isPending && <SkeletonLayout />}
    {list.isError && <ErrorState message={groupError(list.error)} onRetry={() => void list.refetch()} />}
    {list.isSuccess && !rows.length && <EmptyState embedded title="Chưa có lô đo nào được giao" />}
    <ul className="divide-y divide-[var(--border)]">{rows.map(row => <li key={row.id}
      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Lô đo {marker(row.id)}{row.parentBatchId && ' · Bổ sung lô ' + marker(row.parentBatchId)}</p>
        <p className="text-[var(--text-secondary)]">{row.progress.pmConfirmedCount}/{row.progress.assignedCount} điểm đã xác nhận đo</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {onSupplement && <Button variant="secondary" size="sm" onClick={() => onSupplement(row.id)}>
          <span aria-hidden="true"><Icon name="add" size={16} /></span> Giao bổ sung
        </Button>}
        <Button variant="secondary" size="sm" onClick={() => onOpen(row.id)} aria-label={'Xem lô đo ' + marker(row.id)}>
          Xem lô đo <span aria-hidden="true"><Icon name="arrow_forward" size={16} /></span>
        </Button>
      </div>
    </li>)}</ul>
    {list.hasNextPage && <Button variant="secondary" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Tải thêm lô</Button>}
  </section>
}

function BatchDetail({ projectId, batchId, groupId, readonly, onSelection, onSupplement }: {
  projectId: string
  batchId: string
  groupId: string
  readonly: boolean
  onSelection: (id?: string) => void
  onSupplement?: () => void
}) {
  const { key } = useGroupScope(projectId)
  const [history, setHistory] = useState(false)
  const detail = useQuery({
    queryKey: [...key, 'batch', batchId], queryFn: async ({ signal }) => {
      const data = await service.batch(projectId, batchId, signal)
      if (data.groupId !== groupId) throw new Error('Lô đo không thuộc nhóm đang mở.')
      return data
    }, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: 'always', retry: false,
  })
  const batch = detail.data
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={() => onSelection()}>Về chi tiết nhóm</Button>
      <Button variant="secondary" disabled={detail.isFetching} onClick={() => void detail.refetch()}>Tải lại tiến độ</Button>
      {batch && onSupplement && <Button onClick={onSupplement}>Giao lô bổ sung</Button>}
    </div>
    {detail.isPending && <SkeletonLayout />}
    {detail.isError && <ErrorState message={groupError(detail.error)} onRetry={() => void detail.refetch()} />}
    {batch && <>
      <h3 className="font-semibold">Lô đo {marker(batch.id)}</h3>
      <div className="space-y-1 text-sm text-[var(--text-secondary)]">
        <p>Hạn đo {fieldTime(batch.dueAt)}</p>
        {batch.parentBatchId && <button type="button" className="rg-link" onClick={() => onSelection(batch.parentBatchId!)}>Mở lô gốc {marker(batch.parentBatchId)}</button>}
        {batch.instructions && <p className="whitespace-pre-wrap break-words">{batch.instructions}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] p-3 text-sm sm:grid-cols-3">
        {([
          ['Đã giao', batch.progress.assignedCount], ['Đã nộp', batch.progress.submittedCount],
          ['PM đã xem', batch.progress.pmReviewedCount], ['Đã xác nhận đo', batch.progress.pmConfirmedCount],
          ['Cần bổ sung', batch.progress.reworkCount], ['Đã hủy', batch.progress.cancelledCount],
        ] as const).map(([label, value]) => <div key={label}><dt className="text-[var(--text-secondary)]">{label}</dt>
          <dd className="font-semibold">{value}</dd></div>)}
      </dl>
      <ul className="divide-y divide-[var(--border)]">{batch.items.map(item => <li key={item.id}
        className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
        <span>Điểm {marker(item.defectId)} · {fieldTaskStatusLabel(item.status)}</span>
        <Link className="rg-link" to={fieldHref(projectId, readonly, item.fieldTaskId)} state={{ returnToFieldList: true }}>Mở nhiệm vụ {marker(item.fieldTaskId)}</Link>
      </li>)}</ul>
      <Button variant="secondary" onClick={() => setHistory(show => !show)}>{history ? 'Ẩn lịch sử lô' : 'Xem lịch sử lô'}</Button>
      {history && <History projectId={projectId} id={batch.id} kind="batch" />}
    </>}
  </div>
}

function WorkflowLinks({ group, base }: { group: DefectGroup; base: string }) {
  const repairs = group.workflowLinks?.repairLinks ?? []
  const cases = group.workflowLinks?.caseLinks ?? []
  if (!repairs.length && !cases.length) return null
  return <details className="rounded-lg border border-[var(--border)] p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Hồ sơ sửa chữa và phản ánh liên quan</summary>
    <ul className="space-y-2 pt-3">
      {repairs.map(link => <li key={link.itemId}><Link className="rg-link"
        to={base + '/proposals/' + encodeURIComponent(link.packageId) + '?' + new URLSearchParams({ projectId: group.projectId })}>
        Hồ sơ sửa chữa · Điểm {marker(link.defectId)}
      </Link></li>)}
      {cases.map(link => <li key={link.caseId + ':' + link.defectId}><Link className="rg-link"
        to={base + '/ai-inbox?' + new URLSearchParams({ projectId: group.projectId, caseId: link.caseId, reportId: link.reportId })}>
        Phản ánh {marker(link.reportId)} · Điểm {marker(link.defectId)}
      </Link></li>)}
    </ul>
  </details>
}

const actionLabels: Record<string, string> = { create: 'Tạo nhóm', add: 'Thêm lỗi', remove: 'Gỡ lỗi', close: 'Đóng nhóm', dispatch: 'Giao lô đo' }
function History({ projectId, id, kind }: { projectId: string; id: string; kind: 'group' | 'batch' }) {
  const { key } = useGroupScope(projectId)
  const query = useInfiniteQuery({
    queryKey: [...key, 'history', kind, id], initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => service.history(projectId, id, kind, pageParam, signal),
    getNextPageParam: endPage, retry: false,
  })
  const events = query.data?.pages.flatMap(page => page.items) ?? []
  return <div className="space-y-2">
    {query.isPending && <SkeletonLayout />}
    {query.isError && <ErrorState message={groupError(query.error)} onRetry={() => void query.refetch()} />}
    {query.isSuccess && !events.length && <EmptyState embedded title="Chưa có sự kiện" />}
    <ol className="divide-y divide-[var(--border)]">{events.map(event => <li key={event.id} className="py-2 text-sm">
      <span className="font-medium">{actionLabels[event.action] || 'Cập nhật'}</span>
      <span className="text-[var(--text-secondary)]"> · {fieldTime(event.occurredAt)} · Tài khoản {marker(event.actorId)}</span>
      <HistoryFacts event={event} />
    </li>)}</ol>
    {query.hasNextPage && <Button variant="secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Tải thêm lịch sử</Button>}
  </div>
}

function HistoryFacts({ event }: { event: GroupHistoryEvent }) {
  const facts = event.facts && typeof event.facts === 'object' ? event.facts as Record<string, unknown> : {}
  return <>
    {event.batchId && <p>Lô đo {marker(event.batchId)}</p>}
    {typeof facts.reason === 'string' && <p className="break-words">{facts.reason}</p>}
  </>
}
