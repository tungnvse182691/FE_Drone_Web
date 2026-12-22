import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { EmptyState, ErrorState, SkeletonLayout } from '@/components/ui/StateBlocks'
import { useRouteBreadcrumb } from '@/components/layout/BreadcrumbContext'
import { projectCatalogQuery } from '@/api/services/projectQueries'
import { RgInput, RgSelect } from '@/components/ui/FormControls'
import { groupPath, unifiedError, unifiedField, type Group, type GroupCandidate } from '@/api/services/unifiedFieldService'
import { fastTrackService } from '@/api/services/fastTrackService'
import { fieldTaskReadService, type FieldTaskDetail } from '@/api/services/fieldTaskReadService'
import { workflowCollection } from '@/api/services/workflowCollection'
import { isFieldMeasurementCode } from '@/api/services/fieldMeasurementTypes'
import { repairService } from '@/api/services/repairService'
import { useToastStore } from '@/store/toastStore'
import { validateFutureDueAt } from '@/utils/taskDeadline'
import { FieldCommandDialog, fieldCommandStorageKey, fieldCode, fieldPanel, fieldText, useFieldScope } from '../field-tasks/UnifiedFieldUi'
import { NormalGroupingContextForm } from './NormalGroupingContextForm'
import type { ProjectChoice } from './ProjectSelect'

import { RepairLots } from '../field-tasks/RepairLots'
export function NormalDispatchGroups({ projects, initialProjectId }: { projects: ProjectChoice[]; initialProjectId?: string }) {
  const [open, setOpen] = useState(false)
  const [chosenProject, setChosenProject] = useState(initialProjectId || '')
  const scope = useFieldScope()
  const projectId = projects.some(project => project.id === chosenProject) ? chosenProject : projects.length === 1 ? projects[0].id : ''
  return <section className={fieldPanel}>
    <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Lô sửa chữa và điều phối nhóm NORMAL</Button>
    {open && <>
      <RgSelect label="Dự án" value={projectId} onValueChange={setChosenProject} options={projects.map(p => ({ value: p.id, label: p.name }))} />
      {projectId && <RepairLots project={projectId} key={'lots:' + scope.join(':') + projectId} />}
      {projectId && <GroupWorkspace projectId={projectId} key={scope.join(':') + projectId} />}
    </>}
  </section>
}

export function NormalDispatchDetail({ projectId, groupId }: { projectId: string; groupId: string }) {
  const scope = useFieldScope()
  const client = useQueryClient()
  const projects = useQuery(projectCatalogQuery(...scope))
  const pm = scope[2] === 'PROJECT_MANAGER'
  const navigate = useNavigate()
  const trail = useMemo(() => ({
    trailExtension: [{ label: 'Nhóm điều phối NORMAL · ' + fieldCode(groupId) }],
    onExitTrailExtension: () => navigate((pm ? '/pm' : '/sup') + '/proposals?' + new URLSearchParams({ projectId })),
  }), [groupId, navigate, pm, projectId])
  useRouteBreadcrumb(trail)
  if (!projectId || projectId === 'ALL') return <EmptyState title="Liên kết nhóm thiếu dự án" />
  if (projects.isPending) return <SkeletonLayout />
  if (projects.isError) return <ErrorState message="Không tải được danh mục dự án." onRetry={() => void projects.refetch()} />
  if (!projects.data.some(project => project.id === projectId)) return <EmptyState title="Dự án không thuộc phạm vi được phép xem" />
  return <div className="min-w-0 space-y-4">
    <h1 className="text-2xl font-bold">Nhóm điều phối NORMAL</h1>
    <GroupDetails key={JSON.stringify(scope)} projectId={projectId} groupId={groupId} pm={pm}
      refresh={() => {
        void client.invalidateQueries({ queryKey: ['normal-groups', ...scope, projectId] })
        void client.invalidateQueries({ queryKey: ['normal-group-candidates', ...scope, projectId] })
      }} />
  </div>
}

export function GroupWorkspace({ projectId, batchDefects, batchReady, batchGroupIds, onBatchChange }: {
  batchReady?: { label: string; defectId: string; taskId: string; packageId: string; itemId: string }[]
  projectId: string
  batchDefects?: ReadonlySet<string>
  batchGroupIds?: readonly string[]
  onBatchChange?: () => void
}) {
  const scope = useFieldScope()
  const pm = scope[2] === 'PROJECT_MANAGER'
  const [cursor, setCursor] = useState<string>()
  const [groupId, setGroupId] = useState('')
  const [contextItem, setContextItem] = useState<GroupCandidate>()
  const [choice, setChoice] = useState<number>()
  const [selected, setSelected] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const candidates = useQuery({
    queryKey: ['normal-group-candidates', ...scope, projectId],
    queryFn: ({ signal }) => unifiedField.groupCandidates(projectId, signal), retry: false,
  })
  const groups = useQuery({
    queryKey: ['normal-groups', ...scope, projectId, cursor],
    queryFn: ({ signal }) => unifiedField.groups(projectId, cursor, signal), enabled: !batchDefects, retry: false,
  })
  const source = candidates.data?.items ?? []
  const suggestions = (candidates.data?.suggestions.suggestions ?? []).flatMap(entry => {
    if (!batchDefects) return [entry]
    const members = entry.members.filter(member => batchDefects.has(member.defectId))
    if (members.length < 2) return []
    const stations = members.map(member => member.chainageMeters)
    return [{ ...entry, fromMeters: Math.min(...stations), toMeters: Math.max(...stations), members }]
  })
  const suggestion = choice == null ? undefined : suggestions[choice]
  const candidatesForSelection = suggestion?.members.flatMap(member =>
    source.filter(row => !row.grouping.hasConflictingWork && row.itemVersion === member.version &&
      row.grouping.locationVersion === member.locationVersion && row.context?.defectId === member.defectId &&
      row.context.methodCode === suggestion.methodCode &&
      row.context.roadPart === suggestion.roadPart && row.context.physicalRoadId === suggestion.physicalRoadId &&
      row.context.routeVersionId === suggestion.routeVersionId && row.context.chainageMeters === member.chainageMeters)) ?? []
  const refresh = () => {
    if (!batchDefects) void groups.refetch()
    if (onBatchChange) onBatchChange()
    else void candidates.refetch()
  }
  const batchRows = batchReady?.map(point => {
    const row = source.find(entry => entry.packageId === point.packageId && entry.itemId === point.itemId && entry.grouping.defectId === point.defectId)
    return { point, row }
  })
  const currentPoint = batchRows?.find(entry => entry.point.itemId === contextItem?.itemId)?.point
  return <>
    <h3 className="font-semibold">{batchDefects ? 'Điều kiện giao chung cho Crew' : 'Ứng viên và đề xuất từ máy chủ'}</h3>
    {batchRows && candidates.isSuccess && batchRows.length > 0 && <div className="space-y-2 text-sm">
      {batchRows.some(({ row }) => row && !row.context && !row.grouping.hasConflictingWork) &&
        <p className="rounded-lg bg-[var(--surface-subtle)] p-3" role="status">{pm
          ? 'Cần SUP khai báo phần đường và phương pháp sửa chữa từ bản đo đã xác nhận. Sau đó bấm Tải lại tiến độ để xem nhóm có thể giao.'
          : 'Sau khi duyệt, hãy khai báo căn cứ gom nhóm cho từng điểm để PM có thể giao chung cho Crew.'}</p>}
      {batchRows.map(({ point, row }) => <div key={point.itemId} className="flex flex-wrap items-center gap-3">
        <strong>{point.label}</strong>
        <span>{!row ? 'Không có trong danh sách điều phối' : row.grouping.hasConflictingWork ? 'Đang có công việc xung đột'
          : !row.context ? 'Chờ SUP khai báo căn cứ gom nhóm' : 'Đã khai báo · ' + row.context.roadPart + ' · ' + row.context.methodCode}</span>
        {scope[2] === 'SUPERVISOR' && row && !row.grouping.hasConflictingWork &&
          <Button size="sm" variant="secondary" onClick={() => setContextItem(row)}>{row.context ? 'Cập nhật căn cứ' : 'Khai báo căn cứ gom nhóm'}</Button>}
      </div>)}
    </div>}
    {candidates.isPending && <p role="status">Đang tải đề xuất…</p>}
    {candidates.isError && <ErrorState message={unifiedError(candidates.error)} onRetry={() => void candidates.refetch()} />}
    {candidates.isSuccess && !suggestions.length && (!batchDefects ? <EmptyState title="Chưa có đề xuất gom phù hợp" /> :
      !batchGroupIds?.length && <p className={fieldText}>Chưa có nhóm được đề xuất. Cần ít nhất 2 điểm cùng tuyến, phần đường, phương pháp và cách nhau tối đa 100 m trên tuyến.</p>)}
    {suggestions.map((entry, index) => <div key={index} className="border-t border-[var(--border)] py-2 space-y-2">
      <p>{entry.roadPart} · {entry.methodCode} · {entry.fromMeters}–{entry.toMeters} m · {entry.members.length} khiếm khuyết</p>
      <div role="img" aria-label={'Vị trí trên tuyến, từ ' + entry.fromMeters + ' đến ' + entry.toMeters + ' mét'}
        className="relative mx-2 h-5 before:absolute before:inset-x-0 before:top-2 before:h-1 before:bg-[var(--border)]">
        {entry.members.map(member => <span key={member.defectId} title={'Lý trình ' + member.chainageMeters + ' m'}
          className="absolute top-1 size-3 -translate-x-1/2 rounded-full bg-[var(--accent)]"
          style={{ left: (entry.toMeters === entry.fromMeters ? 50 : (member.chainageMeters - entry.fromMeters) / (entry.toMeters - entry.fromMeters) * 100) + '%' }} />)}
      </div>
      {pm && <Button variant="secondary" size="sm" onClick={() => { setChoice(index); setSelected([]) }}>Chọn hạng mục</Button>}
      {choice === index && <fieldset className="space-y-2">
        <legend className={fieldText}>Chọn các hạng mục dự kiến giao cùng nhóm</legend>
        {candidatesForSelection.map(row => <label key={row.itemId} className="flex items-center gap-2">
          <input type="checkbox" checked={selected.includes(row.itemId)} onChange={e => setSelected(e.target.checked ? [...selected, row.itemId] : selected.filter(id => id !== row.itemId))} />
          Khiếm khuyết {fieldCode(row.context!.defectId)} · lý trình {row.context!.chainageMeters} m
        </label>)}
        <Button variant="primary" disabled={selected.length < 2 || selected.length > 100 || entry.toMeters - entry.fromMeters > 100} onClick={() => { setName(''); setCreating(true) }}>Tạo nhóm</Button>
      </fieldset>}
    </div>)}
    {!batchDefects && !pm && scope[2] === 'SUPERVISOR' && source.filter(row => !row.grouping.hasConflictingWork).map(row =>
      <Button key={row.itemId} variant="secondary" size="sm" onClick={() => setContextItem(row)}>Khai báo phạm vi hạng mục {fieldCode(row.itemId)}</Button>)}
    {contextItem && (!batchDefects || currentPoint) && <NormalGroupingContextForm key={contextItem.itemId} projectId={projectId} row={contextItem}
      batchPoint={currentPoint}
      close={() => setContextItem(undefined)} completed={() => { setContextItem(undefined); refresh() }} />}
    {creating && <FieldCommandDialog<Group> title="Tạo nhóm điều phối" path={groupPath(projectId)} reasonRequired={false}
      close={() => setCreating(false)} refresh={refresh} completed={data => {
        setCreating(false); setSelected([]); setChoice(undefined); setGroupId(data.id); refresh()
      }} payload={() => {
        const members = candidatesForSelection.filter(row => selected.includes(row.itemId))
        if (!name.trim() || members.length < 2 || members.length > 100 || members.length !== selected.length || members.some(row => !row.itemVersion || !row.context) ||
          new Set(members.map(row => row.grouping.defectId)).size !== members.length)
          throw new Error('Nhập tên và kiểm tra lại phiên bản của tất cả hạng mục.')
        return { name: name.trim(), members: members.map(row => ({ itemId: row.itemId, itemVersion: row.itemVersion, contextId: row.context!.id })) }
      }}>
      <RgInput label="Tên nhóm" value={name} maxLength={160} onValueChange={setName} />
    </FieldCommandDialog>}
    {(!batchDefects || !!batchGroupIds?.length || groupId) && <h3 className="font-semibold">Nhóm điều phối</h3>}
    {!batchDefects && groups.isPending && <p role="status">Đang tải nhóm…</p>}
    {!batchDefects && groups.isError && <ErrorState message={unifiedError(groups.error)} onRetry={() => void groups.refetch()} />}
    {!batchDefects && groups.data && !groups.data.items.length && <EmptyState title="Chưa có nhóm điều phối" />}
    {!batchDefects && groups.data?.items.map(group => <Button key={group.id} variant="secondary" size="sm" onClick={() => setGroupId(group.id)}>{group.name}</Button>)}
    {batchGroupIds?.map((id, index) => <Button key={id} variant="secondary" size="sm" onClick={() => setGroupId(id)}>Mở nhóm NORMAL {batchGroupIds.length > 1 ? index + 1 : ''}</Button>)}
    {!batchDefects && <div className="flex gap-2">
      {cursor && <Button variant="secondary" size="sm" onClick={() => setCursor(undefined)}>Trang đầu</Button>}
      {groups.data?.nextAfterGroupId && <Button variant="secondary" size="sm" onClick={() => setCursor(groups.data?.nextAfterGroupId)}>Trang sau</Button>}
    </div>}
    {groupId && <GroupDetails key={groupId} projectId={projectId} groupId={groupId} pm={pm} refresh={refresh} batchDefects={batchDefects} />}
  </>
}

function GroupDetails({ projectId, groupId, pm, refresh, batchDefects }: {
  projectId: string; groupId: string; pm: boolean; refresh: () => void; batchDefects?: ReadonlySet<string>
}) {
  const scope = useFieldScope()
  const [action, setAction] = useState<'dispatch' | 'complete' | 'cancel'>()
  const [crewId, setCrewId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const intentKey = ['rg_normal_dispatch_intent', scope[1], projectId, groupId].join(':')
  const [intent, setIntent] = useState(() => sessionStorage.getItem(intentKey) || '')
  const awaitingReceipt = useRef('')
  const dispatchPath = groupPath(projectId, groupId) + '/dispatches'
  const hasPendingDispatch = pm && sessionStorage.getItem(fieldCommandStorageKey(scope[1], dispatchPath)) !== null
  const read = useQuery({
    queryKey: ['normal-group-detail', ...scope, projectId, groupId],
    queryFn: async ({ signal }) => {
      const response = await unifiedField.group(projectId, groupId, signal)
      if (response.data?.id !== groupId) throw new Error('Máy chủ trả về sai hồ sơ nhóm điều phối.')
      return response
    }, retry: false,
  })
  const progress = useQuery({
    queryKey: ['normal-group-progress', ...scope, projectId, groupId, intent],
    queryFn: ({ signal }) => unifiedField.dispatchProgress(projectId, groupId, intent, signal),
    enabled: !!intent, retry: false,
  })
  useEffect(() => {
    if (!intent || awaitingReceipt.current !== intent || progress.isFetching || !progress.isSuccess) return
    if (progress.data.state === 'COMMITTED') {
      awaitingReceipt.current = ''
      useToastStore.getState().success('Đã giao toàn bộ nhóm NORMAL cho đội thi công.')
    }
  }, [intent, progress.isFetching, progress.isSuccess, progress.data])
  const crews = useQuery({
    queryKey: ['normal-group-crews', ...scope, projectId],
    queryFn: ({ signal }) => fastTrackService.getCrews(projectId, signal), enabled: pm && action === 'dispatch', retry: false,
  })
  const group = read.data?.data
  const states: Record<string, string> = {
    PLANNED: 'Đã lập nhóm', COMPLETED: 'Đã đóng', CANCELLED: 'Đã hủy điều phối',
    RESPONSIBILITY_CHANGED: 'Đã đổi trách nhiệm', COMPLETION_INVALIDATED: 'Kết quả đóng nhóm không còn hiệu lực',
  }
  async function build(reason: string) {
    if (!group) throw new Error('Hồ sơ nhóm chưa sẵn sàng.')
    if (batchDefects && group.members.some(member => !batchDefects.has(member.defectId)))
      throw new Error('Nhóm có hạng mục ngoài lô đo. Mở hồ sơ nhóm để xử lý.')
    if (action !== 'dispatch') return { completed: action === 'complete', reason }
    const crew = crews.data?.find(row => row.id === crewId)
    if (!crew) throw new Error('Chọn đội thi công.')
    const dateError = validateFutureDueAt(dueAt)
    if (dateError) throw new Error(dateError)
    const { items } = await unifiedField.groupCandidates(projectId)
    const tasks = await workflowCollection<FieldTaskDetail>('/projects/' + projectId + '/field-inspection-tasks', projectId)
    const members = []
    for (const member of group.members) {
      const context = items.find(row => row.itemId === member.itemId)?.context
      if (!context || context.id !== member.contextId) throw new Error('Căn cứ gom nhóm đã thay đổi. Đọc lại nhóm trước khi giao.')
      const options = tasks.filter(task => task.defectId === member.defectId && task.routeVersionId === context.routeVersionId)
      options.sort((a, b) => Number(b.latestSubmissionId === context.sourceSubmissionId) - Number(a.latestSubmissionId === context.sourceSubmissionId))
      let sourceTask: FieldTaskDetail | undefined
      for (const task of options) {
        const { details } = await fieldTaskReadService.history(projectId, task.id)
        if (details?.submissions.some(entry => entry.id === context.sourceSubmissionId &&
          entry.contentHash === context.sourceHash && entry.readiness === 'READY') &&
          details.reviews.some(entry => entry.submissionId === context.sourceSubmissionId && entry.decision === 'CONFIRM')) {
          sourceTask = await fieldTaskReadService.detail(projectId, task.id)
          break
        }
      }
      if (!sourceTask || sourceTask.defectId !== member.defectId || sourceTask.routeVersionId !== context.routeVersionId ||
        !isFieldMeasurementCode(sourceTask.requiredMeasurementType))
        throw new Error('Chưa xác minh được bản đo native và phạm vi của hạng mục ' + fieldCode(member.itemId) + '.')
      const pins = sourceTask
      if ((pins.sourceKind !== 'REPORTER' && pins.sourceKind !== 'SURVEY' && pins.sourceKind !== 'FIELD_OBSERVATION') ||
        (pins.sourceKind === 'SURVEY' && !pins.surveyId) || (pins.sourceKind === 'FIELD_OBSERVATION' && !pins.fieldDiscoveryId))
        throw new Error('Bản đo native thiếu tham chiếu nguồn của hạng mục ' + fieldCode(member.itemId) + '.')
      const prepared = await repairService.prepareGroupMemberAssignment({
        projectId, packageId: member.packageId, itemId: member.itemId, defectId: member.defectId,
        crewId, crewName: crew.name, dueAt, instructions: reason, sourceKind: pins.sourceKind,
        surveyId: pins.surveyId ?? undefined, fieldDiscoveryId: pins.fieldDiscoveryId ?? undefined, requiredMeasurementType: sourceTask.requiredMeasurementType,
        pins: { segmentSetId: pins.segmentSetId ?? null, layoutRevisionId: pins.layoutRevisionId ?? null, slabId: pins.slabId ?? null,
          mapPublicationId: pins.mapPublicationId ?? null, crsProfileRevisionId: pins.crsProfileRevisionId ?? null },
      })
      if (prepared.itemVersion !== member.itemVersion) throw new Error('Phiên bản hạng mục đã đổi. Đọc lại nhóm trước khi giao.')
      members.push({ itemId: member.itemId, itemVersion: prepared.itemVersion, assignment: prepared.body })
    }
    return { crewId, members }
  }
  const reload = () => { void read.refetch(); refresh(); if (intent) void progress.refetch() }
  return <section className={fieldPanel}>
    {read.isPending && <p role="status">Đang tải chi tiết nhóm…</p>}
    {read.isError && <ErrorState message={unifiedError(read.error)} onRetry={reload} />}
    {group && <>
      <h4 className="font-semibold">{group.name}</h4>
      <p className={fieldText}>{states[group.state] ?? group.state} · {group.confirmedCount}/{group.members.length} hạng mục đã xác nhận</p>
      <ul className={fieldText}>{group.members.map(member => <li key={member.itemId}>
        Hạng mục {fieldCode(member.itemId)} · {member.confirmed ? 'Đã xác nhận' : member.state}
        {member.taskId && <Link className="ml-2 text-[var(--accent)]" to={(pm ? '/pm' : '/sup') + '/field-tasks?' + new URLSearchParams({ projectId, taskId: member.taskId })}>Mở nhiệm vụ</Link>}
      </li>)}</ul>
      {progress.isError && <ErrorState message={unifiedError(progress.error)} onRetry={() => void progress.refetch()} />}
      {progress.data && <div>
        <p className={fieldText}>Kết quả giao nhóm · {progress.data.state === 'COMMITTED' ? 'Đã ghi nhận toàn bộ' : progress.data.state}</p>
        <ul className={fieldText}>{progress.data.steps?.map(step =>
          <li key={step.itemId}>Hạng mục {fieldCode(step.itemId)} · {step.state}{step.code && ' · ' + step.code}</li>)}</ul>
      </div>}
      {pm && batchDefects && group.members.some(member => !batchDefects.has(member.defectId)) && <Link className="rg-link" to={'/pm/proposals?' + new URLSearchParams({ projectId, normalGroupId: groupId })}>Mở nhóm để xử lý các hạng mục ngoài lô đo</Link>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={reload}>Tải lại tiến độ</Button>
        {pm && (!batchDefects || group.members.every(member => batchDefects.has(member.defectId))) && (hasPendingDispatch || !intent && !group.members.some(member => member.taskId) && (group.recordedState ?? group.state) === 'PLANNED') &&
          <Button variant="primary" size="sm" onClick={() => setAction('dispatch')}>{hasPendingDispatch ? 'Đối soát giao nhóm' : 'Giao toàn bộ nhóm'}</Button>}
        {pm && (!batchDefects || group.members.every(member => batchDefects.has(member.defectId))) && !['COMPLETED', 'CANCELLED'].includes(group.recordedState ?? group.state) && <>
          <Button variant="secondary" size="sm" disabled={!group.members.length || group.confirmedCount !== group.members.length} onClick={() => setAction('complete')}>Đóng nhóm</Button>
          <Button variant="secondary" size="sm" onClick={() => setAction('cancel')}>Hủy điều phối</Button>
        </>}
      </div>
      {action && <FieldCommandDialog<{ intentId?: string }> key={action} title={action === 'dispatch' ? 'Giao toàn bộ nhóm' : action === 'complete' ? 'Đóng nhóm' : 'Hủy điều phối'}
        path={action === 'dispatch' ? dispatchPath : groupPath(projectId, groupId) + '/closure'}
        etag={read.data?.headers.etag ?? null} close={() => setAction(undefined)} payload={build} refresh={reload} completed={data => {
          if (action === 'dispatch') {
            if (data?.intentId) {
              sessionStorage.setItem(intentKey, data.intentId)
              awaitingReceipt.current = data.intentId
              setIntent(data.intentId)
              useToastStore.getState().info('Đã gửi yêu cầu giao nhóm, đang kiểm tra kết quả.')
            } else {
              useToastStore.getState().warning('Chưa có biên nhận giao nhóm. Tải lại tiến độ để kiểm tra nhiệm vụ.')
            }
          }
          setAction(undefined); reload()
        }}>
        {action === 'dispatch' && <>
          {crews.isError && <ErrorState message={unifiedError(crews.error)} onRetry={() => void crews.refetch()} />}
          <RgSelect label="Đội thi công" value={crewId} onValueChange={setCrewId} options={(crews.data ?? []).map(crew => ({ label: crew.name, value: crew.id }))} />
          <RgInput label="Hạn hoàn thành (giờ Việt Nam)" type="datetime-local" value={dueAt} onValueChange={setDueAt} />
          <p className={fieldText}>Máy chủ chỉ ghi nhận khi giao thành công cho toàn bộ hạng mục.</p>
        </>}
        {action === 'cancel' && <p className={fieldText}>Các nhiệm vụ đã giao vẫn được quản lý theo quy trình riêng.</p>}
      </FieldCommandDialog>}
    </>}
  </section>
}
