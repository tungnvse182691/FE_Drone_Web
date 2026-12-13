import type { RoadGeometryVersionView } from '../../../api/services/alignmentService'
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { geometryImpactService, type GeometryImpactView } from '../../../api/services/geometryImpactService'
import { geometryImpactCommands, type ImpactAction, type ImpactDecision } from '../../../api/services/geometryImpactCommands'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { readableTime, displayStatus } from './alignmentLabels'
import { RgInput, RgSelect } from '../../../components/ui/FormControls'

const actions:Record<ImpactAction,string>={VERIFY:'Yêu cầu xác minh',CONTINUE:'Tiếp tục',STOP:'Dừng',REASSIGN:'Yêu cầu giao lại'}
export function GeometryImpactPanel() {
  const {id:project=''}=useParams<{id?:string}>(),[params,setParams]=useSearchParams()
  const actorUser = useAuthStore((s) => s.user)
  const actorEpoch = useAuthStore((s) => s.authEpoch)
  const actor = { user: actorUser, authEpoch: actorEpoch }
  const impactId=params.get('impactId')||'',section=params.get('roadSectionId')||''
  const selectedVersion=params.get('routeVersionId')||''
  const scope=`${actor.authEpoch}:${actor.user?.id}:${project}:${section}:${selectedVersion}:${impactId}`,live=useRef(scope);live.current=scope
  const [rows,setRows]=useState<GeometryImpactView[]>([]),[detail,setDetail]=useState<GeometryImpactView|null>(null)
  const [previous,setPrevious]=useState(''),[next,setNext]=useState(''),[reason,setReason]=useState(''),[task,setTask]=useState(''),[action,setAction]=useState<ImpactAction>('VERIFY')
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0),[decision,setDecision]=useState<ImpactDecision|null>(null)
  const [versions,setVersions]=useState<RoadGeometryVersionView[]>([]),[missingVersions,setMissingVersions]=useState<string[]>([])
  const [held,setHeld]=useState<ReturnType<typeof geometryImpactCommands.pending>>(null)
  const running=useRef(false),pm=actor.user?.role===RoleCode.PROJECT_MANAGER
  const report=(e:any)=>setError(e?.response?`HTTP ${e.response.status}: ${e.response.data?.code||'unknown'}${e.response.data?.correlationId?` — ${e.response.data.correlationId}`:''}`:e.message)
  useEffect(()=>{
    let active=true
    setRows([]);setVersions([]);setMissingVersions([]);setPrevious('');setNext('');setDetail(null);setDecision(null);setTask('');setReason('');setError('');setBusy(true)
    try{const pending=geometryImpactCommands.pending(project);setHeld(pending);if(pending?.intent.kind==='create'){setPrevious(pending.intent.body.previousRouteVersionId);setNext(pending.intent.body.newRouteVersionId)}if(pending)setReason(pending.intent.body.reason)}catch(e){report(e)}
    geometryImpactService.list(project).then(async v=>{if(!active)return;setRows(v);if(pm&&!impactId){const options=await geometryImpactService.versions(project,section,selectedVersion,v);if(active){setVersions(options.versions);setMissingVersions(options.missing)}}}).catch(e=>{if(active)report(e)}).finally(()=>{if(active&&!impactId)setBusy(false)})
    if(impactId)geometryImpactService.readImpact(project,impactId).then(v=>{if(active){setDetail(v);setDecision(geometryImpactCommands.result(project,impactId)?.decision||null)}}).catch(e=>{if(active)report(e)}).finally(()=>{if(active)setBusy(false)})
    return()=>{active=false}
  },[scope,reload])
  const execute=async(kind:'create'|'decision'|'retry'|'revise')=>{
    if(!pm||running.current)return
    const selected=scope;running.current=true;setBusy(true);setError('')
    try{
      if(kind==='revise'){await geometryImpactCommands.revise(project);if(live.current===selected){setHeld(null);setReload(n=>n+1)}return}
      const result=await geometryImpactCommands.run(project,kind==='retry'?undefined:kind==='create'?{kind:'create',sectionId:section,body:{previousRouteVersionId:previous.trim(),newRouteVersionId:next.trim(),reason:reason.trim()}}:{kind:'decision',impactId,body:{taskId:task,action,reason:reason.trim()}})
      if(live.current!==selected)return
      setDetail(result.impact);setDecision(result.decision||null);setHeld(null)
      setParams(current=>{const updated=new URLSearchParams(current);updated.set('impactId',result.impact.id);return updated})
      setRows(old=>[result.impact,...old.filter(r=>r.id!==result.impact.id)])
    }catch(e){if(live.current===selected){report(e);setHeld(geometryImpactCommands.pending(project))}}finally{running.current=false;if(live.current===selected)setBusy(false)}
  }
  const locked=!!held&&held.phase!=='not_sent'
  const validVersions=previous!==next&&versions.some(v=>v.routeVersionId===previous)&&versions.some(v=>v.routeVersionId===next)
  const tasks=detail?.references?.filter(r=>['FIELD_TASK','SURVEY_TASK'].includes(r.kind||''))||[]
  return <section aria-label="Ảnh hưởng thay đổi tuyến" className="rg-panel">
    <h4 className="rg-panel-title pb-2 border-b border-brand-border">Ảnh hưởng thay đổi tuyến</h4>
    <p>Đánh giá và quyết định chỉ được ghi nhận. Không tự chuyển tham chiếu tuyến hoặc giao lại nhiệm vụ.</p>
    <button type="button" disabled={busy} onClick={()=>setReload(n=>n+1)} className="rg-btn">Đọc lại danh sách và chi tiết</button>
    {!busy&&!rows.length&&!error&&<p>Chưa có dữ liệu đánh giá ảnh hưởng trong cơ sở dữ liệu.</p>}
    <RgSelect
      label="Đánh giá ảnh hưởng đã lưu"
      aria-label="Đánh giá ảnh hưởng đã lưu"
      placeholder="Chọn đánh giá / đánh giá mới"
      value={impactId}
      disabled={busy}
      onValueChange={(val) => {
        setParams(current => {
          const updated = new URLSearchParams(current)
          if (val) updated.set('impactId', val)
          else updated.delete('impactId')
          return updated
        })
      }}
      options={rows.map((r, i) => ({ value: r.id, label: `Đánh giá ${i + 1} · ${readableTime(r.recordedAt)}` }))}
    />
    {pm&&!impactId&&<>
      <RgSelect
        label="Phiên bản tuyến trước"
        aria-label="Phiên bản tuyến trước"
        placeholder="Chọn phiên bản đã đọc từ máy chủ"
        value={previous}
        disabled={busy || locked}
        onValueChange={setPrevious}
        options={versions.map(v => ({ value: v.routeVersionId, label: `Phiên bản ${v.versionNo} · ${v.isCurrent ? 'Hiện hành' : 'Lịch sử'} · ${readableTime(v.effectiveFrom)}` }))}
      />
      <RgSelect
        label="Phiên bản tuyến mới"
        aria-label="Phiên bản tuyến mới"
        placeholder="Chọn phiên bản đã đọc từ máy chủ"
        value={next}
        disabled={busy || locked}
        onValueChange={setNext}
        options={versions.map(v => ({ value: v.routeVersionId, label: `Phiên bản ${v.versionNo} · ${v.isCurrent ? 'Hiện hành' : 'Lịch sử'} · ${readableTime(v.effectiveFrom)}` }))}
      />
      <p>Chỉ chọn phiên bản đã xác minh của cùng đoạn đường. Nguồn hiện có gồm tuyến hiện hành, tuyến đang xem và tham chiếu đánh giá đã lưu; chưa có API liệt kê toàn bộ lịch sử phiên bản.</p>
      {!busy&&versions.length<2&&<p role="status">Chưa có đủ hai phiên bản khác nhau từ nguồn máy chủ để tạo đánh giá. Có thể mở reference lịch sử đã có rồi đọc lại; không tạo dữ liệu mới tại đây.</p>}
      {!!missingVersions.length&&<p role="status">Có {missingVersions.length} tham chiếu không đọc được trong đoạn đường này (HTTP 404); đã loại khỏi lựa chọn.</p>}
    </>}

    {detail&&<><p>{detail.references?.length||0} đối tượng bị ảnh hưởng</p>{detail.references?.map((r,i)=><p key={`${r.kind}:${r.id}`}>{({FIELD_TASK:'Nhiệm vụ hiện trường',SURVEY_TASK:'Nhiệm vụ khảo sát',DEFECT:'Khiếm khuyết',PAVEMENT_LAYOUT:'Cấu hình tấm'} as Record<string,string>)[r.kind||'']||'Đối tượng'} {i+1} · {r.readiness==='PINNED_REFERENCE'?'Đã gắn tham chiếu':displayStatus(r.readiness)}</p>)}</>}
    {pm&&detail&&<>
      <RgSelect
        label="Nhiệm vụ bị ảnh hưởng"
        aria-label="Nhiệm vụ bị ảnh hưởng"
        placeholder="Chọn nhiệm vụ"
        value={task}
        disabled={busy || locked}
        onValueChange={setTask}
        options={tasks.map((r, i) => ({ value: r.id, label: `${r.kind === 'FIELD_TASK' ? 'Hiện trường' : 'Khảo sát'} ${i + 1}` }))}
      />
      <RgSelect
        label="Quyết định ảnh hưởng"
        aria-label="Quyết định ảnh hưởng"
        value={action}
        disabled={busy || locked}
        onValueChange={(v) => setAction(v as ImpactAction)}
        options={Object.entries(actions).map(([key, label]) => ({ value: key, label }))}
      />
      {!tasks.length&&<p>Không có nhiệm vụ thuộc phạm vi cho phép ghi quyết định.</p>}
    </>}
    {pm&&<>
      <RgInput
        label="Lý do"
        aria-label="Lý do đánh giá ảnh hưởng"
        value={reason}
        disabled={busy || locked}
        onValueChange={setReason}
      />
      {!locked&&<button type="button" disabled={busy||!reason.trim()||(impactId?!detail||!task:!section||!validVersions)} onClick={()=>void execute(impactId?'decision':'create')} className="rg-btn">{impactId?'Ghi nhận quyết định':'Tạo đánh giá ảnh hưởng'}</button>}{locked&&held&&<><button type="button" disabled={busy||held.rejected} onClick={()=>void execute('retry')} className="rg-btn">{held.receipt?'Đọc lại kết quả':held.rejected?'Yêu cầu đã bị từ chối':'Gửi lại đúng yêu cầu chưa rõ kết quả'}</button>{held.rejected&&<button type="button" disabled={busy} onClick={()=>void execute('revise')} className="rg-btn">Đối chiếu và sửa yêu cầu bị từ chối</button>}</>}</>}
    {decision&&<p role="status">Đã ghi nhận: {actions[decision.action]}. Việc thực hiện thay đổi được xử lý riêng.</p>}
    <details><summary>Chi tiết kỹ thuật</summary><pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">{JSON.stringify({impactId,section,versions,missingVersions,detail,decision,pending:held},null,2)}</pre></details>
    {busy&&<p role="status">Đang đọc hoặc ghi nhận kết quả…</p>}
    {error&&<><p role="alert">Không thể hoàn tất yêu cầu; giữ bản nhập và kết quả để đối chiếu.</p><details><summary>Chi tiết kỹ thuật</summary><p>{error}</p></details></>}
  </section>
}
