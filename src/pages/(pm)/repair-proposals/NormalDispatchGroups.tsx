import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { EmptyState, ErrorState } from '@/components/ui/StateBlocks'
import { RgInput, RgSelect } from '@/components/ui/FormControls'
import { groupPath, unifiedError, unifiedField, type Group, type GroupCandidate } from '@/api/services/unifiedFieldService'
import { fastTrackService } from '@/api/services/fastTrackService'
import { fieldTaskReadService, type FieldTaskDetail } from '@/api/services/fieldTaskReadService'
import { workflowCollection } from '@/api/services/workflowCollection'
import { isFieldMeasurementCode } from '@/api/services/fieldMeasurementTypes'
import { repairService } from '@/api/services/repairService'
import { validateFutureDueAt } from '@/utils/taskDeadline'
import { FieldCommandDialog, fieldCommandStorageKey, fieldCode, fieldPanel, fieldText, useFieldScope } from '../field-tasks/UnifiedFieldUi'
import { NormalGroupingContextForm } from './NormalGroupingContextForm'
import type { ProjectChoice } from './ProjectSelect'

export function NormalDispatchGroups({ projects, initialProjectId }: { projects: ProjectChoice[]; initialProjectId?: string }) {
  const [open, setOpen] = useState(false)
  const [chosenProject, setChosenProject] = useState(initialProjectId || '')
  const scope = useFieldScope()
  const projectId = projects.some(project => project.id === chosenProject) ? chosenProject : projects.length === 1 ? projects[0].id : ''
  return <section className={fieldPanel}>
    <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Điều phối nhóm NORMAL</Button>
    {open && <>
      <RgSelect label="Dự án" value={projectId} onValueChange={setChosenProject} options={projects.map(p => ({ value: p.id, label: p.name }))} />
      {projectId && <GroupWorkspace projectId={projectId} key={scope.join(':') + projectId} />}
    </>}
  </section>
}

export function GroupWorkspace({ projectId }: { projectId: string }) {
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
    queryFn: ({ signal }) => unifiedField.groups(projectId, cursor, signal), retry: false,
  })
  const source = candidates.data?.items ?? []
  const suggestions = candidates.data?.suggestions.suggestions ?? []
  const suggestion = choice == null ? undefined : suggestions[choice]
  const candidatesForSelection = suggestion?.members.flatMap(member =>
    source.filter(row => !row.grouping.hasConflictingWork && row.itemVersion === member.version &&
      row.grouping.locationVersion === member.locationVersion && row.context?.defectId === member.defectId &&
      row.context.methodCode === suggestion.methodCode &&
      row.context.roadPart === suggestion.roadPart && row.context.physicalRoadId === suggestion.physicalRoadId &&
      row.context.routeVersionId === suggestion.routeVersionId && row.context.chainageMeters === member.chainageMeters)) ?? []
  const refresh = () => { void groups.refetch(); void candidates.refetch() }
  return <>
    <h3 className="font-semibold">Ứng viên và đề xuất từ máy chủ</h3>
    {candidates.isPending && <p role="status">Đang tải đề xuất…</p>}
    {candidates.isError && <ErrorState message={unifiedError(candidates.error)} onRetry={() => void candidates.refetch()} />}
    {candidates.data && !suggestions.length && <EmptyState title="Chưa có đề xuất grouping phù hợp" />}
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
    {!!candidates.data?.suggestions.exclusions?.length && <details><summary>Hư hỏng bị loại trừ</summary>
      <ul className={fieldText}>{candidates.data.suggestions.exclusions.map((row, index) =>
        <li key={index}>Khiếm khuyết {fieldCode(row.defectId)} · {row.reason}</li>)}</ul>
    </details>}
    {!pm && scope[2] === 'SUPERVISOR' && source.filter(row => !row.grouping.hasConflictingWork).map(row =>
      <Button key={row.itemId} variant="secondary" size="sm" onClick={() => setContextItem(row)}>Khai báo phạm vi hạng mục {fieldCode(row.itemId)}</Button>)}
    {contextItem && <NormalGroupingContextForm key={contextItem.itemId} projectId={projectId} row={contextItem}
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
    <h3 className="font-semibold">Nhóm điều phối</h3>
    {groups.isPending && <p role="status">Đang tải nhóm…</p>}
    {groups.isError && <ErrorState message={unifiedError(groups.error)} onRetry={() => void groups.refetch()} />}
    {groups.data && !groups.data.items.length && <EmptyState title="Chưa có nhóm điều phối" />}
    {groups.data?.items.map(group => <Button key={group.id} variant="secondary" size="sm" onClick={() => setGroupId(group.id)}>{group.name}</Button>)}
    <div className="flex gap-2">
      {cursor && <Button variant="secondary" size="sm" onClick={() => setCursor(undefined)}>Trang đầu</Button>}
      {groups.data?.nextAfterGroupId && <Button variant="secondary" size="sm" onClick={() => setCursor(groups.data?.nextAfterGroupId)}>Trang sau</Button>}
    </div>
    {groupId && <GroupDetails key={groupId} projectId={projectId} groupId={groupId} pm={pm} refresh={refresh} />}
  </>
}

function GroupDetails({ projectId, groupId, pm, refresh }: { projectId: string; groupId: string; pm: boolean; refresh: () => void }) {
  const scope = useFieldScope()
  const [action, setAction] = useState<'dispatch' | 'complete' | 'cancel'>()
  const [crewId, setCrewId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const intentKey = ['rg_normal_dispatch_intent', scope[1], projectId, groupId].join(':')
  const [intent, setIntent] = useState(() => sessionStorage.getItem(intentKey) || '')
  const dispatchPath = groupPath(projectId, groupId) + '/dispatches'
  const hasPendingDispatch = pm && sessionStorage.getItem(fieldCommandStorageKey(scope[1], dispatchPath)) !== null
  const read = useQuery({
    queryKey: ['normal-group-detail', ...scope, projectId, groupId],
    queryFn: ({ signal }) => unifiedField.group(projectId, groupId, signal), retry: false,
  })
  const progress = useQuery({
    queryKey: ['normal-group-progress', ...scope, projectId, groupId, intent],
    queryFn: ({ signal }) => unifiedField.dispatchProgress(projectId, groupId, intent, signal),
    enabled: !!intent, retry: false,
  })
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
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={reload}>Tải lại tiến độ</Button>
        {pm && (hasPendingDispatch || !intent && !group.members.some(member => member.taskId) && (group.recordedState ?? group.state) === 'PLANNED') &&
          <Button variant="primary" size="sm" onClick={() => setAction('dispatch')}>{hasPendingDispatch ? 'Đối soát giao nhóm' : 'Giao toàn bộ nhóm'}</Button>}
        {pm && !['COMPLETED', 'CANCELLED'].includes(group.recordedState ?? group.state) && <>
          <Button variant="secondary" size="sm" disabled={!group.members.length || group.confirmedCount !== group.members.length} onClick={() => setAction('complete')}>Đóng nhóm</Button>
          <Button variant="secondary" size="sm" onClick={() => setAction('cancel')}>Hủy điều phối</Button>
        </>}
      </div>
      {action && <FieldCommandDialog<{ intentId?: string }> key={action} title={action === 'dispatch' ? 'Giao toàn bộ nhóm' : action === 'complete' ? 'Đóng nhóm' : 'Hủy điều phối'}
        path={action === 'dispatch' ? dispatchPath : groupPath(projectId, groupId) + '/closure'}
        etag={read.data?.headers.etag ?? null} close={() => setAction(undefined)} payload={build} refresh={reload} completed={data => {
          if (action === 'dispatch' && data.intentId) { sessionStorage.setItem(intentKey, data.intentId); setIntent(data.intentId) }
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
