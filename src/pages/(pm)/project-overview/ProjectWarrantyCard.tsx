import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {isAxiosError} from 'axios'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {useAuthStore} from '../../../store/authStore'
import {listHandoverDocuments,readHandoverFile,readHandoverContent,type HandoverDocumentRow} from '../../../api/services/handoverUploadService'
import {projectWarrantyService,warrantyHandovers,type WarrantyInput,type WarrantySources} from '../../../api/services/projectWarrantyService'
import {refreshProjectFacts} from '../../../api/services/projectQueries'
import {projectClosureQuery} from '../projects/projectClosureQuery'
import {exportError} from '../../../api/services/projectExportService'
import {CoverageDocumentUpload} from '../fast-track/CoverageDocumentUpload'
import {surveyWarrantyKey} from '../surveys/surveyMissionQuery'
import {RgCheckbox, RgDatePicker, RgSelect, RgTextarea} from '../../../components/ui/FormControls'
import {Pill} from '../../../components/ui/PanelKit'
import {extractServerFieldErrors, type FieldErrorMap} from '../../../utils/serverValidation'
const empty={scope:'PROJECT' as WarrantyInput['scope'],roadSectionId:'',handoverDocumentId:'',warrantyStartDate:'',warrantyEndDate:'',terms:''}

const WARRANTY_STATUS_LABEL: Record<string, { label: string; tone: 'ok' | 'info' | 'warn' | 'bad' | 'neutral' }> = {
  ACTIVE: { label: 'Đang hiệu lực', tone: 'ok' },
  PLANNED: { label: 'Đã lập kế hoạch', tone: 'info' },
  SUSPENDED: { label: 'Tạm dừng', tone: 'warn' },
  EXPIRED: { label: 'Hết hiệu lực', tone: 'neutral' },
}

const WARRANTY_SCOPE_LABEL: Record<string, string> = {
  PROJECT: 'Toàn dự án',
  ROAD_SECTION: 'Theo tuyến',
  CONTRACT_ITEM: 'Theo hạng mục',
  OTHER: 'Phạm vi khác',
}

function formatViDate(value?: string | null): string {
  if (!value) return 'Chưa có ngày'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value
}

function formatFileSize(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`
}

function formatMediaType(mediaType?: string | null): string {
  if (!mediaType) return ''
  const lower = mediaType.toLowerCase()
  if (lower === 'application/pdf') return 'PDF'
  if (lower === 'image/png') return 'PNG'
  if (lower === 'image/jpeg' || lower === 'image/jpg') return 'JPEG'
  return mediaType
}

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
      <p role="alert" className="text-[var(--danger)] break-words">Không đọc được thông tin tệp. {fileError}</p>
      <button type="button" className="rg-btn" onClick={onRetry}>Thử lại thông tin tệp</button>
    </div>
      : !file ? <p role="status" className="text-[var(--text-muted)]">Đang đọc thông tin tệp…</p>
      : <p className="text-[var(--text-secondary)] break-words">
        {[file.originalName || 'Tài liệu đính kèm', formatMediaType(file.mediaType), formatFileSize(file.sizeBytes)].filter(Boolean).join(' · ')}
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
    {pdfError && <p role="alert" className="text-[var(--danger)] break-words">Không tải được biên bản PDF. {pdfError}</p>}
    {pdfUrl && <iframe title="Biên bản bàn giao PDF" src={pdfUrl} className="h-96 w-full rounded-lg border border-[var(--border)]" />}
  </>
}

function OriginalHandover({ projectId, reload, supervisor, coverage, coverageError, onRetry, warrantyHandover }: {
  projectId: string
  reload: number
  supervisor: boolean
  coverage: WarrantySources['coverage'] | undefined
  coverageError: string
  onRetry: () => void
  warrantyHandover?: ReturnType<typeof warrantyHandovers>[number]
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
  const selected = warrantyHandover
    ? rows?.find(row => row.id === warrantyHandover.id && row.fileId === warrantyHandover.fileId) ??
      { id: warrantyHandover.id, fileId: warrantyHandover.fileId, handoverDate: warrantyHandover.date }
    : rows?.find(row => row.id === selectedId) ?? rows?.[0]
  const label = (row: HandoverRow) => {
    const title = row.documentNo?.trim() || `Biên bản bàn giao #${row.id.slice(0, 8)}`
    return `${title} · Ngày bàn giao: ${formatViDate(row.handoverDate)}`
  }

  return <div aria-label="Biên bản bàn giao gốc" className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
    <p className="font-semibold text-[var(--foreground)]">Biên bản bàn giao gốc</p>
    {listError ? <div className="space-y-1.5">
      <p role="alert" className="text-[var(--danger)] break-words">Không đọc được hồ sơ bàn giao. {listError}</p>
      <button type="button" className="rg-btn" onClick={onRetry}>Thử lại hồ sơ bàn giao</button>
    </div>
      : rows === null ? <p role="status" className="text-[var(--text-muted)]">Đang đọc hồ sơ bàn giao…</p>
      : !rows.length ? <p className="text-[var(--text-muted)]">{supervisor ? 'Chưa có hồ sơ bàn giao' : 'Chưa có nguồn bàn giao đủ điều kiện'}</p>
      : warrantyHandover && selected ? <p className="break-words font-medium text-[var(--foreground)]" title={selected.id}>{label(selected)}</p>
      : rows.length === 1 ? <p className="break-words font-medium text-[var(--foreground)]" title={rows[0].id}>{label(rows[0])}</p>
      : (
        <RgSelect
          hideLabel
          label="Chọn hồ sơ bàn giao"
          value={selected?.id ?? ''}
          onValueChange={setSelectedId}
          options={rows.map(row => ({ value: row.id, label: label(row) }))}
        />
      )}
    {selected && !selected.fileId && <p>Chưa có tệp đính kèm</p>}
    {selected?.fileId && !listError && <HandoverPdf key={`${reload}:${selected.id}:${selected.fileId}`}
      fileId={selected.fileId} documentNo={selected.documentNo} documentId={selected.id} onRetry={onRetry} />}
  </div>
}

export function ProjectWarrantyCard({projectId,onOpenCoverage}:{projectId:string;onOpenCoverage:()=>void}){
  const authUser=useAuthStore((s)=>s.user),authEpoch=useAuthStore((s)=>s.authEpoch),auth={user:authUser,authEpoch},scope=`${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}:${projectId}`,latest=useRef(scope);latest.current=scope
  const queryClient = useQueryClient()
  const [reload,setReload]=useState(0),[error,setError]=useState(''),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[form,setForm]=useState(empty)
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'roadSectionId' | 'handoverDocumentId' | 'warrantyStartDate' | 'warrantyEndDate' | 'terms'>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [reviewedSource, setReviewedSource] = useState('')
  const [workError, setWorkError] = useState('')
  const [coverageError, setCoverageError] = useState('')
  const coverageGeneration = useRef(0)
  const supervisor = auth.user?.role === 'SUPERVISOR'
  let held:ReturnType<typeof projectWarrantyService.pending>=null,journalError=''
  try{held=projectWarrantyService.pending(projectId)}catch(e){journalError=exportError(e)}
  useEffect(()=>{setOpen(false);setForm(empty);setReviewedSource('');setNotice('');setError('');setBusy(false);try{if(projectWarrantyService.pending(projectId))setOpen(true)}catch(e){setError(exportError(e))}},[scope])

  const workQuery = useQuery({
    queryKey: ['project-warranty-bundle', auth.authEpoch, projectId, 'work'] as const,
    enabled: !!auth.user?.id && !!projectId,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) => projectWarrantyService.readWorkPackage(projectId, signal),
  })
  const coverageQuery = useQuery({
    queryKey: ['project-warranty-bundle', auth.authEpoch, projectId, 'coverage'] as const,
    enabled: !!auth.user?.id && !!projectId,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) => projectWarrantyService.readCoverage(projectId, signal),
  })

  useEffect(() => {
    if (!workQuery.isError) { setWorkError(''); return }
    let cancelled = false
    void handoverError(workQuery.error).then((msg) => { if (!cancelled) setWorkError(msg) })
    return () => { cancelled = true }
  }, [workQuery.isError, workQuery.error])

  useEffect(() => {
    if (!coverageQuery.isError) { setCoverageError(''); return }
    let cancelled = false
    const gen = coverageGeneration.current
    void handoverError(coverageQuery.error).then((msg) => {
      if (!cancelled && gen === coverageGeneration.current) setCoverageError(msg)
    })
    return () => { cancelled = true }
  }, [coverageQuery.isError, coverageQuery.error])

  const work = workQuery.data ?? null
  const coverage = coverageQuery.data
  const loading = workQuery.isPending || coverageQuery.isPending
  const retrySources = () => {
    setReload(n => n + 1)
    void workQuery.refetch()
    void coverageQuery.refetch()
  }
  const handovers = warrantyHandovers(coverage)
  const selectedHandover = handovers.find(row => row.id === form.handoverDocumentId)
  const sourceKey = selectedHandover ? `${selectedHandover.id}:${selectedHandover.fileId}:${selectedHandover.date}` : ''
  const sourceReviewed = !!sourceKey && reviewedSource === sourceKey
  const display = held?.body ?? form
  const handoverDate = held ? held.body.handoverDate : selectedHandover?.date ?? ''
  const sourceFileId = held?.body.sourceDocumentId
  const sourceFile = useQuery({
    queryKey: ['file-metadata', auth.authEpoch, sourceFileId],
    enabled: open && supervisor && !!sourceFileId,
    queryFn: ({ signal }) => readHandoverFile(sourceFileId!, signal),
    staleTime: 30_000,
    retry: false,
  })
  const change = (field: keyof typeof empty, value: string) => {
    setError('')
    setReviewedSource('')
    setTouched(old => (old[field] ? old : { ...old, [field]: true }))
    setFieldErrors(old => ({ ...old, [field]: undefined }))
    setForm(old => ({ ...old, [field]: value, ...(field === 'scope' ? { roadSectionId: '' } : {}) }))
  }
  const startBeforeHandover = !!(handoverDate && display.warrantyStartDate && display.warrantyStartDate < handoverDate)
  const endBeforeStart = !!(display.warrantyStartDate && display.warrantyEndDate && display.warrantyEndDate < display.warrantyStartDate)
  const roadSectionError = fieldErrors.roadSectionId || (!held && touched.roadSectionId && display.scope === 'ROAD_SECTION' && !display.roadSectionId ? 'Vui lòng chọn tuyến đường áp dụng bảo hành.' : undefined)
  const handoverDocError = fieldErrors.handoverDocumentId || (!held && touched.handoverDocumentId && !display.handoverDocumentId ? 'Vui lòng chọn biên bản bàn giao làm căn cứ.' : undefined)
  const warrantyStartError = fieldErrors.warrantyStartDate || (startBeforeHandover ? `Ngày bắt đầu không được trước ngày bàn giao (${formatViDate(handoverDate)}).` : !held && touched.warrantyStartDate && !display.warrantyStartDate ? 'Vui lòng chọn ngày bắt đầu bảo hành.' : undefined)
  const warrantyEndError = fieldErrors.warrantyEndDate || (endBeforeStart ? `Ngày kết thúc không được trước ngày bắt đầu (${formatViDate(display.warrantyStartDate)}).` : !held && touched.warrantyEndDate && !display.warrantyEndDate ? 'Vui lòng chọn ngày kết thúc bảo hành.' : undefined)
  const termsError = fieldErrors.terms || ((display.terms?.length ?? 0) > 2000 ? 'Điều khoản bảo hành tối đa 2.000 ký tự.' : undefined)
  const ready = !!held || !!(sourceReviewed && work && !loading &&
    form.warrantyStartDate && form.warrantyEndDate && !startBeforeHandover && !endBeforeStart &&
    (form.scope === 'PROJECT' || work.roads.some(road => road.roadSectionId === form.roadSectionId)))
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supervisor || busy || !ready || journalError) return
    const input = !held && selectedHandover ? {
      scope: form.scope, roadSectionId: form.scope === 'PROJECT' ? null : form.roadSectionId,
      handoverDocumentId: selectedHandover.id, sourceDocumentId: selectedHandover.fileId, handoverDate,
      warrantyStartDate: form.warrantyStartDate, warrantyEndDate: form.warrantyEndDate, terms: form.terms.trim() || null,
    } : undefined
    if (!held && !input) return
    const start = scope
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { sources } = await projectWarrantyService.submit(projectId, input)
      const queryKey = surveyWarrantyKey(auth.authEpoch, projectId)
      await queryClient.cancelQueries({ queryKey, exact: true })
      const current = useAuthStore.getState()
      if (current.isAuthenticated && current.authEpoch === auth.authEpoch && current.user?.id === auth.user?.id && current.user?.role === auth.user?.role) {
        queryClient.setQueryData(queryKey, sources)
        refreshProjectFacts(queryClient, auth.authEpoch, auth.user?.id, auth.user?.role, projectId)
        const closureKey = projectClosureQuery(auth.authEpoch, projectId).queryKey
        void queryClient.cancelQueries({ queryKey: closureKey, exact: true })
        void queryClient.invalidateQueries({ queryKey: closureKey, exact: true })
      }
      if (latest.current !== start) return
      setNotice('Đã đọc lại hồ sơ bảo hành hiệu lực theo đúng tệp và ngày.')
      setOpen(false)
      setForm(empty)
      setReviewedSource('')
      void queryClient.invalidateQueries({ queryKey: ['project-warranty-bundle', auth.authEpoch, projectId] })
      setReload(n => n + 1)
    } catch (error) {
      if (latest.current === start) {
        setFieldErrors(extractServerFieldErrors(error, {
          roadSectionId: ['roadSectionId'],
          handoverDocumentId: ['handoverDocumentId'],
          warrantyStartDate: ['warrantyStartDate'],
          warrantyEndDate: ['warrantyEndDate'],
          terms: ['terms'],
        }))
        setError(exportError(error))
      }
    } finally {
      if (latest.current === start) setBusy(false)
    }
  }
  const control='mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--foreground)] p-2 text-xs'
  return <details className="rg-holo-card rounded-2xl p-4 font-body">
    <summary className="cursor-pointer font-bold text-base text-[var(--foreground)]">Tài liệu, bàn giao &amp; bảo hành</summary>
    <div className="mt-3 space-y-3">
    {loading && <p role="status" className="text-xs text-[var(--text-secondary)]">Đang đọc hồ sơ nguồn…</p>}
    {work && work.warranties.length > 0 && (
      <div className="space-y-2">
        {work.warranties.map((w, i) => {
          const st = w.status ? WARRANTY_STATUS_LABEL[w.status.toUpperCase()] : undefined
          const scopeText = (w.scope && WARRANTY_SCOPE_LABEL[w.scope.toUpperCase()]) || 'Toàn dự án'
          return (
            <div key={w.warrantyId} className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--foreground)]">Hồ sơ bảo hành #{i + 1} · {scopeText}</span>
                <Pill tone={st?.tone ?? 'neutral'}>{st?.label ?? (w.status || 'Chưa có trạng thái')}</Pill>
              </div>
              <p className="text-[var(--text-secondary)]">
                Bàn giao: <span className="font-mono">{formatViDate(w.handoverDate)}</span> · Hiệu lực: <span className="font-mono">{formatViDate(w.warrantyStartDate)}</span> đến <span className="font-mono">{formatViDate(w.warrantyEndDate)}</span>
              </p>
            </div>
          )
        })}
      </div>
    )}
    {(supervisor || auth.user?.role === 'PROJECT_MANAGER') && <OriginalHandover key={`handover:${scope}`} projectId={projectId}
      reload={reload} supervisor={supervisor} coverage={coverage} coverageError={coverageError} onRetry={retrySources}
      warrantyHandover={open && supervisor && !held ? selectedHandover : undefined} />}
    {supervisor && <CoverageDocumentUpload key={`coverage-upload:${scope}`} projectId={projectId} onUploaded={({ coverage }) => {
      if (latest.current !== scope) return
      ++coverageGeneration.current
      queryClient.setQueryData(['project-warranty-bundle', auth.authEpoch, projectId, 'coverage'], coverage)
      setCoverageError('')
    }} />}
    <div className="flex gap-2 flex-wrap text-xs"><button type="button" onClick={onOpenCoverage} className="rg-btn">Mở độ phủ &amp; Điều phối nhanh</button>{auth.user?.role==='SUPERVISOR' && <button type="button" onClick={()=>setOpen(v=>!v)} className="rg-btn text-[var(--accent-ink)] font-semibold">{held?'Đối chiếu bảo hành đang chờ':(work?.warranties.length ? 'Lập thêm hồ sơ bảo hành' : 'Lập bảo hành hiệu lực')}</button>}</div>
    {workError && <p role="alert" className="text-xs text-[var(--danger)] break-words">Không đọc được hồ sơ bảo hành. {workError}</p>}
    {supervisor && coverageError && <p role="alert" className="text-xs text-[var(--danger)] break-words">Không đọc được hồ sơ độ phủ. {coverageError}</p>}
    {(workError || (supervisor && coverageError)) && <button type="button" className="rg-btn" onClick={retrySources}>Thử lại nguồn hồ sơ</button>}
    {notice && <p role="status" className="text-xs text-[var(--success)]">{notice}</p>}{(error||journalError) && <p role="alert" className="text-xs text-[var(--danger)]">{error||journalError}</p>}
    {open && supervisor && !held && coverage && handovers.length === 0 &&
      <p role="status" className="text-xs text-[var(--text-secondary)]">Chưa có hồ sơ bàn giao được chấp nhận với tệp đủ điều kiện.</p>}
    {open && supervisor && !journalError && (held || handovers.length > 0) && <form onSubmit={submit} className="space-y-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
      <p className="text-[var(--text-secondary)]">Tạo hồ sơ bảo hành có hiệu lực gắn với biên bản bàn giao đã chấp nhận cho toàn dự án hoặc từng tuyến.</p>
      <fieldset disabled={busy || !!held} className="space-y-3 border-0 p-0 m-0 min-w-0">
      <RgSelect
        label="Phạm vi bảo hành"
        required
        value={display.scope}
        onValueChange={val=>change('scope',val)}
        options={[
          { value: 'PROJECT', label: 'Dự án' },
          { value: 'ROAD_SECTION', label: 'Một tuyến' },
        ]}
      />
      {display.scope==='ROAD_SECTION' && (
        <RgSelect
          label="Tuyến bảo hành"
          required
          placeholder="Chọn tuyến từ hồ sơ"
          error={roadSectionError}
          value={display.roadSectionId ?? ''}
          onValueChange={val=>change('roadSectionId',val)}
          options={[
            { value: '', label: 'Chọn tuyến từ hồ sơ' },
            ...(work?.roads.map(r=>({ value: r.roadSectionId, label: `${r.code}${r.name?` — ${r.name}`:''}` })) ?? []),
          ]}
        />
      )}
      <RgSelect
        label="Hồ sơ bàn giao"
        aria-label="Bàn giao của bảo hành"
        required
        error={handoverDocError}
        placeholder={held ? 'Yêu cầu không gắn hồ sơ bàn giao' : 'Chọn hồ sơ bàn giao'}
        value={display.handoverDocumentId ?? ''}
        onValueChange={val=>change('handoverDocumentId',val)}
        options={[
          { value: '', label: held ? 'Yêu cầu không gắn hồ sơ bàn giao' : 'Chọn hồ sơ bàn giao' },
          ...(held?.body.handoverDocumentId && !handovers.some(row => row.id === held.body.handoverDocumentId)
            ? [{ value: held.body.handoverDocumentId, label: 'Hồ sơ bàn giao của yêu cầu đã lưu' }]
            : []),
          ...handovers.map((row,i)=>({ value: row.id, label: `Bàn giao ${i+1} · ${formatViDate(row.date)}` })),
        ]}
      />
      {sourceFileId && <p className="break-all">Tệp nguồn của yêu cầu{sourceFile.data?.originalName && ` · ${sourceFile.data.originalName}`}</p>}
      {sourceFile.error && <p role="alert" className="text-[var(--danger)]">{exportError(sourceFile.error)}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="space-y-1">
          <span className="font-medium text-[var(--foreground)] block">Ngày bàn giao</span>
          <RgDatePicker hideLabel label="Ngày bàn giao bảo hành" disabled value={handoverDate} />
        </div>
        {(['warrantyStartDate','warrantyEndDate'] as const).map((field,i)=>(
          <div key={field} className="space-y-1">
            <span className="font-medium text-[var(--foreground)] block">
              {['Bắt đầu bảo hành','Kết thúc bảo hành'][i]} <span aria-hidden="true" className="text-[var(--danger)] font-bold">*</span>
            </span>
            <RgDatePicker
              hideLabel
              label={['Ngày bắt đầu bảo hành','Ngày kết thúc bảo hành'][i]}
              required
              minDate={i === 0 ? (handoverDate || undefined) : (display.warrantyStartDate || handoverDate || undefined)}
              error={i === 0 ? warrantyStartError : warrantyEndError}
              value={display[field]}
              onValueChange={val=>change(field,val)}
            />
          </div>
        ))}
      </div>
      <RgTextarea
        label="Điều khoản (tùy chọn)"
        aria-label="Điều khoản bảo hành"
        description="Tối đa 2.000 ký tự."
        error={termsError}
        value={display.terms ?? ''}
        maxLength={2000}
        onChange={e=>change('terms',e.target.value)}
      />
      {!held && (
        <RgCheckbox
          checked={sourceReviewed}
          disabled={!sourceKey}
          onCheckedChange={checked => setReviewedSource(checked ? sourceKey : '')}
          label="Hồ sơ bàn giao đã được đối chiếu và có điều khoản bảo hành phù hợp với phạm vi, thời hạn đã nhập."
        />
      )}
    </fieldset>
      <button type="submit" disabled={busy || !ready} className="rg-btn font-semibold text-[var(--accent-ink)] disabled:opacity-40">
        {busy ? 'Đang xử lý…' : !held ? 'Lập bảo hành hiệu lực' : held.receipt !== undefined ? 'Đối chiếu bảo hành đã gửi' : 'Tiếp tục yêu cầu đang chờ'}
      </button>
    </form>}
    </div>
  </details>
}
