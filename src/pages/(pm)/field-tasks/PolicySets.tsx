import { fastTrackTypeName } from '../fast-track/defectPresentation'
import { QuickPolicySet } from './QuickPolicySet'
import { defectTypeCatalog } from '@/api/services/defectTypeCatalog'
import { fastTrackStorage } from '@/api/services/fastTrackJournal'
import type { PolicySet } from '@/api/services/fieldPolicyR2'
import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgSelect } from '@/components/ui/FormControls'
import { fastTrackService } from '@/api/services/fastTrackService'
import { triageGeometryService as geometry } from '@/api/services/triageGeometryService'
import { policySets, readSet, setsPath, type Mode, type Rule } from '@/api/services/fieldPolicyR2'
import { unifiedError } from '@/api/services/unifiedFieldService'
import { FieldCommandDialog, fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

export type { Mode }
const labels: Record<string, string> = { ACTIVE: 'Đang hiệu lực', SCHEDULED: 'Sắp áp dụng', EXPIRED: 'Hết hạn', REVOKED: 'Đã thu hồi' }
function useSets(project: string, state: string, search = '') {
  const scope = useFieldScope()
  return useQuery({ queryKey: ['policy-sets', ...scope, project, state, search],
    queryFn: ({ signal }) => policySets(project, state, search, signal), retry: false, refetchInterval: 60000 })
}
export function ExecutionMode({ project, value, change, disabled, ready }: {
  project: string; value: Mode; change: (value: Mode) => void; disabled: boolean; ready: (value: boolean) => void
}) {
  const sets = useSets(project, 'ACTIVE')
  const conditional = value.measurementExecutionMode === 'POLICY_CONDITIONAL_REPAIR'
  useEffect(() => {
    if (sets.isSuccess && !value.measurementExecutionMode) change({ measurementExecutionMode: 'MEASURE_ONLY' })
  }, [sets.isSuccess, value, change])
  useEffect(() => {
    const legacy = isAxiosError(sets.error) && sets.error.response?.status === 404 && sets.error.response.data?.code === 'feature_disabled'
    ready(legacy && !value.measurementExecutionMode || sets.isSuccess &&
      (value.measurementExecutionMode === 'MEASURE_ONLY' || conditional && sets.data.some(s => s.id === value.policySetRevisionId)))
  }, [sets.isSuccess, sets.error, sets.data, value, conditional, ready])
  if (sets.isPending) return <p role="status">Đang kiểm tra chính sách…</p>
  if (sets.error) return <p role="alert">{unifiedError(sets.error)} {conditional ? 'Không thể kiểm tra chính sách.' : 'Chưa áp dụng chính sách mới.'}
    <Button variant="secondary" type="button" onClick={() => void sets.refetch()}>Tải lại</Button></p>
  return <div className="grid gap-3 sm:grid-cols-2">
    <RgSelect label="Cách thực hiện" disabled={disabled} value={value.measurementExecutionMode || 'MEASURE_ONLY'}
      options={[{ value: 'MEASURE_ONLY', label: 'Chỉ đo' }, { value: 'POLICY_CONDITIONAL_REPAIR', label: 'Đo và sửa nếu đủ điều kiện' }]}
      onValueChange={v => change({ measurementExecutionMode: v as Mode['measurementExecutionMode'] })} />
    {conditional && <RgSelect label="Bộ chính sách hiệu lực" disabled={disabled} value={value.policySetRevisionId || ''}
      onValueChange={id => change({ ...value, policySetRevisionId: id })}
      options={sets.data.map(s => ({ value: s.id, label: s.name + ' · ' + s.rules.length + ' quy tắc' }))} />}
    {conditional && sets.data.filter(s=>s.id===value.policySetRevisionId).map(s=><Coverage key={s.id} project={project} set={s}/>)}
    {conditional && !sets.data.some(s => s.id === value.policySetRevisionId) && <p role="alert">Cần chọn bộ còn hiệu lực trước khi giao.</p>}
  </div>
}
function Coverage({project,set}:{project:string;set:PolicySet}) {
  const scope = useFieldScope()
  const detail = useQuery({queryKey:['policy-coverage',...scope,project,set.id,set.version],retry:false,
    queryFn:async ({signal})=>{
      const ids = [...new Set(set.rules.map(r=>r.policyRevisionId))]
      const [types, revisions] = await Promise.all([defectTypeCatalog.read(signal),
        Promise.all(ids.map(id=>fastTrackService.getPolicyRevision(project,id,signal)))])
      const codes = new Set(revisions.filter(r=>r.state==='PUBLISHED' && r.measurements.length).map(r=>r.defectTypeCode))
      return {names:types.filter(t=>codes.has(t.code)).map(t=>fastTrackTypeName(t.code,{[t.code]:t.name})),total:types.length,invalid:revisions.some(r=>r.state!=='PUBLISHED'||!r.measurements.length)}
    }})
  const segments = new Set(set.rules.map(r=>r.segmentId))
  return <div className="sm:col-span-2 rounded-xl bg-[var(--surface-subtle)] p-3 text-sm">
    {detail.isPending && <p>Đang kiểm tra phạm vi…</p>}
    {detail.error && <p role="alert">{unifiedError(detail.error)} <Button type="button" variant="secondary" onClick={()=>void detail.refetch()}>Tải lại</Button></p>}
    {detail.data && <><strong>Đang hiệu lực · {detail.data.names.length}/{detail.data.total} loại lỗi · {segments.size} phân đoạn</strong>
      <p>{detail.data.names.join(' · ')}</p>
      {detail.data.invalid && <p role="alert">Có chính sách thành phần không còn khả dụng.</p>}</>}
    <details className="mt-2"><summary className="cursor-pointer">Xem phạm vi áp dụng</summary>
      {[...new Set(set.rules.map(r=>'Đoạn '+r.segmentId.slice(0,8)+' · Lý trình '+r.fromMeters+' – '+r.toMeters+' m · Ngang '+r.offsetFromMeters+' – '+r.offsetToMeters+' m'))].map(line=><p key={line}>{line}</p>)}
    </details>
  </div>
}

export function PolicySets({ project, onPublished }: { project: string; onPublished: () => void }) {
  const scope = useFieldScope()
  const pm = scope[2] === 'PROJECT_MANAGER'
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [id, select] = useState('')
  const [action, act] = useState(() => pm && localStorage.getItem(fastTrackStorage(project,'set-plan')) ? 'create' : '')
  const [success, notify] = useState('')
  function published(newId:string) {
    act(''); setSearch(''); setState(''); select(newId); refresh()
    notify('Đã phát hành bộ chính sách.')
    onPublished()
  }
  const sets = useSets(project, state, search.trim())
  const detail = useQuery({ queryKey: ['policy-set', ...scope, project, id], enabled: !!id, retry: false,
    queryFn: ({ signal }) => readSet(project, id, signal) })
  function refresh() {
    void client.invalidateQueries({ queryKey: ['policy-sets', ...scope, project] })
    void client.invalidateQueries({ queryKey: ['policy-set', ...scope, project] })
  }
  return <section className={fieldPanel}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Phạm vi áp dụng</h2>
      {pm && <div className="flex flex-wrap gap-2">
        {!action && <Button variant="secondary" disabled={!sets.isSuccess} onClick={()=>{notify('');act('manual')}}>Thiết lập từng quy tắc</Button>}
        <Button variant={action ? 'secondary':'primary'} disabled={!action && !sets.isSuccess}
          onClick={()=>{notify('');act(action?'':'create')}}>{action?'Đóng biểu mẫu':'Thêm bộ chính sách'}</Button>
      </div>}
    </div>
    {success && <p role="status" className="font-medium">{success}</p>}
    {pm && action==='create' && <QuickPolicySet project={project} done={published}/>}
    {pm && action==='manual' && <PublishSet project={project} done={published}/>}
    <div className="grid gap-3 sm:grid-cols-2">
      <RgInput label="Tên bộ chính sách" maxLength={200} value={search} onValueChange={v => { setSearch(v); select('') }} />
      <RgSelect label="Hiệu lực" value={state || 'ALL'} onValueChange={v => { setState(v === 'ALL' ? '' : v); select('') }}
        options={[{ value: 'ALL', label: 'Tất cả' }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
    </div>
    {sets.isPending && <p>Đang tải phạm vi…</p>}
    {sets.error && <p role="alert">{unifiedError(sets.error)} <Button variant="secondary" onClick={refresh}>Tải lại</Button></p>}
    {sets.data?.length === 0 && <p>Chưa có bộ chính sách phù hợp.</p>}
    {sets.data?.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2">
      <div><strong>{s.name}</strong> · {labels[s.state]} · {s.rules.length} quy tắc<p className={fieldText}>{fieldDate(s.effectiveFrom)} – {fieldDate(s.effectiveTo)}</p></div>
      <Button variant="secondary" onClick={() => select(id === s.id ? '' : s.id)}>{id === s.id ? 'Thu gọn' : 'Xem phạm vi'}</Button>
    </div>)}
    {detail.error && <p role="alert">{unifiedError(detail.error)}</p>}
    {detail.isSuccess && <div className={fieldPanel}><strong>{detail.data.data.name}</strong>
      {detail.data.data.rules.map((r, i) => <p key={i}>Đoạn {r.segmentId.slice(0,8)} · Lý trình {r.fromMeters} – {r.toMeters} m · Ngang {r.offsetFromMeters} – {r.offsetToMeters} m</p>)}
      {pm && !action && !detail.data.data.revokedAt && <Button variant="secondary" disabled={detail.isFetching} onClick={() => act('revoke')}>Thu hồi bộ chính sách</Button>}
      {pm && action === 'revoke' && <FieldCommandDialog title="Thu hồi bộ chính sách" path={setsPath(project) + '/' + id + '/revocations'}
        etag={detail.data.headers.etag ?? null} payload={reason => ({ reason })} close={() => act('')} refresh={refresh}
        completed={() => { act(''); refresh() }}>Crew sẽ không thể bắt đầu lượt sửa mới theo bộ này. Lịch sử được giữ nguyên.</FieldCommandDialog>}
    </div>}
  </section>
}

function PublishSet({ project, done }: { project: string; done: (id: string) => void }) {
  const scope = useFieldScope()
  const [name, setName] = useState('')
  const [from, start] = useState('')
  const [to, end] = useState('')
  const [routeId, route] = useState('')
  const [setId, set] = useState('')
  const [segmentId, segment] = useState('')
  const [revision, policy] = useState('')
  const [bounds, update] = useState(['', '', '', ''])
  const [rules, save] = useState<Rule[]>([])
  const [confirm, show] = useState(false)
  const [error, fail] = useState('')
  const key = ['publish-set', ...scope, project]
  const policies = useQuery({ queryKey: [...key, 'policies'], queryFn: ({ signal }) => fastTrackService.getPolicies(project, undefined, signal) })
  const routes = useQuery({ queryKey: [...key, 'routes'], queryFn: ({ signal }) => geometry.routes(project, signal) })
  const road = routes.data?.find(r => r.currentVersionId === routeId)
  const sets = useQuery({ queryKey: [...key, routeId, 'sets'], enabled: !!road, queryFn: ({ signal }) => geometry.sets(project, road!, signal) })
  const pkg = useQuery({ queryKey: [...key, routeId, setId], enabled: !!road && !!setId, queryFn: ({ signal }) => geometry.package(project, road!, setId, signal) })
  const published = policies.data?.filter(v => v.state === 'PUBLISHED' && v.revision != null && v.measurements?.length) ?? []
  const type = (id: string) => published.find(v => v.id === id)?.defectTypeCode
  function add() {
    const [a,b,c,d] = bounds.map(Number)
    const part = pkg.data?.segments?.find(r => r.id === segmentId)
    if (!type(revision) || part?.startStationMeters == null || part.endStationMeters == null || bounds.some(v => !v.trim() || !Number.isFinite(Number(v))) ||
      a < part.startStationMeters || b > part.endStationMeters || a >= b || c >= d) return fail('Kiểm tra phiên bản chính sách và phạm vi trong đoạn đã chọn.')
    if (rules.some(r => type(r.policyRevisionId) === type(revision) && r.segmentId === segmentId &&
      a < r.toMeters && b > r.fromMeters && c < r.offsetToMeters && d > r.offsetFromMeters)) return fail('Quy tắc trùng phạm vi cùng loại lỗi.')
    save([...rules, { policyRevisionId: revision, routeVersionId: routeId, segmentId, fromMeters: a, toMeters: b, offsetFromMeters: c, offsetToMeters: d }])
    fail(''); policy('')
  }
  return <div className={fieldPanel}>
    {[policies, routes, sets, pkg].map((q,i) => q.error && <p role="alert" key={i}>{unifiedError(q.error)}</p>)}
    <div className="grid gap-3 sm:grid-cols-2">
      <RgInput label="Tên bộ" value={name} maxLength={200} onValueChange={setName} />
      <RgSelect label="Chính sách đã ban hành" value={revision} onValueChange={policy} options={published.map(p => ({ value: p.id, label: p.defectTypeCode + ' · Bản ' + p.revision }))} />
      <label>Từ ngày<input type="datetime-local" className="rg-field w-full" value={from} onChange={e => start(e.target.value)} /></label>
      <label>Đến ngày<input type="datetime-local" className="rg-field w-full" value={to} onChange={e => end(e.target.value)} /></label>
      <RgSelect label="Tuyến" value={routeId} onValueChange={v => { route(v); set(''); segment('') }} options={routes.data?.map(r => ({ value: r.currentVersionId, label: r.name || r.code })) ?? []} />
      <RgSelect label="Bộ phân đoạn" value={setId} onValueChange={v => { set(v); segment('') }} options={sets.data?.map(s => ({ value: s.id, label: s.id.slice(0,8) })) ?? []} />
      <RgSelect label="Đoạn tuyến" value={segmentId} onValueChange={segment} options={pkg.data?.segments?.map(s => ({ value: s.id, label: 'Đoạn ' + s.sequence + ' · ' + s.startStationMeters + ' – ' + s.endStationMeters + ' m' })) ?? []} />
      {['Lý trình từ','Lý trình đến','Ngang từ','Ngang đến'].map((label,i) => <label key={i}>{label} (m)<input className="rg-field w-full" type="number" step="0.001" value={bounds[i]} onChange={e => update(bounds.map((v,j) => i === j ? e.target.value : v))} /></label>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <Button variant="secondary" onClick={add}>Thêm quy tắc</Button>
    {rules.map((r,i) => <p key={i}>{type(r.policyRevisionId)} · {r.fromMeters} – {r.toMeters} m · ngang {r.offsetFromMeters} – {r.offsetToMeters} m <Button variant="secondary" onClick={() => save(rules.filter((_,j) => j !== i))}>Bỏ</Button></p>)}
    <Button variant="primary" disabled={!rules.length || !name.trim() || !(Date.parse(from) < Date.parse(to))} onClick={() => show(true)}>Phát hành bộ</Button>
    {confirm && <FieldCommandDialog<{ id: string }> title="Phát hành bộ chính sách" reasonRequired={false} path={setsPath(project)}
      payload={() => ({ originId: crypto.randomUUID(), name: name.trim(), effectiveFrom: new Date(from).toISOString(), effectiveTo: new Date(to).toISOString(), rules })}
      close={() => show(false)} completed={r => done(r.id)}>{name} · {rules.length} quy tắc. Bộ đã phát hành không thể sửa đè.</FieldCommandDialog>}
  </div>
}
