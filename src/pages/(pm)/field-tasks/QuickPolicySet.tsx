import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RgInput, RgSelect } from '@/components/ui/FormControls'
import { defectTypeCatalog } from '@/api/services/defectTypeCatalog'
import { fastTrackService, type RepairPolicyView } from '@/api/services/fastTrackService'
import { fastTrackStorage } from '@/api/services/fastTrackJournal'
import { assertPolicyRules } from '@/api/services/fastTrackPolicyRules'
import { buildRanges, publishFieldSet, unresolved, type Entry, type Plan } from '@/api/services/publishFieldSet'
import { triageGeometryService as geometry } from '@/api/services/triageGeometryService'
import { unifiedError } from '@/api/services/unifiedFieldService'
import { fieldDate, fieldPanel, fieldText, useFieldScope } from './UnifiedFieldUi'

import { fastTrackTypeName } from '../fast-track/defectPresentation'

function readPlan(saved: string): Plan {
  const plan: Plan = JSON.parse(saved)
  for (const entry of plan.entries) entry.name = fastTrackTypeName(entry.code, { [entry.code]: entry.name })
  return plan
}

const metricNames: Record<string,string> = { Area:'Diện tích', DepressionDepth:'Độ sâu', SlabFaultingHeight:'Chênh cao tấm', ShoulderErosionExtent:'Mức xói lở lề' }
function thresholds(row: RepairPolicyView) {
  return row.measurements.map(m => (metricNames[m.code] || m.code) + ' ' + m.minimum + '–' + m.maximum + ' ' + m.unit).join(' · ')
}
type Choice = { id?: string; area?: string; depth?: string; unit?: string }
export function QuickPolicySet({ project, done }: { project:string; done:(id:string)=>void }) {
  const scope = useFieldScope()
  const client = useQueryClient()
  const key = fastTrackStorage(project,'set-plan')
  const [plan, hold] = useState<Plan | null>(() => { const saved = localStorage.getItem(key); return saved ? readPlan(saved) : null })
  const [step, progress] = useState('')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const mounted = useRef(false)
  useEffect(() => { mounted.current=true; return () => { mounted.current=false } },[])
  const [name, setName] = useState('')
  const [from, start] = useState('')
  const [to, end] = useState('')
  const [routeId, route] = useState('')
  const [setId, set] = useState('')
  const [all, entire] = useState(true)
  const [ids, pick] = useState<string[]>([])
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [selected, select] = useState<string[]>([])
  const [choices, edit] = useState<Record<string,Choice>>({})
  const [checklist, version] = useState('')
  const [reason, note] = useState('')
  const base = ['publish-set', ...scope, project]
  const catalog = useQuery({queryKey:['policy-types',...scope],queryFn:({signal})=>defectTypeCatalog.read(signal)})
  const policies = useQuery({queryKey:[...base,'policies'],queryFn:({signal})=>fastTrackService.getPolicies(project,undefined,signal)})
  const routes = useQuery({queryKey:[...base,'routes'],queryFn:({signal})=>geometry.routes(project,signal)})
  const road = routes.data?.find(r=>r.currentVersionId===routeId)
  const sets = useQuery({queryKey:[...base,routeId,'sets'],enabled:!!road,queryFn:({signal})=>geometry.sets(project,road!,signal)})
  const currentSet = setId || (sets.data?.length===1 ? sets.data[0].id : '')
  const pkg = useQuery({queryKey:[...base,routeId,currentSet],enabled:!!road && !!currentSet,queryFn:({signal})=>geometry.package(project,road!,currentSet,signal)})
  const queries = [catalog,policies,routes,sets,pkg]
  const parts = pkg.data?.segments ?? []
  const chosen = parts.filter(p=>all || ids.includes(p.id))
  const rows = (policies.isSuccess ? catalog.data ?? [] : []).map(t=>{
    const options = (policies.data ?? []).filter(p=>p.defectTypeCode===t.code && p.state==='PUBLISHED' && p.revision!=null && p.measurements.length)
    const choice = choices[t.code] ?? {}
    const id = choice.id ?? (options.length===1 ? options[0].id : options.length ? '' : 'new')
    return {...t,name:fastTrackTypeName(t.code,{[t.code]:t.name}),options,choice,id,current:options.find(p=>p.id===id),checked:selected.includes(t.code)}
  })
  const picked = rows.filter(r=>r.checked)
  const fresh = picked.filter(r=>r.id==='new')
  const reused = picked.filter(r=>r.current).length
  function update(code:string, patch:Choice) { edit(prev=>({...prev,[code]:{...prev[code],...patch}})) }
  function prepare():Plan {
    if (!name.trim() || !(Date.parse(from)<Date.parse(to))) throw new Error('Nhập tên bộ và thời hạn hợp lệ.')
    if (!road || !sets.data?.some(s=>s.id===currentSet) || !pkg.isSuccess) throw new Error('Chọn tuyến và bộ phân đoạn đã công bố.')
    const ranges = buildRanges(routeId,chosen,left,right)
    if (!picked.length || picked.length!==selected.length) throw new Error('Chọn loại lỗi cần áp dụng.')
    if (ranges.length * picked.length > 100) throw new Error('Một bộ chỉ được có tối đa 100 quy tắc. Hãy giảm số loại lỗi hoặc phân đoạn.')
    if (fresh.length && (!checklist.trim() || !reason.trim())) throw new Error('Nhập phiên bản checklist và căn cứ cho các chính sách mới.')
    const entries = picked.map(({name,code,current,id,choice}):Entry=>{
      if (current) return {code,name,revision:current.id}
      if (id!=='new') throw new Error(name+' · Chọn phiên bản chính sách.')
      const measurements = []
      for (const [metric,text,unit] of [['Area',choice.area,'m²'],['DepressionDepth',choice.depth,choice.unit || 'mm']] as const) {
        if (!text?.trim()) continue
        const maximum = fastTrackService.policyBound(text.trim())
        if (maximum===null) throw new Error(name+' · Ngưỡng không hợp lệ.')
        measurements.push({code:metric,unit,minimum:0,maximum})
      }
      if (!measurements.length) throw new Error(name+' · Nhập ít nhất một ngưỡng.')
      assertPolicyRules(measurements)
      return {code,name,input:{defectTypeCode:code,checklistVersion:checklist.trim(),reason:reason.trim(),measurements,stopConditions:[]}}
    })
    return {rangeBasis:'offset',originId:crypto.randomUUID(),name:name.trim(),effectiveFrom:new Date(from).toISOString(),effectiveTo:new Date(to).toISOString(),entries,ranges}
  }
  async function send() {
    if (running.current) return
    running.current=true
    fail('')
    try {
      const saved = localStorage.getItem(key)
      if ((plan && !saved) || (saved && JSON.parse(saved).originId!==plan?.originId)) throw new Error('Có bộ khác đang xử lý. Mở lại biểu mẫu để tiếp tục.')
      const job:Plan = saved ? readPlan(saved) : prepare()
      setBusy(true)
      hold(job)
      const id = await publishFieldSet(project,job,()=>{
        if (!mounted.current || fastTrackStorage(project,'set-plan')!==key) throw new Error('Phiên đã thay đổi.')
      },progress)
      if (mounted.current) done(id)
    } catch (e) {
      fail(unifiedError(e))
    } finally {
      running.current=false
      setBusy(false)
      void client.invalidateQueries({queryKey:[...base,'policies']})
    }
  }
  if (plan) return <div className={fieldPanel}>
    <strong>{plan.name} · {plan.entries.length} loại lỗi · {plan.ranges.length} đoạn</strong>
    <p className={fieldText}>{fieldDate(plan.effectiveFrom)} – {fieldDate(plan.effectiveTo)}</p>
    {plan.entries.map(e=><p key={e.code}>{e.name} · {e.revision ? 'Đã có chính sách' : e.draft ? 'Đã tạo dự thảo' : 'Chờ tạo'}</p>)}
    <p role="status">{step || 'Có lần phát hành chưa hoàn tất.'}</p>
    {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    {!busy && <div className="flex flex-wrap gap-3">
      <Button variant="primary" onClick={send}>Tiếp tục phát hành</Button>
      {!unresolved(project,plan) && <Button variant="secondary" onClick={()=>{
        if (window.confirm('Dừng lần phát hành này? Các dự thảo và chính sách đã lưu trên máy chủ vẫn được giữ.')) {
          if (JSON.parse(localStorage.getItem(key) || 'null')?.originId===plan.originId) localStorage.removeItem(key)
          hold(null); fail(''); progress(''); edit({})
        }
      }}>Dừng và thiết lập lại</Button>}
    </div>}
  </div>
  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <RgInput label="Tên bộ chính sách" maxLength={200} value={name} onValueChange={setName}/>
      <label>Từ ngày<input type="datetime-local" className="rg-field w-full" value={from} onChange={e=>start(e.target.value)}/></label>
      <label>Đến ngày<input type="datetime-local" className="rg-field w-full" value={to} onChange={e=>end(e.target.value)}/></label>
      <RgSelect label="Tuyến" value={routeId} options={routes.data?.map(r=>({value:r.currentVersionId,label:r.name||r.code}))??[]}
        onValueChange={v=>{route(v);set('');pick([])}}/>
      <RgSelect label="Bộ phân đoạn đã công bố" value={currentSet} options={sets.data?.map(s=>({value:s.id,label:'Bộ '+s.id.slice(0,8).toUpperCase()}))??[]}
        onValueChange={v=>{set(v);pick([])}}/>
      <div className="grid grid-cols-2 gap-2">
        <RgInput label="Ngang từ (m)" value={left} onValueChange={setLeft}/>
        <RgInput label="Ngang đến (m)" value={right} onValueChange={setRight}/>
      </div>
    </div>
    {queries.map((q,i)=>q.error && <p key={i} role="alert">{unifiedError(q.error)} <Button variant="secondary" onClick={()=>void q.refetch()}>Tải lại</Button></p>)}
    {queries.some(q=>q.isLoading) && <p role="status">Đang tải dữ liệu…</p>}
    {routes.data?.length===0 && <p>Chưa có tuyến hiện hành.</p>}
    {sets.data?.length===0 && <p>Chưa có bộ phân đoạn đã công bố.</p>}
    {pkg.isSuccess && !parts.length && <p>Chưa có phân đoạn.</p>}
    {!!parts.length && <div className="space-y-2">
      <div className="flex flex-wrap gap-5">{[true,false].map(v=><label key={String(v)} className="flex items-center gap-2">
        <input type="radio" checked={all===v} onChange={()=>entire(v)}/>{v?'Toàn tuyến ('+parts.length+' đoạn)':'Chọn phân đoạn'}</label>)}</div>
      {!all && <div className="grid max-h-52 gap-2 overflow-auto sm:grid-cols-2 xl:grid-cols-3">{parts.map(p=><label key={p.id}>
        <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>pick(e.target.checked?[...ids,p.id]:ids.filter(i=>i!==p.id))}/> Đoạn {p.sequence} · {p.startStationMeters} – {p.endStationMeters} m</label>)}</div>}
    </div>}
    {policies.isSuccess && catalog.isSuccess && <div className="overflow-hidden rounded-xl border border-[var(--border)]">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-subtle)] px-4 py-3">
        <h3 className="font-semibold">Loại lỗi được phép sửa nhanh · {picked.length}/{rows.length}</h3>
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!rows.length && picked.length===rows.length}
          onChange={e=>select(e.target.checked?rows.map(r=>r.code):[])}/>Chọn tất cả</label>
      </div>
      {catalog.data?.length===0 && <p className="p-4">Danh mục loại lỗi đang trống.</p>}
      {rows.map(({code,name,options,choice,current,id,checked})=><div key={code} className="grid items-center gap-3 border-t border-[var(--border)] p-4 lg:grid-cols-[minmax(12rem,1fr)_2fr]">
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" checked={checked}
          onChange={e=>select(e.target.checked?[...selected,code]:selected.filter(c=>c!==code))}/>{name}</label>
        <div className="min-w-0 space-y-2">
          {options.length>1 && checked && <RgSelect label="Bản đã ban hành" value={id} onValueChange={v=>update(code,{id:v})}
            options={options.map(o=>({value:o.id,label:'Bản '+o.revision+' · '+o.checklistVersion+' · '+thresholds(o)}))}/>}
          {current ? <p className={fieldText}>Bản {current.revision} · {current.checklistVersion} · {thresholds(current)}
            {!!current.stopConditions?.length && ' · Điều kiện dừng: '+current.stopConditions.join(', ')}</p>
            : options.length ? !checked && <p className={fieldText}>{options.length} bản đã ban hành</p>
            : !checked ? <p className={fieldText}>Chưa có chính sách</p> : <div className="grid gap-2 sm:grid-cols-[1fr_1fr_6rem]">
              <RgInput label="Diện tích tối đa (m²)" value={choice.area||''} onValueChange={v=>update(code,{area:v})}/>
              <RgInput label="Độ sâu tối đa" value={choice.depth||''} onValueChange={v=>update(code,{depth:v})}/>
              <RgSelect label="Đơn vị" value={choice.unit||'mm'} options={['mm','cm','m'].map(v=>({value:v,label:v}))} onValueChange={v=>update(code,{unit:v})}/>
            </div>}
        </div>
      </div>)}
    </div>}
    {!!fresh.length && <div className={fieldPanel}>
      <h3 className="font-semibold">Thông tin chung cho {fresh.length} chính sách mới</h3>
      <p className={fieldText}>Nhập ít nhất một ngưỡng cho mỗi loại mới. Ngưỡng tính từ 0. Các bản mới không có điều kiện dừng bổ sung.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <RgInput label="Phiên bản checklist" value={checklist} maxLength={200} onValueChange={version}/>
        <RgInput label="Căn cứ ban hành" value={reason} maxLength={2000} onValueChange={note}/>
      </div>
    </div>}
    {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className={fieldText}>{reused} dùng lại · {fresh.length} tạo mới · {picked.length-reused-fresh.length} chờ chọn bản · {chosen.length*picked.length} quy tắc
        <p>Bản đã ban hành được giữ lại nếu một bước sau đó gặp lỗi.</p></div>
      <Button variant="primary" disabled={busy || !picked.length || !chosen.length || queries.some(q=>!q.isSuccess)} onClick={send}>Phát hành bộ chính sách</Button>
    </div>
  </div>
}
