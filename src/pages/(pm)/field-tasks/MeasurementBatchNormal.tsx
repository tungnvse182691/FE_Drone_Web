import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { defectGroupService, type MeasurementBatch } from '@/api/services/defectGroupService'
import { fieldTaskReadService } from '@/api/services/fieldTaskReadService'
import { invalidateRepairWorkflow } from '@/api/services/repairQueryInvalidation'
import { repairWorkflowService, type RepairDraft } from '@/api/services/repairWorkflowService'
import { surveyService } from '@/api/services/surveyService'
import { triageGeometryService } from '@/api/services/triageGeometryService'
import { unifiedError, unifiedField } from '@/api/services/unifiedFieldService'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgTextarea } from '@/components/ui/BasicFormControls'
import { AppDialog } from '@/components/ui/OverlayKit'
import { ErrorState } from '@/components/ui/StateBlocks'
import { useAuthStore } from '@/store/authStore'
import { useToastStore } from '@/store/toastStore'
import { RoleCode } from '@/types/enums'
import { mapConcurrent } from '@/utils/mapConcurrent'
import { proposalRangeAroundStation } from '@/utils/proposalMapChainage'
import { repairScopeDecimalError } from '@/utils/repairScopeDecimal'
import { CaseNavigationGuard, useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { GroupWorkspace } from '../repair-proposals/NormalDispatchGroups'
import { ProposalChainagePicker } from '../repair-proposals/ProposalChainagePicker'
import { proposalStateLabel } from '../repair-proposals/proposalLabels'
import { NormalBatchApprovalDialog, batchApprovalTargets } from '../../(sup)/proposal-approval/NormalBatchApprovalDialog'
import { normalPointStation } from './batchPointLocation'
import { FieldEvidenceList, fieldGps, FieldSubmissionSummary } from './FieldSubmissionBlock'

const scopeFields = [
  ['fromMeters', 'Từ lý trình (m)'], ['toMeters', 'Đến lý trình (m)'],
  ['offsetFromMeters', 'Lệch ngang từ (m)'], ['offsetToMeters', 'Lệch ngang đến (m)'],
] as const
type PointDraft = Partial<Record<(typeof scopeFields)[number][0], string>> & { plan?: string }
type RepairRange = Record<(typeof scopeFields)[number][0], string>
type BatchPoint = MeasurementBatch['items'][number]
type PreparedPoint = {
  bounds?: { min: number; max: number }; segmentSetId?: string
  station?: number; source?: string; range?: RepairRange; input?: RepairDraft; sourceVersion?: string; error?: string
}
const emptyScope = { before: '', after: '', offsetFromMeters: '', offsetToMeters: '' }
function meterError(value: string, signed: boolean) {
  const text = value.trim().replace(',', '.')
  if (!text) return undefined
  if (!/^[+-]?\d+(?:\.\d{0,3}0*)?$/.test(text) || Math.abs(Number(text)) >= 1e15)
    return 'Nhập số mét, tối đa 3 chữ số thập phân.'
  if (!signed && Number(text) < 0) return 'Khoảng cách phải từ 0 m trở lên.'
}
const scopeNumber = (value: string) => Number(value.trim().replace(',', '.'))
const displayMeters = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const pointLabel = (index: number) => 'Điểm ' + (index + 1)
const isApproved = (state: string) => ['ReadyToAssign', 'Assigned', 'InProgress', 'Submitted', 'Reviewed', 'Confirmed', 'CorrectionRequired'].includes(state)
const isAssigned = (state: string) => ['Assigned', 'InProgress', 'Submitted', 'Reviewed', 'Confirmed', 'CorrectionRequired'].includes(state)

async function readBatchNormal(batch: MeasurementBatch, signal: AbortSignal) {
  const { projectId } = batch
  const defectIds = new Set(batch.items.map(point => point.defectId))
  const [packages, group] = await Promise.all([
    repairWorkflowService.packages(projectId, signal),
    defectGroupService.group(projectId, batch.groupId, signal),
  ])
  const linkedPackages = packages.filter(pkg => defectIds.has(pkg.defectId))
  const groupIds = [...new Set(group.data.workflowLinks?.dispatchLinks?.filter(link => defectIds.has(link.defectId)).map(link => link.groupId) ?? [])]
  const [profiles, groups] = await Promise.all([
    mapConcurrent(linkedPackages, 4, async pkg => ({ pkg, items: await repairWorkflowService.items(projectId, pkg.id, signal) }), signal),
    mapConcurrent(groupIds, 4, async id => {
      const response = await unifiedField.group(projectId, id, signal)
      if (response.data?.id !== id) throw new Error('Không đọc được đúng nhóm điều phối của lô đo.')
      return response.data
    }, signal),
  ])
  return { profiles, groups, groupIds }
}

function readPending(projectId: string, readonly: boolean) {
  try {
    return { pending: readonly ? null : repairWorkflowService.pendingCreation(projectId), journalError: '' }
  } catch (error) {
    return { pending: null, journalError: 'Không đọc được hồ sơ gửi dở. ' + unifiedError(error) }
  }
}

import { RepairLots } from './RepairLots'
export function MeasurementBatchNormal({ batch, readonly }: { batch: MeasurementBatch; readonly: boolean }) {
  const { projectId } = batch
  const epoch = useAuthStore(state => state.authEpoch)
  const user = useAuthStore(state => state.user)
  const client = useQueryClient()
  const [dispatch, setDispatch] = useState(false)
  const [approving, setApproving] = useState('')
  const [proposing, setProposing] = useState(false)
  const queryKey = ['measurement-batch-normal', epoch, user?.id, user?.role, projectId, batch.id] as const
  const read = useQuery({ queryKey, queryFn: ({ signal }) => readBatchNormal(batch, signal), retry: false })
  const confirmed = batch.progress.assignedCount > 0 && batch.progress.assignedCount === batch.progress.pmConfirmedCount &&
    batch.progress.assignedCount === batch.items.length && batch.progress.cancelledCount === 0
  const points = batch.items.filter((point, index, list) => list.findIndex(other => other.defectId === point.defectId) === index)
  const defectIds = new Set(points.map(point => point.defectId))
  const rows = points.map(point => {
    const profiles = read.data?.profiles.filter(profile => profile.pkg.defectId === point.defectId) ?? []
    const items = profiles.flatMap(({ pkg, items }) => items.filter(item => item.defectId === point.defectId && item.mode === 'Normal')
      .map(item => ({ pkg, item })))
    return { point, items, hasOpenPackage: profiles.some(profile => !profile.items.length) }
  })
  const { pending, journalError } = readPending(projectId, readonly)
  const available = rows.filter(row => pending?.input.defectId === row.point.defectId ||
    !row.hasOpenPackage && row.items.every(({ item }) => item.state === 'Cancelled'))
  const supervisor = user?.role === RoleCode.SUPERVISOR
  const approvalScope = [epoch, user?.id, projectId, batch.id].join(':')
  const targets = supervisor && confirmed ? batchApprovalTargets(projectId, rows) : []
  const basePath = readonly ? '/sup' : '/pm'
  const ready = rows.flatMap(({ point, items }, index) => items.filter(({ item }) => item.state === 'ReadyToAssign')
    .map(({ pkg, item }) => ({ label: pointLabel(index), defectId: point.defectId, taskId: point.fieldTaskId, packageId: pkg.id, itemId: item.id })))
  const refresh = () => {
    void client.invalidateQueries({ queryKey })
    void client.invalidateQueries({ queryKey: ['normal-group-candidates', epoch, user?.id, user?.role, projectId] })
  }
  const totals = [
    ['Chờ SUP duyệt', rows.filter(row => row.items.some(({ item }) => item.state === 'AwaitingApproval')).length],
    ['SUP đã duyệt', rows.filter(row => row.items.some(({ item }) => isApproved(item.state))).length],
    ['Đã giao Crew', rows.filter(row => row.items.some(({ item }) => isAssigned(item.state))).length],
    ['Đã nghiệm thu', rows.filter(row => row.items.some(({ item }) => item.state === 'Confirmed')).length],
  ] as const
  return <section className="rg-holo-card space-y-4 p-4 sm:p-5">
    <RepairLots key={approvalScope} project={projectId} batch={batch.id} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">Hạng mục NORMAL riêng lẻ</h2>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={read.isFetching} disabled={read.isFetching} onClick={() => void read.refetch()}>Tải lại tiến độ</Button>
        {read.isSuccess && targets.length > 0 &&
          <Button variant="primary" disabled={read.isFetching} onClick={() => setApproving(approvalScope)}>Duyệt các hạng mục riêng</Button>}
        {!readonly && confirmed && read.isSuccess && !journalError && !!available.length && (!pending || defectIds.has(pending.input.defectId)) &&
          <Button variant="primary" onClick={() => setProposing(true)}>{pending ? 'Tiếp tục trình duyệt NORMAL' : 'Lập đề xuất riêng'}</Button>}
        {!readonly && read.isSuccess && (ready.length > 0 || !!read.data.groupIds.length) &&
          <Button variant="secondary" onClick={() => setDispatch(open => !open)}>{dispatch ? 'Đóng điều phối' : 'Điều phối lô NORMAL'}</Button>}
      </div>
    </div>
    {supervisor && confirmed && totals[0][1] > targets.length &&
      <p className="text-sm">Một số điểm chưa xác định được hồ sơ duy nhất để duyệt theo lô. Mở từng hồ sơ để kiểm tra.</p>}
    {journalError && <p role="alert" className="text-sm text-[var(--danger)]">{journalError}</p>}
    {!confirmed && <p className="text-sm text-[var(--text-secondary)]">Xác nhận đủ số đo của lô để lập đề xuất sửa chữa.</p>}
    {read.isPending && <p role="status">Đang tải hồ sơ NORMAL…</p>}
    {read.isError && <ErrorState message={unifiedError(read.error)} onRetry={() => void read.refetch()} />}
    {read.data && <>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{totals.map(([label, count]) =>
        <span key={label}>{label} <strong>{count}/{points.length}</strong></span>)}</div>
      <ol className="divide-y divide-[var(--border)]">{rows.map(({ point, items, hasOpenPackage }, index) => <li key={point.id}
        className="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-2 text-sm">
        <strong>{pointLabel(index)}</strong>
        {!readonly && <Link className="rg-link" to={'/pm/defect-stock/' + encodeURIComponent(point.defectId) + '?' + new URLSearchParams({ projectId })}>Xem lỗi</Link>}
        {!items.length && <span>{hasOpenPackage ? 'Đã tạo hồ sơ, chưa có đề xuất sửa chữa' : 'Chưa lập đề xuất NORMAL'}</span>}
        {items.map(({ pkg, item }) => {
          const taskId = read.data.groups.flatMap(group => group.members).find(member =>
            member.defectId === point.defectId && member.itemId === item.id && member.packageId === pkg.id)?.taskId
          return <div key={item.id} className="flex flex-wrap gap-x-3 gap-y-1">
            <span>{item.state === 'ReadyToAssign' ? 'Đã duyệt · Chưa giao Crew' : proposalStateLabel(item.state)}</span>
            <Link className="rg-link" to={basePath + '/proposals/' + encodeURIComponent(pkg.id) + '?' + new URLSearchParams({ projectId })}>
              {readonly && item.state === 'AwaitingApproval' ? 'Mở hồ sơ để duyệt' : 'Mở hồ sơ'}
            </Link>
            {taskId && <Link className="rg-link" to={basePath + '/field-tasks?' + new URLSearchParams({ projectId, taskProjectId: projectId, taskId })}>Mở nhiệm vụ sửa</Link>}
          </div>
        })}
      </li>)}</ol>
    </>}
    {(supervisor ? ready.length > 0 : dispatch) && read.isSuccess && <GroupWorkspace projectId={projectId}
      batchDefects={defectIds} batchReady={ready} batchGroupIds={read.data.groupIds} onBatchChange={refresh} />}
    {supervisor && approving === approvalScope && <CaseNavigationGuard recordParameter="batchId">
      <NormalBatchApprovalDialog projectId={projectId} targets={targets} close={() => setApproving('')} onChange={() => {
        refresh()
        invalidateRepairWorkflow(client, epoch, user.id, user.role, projectId)
      }} />
    </CaseNavigationGuard>}
    {proposing && <CaseNavigationGuard recordParameter="batchId"><NormalProposalDialog batch={batch} points={points} eligible={available.map(row => row.point.defectId)}
      close={() => setProposing(false)} onChange={() => {
        refresh()
        invalidateRepairWorkflow(client, epoch, user?.id, user?.role, projectId)
      }} /></CaseNavigationGuard>}
  </section>
}

function NormalProposalDialog({ batch, points, eligible, close, onChange }: {
  batch: MeasurementBatch; points: BatchPoint[]; eligible: string[]; close: () => void; onChange: () => void
}) {
  const client = useQueryClient()
  const epoch = useAuthStore(state => state.authEpoch)
  const userId = useAuthStore(state => state.user?.id)
  const { projectId } = batch
  const [selected, setSelected] = useState(eligible)
  const [plan, setPlan] = useState('')
  const [checklist, setChecklist] = useState('')
  const [commonScope, setCommonScope] = useState(emptyScope)
  const [prepared, setPrepared] = useState<Record<string, PreparedPoint>>({})
  const [editingId, setEditingId] = useState('')
  const [checking, setChecking] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, PointDraft>>({})
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({})
  const [previewId, setPreviewId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [epoch, userId])
  useCaseNavigationState(Boolean(plan || checklist || Object.values(commonScope).some(Boolean) || Object.keys(drafts).length), busy)
  const { pending, journalError } = readPending(projectId, false)
  const taskQuery = (taskId: string) => ({
    queryKey: ['batch-normal-measurement', epoch, userId, projectId, taskId] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => fieldTaskReadService.read(projectId, taskId, signal),
    staleTime: 0, retry: false as const,
  })
  const source = useQuery({ ...taskQuery(previewId), enabled: !!previewId })
  const remaining = points.filter(point => selected.includes(point.defectId) && !results[point.defectId]?.ok)

  const readyCount = remaining.filter(point => prepared[point.defectId]?.input).length

  async function preparePoints(signal: AbortSignal) {
    const routes = await triageGeometryService.routes(projectId, signal)
    const packages = new Map<string, ReturnType<typeof triageGeometryService.package>>()
    return Object.fromEntries(await mapConcurrent(remaining, 4, async point => {
      const id = point.defectId
      const draft = drafts[id] ?? {}
      const value: PreparedPoint = {}
      try {
        const [{ task, history, submission }, { defect }] = await Promise.all([
          fieldTaskReadService.read(projectId, point.fieldTaskId, signal),
          surveyService.getDefectById(projectId, id, signal),
        ])
        const matchingRoutes = routes.filter(route => route.currentVersionId === task.routeVersionId)
        const road = matchingRoutes[0]
        const review = history.details?.reviews.filter(row => row.submissionId === submission?.id)
          .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)).at(-1)
        if (matchingRoutes.length !== 1 || !task.segmentSetId || task.defectId !== id ||
          defect.roadSectionVersionId !== task.routeVersionId || submission?.readiness !== 'READY' || review?.decision !== 'CONFIRM')
          throw new Error('Chưa có bản đo đã xác nhận khớp tuyến và phân đoạn hiện hành.')
        value.segmentSetId = task.segmentSetId
        const key = task.routeVersionId + ':' + task.segmentSetId
        let cached = packages.get(key)
        if (!cached) {
          cached = triageGeometryService.package(projectId, road, task.segmentSetId, signal)
          packages.set(key, cached)
        }
        const { geometry, segments, geometryVersion } = await cached
        const min = segments?.[0]?.startStationMeters
        const max = segments?.at(-1)?.endStationMeters
        if (min == null || max == null || !Number.isFinite(min) || !Number.isFinite(max) || max <= Math.max(0, min) ||
          segments?.some((segment, index) => segment.startStationMeters == null || segment.endStationMeters == null ||
            !Number.isFinite(segment.startStationMeters) || !Number.isFinite(segment.endStationMeters) ||
            segment.endStationMeters <= segment.startStationMeters ||
            (index > 0 && segment.startStationMeters !== segments[index - 1].endStationMeters)))
          throw new Error('Bộ phân đoạn chưa có dải lý trình hợp lệ.')
        const bounds = { min: Math.max(0, min), max }
        value.bounds = bounds

        let range: RepairRange
        if (draft.fromMeters != null || draft.toMeters != null) {
          range = {
            fromMeters: draft.fromMeters ?? '', toMeters: draft.toMeters ?? '',
            offsetFromMeters: draft.offsetFromMeters ?? commonScope.offsetFromMeters,
            offsetToMeters: draft.offsetToMeters ?? commonScope.offsetToMeters,
          }
        } else {
          const { station, source } = await normalPointStation(task, submission, defect, geometry, signal)
          value.station = station
          value.source = source
          const containing = segments?.find(segment => segment.id === defect.segmentId)
          if (defect.segmentId && (!containing || containing.startStationMeters == null || containing.endStationMeters == null ||
            station < containing.startStationMeters || station > containing.endStationMeters))
            throw new Error('Vị trí chưa khớp phân đoạn trong hồ sơ. Kiểm tra và chọn phạm vi riêng.')
          if (!commonScope.before.trim() || !commonScope.after.trim()) throw new Error('Nhập khoảng trước và sau điểm lỗi.')
          const distanceError = repairScopeDecimalError({
            fromMeters: commonScope.before.trim().replace(',', '.'), toMeters: commonScope.after.trim().replace(',', '.'),
            offsetFromMeters: '0', offsetToMeters: '0',
          })
          if (distanceError) throw new Error(distanceError)
          range = {
            ...proposalRangeAroundStation(station, scopeNumber(commonScope.before), scopeNumber(commonScope.after), bounds),
            offsetFromMeters: draft.offsetFromMeters ?? commonScope.offsetFromMeters,
            offsetToMeters: draft.offsetToMeters ?? commonScope.offsetToMeters,
          }
        }
        value.range = range
        const decimalError = repairScopeDecimalError(Object.fromEntries(scopeFields.map(([key]) =>
          [key, range[key].trim().replace(',', '.')])) as RepairRange)
        if (decimalError) throw new Error(decimalError)
        const fromMeters = scopeNumber(range.fromMeters)
        const toMeters = scopeNumber(range.toMeters)
        const offsetFromMeters = scopeNumber(range.offsetFromMeters)
        const offsetToMeters = scopeNumber(range.offsetToMeters)
        const repairPlan = draft.plan?.trim() || plan.trim()
        if (fromMeters < bounds.min || toMeters > bounds.max || toMeters <= fromMeters)
          throw new Error('Phạm vi phải tăng dần và nằm trong lý trình của tuyến. Hãy chỉnh riêng điểm này.')
        if (offsetToMeters <= offsetFromMeters) throw new Error('Độ lệch ngang đến phải lớn hơn độ lệch ngang từ.')
        if (!repairPlan) throw new Error('Nhập phương án sửa chữa.')
        value.input = { defectId: id, physicalRoadId: road.roadSectionId, routeVersionId: task.routeVersionId,
          segmentSetId: task.segmentSetId, fromMeters, toMeters, offsetFromMeters, offsetToMeters,
          repairPlan, reason: repairPlan, checklistVersion: checklist.trim() }
        value.sourceVersion = JSON.stringify([defect.version, geometryVersion, submission.id, review.id, value.source, value.station])
      } catch (failure) {
        signal.throwIfAborted()
        value.error = unifiedError(failure)
      }
      return [id, value] as const
    }, signal))
  }

  function invalidateScopes() {
    setError('')
    setPrepared(current => Object.fromEntries(Object.entries(current).map(([id, scope]) =>
      [id, { bounds: scope.bounds, segmentSetId: scope.segmentSetId }])))
  }

  async function confirmScopes() {
    if (request.current || pending || journalError || !remaining.length) return
    const invalid = Object.entries(commonScope).some(([key, text]) => meterError(text, key.startsWith('offset')))
    if (invalid) { setError('Kiểm tra các ô số trong thiết lập chung trước khi xác nhận.'); return }
    if (!checklist.trim()) { setError('Nhập phiên bản checklist áp dụng trước khi xác nhận.'); return }
    const controller = new AbortController()
    request.current = controller
    setChecking(true)
    setBusy(true)
    setError('')
    try {
      const next = await preparePoints(controller.signal)
      if (!controller.signal.aborted) setPrepared(next)
    } catch (failure) {
      if (!controller.signal.aborted) { setPrepared({}); setError(unifiedError(failure)) }
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false); setChecking(false) }
    }
  }

  async function submit() {
    if (request.current || journalError) return
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(true)
    setError('')
    try {
      if (pending) {
        if (!points.some(point => point.defectId === pending.input.defectId)) throw new Error('Cần đối soát hồ sơ đang chờ của dự án trước.')
        await repairWorkflowService.createAndPropose(projectId, pending.input, signal)
        if (signal.aborted) return
        setResults(current => ({ ...current, [pending.input.defectId]: { ok: true, message: 'Đã trình SUP duyệt' } }))
        useToastStore.getState().success('Đã đối soát và xác nhận hồ sơ NORMAL đã trình SUP.')
        return
      }
      if (!remaining.length || readyCount !== remaining.length) throw new Error('Xác nhận phạm vi cho tất cả điểm đã chọn trước khi trình duyệt.')
      const fresh = await preparePoints(signal)
      if (remaining.some(point => {
        const id = point.defectId
        return !fresh[id]?.input || fresh[id].sourceVersion !== prepared[id].sourceVersion ||
          JSON.stringify(fresh[id].input) !== JSON.stringify(prepared[id].input)
      })) {
        setPrepared(Object.fromEntries(Object.entries(fresh).map(([id, value]) =>
          [id, { ...value, input: undefined }])))
        throw new Error('Dữ liệu điểm đã thay đổi hoặc không đọc được. Kiểm tra lại và xác nhận phạm vi trước khi trình.')
      }
      const inputs = remaining.map(point => fresh[point.defectId].input!)
      let submitted = 0
      for (const input of inputs) {
        signal.throwIfAborted()
        try {
          await repairWorkflowService.createAndPropose(projectId, input, signal)
          if (signal.aborted) return
          submitted++
          setResults(current => ({ ...current, [input.defectId]: { ok: true, message: 'Đã trình SUP duyệt' } }))
        } catch (failure) {
          if (signal.aborted) return
          setResults(current => ({ ...current, [input.defectId]: { ok: false, message: unifiedError(failure) } }))
          if (repairWorkflowService.pendingCreation(projectId)) break
        }
      }
      const toast = useToastStore.getState()
      if (submitted === inputs.length) {
        toast.success('Đã trình SUP duyệt ' + submitted + '/' + inputs.length + ' điểm NORMAL.', {
          description: 'Sau khi SUP duyệt, bạn có thể điều phối sửa chữa cho Crew.',
        })
      } else {
        toast.warning('Đã xác nhận trình SUP ' + submitted + '/' + inputs.length + ' điểm. Kiểm tra các điểm còn lại.')
      }
    } catch (failure) {
      if (!signal.aborted) setError(unifiedError(failure))
    } finally {
      if (!signal.aborted) { request.current = null; setBusy(false); onChange() }
    }
  }
  return <AppDialog open title="Đề xuất sửa chữa NORMAL" size="lg" preventClose={busy}
    onOpenChange={open => { if (!open) close() }}
    footer={<><Button variant="secondary" disabled={busy} onClick={close}>Đóng</Button>
      <Button variant="primary" loading={busy && !checking} disabled={busy || !!journalError || (!pending && (!remaining.length || readyCount !== remaining.length))} onClick={() => void submit()}>
        {pending ? 'Đối soát hồ sơ đang chờ' : 'Trình SUP duyệt'}
      </Button></>}>
    {!busy && !remaining.length && Object.values(results).some(result => result.ok) &&
      <p role="status" className="text-sm font-semibold">Đã trình SUP duyệt {Object.values(results).filter(result => result.ok).length} điểm NORMAL. Bạn có thể đóng cửa sổ để theo dõi tiến độ.</p>}
    {pending && <p className="text-sm">Đối soát hồ sơ đang gửi dở trước khi trình các điểm còn lại.</p>}
    {(error || journalError) && <p role="alert" className="text-sm text-[var(--danger)]">{error || journalError}</p>}
    {!pending && <section aria-label="Thiết lập chung" className="space-y-3 rounded-xl border border-[var(--border)] p-4">
      <h3 className="font-semibold">Thiết lập chung</h3>
      <p className="text-sm text-[var(--text-secondary)]">Nhập khoảng sửa tính từ vị trí từng lỗi. Sau khi xác nhận, bạn có thể chỉnh riêng những điểm cần phạm vi khác.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <RgTextarea label="Phương án chung" value={plan} disabled={busy} onChange={event => { setPlan(event.target.value); invalidateScopes() }} />
        <RgInput label="Phiên bản checklist" value={checklist} disabled={busy} onChange={event => { setChecklist(event.target.value); invalidateScopes() }} />
        {([
          ['before', 'Khoảng trước điểm lỗi (m)'], ['after', 'Khoảng sau điểm lỗi (m)'],
          ['offsetFromMeters', 'Lệch ngang từ (m)'], ['offsetToMeters', 'Lệch ngang đến (m)'],
        ] as const).map(([key, label]) => <RgInput key={key} label={label} inputMode="decimal" value={commonScope[key]} disabled={busy}
          error={meterError(commonScope[key], key.startsWith('offset'))}
          onChange={event => { setCommonScope({ ...commonScope, [key]: event.target.value }); invalidateScopes() }} />)}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" loading={checking} disabled={busy || !!journalError || !remaining.length}
          onClick={() => void confirmScopes()}>Xác nhận phạm vi cho tất cả điểm đã chọn</Button>
        <span role="status" className="text-sm text-[var(--text-secondary)]">{readyCount}/{remaining.length} điểm sẵn sàng trình duyệt</span>
      </div>
    </section>}
    {points.map((point, index) => {
      const id = point.defectId
      const result = results[id]
      if (!eligible.includes(id) && !result) return null
      const draft = drafts[id] ?? {}
      const scope = prepared[id]
      const input = scope?.input
      const checked = selected.includes(id)
      const disabled = busy || !!pending || result?.ok === true
      const update = (values: PointDraft) => {
        setDrafts(current => ({ ...current, [id]: { ...current[id], ...values } }))
        setPrepared(current => ({ ...current, [id]: { ...current[id], input: undefined, error: undefined } }))
      }
      return <fieldset key={id} className="min-w-0 space-y-3 border-t border-[var(--border)] py-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={checked} disabled={disabled}
              onChange={event => setSelected(current => event.target.checked ? [...current, id] : current.filter(value => value !== id))} />
            {pointLabel(index)}
          </label>
          {checked && !disabled && <Button variant="secondary" size="sm" aria-expanded={editingId === id}
            onClick={() => setEditingId(editingId === id ? '' : id)}>{editingId === id ? 'Đóng chỉnh sửa' : 'Chỉnh phạm vi'}</Button>}
          <Button variant="secondary" size="sm" aria-expanded={previewId === point.fieldTaskId}
            onClick={() => setPreviewId(previewId === point.fieldTaskId ? '' : point.fieldTaskId)}>Số đo và ảnh</Button>
        </div>
        {result && <p role={result.ok ? 'status' : 'alert'} className={result.ok ? 'text-sm' : 'text-sm text-[var(--danger)]'}>{result.message}</p>}
        {checked && !result?.ok && scope?.station != null && draft.fromMeters == null && draft.toMeters == null &&
          <p className="text-sm">{scope.source} · Lý trình {displayMeters(scope.station)} m</p>}
        {checked && !result?.ok && (scope?.error
          ? <p role="alert" className="text-sm text-[var(--danger)]">{scope.error}</p>
          : <p className="text-sm text-[var(--text-secondary)]">{input
            ? <>
              Phạm vi {displayMeters(input.fromMeters)}–{displayMeters(input.toMeters)} m · Lệch ngang {displayMeters(input.offsetFromMeters)} đến {displayMeters(input.offsetToMeters)} m</>
            : 'Chưa xác nhận phạm vi'}</p>)}
        {previewId === point.fieldTaskId && <>
          {source.isPending && <p role="status">Đang tải bản đo…</p>}
          {source.isError && <ErrorState message={unifiedError(source.error)} onRetry={() => void source.refetch()} />}
          {source.data?.task.defectId === id && <>
            {fieldGps(source.data.task.defectTarget) && <p className="text-sm">Vị trí điểm lỗi: {fieldGps(source.data.task.defectTarget)}</p>}
            <FieldSubmissionSummary submission={source.data.submission} phase="" />
            {source.data.submission && <FieldEvidenceList projectId={projectId} taskId={point.fieldTaskId} submission={source.data.submission} />}
          </>}
        </>}
        {checked && !result?.ok && editingId === id && <div className="space-y-3">
          {scope?.segmentSetId && scope.bounds &&
            <ProposalChainagePicker projectId={projectId} defectId={id} segmentSetId={scope.segmentSetId}
              bounds={scope.bounds} disabled={disabled} onConfirm={update} />}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{scopeFields.map(([key, label]) =>
            <RgInput key={key} label={label} inputMode="decimal" error={meterError(draft[key] ?? '', key.startsWith('offset'))}
              value={draft[key] ?? (scope?.range ? scope.range[key] :
              key === 'offsetFromMeters' || key === 'offsetToMeters' ? commonScope[key] : '')} disabled={disabled}
              onChange={event => {
                const value = event.target.value
                update({ ...(scope?.range && (key === 'fromMeters' || key === 'toMeters') ?
                  { fromMeters: scope.range.fromMeters, toMeters: scope.range.toMeters } : {}), ...draft, [key]: value })
              }} />)}</div>
          <RgTextarea label="Phương án riêng (nếu khác phương án chung)" value={draft.plan ?? ''} disabled={disabled}
            onChange={event => update({ plan: event.target.value })} />
          {Object.keys(draft).length > 0 && <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => {
            setDrafts(current => Object.fromEntries(Object.entries(current).filter(([defectId]) => defectId !== id)))
            setPrepared(current => ({ ...current, [id]: { bounds: scope?.bounds, segmentSetId: scope?.segmentSetId } }))
          }}>Dùng lại thiết lập chung</Button>}
        </div>}
      </fieldset>
    })}
  </AppDialog>
}
