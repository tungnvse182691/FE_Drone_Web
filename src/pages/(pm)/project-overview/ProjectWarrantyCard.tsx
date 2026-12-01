import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useAuthStore} from '../../../store/authStore'
import {apiClient} from '../../../api/client'
import {listHandoverDocuments,type HandoverDocumentRow} from '../../../api/services/handoverUploadService'
import {projectWarrantyService,type WarrantyInput,type WarrantySources} from '../../../api/services/projectWarrantyService'
import {exportError} from '../../../api/services/projectExportService'
import {CoverageDocumentUpload} from '../fast-track/CoverageDocumentUpload'
const empty={scope:'PROJECT' as WarrantyInput['scope'],roadSectionId:'',handoverDocumentId:'',sourceDocumentId:'',handoverDate:'',warrantyStartDate:'',warrantyEndDate:'',terms:''}

function OriginalHandover({ projectId, reload }: { projectId: string; reload: number }) {
  const [rows, setRows] = useState<HandoverDocumentRow[] | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [listError, setListError] = useState('')
  const [pdfError, setPdfError] = useState('')
  const [opening, setOpening] = useState(false)
  const [pdfUrl, setPdfUrl] = useState('')
  const request = useRef<AbortController | null>(null)
  const objectUrl = useRef('')

  const releasePdf = () => {
    request.current?.abort()
    request.current = null
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = ''
  }
  const closePdf = () => {
    releasePdf()
    setPdfUrl('')
    setPdfError('')
    setOpening(false)
  }

  useLayoutEffect(() => {
    const controller = new AbortController()
    closePdf()
    setRows(null)
    setListError('')
    listHandoverDocuments(projectId, controller.signal).then(items => {
      if (controller.signal.aborted) return
      setRows(items)
      setSelectedId(previous => items.some(item => item.id === previous) ? previous : items[0]?.id ?? '')
    }).catch(error => {
      if (!controller.signal.aborted) setListError(exportError(error))
    })
    return () => { controller.abort(); releasePdf() }
  }, [projectId, reload])

  const selected = rows?.find(row => row.id === selectedId)
  const openPdf = async () => {
    if (!selected?.fileId || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPdfError('')
    setOpening(true)
    try {
      const { data } = await apiClient.get<Blob>(`/files/${encodeURIComponent(selected.fileId)}/content`, {
        responseType: 'blob', signal: controller.signal,
      })
      if (controller.signal.aborted) return
      const mime = data.type.split(';')[0].toLowerCase()
      if (!['application/pdf', 'application/octet-stream'].includes(mime) ||
          !(await data.slice(0, 1024).text()).includes('%PDF-')) throw new Error('Tệp trả về không phải PDF hợp lệ.')
      if (controller.signal.aborted) return
      objectUrl.current = URL.createObjectURL(mime === 'application/pdf' ? data : new Blob([data], { type: 'application/pdf' }))
      setPdfUrl(objectUrl.current)
    } catch (error) {
      if (!controller.signal.aborted) setPdfError(exportError(error))
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setOpening(false)
      }
    }
  }

  const label = (row: HandoverDocumentRow) => `${row.documentNo || 'Chưa có số hiệu'} · ${row.handoverDate || 'Chưa có ngày bàn giao'}`
  return <div aria-label="Biên bản bàn giao gốc" className="space-y-2 text-xs">
    <p className="font-bold text-slate-700">Biên bản bàn giao gốc</p>
    {listError ? <p role="alert" className="text-rose-700">Không đọc được hồ sơ bàn giao. {listError}</p>
      : rows === null ? <p role="status">Đang đọc hồ sơ bàn giao…</p>
      : !rows.length ? <p>Chưa có hồ sơ bàn giao</p>
      : rows.length === 1 ? <p>{label(rows[0])}</p>
      : <select aria-label="Chọn hồ sơ bàn giao" className="rg-field w-full" value={selectedId} onChange={event => {
        closePdf()
        setSelectedId(event.target.value)
      }}>{rows.map(row => <option key={row.id} value={row.id}>{label(row)}</option>)}</select>}
    {selected && !selected.fileId && <p>Chưa có tệp đính kèm</p>}
    {selected?.fileId && !pdfUrl && <button type="button" className="rg-btn" disabled={opening} onClick={() => void openPdf()}>
      {opening ? 'Đang tải biên bản PDF…' : 'Xem biên bản PDF'}
    </button>}
    {pdfError && <p role="alert" className="text-rose-700">Không mở được biên bản PDF. {pdfError}</p>}
    {pdfUrl && <>
      <button type="button" className="rg-btn" onClick={closePdf}>Đóng biên bản PDF</button>
      <iframe title="Biên bản bàn giao PDF" src={pdfUrl} className="h-96 w-full rounded-lg border border-slate-200" />
    </>}
  </div>
}

export function ProjectWarrantyCard({projectId,onOpenCoverage}:{projectId:string;onOpenCoverage:()=>void}){
  const auth=useAuthStore(),scope=`${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}:${projectId}`,latest=useRef(scope);latest.current=scope
  const [sources,setSources]=useState<WarrantySources|null>(null),[reload,setReload]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[ack,setAck]=useState(false),[form,setForm]=useState(empty)
  let held:ReturnType<typeof projectWarrantyService.pending>=null,journalError=''
  try{held=projectWarrantyService.pending(projectId)}catch(e){journalError=exportError(e)}
  useEffect(()=>{setOpen(false);setForm(empty);setAck(false);setNotice('');setError('');setBusy(false);let pending:typeof held=null;try{pending=projectWarrantyService.pending(projectId)}catch(e){setError(exportError(e))}if(pending){const b=pending.body;setForm({scope:b.scope,roadSectionId:b.roadSectionId||'',handoverDocumentId:b.handoverDocumentId||'NONE',sourceDocumentId:b.sourceDocumentId,handoverDate:b.handoverDate,warrantyStartDate:b.warrantyStartDate,warrantyEndDate:b.warrantyEndDate,terms:b.terms||''});setOpen(true)}},[scope])
  useEffect(()=>{const c=new AbortController();setSources(null);setLoading(true);projectWarrantyService.read(projectId,c.signal).then(r=>{if(!c.signal.aborted)setSources(r)}).catch(e=>{if(!c.signal.aborted)setError(exportError(e))}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()},[scope,reload])
  const files=sources?.coverage.sources.filter(r=>r.kind==='MAINTENANCE_BASIS')||[],handovers=[...new Set([...(sources?.warranties.map(w=>w.handoverDocumentId)||[]),...(sources?.coverage.sources.filter(r=>r.kind==='HANDOVER').map(r=>r.id)||[])].filter(Boolean))]
  const change=(field:keyof typeof empty,value:string)=>{setError('');setForm(old=>({...old,[field]:value,...(field==='scope'?{roadSectionId:''}:{})}))}
  const input=():WarrantyInput=>({scope:form.scope,roadSectionId:form.scope==='PROJECT'?null:form.roadSectionId,handoverDocumentId:form.handoverDocumentId==='NONE'?null:form.handoverDocumentId,sourceDocumentId:form.sourceDocumentId,handoverDate:form.handoverDate,warrantyStartDate:form.warrantyStartDate,warrantyEndDate:form.warrantyEndDate,terms:form.terms.trim()||null})
  const ready=!!held || !loading && !!sources && !!form.handoverDocumentId && !!form.sourceDocumentId && !!form.handoverDate && !!form.warrantyStartDate && !!form.warrantyEndDate && form.handoverDate<=form.warrantyStartDate && form.warrantyStartDate<=form.warrantyEndDate && (form.scope==='PROJECT'||!!form.roadSectionId)
  const submit=async(e:React.FormEvent)=>{e.preventDefault();if(busy || !ready || !held?.receipt&&!ack)return;const start=scope;setBusy(true);setError('');try{let body=input();if(held){const {operationId,status,retainedValue,...original}=held.body;body=original}const result=await projectWarrantyService.create(projectId,body);if(latest.current!==start)return;setSources(result.sources);setNotice('Đã GET xác nhận hồ sơ bảo hành hiệu lực đúng tệp và ngày. Chưa xác nhận độ phủ hoặc cấp quyền thi công.');setOpen(false);setReload(n=>n+1)}catch(e){if(latest.current===start)setError(exportError(e))}finally{if(latest.current===start)setBusy(false)}}
  const control='mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs'
  return <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 font-body"><h2 className="font-bold text-base text-slate-900">Tài liệu, bàn giao &amp; bảo hành</h2><p className="text-xs text-slate-600">{loading?'Đang đọc hồ sơ nguồn…':`Có ${files.length} tệp căn cứ, ${sources?.coverage.sources.filter(r=>r.kind==='HANDOVER').length||0} hồ sơ bàn giao đủ nguồn, ${sources?.coverage.sources.filter(r=>r.kind==='WARRANTY').length||0} nguồn bảo hành hiệu lực.`}</p>
    {sources?.warranties.map((w,i)=><p key={w.warrantyId} className="text-xs text-slate-600">Hồ sơ bảo hành {i+1} · {w.scope==='ROAD_SECTION'?'Theo tuyến':'Theo hồ sơ'} · {w.status||'Chưa có trạng thái'} · Bàn giao {w.handoverDate||'Chưa có ngày'} · {w.warrantyStartDate||'Chưa quy định'} đến {w.warrantyEndDate||'Chưa quy định'}</p>)}
    {auth.user?.role==='SUPERVISOR' && <OriginalHandover key={scope} projectId={projectId} reload={reload}/>}
    <CoverageDocumentUpload projectId={projectId} showHint={false} onUploaded={()=>setReload(n=>n+1)}/>
    <div className="flex gap-2 flex-wrap text-xs"><button type="button" onClick={()=>{setError('');setReload(n=>n+1)}} className="rg-btn">Đọc lại hồ sơ</button><button type="button" onClick={onOpenCoverage} className="rg-btn">Mở độ phủ &amp; Điều phối nhanh</button>{auth.user?.role==='SUPERVISOR' && <button type="button" onClick={()=>setOpen(v=>!v)} className="rg-btn text-[#8C6D1F] font-semibold">{held?'Đối chiếu bảo hành đang chờ':'Lập bảo hành hiệu lực'}</button>}</div>
    {notice && <p role="status" className="text-xs text-emerald-800">{notice}</p>}{(error||journalError) && <p role="alert" className="text-xs text-rose-700">{error||journalError}</p>}
    {open && auth.user?.role==='SUPERVISOR' && <form onSubmit={submit} className="space-y-3 border-t pt-3 text-xs"><p className="text-slate-500">Tạo hồ sơ ACTIVE khi hồ sơ đã có hiệu lực. API này tạm dùng Bearer đúng tài khoản Sup ở dev/test; không hỗ trợ WebSession production.</p><fieldset disabled={busy||!!held} className="space-y-3">
      <label className="block">Phạm vi bảo hành<select aria-label="Phạm vi bảo hành" value={form.scope} onChange={e=>change('scope',e.target.value)} className={control}><option value="PROJECT">Dự án</option><option value="ROAD_SECTION">Một tuyến</option></select></label>
      {form.scope==='ROAD_SECTION' && <label className="block">Tuyến bảo hành<select aria-label="Tuyến bảo hành" required value={form.roadSectionId} onChange={e=>change('roadSectionId',e.target.value)} className={control}><option value="">Chọn tuyến từ hồ sơ</option>{sources?.roads.map(r=><option key={r.roadSectionId} value={r.roadSectionId}>{r.code}{r.name?` — ${r.name}`:''}</option>)}</select></label>}
      <label className="block">Hồ sơ bàn giao<select aria-label="Bàn giao của bảo hành" required value={form.handoverDocumentId} onChange={e=>change('handoverDocumentId',e.target.value)} className={control}><option value="">Chọn tham chiếu hồ sơ</option><option value="NONE">Chưa gắn hồ sơ bàn giao — chưa đủ độ phủ</option>{handovers.map((id,i)=><option key={id} value={id!}>Bàn giao đã đọc {i+1}</option>)}</select></label>
      <label className="block">Tệp căn cứ<select aria-label="Tệp nguồn bảo hành" required value={form.sourceDocumentId} onChange={e=>change('sourceDocumentId',e.target.value)} className={control}><option value="">{files.length?'Chọn tệp đã đọc':'Tải tệp căn cứ rồi đọc lại nguồn'}</option>{files.map((r,i)=><option key={r.id} value={r.fileId}>Tệp căn cứ {i+1} · {r.provenance==='TEST_ONLY'?'Thử nghiệm':'Chưa xác minh ngoài thực tế'}</option>)}</select></label>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">{(['handoverDate','warrantyStartDate','warrantyEndDate'] as const).map((field,i)=><label key={field}>{['Ngày bàn giao','Bắt đầu bảo hành','Kết thúc bảo hành'][i]}<input aria-label={['Ngày bàn giao bảo hành','Ngày bắt đầu bảo hành','Ngày kết thúc bảo hành'][i]} required type="date" value={form[field]} onChange={e=>change(field,e.target.value)} className={control}/></label>)}</div>
      {form.warrantyStartDate&&form.handoverDate&&form.warrantyStartDate<form.handoverDate && <p role="alert" className="text-rose-700">Bắt đầu bảo hành không được trước bàn giao.</p>}{form.warrantyEndDate&&form.warrantyStartDate&&form.warrantyEndDate<form.warrantyStartDate && <p role="alert" className="text-rose-700">Kết thúc không được trước bắt đầu bảo hành.</p>}
      <label className="block">Điều khoản (tùy chọn)<textarea aria-label="Điều khoản bảo hành" value={form.terms} maxLength={2000} onChange={e=>change('terms',e.target.value)} className={control}/></label>
    </fieldset><label className="flex gap-2"><input type="checkbox" aria-label="Xác nhận hồ sơ bảo hành hiệu lực" checked={ack} onChange={e=>setAck(e.target.checked)}/>Tôi đối chiếu hồ sơ và xác nhận tạo bảo hành hiệu lực; không đồng nghĩa đã được thi công.</label><button disabled={busy||!ready||(!held?.receipt&&!ack)||!!journalError} className="rg-btn font-semibold text-[#8C6D1F] disabled:opacity-40">{busy?'Đang đối chiếu…':held?'Đối chiếu bảo hành đã gửi':'Tạo hồ sơ bảo hành hiệu lực'}</button></form>}
  </section>
}
