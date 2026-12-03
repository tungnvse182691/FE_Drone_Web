import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {isAxiosError} from 'axios'
import {useQuery} from '@tanstack/react-query'
import {useAuthStore} from '../../../store/authStore'
import {listHandoverDocuments,readHandoverFile,readHandoverContent,type HandoverDocumentRow} from '../../../api/services/handoverUploadService'
import {projectWarrantyService,type WarrantyInput,type WarrantySources} from '../../../api/services/projectWarrantyService'
import {exportError} from '../../../api/services/projectExportService'
import {CoverageDocumentUpload} from '../fast-track/CoverageDocumentUpload'
const empty={scope:'PROJECT' as WarrantyInput['scope'],roadSectionId:'',handoverDocumentId:'',sourceDocumentId:'',handoverDate:'',warrantyStartDate:'',warrantyEndDate:'',terms:''}

type HandoverRow = Pick<HandoverDocumentRow, 'id' | 'documentNo' | 'handoverDate' | 'fileId'>
type HandoverFile = Awaited<ReturnType<typeof readHandoverFile>>

async function handoverError(error: unknown) {
  if (!isAxiosError(error)) return exportError(error)
  const response = error.response
  let problem = response?.data
  if (problem instanceof Blob) {
    try { problem = JSON.parse(await problem.text()) } catch { problem = null }
  }
  const endpoint = `${error.config?.baseURL ?? ''}${error.config?.url ?? ''}`
  return [endpoint && `GET ${endpoint}`, response && `HTTP ${response.status}`,
    problem?.code || problem?.title || error.message,
    problem?.correlationId || response?.headers['x-correlation-id']].filter(Boolean).join(' · ')
}

function HandoverPdf({ fileId, documentNo, documentId, onRetry }: { fileId: string; documentNo?: string | null; documentId: string; onRetry: () => void }) {
  const [file, setFile] = useState<HandoverFile | null>(null)
  const [fileError, setFileError] = useState('')
  const [pdfError, setPdfError] = useState('')
  const [action, setAction] = useState<'view' | 'download' | null>(null)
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
    setAction(null)
  }

  useLayoutEffect(() => {
    const controller = new AbortController()
    readHandoverFile(fileId, controller.signal).then(metadata => {
      if (!controller.signal.aborted) setFile(metadata)
    }).catch(async error => {
      const message = await handoverError(error)
      if (!controller.signal.aborted) setFileError(message)
    })
    return () => { controller.abort(); releasePdf() }
  }, [fileId])

  const loadPdf = async (mode: 'view' | 'download') => {
    if (!file || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPdfError('')
    setAction(mode)
    try {
      const blob = await readHandoverContent(fileId, controller.signal)
      if (controller.signal.aborted) return
      if (mode === 'view') {
        const mime = blob.type.split(';')[0].toLowerCase()
        if (!['application/pdf', 'application/octet-stream'].includes(mime) ||
            !(await blob.slice(0, 1024).text()).includes('%PDF-')) throw new Error('Tệp trả về không phải PDF hợp lệ.')
        if (controller.signal.aborted) return
        const pdf = mime === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' })
        objectUrl.current = URL.createObjectURL(pdf)
        setPdfUrl(objectUrl.current)
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        const name = file.originalName?.trim() || documentNo?.trim().replace(/[<>:"/\\|?*]/g, '-') || documentId
        const extension = file.mediaType === 'application/pdf' ? '.pdf'
          : file.mediaType === 'image/png' ? '.png' : file.mediaType === 'image/jpeg' ? '.jpg' : ''
        link.download = file.originalName?.trim() || (extension && !name.toLowerCase().endsWith(extension) ? name + extension : name)
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 0)
      }
    } catch (error) {
      const message = await handoverError(error)
      if (!controller.signal.aborted) setPdfError(message)
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setAction(null)
      }
    }
  }

  return <>
    {fileError ? <div>
      <p role="alert" className="text-rose-700 break-words">Không đọc được thông tin tệp. {fileError}</p>
      <button type="button" className="rg-btn" onClick={onRetry}>Thử lại thông tin tệp</button>
    </div>
      : !file ? <p role="status">Đang đọc thông tin tệp…</p>
      : <p className="text-slate-600 break-words">
        {file.originalName && `${file.originalName} · `}{file.mediaType || 'Chưa có định dạng'}{typeof file.sizeBytes === 'number' && ` · ${file.sizeBytes.toLocaleString('vi-VN')} byte`}
      </p>}
    {file && <div className="flex flex-wrap gap-2">
      {pdfUrl
        ? <button type="button" className="rg-btn" onClick={closePdf}>Đóng biên bản PDF</button>
        : <button type="button" className="rg-btn" disabled={!!action} onClick={() => void loadPdf('view')}>
          {action === 'view' ? 'Đang tải biên bản PDF…' : 'Xem biên bản PDF'}
        </button>}
      <button type="button" className="rg-btn" disabled={!!action} onClick={() => void loadPdf('download')}>
        {action === 'download' ? 'Đang tải tệp gốc…' : 'Tải tệp gốc'}
      </button>
    </div>}
    {pdfError && <p role="alert" className="text-rose-700 break-words">Không tải được biên bản PDF. {pdfError}</p>}
    {pdfUrl && <iframe title="Biên bản bàn giao PDF" src={pdfUrl} className="h-96 w-full rounded-lg border border-slate-200" />}
  </>
}

function OriginalHandover({ projectId, reload, supervisor, coverage, coverageError, onRetry }: {
  projectId: string
  reload: number
  supervisor: boolean
  coverage: WarrantySources['coverage'] | undefined
  coverageError: string
  onRetry: () => void
}) {
  const [inventory, setInventory] = useState<HandoverDocumentRow[] | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [inventoryError, setInventoryError] = useState('')

  useLayoutEffect(() => {
    if (!supervisor) return
    const controller = new AbortController()
    setInventory(null)
    setInventoryError('')
    listHandoverDocuments(projectId, controller.signal).then(items => {
      if (!controller.signal.aborted) setInventory(items)
    }).catch(async error => {
      const message = await handoverError(error)
      if (!controller.signal.aborted) setInventoryError(message)
    })
    return () => controller.abort()
  }, [projectId, reload, supervisor])

  const rows: HandoverRow[] | null = supervisor ? inventory : coverage?.sources
    .filter(row => row.kind === 'HANDOVER')
    .map(row => ({ id: row.id, handoverDate: row.from, fileId: row.fileId ?? null })) ?? null
  const listError = supervisor ? inventoryError : coverageError
  const selected = rows?.find(row => row.id === selectedId) ?? rows?.[0]
  const label = (row: HandoverRow) => `${row.documentNo || row.id} · ${row.handoverDate || 'Chưa có ngày bàn giao'}`

  return <div aria-label="Biên bản bàn giao gốc" className="space-y-2 text-xs">
    <p className="font-bold text-slate-700">Biên bản bàn giao gốc</p>
    {listError ? <div>
      <p role="alert" className="text-rose-700 break-words">Không đọc được hồ sơ bàn giao. {listError}</p>
      <button type="button" className="rg-btn" onClick={onRetry}>Thử lại hồ sơ bàn giao</button>
    </div>
      : rows === null ? <p role="status">Đang đọc hồ sơ bàn giao…</p>
      : !rows.length ? <p>{supervisor ? 'Chưa có hồ sơ bàn giao' : 'Chưa có nguồn bàn giao đủ điều kiện'}</p>
      : rows.length === 1 ? <p className="break-words">{label(rows[0])}</p>
      : <select aria-label="Chọn hồ sơ bàn giao" className="rg-field w-full" value={selected?.id}
        onChange={event => setSelectedId(event.target.value)}>
        {rows.map(row => <option key={row.id} value={row.id}>{label(row)}</option>)}
      </select>}
    {selected && !selected.fileId && <p>Chưa có tệp đính kèm</p>}
    {selected?.fileId && !listError && <HandoverPdf key={`${reload}:${selected.id}:${selected.fileId}`}
      fileId={selected.fileId} documentNo={selected.documentNo} documentId={selected.id} onRetry={onRetry} />}
  </div>
}

export function ProjectWarrantyCard({projectId,onOpenCoverage}:{projectId:string;onOpenCoverage:()=>void}){
  const auth=useAuthStore(),scope=`${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}:${projectId}`,latest=useRef(scope);latest.current=scope
  const [reload,setReload]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[ack,setAck]=useState(false),[form,setForm]=useState(empty)
  const [work, setWork] = useState<Pick<WarrantySources, 'warranties' | 'roads'> | null>(null)
  const [coverage, setCoverage] = useState<WarrantySources['coverage']>()
  const [workError, setWorkError] = useState('')
  const [coverageError, setCoverageError] = useState('')
  const coverageGeneration = useRef(0)
  const supervisor = auth.user?.role === 'SUPERVISOR'
  const retrySources = () => setReload(n => n + 1)
  let held:ReturnType<typeof projectWarrantyService.pending>=null,journalError=''
  try{held=projectWarrantyService.pending(projectId)}catch(e){journalError=exportError(e)}
  useEffect(()=>{setOpen(false);setForm(empty);setAck(false);setNotice('');setError('');setBusy(false);let pending:typeof held=null;try{pending=projectWarrantyService.pending(projectId)}catch(e){setError(exportError(e))}if(pending){const b=pending.body;setForm({scope:b.scope,roadSectionId:b.roadSectionId||'',handoverDocumentId:b.handoverDocumentId||'NONE',sourceDocumentId:b.sourceDocumentId,handoverDate:b.handoverDate,warrantyStartDate:b.warrantyStartDate,warrantyEndDate:b.warrantyEndDate,terms:b.terms||''});setOpen(true)}},[scope])
  useLayoutEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const generation = coverageGeneration.current
    setWork(null)
    setCoverage(undefined)
    setWorkError('')
    setCoverageError('')
    setLoading(true)
    const report = async (error: unknown, setMessage: (message: string) => void) => {
      const message = await handoverError(error)
      if (!signal.aborted) setMessage(message)
    }
    void Promise.all([
      projectWarrantyService.readWorkPackage(projectId, signal).then(result => {
        if (!signal.aborted) setWork(result)
      }).catch(error => report(error, setWorkError)),
      projectWarrantyService.readCoverage(projectId, signal).then(result => {
        if (!signal.aborted && generation === coverageGeneration.current) setCoverage(result)
      }).catch(error => report(error, message => {
        if (generation === coverageGeneration.current) setCoverageError(message)
      })),
    ]).finally(() => {
      if (!signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [scope, projectId, reload])
  const files=coverage?.sources.filter(r=>r.kind==='MAINTENANCE_BASIS')||[],handovers=[...new Set([...(work?.warranties.map(w=>w.handoverDocumentId)||[]),...(coverage?.sources.filter(r=>r.kind==='HANDOVER').map(r=>r.id)||[])].filter(Boolean))]
  const sourceFileId = files.find(row => row.fileId === form.sourceDocumentId)?.fileId
  const sourceFile = useQuery({
    queryKey: ['file-metadata', auth.authEpoch, sourceFileId],
    enabled: open && supervisor && !!sourceFileId,
    queryFn: ({ signal }) => readHandoverFile(sourceFileId!, signal),
    staleTime: 30_000,
    retry: false,
  })
  const change=(field:keyof typeof empty,value:string)=>{setError('');setForm(old=>({...old,[field]:value,...(field==='scope'?{roadSectionId:''}:{})}))}
  const input=():WarrantyInput=>({scope:form.scope,roadSectionId:form.scope==='PROJECT'?null:form.roadSectionId,handoverDocumentId:form.handoverDocumentId==='NONE'?null:form.handoverDocumentId,sourceDocumentId:form.sourceDocumentId,handoverDate:form.handoverDate,warrantyStartDate:form.warrantyStartDate,warrantyEndDate:form.warrantyEndDate,terms:form.terms.trim()||null})
  const ready=!!held || !loading && !!work && !!coverage && !!form.handoverDocumentId && !!form.sourceDocumentId && !!form.handoverDate && !!form.warrantyStartDate && !!form.warrantyEndDate && form.handoverDate<=form.warrantyStartDate && form.warrantyStartDate<=form.warrantyEndDate && (form.scope==='PROJECT'||!!form.roadSectionId)
  const submit=async(e:React.FormEvent)=>{e.preventDefault();if(busy || !ready || !held?.receipt&&!ack)return;const start=scope;setBusy(true);setError('');try{let body=input();if(held){const {operationId,status,retainedValue,...original}=held.body;body=original}await projectWarrantyService.create(projectId,body);if(latest.current!==start)return;setNotice('Đã GET xác nhận hồ sơ bảo hành hiệu lực đúng tệp và ngày. Chưa xác nhận độ phủ hoặc cấp quyền thi công.');setOpen(false);setReload(n=>n+1)}catch(e){if(latest.current===start)setError(exportError(e))}finally{if(latest.current===start)setBusy(false)}}
  const control='mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs'
  return <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 font-body"><h2 className="font-bold text-base text-slate-900">Tài liệu, bàn giao &amp; bảo hành</h2>
    {loading && <p role="status" className="text-xs text-slate-600">Đang đọc hồ sơ nguồn…</p>}
    {coverage && <p className="text-xs text-slate-600">{`Có ${files.length} tệp căn cứ, ${coverage.sources.filter(r=>r.kind==='HANDOVER').length} hồ sơ bàn giao đủ nguồn, ${coverage.sources.filter(r=>r.kind==='WARRANTY').length} nguồn bảo hành hiệu lực.`}</p>}
    {work?.warranties.map((w,i)=><p key={w.warrantyId} className="text-xs text-slate-600">Hồ sơ bảo hành {i+1} · {w.scope==='ROAD_SECTION'?'Theo tuyến':'Theo hồ sơ'} · {w.status||'Chưa có trạng thái'} · Bàn giao {w.handoverDate||'Chưa có ngày'} · {w.warrantyStartDate||'Chưa quy định'} đến {w.warrantyEndDate||'Chưa quy định'}</p>)}
    {(supervisor || auth.user?.role === 'PROJECT_MANAGER') && <OriginalHandover key={scope} projectId={projectId}
      reload={reload} supervisor={supervisor} coverage={coverage} coverageError={coverageError} onRetry={retrySources} />}
    {supervisor && <CoverageDocumentUpload key={scope} projectId={projectId} onUploaded={({ coverage }) => {
      if (latest.current !== scope) return
      coverageGeneration.current++
      setCoverage(coverage)
      setCoverageError('')
    }} />}
    <div className="flex gap-2 flex-wrap text-xs"><button type="button" onClick={onOpenCoverage} className="rg-btn">Mở độ phủ &amp; Điều phối nhanh</button>{auth.user?.role==='SUPERVISOR' && <button type="button" onClick={()=>setOpen(v=>!v)} className="rg-btn text-[#8C6D1F] font-semibold">{held?'Đối chiếu bảo hành đang chờ':'Lập bảo hành hiệu lực'}</button>}</div>
    {workError && <p role="alert" className="text-xs text-rose-700 break-words">Không đọc được hồ sơ bảo hành. {workError}</p>}
    {supervisor && coverageError && <p role="alert" className="text-xs text-rose-700 break-words">Không đọc được hồ sơ độ phủ. {coverageError}</p>}
    {(workError || (supervisor && coverageError)) && <button type="button" className="rg-btn" onClick={retrySources}>Thử lại nguồn hồ sơ</button>}
    {notice && <p role="status" className="text-xs text-emerald-800">{notice}</p>}{(error||journalError) && <p role="alert" className="text-xs text-rose-700">{error||journalError}</p>}
    {open && auth.user?.role==='SUPERVISOR' && <form onSubmit={submit} className="space-y-3 border-t pt-3 text-xs"><p className="text-slate-500">Tạo hồ sơ ACTIVE khi hồ sơ đã có hiệu lực. API này tạm dùng Bearer đúng tài khoản Sup ở dev/test; không hỗ trợ WebSession production.</p><fieldset disabled={busy||!!held} className="space-y-3">
      <label className="block">Phạm vi bảo hành<select aria-label="Phạm vi bảo hành" value={form.scope} onChange={e=>change('scope',e.target.value)} className={control}><option value="PROJECT">Dự án</option><option value="ROAD_SECTION">Một tuyến</option></select></label>
      {form.scope==='ROAD_SECTION' && <label className="block">Tuyến bảo hành<select aria-label="Tuyến bảo hành" required value={form.roadSectionId} onChange={e=>change('roadSectionId',e.target.value)} className={control}><option value="">Chọn tuyến từ hồ sơ</option>{work?.roads.map(r=><option key={r.roadSectionId} value={r.roadSectionId}>{r.code}{r.name?` — ${r.name}`:''}</option>)}</select></label>}
      <label className="block">Hồ sơ bàn giao<select aria-label="Bàn giao của bảo hành" required value={form.handoverDocumentId} onChange={e=>change('handoverDocumentId',e.target.value)} className={control}><option value="">Chọn tham chiếu hồ sơ</option><option value="NONE">Chưa gắn hồ sơ bàn giao — chưa đủ độ phủ</option>{handovers.map((id,i)=><option key={id} value={id!}>Bàn giao đã đọc {i+1}</option>)}</select></label>
      <label className="block">Tệp căn cứ<select aria-label="Tệp nguồn bảo hành" required value={form.sourceDocumentId} onChange={e=>change('sourceDocumentId',e.target.value)} className={control}><option value="">{files.length?'Chọn tệp đã đọc':'Tải tệp căn cứ rồi đọc lại nguồn'}</option>{files.map((r,i)=><option key={r.id} value={r.fileId}>Tệp căn cứ {i+1} · {r.provenance==='TEST_ONLY'?'Thử nghiệm':'Chưa xác minh ngoài thực tế'}</option>)}</select></label>
      {sourceFile.data?.originalName && <p className="break-all">{sourceFile.data.originalName}</p>}
      {sourceFile.error && <p role="alert" className="text-rose-700">{exportError(sourceFile.error)}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">{(['handoverDate','warrantyStartDate','warrantyEndDate'] as const).map((field,i)=><label key={field}>{['Ngày bàn giao','Bắt đầu bảo hành','Kết thúc bảo hành'][i]}<input aria-label={['Ngày bàn giao bảo hành','Ngày bắt đầu bảo hành','Ngày kết thúc bảo hành'][i]} required type="date" value={form[field]} onChange={e=>change(field,e.target.value)} className={control}/></label>)}</div>
      {form.warrantyStartDate&&form.handoverDate&&form.warrantyStartDate<form.handoverDate && <p role="alert" className="text-rose-700">Bắt đầu bảo hành không được trước bàn giao.</p>}{form.warrantyEndDate&&form.warrantyStartDate&&form.warrantyEndDate<form.warrantyStartDate && <p role="alert" className="text-rose-700">Kết thúc không được trước bắt đầu bảo hành.</p>}
      <label className="block">Điều khoản (tùy chọn)<textarea aria-label="Điều khoản bảo hành" value={form.terms} maxLength={2000} onChange={e=>change('terms',e.target.value)} className={control}/></label>
    </fieldset><label className="flex gap-2"><input type="checkbox" aria-label="Xác nhận hồ sơ bảo hành hiệu lực" checked={ack} onChange={e=>setAck(e.target.checked)}/>Tôi đối chiếu hồ sơ và xác nhận tạo bảo hành hiệu lực; không đồng nghĩa đã được thi công.</label><button disabled={busy||!ready||(!held?.receipt&&!ack)||!!journalError} className="rg-btn font-semibold text-[#8C6D1F] disabled:opacity-40">{busy?'Đang đối chiếu…':held?'Đối chiếu bảo hành đã gửi':'Tạo hồ sơ bảo hành hiệu lực'}</button></form>}
  </section>
}
