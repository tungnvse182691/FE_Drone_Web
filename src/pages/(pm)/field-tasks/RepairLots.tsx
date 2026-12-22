import { formatDefectTypeLabel } from '@/api/services/surveyService'
import { normalLotChoices, type NormalLotOption as Option } from './normalLotChoices'
import { useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { mapConcurrent } from '@/utils/mapConcurrent'
import { apiClient } from '@/api/client'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgSelect, RgTextarea } from '@/components/ui/FormControls'
import { fieldCreateCommands } from '@/api/services/fieldCreateCommands'
import { fieldTaskReadService } from '@/api/services/fieldTaskReadService'
import { triageGeometryService } from '@/api/services/triageGeometryService'
import { unifiedError, type PointPhoto } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, FieldPhotoButton, fieldCode, fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

type Plan = Pick<Option, 'roadPart' | 'methodCode' | 'checklistVersion'> & { repairPlan: string; isUrgent: boolean }
type Scope = { physicalRoadId: string; routeVersionId: string; segmentSetId?: string | null; layoutRevisionId?: string | null; slabId?: string | null
  fromMeters: number; toMeters: number; offsetFromMeters: number; offsetToMeters: number }
type Facts = { scope?: Scope; measurements?: { type: string; value?: number; unit?: string }[] }
type Source = { id: string; kind: string; contentHash: string; version?: string; chainageMeters?: number
  evidence: Facts & { facts?: Facts; photos?: PointPhoto[]; evidence?: PointPhoto[] } }
type Diagnostic = { batchItemId: string; fieldTaskId: string; defectId: string; defectStatus: string; measurementBatchVersion: string
  itemId?: string; itemVersion?: string; sources: Source[]; measurementScope?: string }
type Problem = { memberId?: string; code: string }
type Pin = { batchItemId: string; defectId: string; source: Source; scope: Scope; plan: Plan; option: Option }
type Preview = { members: Pin[]; previewHash: string; blockingReasons: Problem[]; diagnostics: Diagnostic[]; suggestedPartitions: string[][] }
type Lot = { lotId: string; name: string; revision: number; state: string; measurementBatchId: string; approvedCount: number; memberCount: number
  assignedCount: number; submittedCount: number; confirmedCount: number; submittedAt: string; allowedActions: string[]; members: Pin[]
  decision?: { reason?: string; affectedMemberIds?: string[] }; blockingReasons: Problem[]; version: string; tasks: { taskId?: string; state: string }[] }
const states: Record<string,string> = { PENDING_APPROVAL: 'Chờ SUP duyệt', REVISION_REQUIRED: 'Cần chỉnh sửa', READY_TO_DISPATCH: 'Sẵn sàng giao Crew',
  IN_PROGRESS: 'Đang thi công', DISPATCHED: 'Đã điều phối', CANCELLED: 'Đã hủy', COMPLETION_INVALIDATED: 'Cần kiểm tra lại kết quả', COMPLETED: 'Đã hoàn tất' }
const base = (project: string) => '/projects/' + project + '/normal-repair-lots'
const optionText = (o: Option) => [formatDefectTypeLabel(o.defectTypeCode), o.roadPartLabel, o.methodLabel, o.checklistVersion].join(' · ')
function Problems({ rows }: { rows: Problem[] }) {
  return rows.length ? <ul role="alert" className="text-sm text-[var(--danger)]">{rows.map((r,i) => <li key={i}>{r.memberId ? 'Điểm ' + fieldCode(r.memberId) : 'Cả lô'} · {r.code}</li>)}</ul> : null
}
function Evidence({ source, project }: { source: Source; project: string }) {
  const facts = source.evidence.facts ?? source.evidence
  return <div className={fieldText}>
    <p>{source.kind === 'POINT_MEASUREMENT' ? 'Hồ sơ đo tại điểm' : 'Bản nộp hiện trường'} · {source.chainageMeters == null ? 'Thiếu lý trình' : source.chainageMeters + ' m'}</p>
    {facts.measurements?.map((m,i) => <span key={i}>{m.type} {m.value ?? '—'} {m.unit} </span>)}
    <div className="flex flex-wrap gap-2">{(source.evidence.photos ?? source.evidence.evidence)?.map((p,i) => p.fileId && <FieldPhotoButton key={p.fileId} projectId={project} fileId={p.fileId} name={'Ảnh ' + (i+1)} />)}</div>
    <details className="break-all"><summary>Đối chiếu nguồn</summary>{source.kind} · {source.version || 'Không có phiên bản'} · {source.contentHash}</details>
  </div>
}
function Pins({ rows, project }: { rows: Pin[]; project: string }) {
  return <div className="grid gap-3 lg:grid-cols-2">{rows.map(m => <article key={m.batchItemId} className={fieldPanel}>
    <strong>Điểm {fieldCode(m.batchItemId)} · {optionText(m.option)}</strong>
    <p>{m.plan.repairPlan}</p>
    <p className={fieldText}>Tuyến {fieldCode(m.scope.routeVersionId)} · {m.scope.fromMeters} – {m.scope.toMeters} m · ngang {m.scope.offsetFromMeters} – {m.scope.offsetToMeters} m</p>
    <Evidence source={m.source} project={project} />
  </article>)}</div>
}
export function RepairLots({ project, batch }: { project: string; batch?: string }) {
  const scope = useFieldScope()
  const pm = scope[2] === 'PROJECT_MANAGER'
  const [filter, filterBy] = useState(pm ? '' : 'PENDING_APPROVAL')
  const [id, select] = useState('')
  const [revision, version] = useState<number>()
  const [action, act] = useState('')
  const [crew, assign] = useState('')
  const [due, deadline] = useState('')
  const [instructions, instruct] = useState('')
  const [affected, mark] = useState<string[]>([])
  const client = useQueryClient()
  const key = ['repair-lots', ...scope, project]
  const list = useInfiniteQuery({ queryKey: [...key, 'list', batch, filter], initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => (await apiClient.get<{ items: Lot[]; nextAfterId?: string }>(base(project),
      { signal, params: { measurementBatchId: batch, state: filter || undefined, afterId: pageParam, limit: 20 } })).data,
    getNextPageParam: page => page.nextAfterId || undefined, retry: false })
  const path = base(project) + '/' + id
  const detail = useQuery({ queryKey: [...key, id, revision], enabled: !!id, retry: false,
    queryFn: async ({ signal }) => {
      const result = await apiClient.get<Lot>(path, { signal, params: { revision } })
      const row = result.data
      if (row.lotId !== id || batch && row.measurementBatchId !== batch || revision && row.revision !== revision ||
        row.members.length !== row.memberCount || !row.version) throw new Error('Chi tiết lô không khớp phiên bản hoặc thiếu thành viên.')
      return result
    } })
  const crews = useQuery({ queryKey: [...key, 'crews'], enabled: pm && action === 'dispatches',
    queryFn: ({ signal }) => fieldCreateCommands.crews(project, signal) })
  const lot = detail.data?.data
  const rows = list.data?.pages.flatMap(p => p.items)
  const allowed = (name: string) => !revision && detail.isSuccess && !detail.isFetching && lot?.allowedActions.includes(name)
  function open(next = '') {
    select(next); version(undefined); act(''); mark([]); assign(''); deadline(''); instruct('')
  }
  function refresh() {
    void client.invalidateQueries({ queryKey: key })
    void client.invalidateQueries({ queryKey: ['measurement-batch-normal', ...scope, project] })
    void client.invalidateQueries({ queryKey: ['normal-group-candidates', ...scope, project] })
  }
  return <section className={fieldPanel}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-semibold">Lô sửa chữa NORMAL</h3>
      {id || action === 'new' ? <Button variant="secondary" onClick={() => open()}>Về danh sách lô</Button> :
        pm && batch && list.isSuccess && <Button variant="primary" onClick={() => act('new')}>Lập lô trình SUP</Button>}
    </div>
    {!id && !action && <>
      <RgSelect label="Trạng thái lô" value={filter || 'ALL'} onValueChange={v => filterBy(v === 'ALL' ? '' : v)}
        options={[{ value: 'ALL', label: 'Tất cả' }, ...Object.entries(states).map(([value,label]) => ({ value,label }))]} />
      {list.isPending && <p>Đang tải lô…</p>}
      {list.error && <p role="alert">{unifiedError(list.error)} <Button variant="secondary" onClick={refresh}>Tải lại</Button></p>}
      {rows?.length === 0 && <p className={fieldText}>Chưa có lô phù hợp.</p>}
      {rows?.map(r => <div key={r.lotId} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
        <div><strong>{r.name}</strong> · {states[r.state] ?? r.state}<p className={fieldText}>Bản {r.revision} · {r.memberCount} điểm · {fieldDate(r.submittedAt)}</p></div>
        <Button variant="secondary" onClick={() => open(r.lotId)}>Xem lô</Button></div>)}
      {list.hasNextPage && <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Tải thêm lô</Button>}
    </>}
    {id && detail.isPending && <p>Đang đọc chi tiết…</p>}
    {id && detail.error && <p role="alert">{unifiedError(detail.error)} <Button variant="secondary" onClick={refresh}>Tải lại</Button></p>}
    {lot && action !== 'revise' && <>
      <strong>{lot.name} · Bản {lot.revision} · {states[lot.state] ?? lot.state}</strong>
      <p>SUP duyệt {lot.approvedCount}/{lot.memberCount} · Đã giao {lot.assignedCount} · Đã nộp {lot.submittedCount} · Nghiệm thu {lot.confirmedCount}</p>
      {lot.decision?.reason && <p>{lot.decision.reason} {lot.decision.affectedMemberIds?.map(fieldCode).join(', ')}</p>}
      <Problems rows={lot.blockingReasons} />
      <Pins rows={lot.members} project={project} />
      {lot.tasks.map((t,i) => t.taskId && <p key={i}>Nhiệm vụ {fieldCode(t.taskId)} · {t.state}</p>)}
      <div className="flex flex-wrap gap-2">
        {lot.revision > 1 && <Button variant="secondary" onClick={() => version(lot.revision - 1)}>Bản trước</Button>}
        {revision && <Button variant="secondary" onClick={() => version(undefined)}>Bản mới nhất</Button>}
        {!pm && allowed('approve') && <Button variant="primary" onClick={() => act('approve')}>Duyệt toàn bộ lô</Button>}
        {!pm && allowed('request-revision') && <Button variant="secondary" onClick={() => act('request-revision')}>Trả lô chỉnh sửa</Button>}
        {pm && allowed('revise') && <Button variant="primary" onClick={() => act('revise')}>Chỉnh sửa và trình lại</Button>}
        {pm && allowed('dispatch') && lot.state === 'READY_TO_DISPATCH' && !lot.blockingReasons.length &&
          <Button variant="primary" onClick={() => act('dispatches')}>Giao cả lô cho Crew</Button>}
      </div>
      {action && <FieldCommandDialog key={action + lot.version} title={action === 'approve' ? 'Duyệt toàn bộ lô' : action === 'dispatches' ? 'Giao lô sửa chữa' : 'Trả toàn bộ lô'}
        path={path + '/' + action} etag={detail.data?.headers.etag ?? null} close={() => act('')} refresh={refresh}
        reasonRequired={action !== 'dispatches'} completed={() => { open(id); refresh() }} payload={reason => {
          if (action === 'approve') return { reason }
          if (action === 'request-revision') return { reason, affectedMemberIds: affected }
          if (!crews.data?.some(c => c.id === crew) || !(Date.parse(due) > Date.now()) || !instructions.trim()) throw new Error('Chọn Crew, hạn tương lai và nhập hướng dẫn.')
          return { crewId: crew, dueAt: new Date(due).toISOString(), instructions: instructions.trim() }
        }}>
        {action === 'request-revision' && lot.members.map(m => <label className="block" key={m.batchItemId}>
          <input type="checkbox" checked={affected.includes(m.batchItemId)} onChange={e => mark(e.target.checked ? [...affected,m.batchItemId] : affected.filter(x => x !== m.batchItemId))} /> Điểm {fieldCode(m.batchItemId)} · {m.plan.repairPlan}</label>)}
        {action === 'dispatches' && <>
          {crews.error && <p role="alert">{unifiedError(crews.error)}</p>}
          <RgSelect label="Tổ thi công" value={crew} onValueChange={assign} options={crews.data?.map(c => ({ value: c.id, label: c.name })) ?? []} />
          <label>Hạn hoàn thành<input className="rg-field w-full" type="datetime-local" value={due} onChange={e => deadline(e.target.value)} /></label>
          <RgTextarea label="Hướng dẫn" value={instructions} maxLength={1000} onValueChange={instruct} />
        </>}
      </FieldCommandDialog>}
    </>}
    {pm && (action === 'new' && batch || action === 'revise' && lot) && <LotEditor project={project} batch={lot?.measurementBatchId || batch!}
      lot={lot} etag={detail.data?.headers.etag} done={next => { open(next); refresh() }} />}
  </section>
}

type Choice = { source?: string; option?: string; plan?: string; bounds?: string[] }
function LotEditor({ project, batch, lot, etag, done }: { project: string; batch: string; lot?: Lot; etag?: string; done: (id: string) => void }) {
  const scope = useFieldScope()
  const [name, rename] = useState(lot?.name || '')
  const [plan, change] = useState(lot?.members[0]?.plan.repairPlan || '')
  const [common, choose] = useState('')
  const [ranges, range] = useState(['','','',''])
  const [selected, select] = useState<string[]>(lot?.members.map(m => m.batchItemId) ?? [])
  const [edits, edit] = useState<Record<string,Choice>>({})
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [preview, show] = useState<{ result: Preview; body: object; stamp: string }>()
  const [confirm, submit] = useState(false)
  const client = useQueryClient()
  const root = '/projects/' + project
  const read = useQuery({ queryKey: ['repair-lots', ...scope, project, 'prepare', batch], retry: false,
    queryFn: async ({ signal }) => {
      const [catalog, reconciliation] = await Promise.all([
        apiClient.get<Option[]>(root + '/normal-repair-options', { signal }),
        apiClient.get<Preview>(root + '/measurement-batches/' + batch + '/normal-reconciliation', { signal }),
      ])
      return { ...reconciliation.data, catalog: normalLotChoices(catalog.data) }
    } })
  const catalog = read.data?.catalog ?? []
  const rows = read.data?.diagnostics || []
  const choices = catalog.map(({ value, label, types }) => ({
    value, label: label + ' · ' + (types.length === 1 ? formatDefectTypeLabel(types[0]) : types.length + ' loại lỗi'),
  }))
  const chosen = catalog.find(o => o.value === common)
  const staleOverride = selected.some(id => edits[id]?.option && !catalog.some(o => o.value === edits[id].option))
  const stamp = JSON.stringify([read.dataUpdatedAt, name, plan, common, ranges, selected, edits, etag])
  const current = preview?.stamp === stamp && read.isSuccess && !read.isFetching && chosen && !staleOverride ? preview : undefined
  const path = base(project) + (lot ? '/' + lot.lotId + '/revisions' : '')
  const sourceFor = (row: Diagnostic) => {
    const id = edits[row.batchItemId]?.source ?? lot?.members.find(m => m.batchItemId === row.batchItemId)?.source.id
    return id ? row.sources.find(s => s.id === id) : row.sources.length === 1 ? row.sources[0] : undefined
  }
  function buildPlan(value: string, text: string): Plan {
    const o = catalog.find(entry => entry.value === value)?.option
    if (!o || !text.trim()) throw new Error('Chọn phương pháp và nhập phương án sửa chữa.')
    return { roadPart: o.roadPart, methodCode: o.methodCode, checklistVersion: o.checklistVersion, repairPlan: text.trim(), isUrgent: false }
  }
  async function check() {
    wait(true); fail(''); show(undefined)
    try {
      const defaults = buildPlan(common, plan)
      const picked = rows.filter(r => selected.includes(r.batchItemId))
      if (picked.length !== selected.length || new Set(picked.map(r => r.defectId)).size !== picked.length) throw new Error('Điểm đã thay đổi hoặc trùng lỗi. Đọc lại lô đo.')
      const version = picked[0].measurementBatchVersion
      const roads = await triageGeometryService.routes(project)
      const members = await mapConcurrent(picked, 4, async r => {
        const id = r.batchItemId
        const input = edits[id]
        const source = sourceFor(r)
        if (!version || r.measurementBatchVersion !== version || source?.chainageMeters == null || !source.contentHash)
          throw new Error('Điểm ' + fieldCode(id) + ' thiếu phiên bản, nguồn đo hoặc lý trình.')
        const facts = source.evidence.facts ?? source.evidence
        let actual = facts.scope
        if (!r.itemId && (!actual || input?.bounds)) {
          const task = await fieldTaskReadService.detail(project, r.fieldTaskId)
          const road = roads.find(v => v.currentVersionId === task.routeVersionId)
          const values = input?.bounds ?? ranges
          if (!road || task.defectId !== r.defectId || values.some(v => !v.trim() || !Number.isFinite(Number(v)))) throw new Error('Điểm ' + fieldCode(id) + ' cần phạm vi đo hợp lệ.')
          const [before, after, left, right] = values.map(Number)
          if (before < 0 || after < 0 || before + after <= 0 || left >= right || before > source.chainageMeters) throw new Error('Kiểm tra khoảng cách và độ lệch tại điểm ' + fieldCode(id))
          actual = { physicalRoadId: road.roadSectionId, routeVersionId: task.routeVersionId, segmentSetId: task.segmentSetId,
            slabId: task.slabId, layoutRevisionId: task.layoutRevisionId, fromMeters: +(source.chainageMeters - before).toFixed(3),
            toMeters: +(source.chainageMeters + after).toFixed(3), offsetFromMeters: left, offsetToMeters: right }
        }
        return { measurementBatchItemId: id, fieldTaskId: r.fieldTaskId, defectId: r.defectId, sourceId: source.id,
          sourceHash: source.contentHash, itemId: r.itemId, itemVersion: r.itemVersion, scope: r.itemId ? undefined : actual,
          overrides: input?.option || input?.plan ? buildPlan(input.option || common, input.plan || plan) : undefined }
      })
      const body = { measurementBatchId: batch, measurementBatchVersion: version, name: name.trim(), defaults, members }
      const result = (await apiClient.post<Preview>(base(project) + '/preview', body)).data
      if (!result.blockingReasons.length && (new Set(result.members.map(m => m.batchItemId)).size !== selected.length ||
        result.members.some(m => !members.some(input => input.measurementBatchItemId === m.batchItemId && input.defectId === m.defectId &&
          input.sourceId === m.source.id && input.sourceHash === m.source.contentHash)))) throw new Error('Kết quả xem trước không khớp nguồn đo đã chọn.')
      show({ result, body, stamp })
    } catch (e) { fail(unifiedError(e)) } finally { wait(false) }
  }
  function meters(values: string[], update: (values: string[]) => void) {
    return <div className="grid gap-2 sm:grid-cols-4">{['Trước điểm','Sau điểm','Ngang từ','Ngang đến'].map((label,i) =>
      <label key={i}>{label} (m)<input type="number" step="0.001" className="rg-field w-full" value={values[i]} onChange={e => update(values.map((v,j) => j === i ? e.target.value : v))} /></label>)}</div>
  }
  if (read.isPending) return <p>Đang đối chiếu hồ sơ đo…</p>
  if (read.error) return <p role="alert">{unifiedError(read.error)} <Button variant="secondary" onClick={() => void read.refetch()}>Đọc lại</Button></p>
  return <div className="space-y-4">
    <RgInput label="Tên lô sửa chữa" maxLength={200} value={name} onValueChange={rename} />
    <RgSelect label="Phần đường, phương pháp và checklist chung" options={choices} value={chosen?.value ?? ''}
      disabled={!choices.length || read.isFetching} onValueChange={choose}
      description={chosen?.types.map(type => formatDefectTypeLabel(type)).join(', ')} />
    {!choices.length ? <p role="alert">Dự án chưa có phương án sửa chữa đang hiệu lực.</p>
      : common && !chosen && <p role="alert">Danh mục đã thay đổi. Vui lòng chọn lại phương án chung.</p>}
    <Button variant="secondary" disabled={busy || read.isFetching} onClick={() => { submit(false); show(undefined); void read.refetch() }}>Tải lại phương án</Button>
    <RgTextarea label="Phương án chung" maxLength={2000} value={plan} onValueChange={change} />
    <p className={fieldText}>Phạm vi quanh lý trình từng điểm khi bản đo chưa có phạm vi. Điểm đã có nghĩa vụ giữ nguyên phạm vi đã duyệt.</p>
    {meters(ranges,range)}
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={() => select(rows.filter(r => r.sources.length).slice(0,100).map(r => r.batchItemId))}>Chọn các điểm có bản đo</Button>
      <Button variant="secondary" onClick={() => select([])}>Bỏ chọn</Button>Đã chọn {selected.length} điểm
    </div>
    {rows.map(r => {
      const id = r.batchItemId, input = edits[id] ?? {}, source = sourceFor(r)
      const update = (v: Choice) => edit({ ...edits, [id]: { ...input, ...v } })
      return <article key={id} className={fieldPanel}>
        <label><input type="checkbox" checked={selected.includes(id)} disabled={!selected.includes(id) && (!r.sources.length || selected.length >= 100)}
          onChange={e => select(e.target.checked ? [...selected,id] : selected.filter(x => x !== id))} /> Điểm {fieldCode(id)} · Lỗi {fieldCode(r.defectId)} · {r.defectStatus === 'Open' ? 'Chưa xác minh lỗi' : r.defectStatus === 'Verified' ? 'Đã xác minh lỗi' : r.defectStatus}</label>
        <Problems rows={read.data.blockingReasons.filter(p => p.memberId === id && !['GROUPING_CONTEXT_MISSING','METHOD_OR_ROAD_PART_MISSING'].includes(p.code))} />
        {r.sources.length > 1 && <RgSelect label="Bản đo" value={source?.id || ''} options={r.sources.map(s => ({ value: s.id, label: s.kind + ' · ' + fieldCode(s.id) }))} onValueChange={v => update({ source: v })} />}
        {source && <Evidence source={source} project={project} />}
        {selected.includes(id) && input.option && !catalog.some(o => o.value === input.option) &&
          <p role="alert">Phương pháp đã thay đổi. Mở “Chỉnh riêng điểm này” để chọn lại.</p>}
        {selected.includes(id) && <details><summary>Chỉnh riêng điểm này</summary>
          <RgSelect label="Phương pháp" disabled={!choices.length || read.isFetching} value={input.option ? catalog.find(o => o.value === input.option)?.value ?? '' : 'COMMON'} options={[{ value: 'COMMON', label: 'Dùng chung' }, ...choices]} onValueChange={v => update({ option: v === 'COMMON' ? '' : v })} />
          <RgInput label="Phương án riêng" value={input.plan || ''} maxLength={2000} onValueChange={v => update({ plan: v })} />
          {!r.itemId && meters(input.bounds ?? ranges, v => update({ bounds: v }))}
        </details>}
      </article>
    })}
    {error && <p role="alert">{error}</p>}
    <Button variant="secondary" loading={busy} disabled={busy || read.isFetching || !name.trim() || !chosen || staleOverride || !plan.trim() || selected.length < 2 || selected.length > 100} onClick={() => void check()}>Kiểm tra lô trước khi trình</Button>
    {current && <>
      <Problems rows={current.result.blockingReasons} />
      {current.result.suggestedPartitions?.map((ids,i) => ids.length >= 2 && <Button key={i} variant="secondary" onClick={() => select(ids)}>Chọn nhóm đề xuất {i+1} · {ids.length} điểm</Button>)}
      <Pins rows={current.result.members} project={project} />
      <Button variant="primary" disabled={!!current.result.blockingReasons.length || !current.result.previewHash || current.result.members.length !== selected.length} onClick={() => submit(true)}>Trình SUP duyệt lô</Button>
      {confirm && <FieldCommandDialog<Lot> title="Trình SUP duyệt lô" path={path} etag={lot ? etag ?? null : undefined}
        reasonRequired={false} payload={() => ({ ...current.body, previewHash: current.result.previewHash })}
        close={() => submit(false)} refresh={() => { void client.invalidateQueries({ queryKey: ['repair-lots', ...scope, project, 'list'] })
          if (lot) void client.invalidateQueries({ queryKey: ['repair-lots', ...scope, project, lot.lotId] })
        }} completed={r => done(r.lotId)}>{name} · {selected.length} điểm</FieldCommandDialog>}
    </>}
  </div>
}
