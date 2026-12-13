import { AppDialog } from '../../../components/ui/OverlayKit'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { constructionEvidenceIds, constructionOptions, constructionLifecycleService as api, type ConstructionAction, type ConstructionAttempt, type ConstructionFile, type ConstructionView } from '../../../api/services/constructionLifecycleService'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, Field, Loading, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { readHandoverContent, readHandoverFile } from '../../../api/services/handoverUploadService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'

function formatActionTime(value?: string | null) {
  if (!value) return 'Chưa có thời điểm'
  const time = new Date(value)
  return Number.isNaN(time.getTime()) ? 'Chưa có thời điểm' : time.toLocaleString('vi-VN')
}

export function ProjectConstructionCard({ projectId, actorId, isSupervisor, actorNames }: {
  projectId: string; actorId: string; isSupervisor: boolean; actorNames: ReadonlyMap<string, string>
}) {
  const [view, setView] = useState<ConstructionView | null>(null)
  const [files, setFiles] = useState<ConstructionFile[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [readError, setReadError] = useState('')
  const [evidenceError, setEvidenceError] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'sourceActionId' | 'reason' | 'evidenceFileIds'>>({})
  const [touched, setTouched] = useState<{ source?: boolean; reason?: boolean; files?: boolean }>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const attempt = useRef<ConstructionAttempt | null>(null)
  const uncertain = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const { acquire, release } = useSubmitGuard()

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true)
    setReadError(''); setEvidenceError('')
    const [lifecycle, evidence] = await Promise.allSettled([api.read(projectId, signal), api.readEvidence(projectId, signal)])
    if (signal.aborted) return
    if (lifecycle.status === 'fulfilled') setView(lifecycle.value)
    else { setView(null); setReadError(`Không đọc được vòng đời: ${exportError(lifecycle.reason)}`) }
    if (evidence.status === 'fulfilled') {
      setFiles(evidence.value)
      setSelected(ids => ids.filter(id => evidence.value.some(file => file.id === id)))
    } else {
      setFiles([]); setSelected([])
      setEvidenceError(`Không đọc được nguồn tệp dự án: ${exportError(evidence.reason)}`)
    }
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    const scope = new AbortController()
    controller.current = scope
    void load(scope.signal)
    return () => scope.abort()
  }, [load])

  const options = view && constructionOptions(view)
  const declarations = options?.declarations ?? []
  const sources = options?.confirmationSources ?? []
  const isConfirmed = options?.confirmed ?? false
  const validSource = sources.some(action => action.id === source)
  const canStart = isSupervisor ? sources.length > 0 : options?.canDeclare === true
  const locked = busy || loading || !!attempt.current
  const label = isSupervisor ? 'Xác nhận hoàn thành thi công' : 'Khai báo hoàn thành thi công'
  const statusPill = isConfirmed
    ? { tone: 'ok' as const, text: 'Đã xác nhận' }
    : declarations.length > 0
      ? { tone: 'warn' as const, text: 'Chờ Giám sát xác nhận' }
      : { tone: 'neutral' as const, text: 'Chưa khai báo' }
  const historicalConfirmations = isConfirmed && !view?.actions.some(action => action.kind === 'ConfirmConstruction')
    ? (view?.history ?? []).filter(entry => entry.kind === 'ConstructionCompletion' &&
        entry.sourceDisposition === 'TARGET_CONFIRMED' && entry.authoritySourceReference?.trim())
    : []

  async function downloadEvidence(fileId: string, index: number) {
    const signal = controller.current?.signal
    if (!signal || signal.aborted || downloading) return
    setDownloading(true)
    setDownloadError('')
    try {
      const file = await readHandoverFile(fileId, signal)
      const blob = await readHandoverContent(fileId, signal)
      if (signal.aborted) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.originalName?.trim() || `Minh chứng ${index + 1}`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (failure) {
      if (!signal.aborted) setDownloadError(`Không tải được minh chứng: ${exportError(failure)}`)
    } finally {
      if (!signal.aborted) setDownloading(false)
    }
  }

  function actionDetails(action: ConstructionAction) {
    const files = constructionEvidenceIds(action)
    const entry = view?.history?.find(item => item.id === action.id)
    const declarationIndex = declarations.findIndex(item => item.id === action.sourceActionId)
    return (
      <details key={action.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-[var(--foreground)]">
          {action.kind === 'DeclareConstruction' ? 'Hồ sơ khai báo' : 'Hồ sơ xác nhận'} · {formatActionTime(action.at)}
        </summary>
        <div className="mt-2 space-y-2 text-[var(--text-secondary)]">
          <p>{action.kind === 'DeclareConstruction' ? 'Người khai báo' : 'Người xác nhận'} · {actorNames.get(action.actorId) || 'Chưa có tên'}</p>
          {declarationIndex >= 0 && <p>Xác nhận hồ sơ khai báo ngày {formatActionTime(declarations[declarationIndex].at)}</p>}
          <p className="whitespace-pre-wrap break-words">{entry?.reason?.trim() || 'Chưa có nội dung trong dữ liệu vòng đời.'}</p>
          {files.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Minh chứng đã gửi">
            {files.map((fileId, index) => <PanelButton key={fileId} disabled={downloading} onClick={() => void downloadEvidence(fileId, index)}>Tải minh chứng {index + 1}</PanelButton>)}
          </div>}
        </div>
      </details>
    )
  }

  const sourceError =
    fieldErrors.sourceActionId ||
    (isSupervisor && (submitAttempted || touched.source) && !validSource
      ? 'Vui lòng chọn bản khai báo hoàn thành thi công cần xác nhận.'
      : undefined)
  const reasonError =
    fieldErrors.reason ||
    (submitAttempted || touched.reason
      ? !reason.trim()
        ? 'Vui lòng nhập lý do để ghi nhận vào hồ sơ vòng đời.'
        : reason.length > 2000
          ? 'Lý do tối đa 2.000 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)
  const filesError =
    fieldErrors.evidenceFileIds ||
    (!isSupervisor && (submitAttempted || touched.files) && selected.length === 0
      ? 'Vui lòng chọn ít nhất 1 tệp minh chứng đã xác minh trước khi khai báo.'
      : selected.length > 100
        ? 'Chỉ được đính kèm tối đa 100 tệp minh chứng theo quy định hệ thống.'
        : undefined)

  async function submit() {
    setSubmitAttempted(true)
    const signal = controller.current?.signal
    if (!signal || signal.aborted || loading) return
    if (!attempt.current && (!formOpen || !canStart || !reason.trim() || reason.length > 2000 || selected.length > 100 || (isSupervisor ? !validSource : selected.length === 0))) {
      return
    }
    if (!acquire()) return
    setBusy(true); setError(''); setFieldErrors({})
    try {
      if (!attempt.current) {
        if (!view || (isSupervisor && !validSource)) return
        attempt.current = api.prepare(view, actorId, { reason, evidenceFileIds: selected, sourceActionId: isSupervisor ? source : undefined }, files)
      }
      const result = await api.submit(attempt.current, signal)
      if (signal.aborted) return
      setView(result.view)
      setFormOpen(false)
      setReason(''); setSelected([]); setSource(''); setTouched({}); setSubmitAttempted(false)
      attempt.current = null; uncertain.current = false
    } catch (e) {
      if (signal.aborted) return
      setFieldErrors(extractServerFieldErrors(e, {
        sourceActionId: ['sourceActionId'],
        reason: ['reason'],
        evidenceFileIds: ['evidenceFileIds'],
      }))
      const status = isAxiosError(e) ? e.response?.status : undefined
      if (attempt.current && !attempt.current.received && !uncertain.current && status && status >= 400 && status < 500) {
        attempt.current = null
        await load(signal)
        if (!signal.aborted) setError(`${label}: ${exportError(e)}. Kiểm tra lại dữ liệu trước khi gửi.`)
      } else {
        uncertain.current = !!attempt.current
        setError(`${attempt.current?.received ? 'Chưa đối chiếu được kết quả' : label}: ${exportError(e)}${attempt.current ? '. Hãy thử đối chiếu lại, không tạo lệnh mới.' : ''}`)
      }
    } finally {
      if (!signal.aborted) setBusy(false)
      release()
    }
  }

  return <PanelShell icon="construction" title="Hoàn thành thi công" className="min-w-0 !p-4 !rounded-[16px]"
    actions={<>{view && <Pill tone={statusPill.tone}>{statusPill.text}</Pill>}<PanelButton disabled={locked} onClick={() => { if (controller.current) void load(controller.current.signal) }}>Tải lại</PanelButton></>}>
    <Feedback error={readError || error || downloadError} />
    {loading && <Loading />}
    {view && <div className="space-y-2">
      {isConfirmed && view.actions.filter(action => action.kind === 'ConfirmConstruction').map(action => (
        <p key={action.id} className="text-xs text-[var(--text-secondary)]">
          {actorNames.get(action.actorId) || 'Chưa có tên người xác nhận'} · {formatActionTime(action.at)}
        </p>
      ))}
      {historicalConfirmations.map(entry => <p key={entry.id} className="text-xs text-[var(--text-secondary)]">
        {actorNames.get(entry.actorId) || 'Chưa có tên người xác nhận'} · {formatActionTime(entry.recordedAtUtc)}
      </p>)}
      {view.actions.map(actionDetails)}
      {isSupervisor && !isConfirmed && !canStart && <p className="text-xs text-[var(--text-secondary)]">
        {declarations.length ? 'Chưa có hồ sơ khai báo đủ thông tin để xác nhận.' : 'Đang chờ Chỉ huy trưởng khai báo.'}
      </p>}
      {canStart && !attempt.current && <PanelButton variant="primary" disabled={locked} onClick={() => {
        if (isSupervisor && sources.length === 1) setSource(sources[0].id)
        setFormOpen(true)
      }}>
        {label}
      </PanelButton>}
    </div>}
    {attempt.current && <PanelButton disabled={busy || loading} onClick={() => setFormOpen(true)}>Mở lệnh đang chờ</PanelButton>}
    <AppDialog open={formOpen} onOpenChange={open => { if (!open) setFormOpen(false) }}
      title={label} size="md" preventClose={busy}
      footer={<>
        <PanelButton disabled={busy} onClick={() => setFormOpen(false)}>Hủy</PanelButton>
        <PanelButton variant="primary" loading={busy} disabled={busy || loading || (!attempt.current && !canStart)} onClick={() => { void submit() }}>
          {busy ? 'Đang xử lý…' : attempt.current ? 'Đối chiếu lệnh đang chờ' : isSupervisor ? 'Gửi xác nhận' : 'Gửi khai báo'}
        </PanelButton>
      </>}>
        <Feedback error={readError || error || evidenceError} />
        {isSupervisor && <Field label="Bản khai báo cần xác nhận" required error={sourceError}>
          <select
            className="rg-field w-full"
            aria-invalid={Boolean(sourceError) || undefined}
            value={validSource ? source : ''}
            disabled={locked}
            onBlur={() => setTouched(prev => ({ ...prev, source: true }))}
            onChange={e => {
              setSource(e.target.value)
              if (error) setError('')
              if (fieldErrors.sourceActionId) setFieldErrors(prev => ({ ...prev, sourceActionId: undefined }))
            }}
          >
            <option value="">Chọn bản khai báo</option>
            {sources.map(a => <option key={a.id} value={a.id}>{formatActionTime(a.at)} · {actorNames.get(a.actorId) || 'Chưa có tên'}</option>)}
          </select>
        </Field>}
        <Field label="Lý do" required hint="Tối đa 2.000 ký tự." error={reasonError}>
          <textarea
            className="rg-field w-full"
            aria-invalid={Boolean(reasonError) || undefined}
            value={reason}
            rows={2}
            maxLength={2000}
            disabled={locked}
            placeholder={isSupervisor ? 'Ghi nhận nội dung đối chiếu và xác nhận hoàn thành thi công…' : 'Mô tả nội dung hoàn thành thi công cần khai báo…'}
            onBlur={() => setTouched(prev => ({ ...prev, reason: true }))}
            onChange={e => {
              setReason(e.target.value)
              if (error) setError('')
              if (fieldErrors.reason) setFieldErrors(prev => ({ ...prev, reason: undefined }))
            }}
          />
        </Field>
        <fieldset className="rg-subcard space-y-2" disabled={locked}>
          <legend className="text-sm font-semibold">
            {isSupervisor ? 'Minh chứng bổ sung (tùy chọn)' : <>Tệp minh chứng <span aria-hidden="true" className="text-[var(--danger)] font-bold">*</span></>}
          </legend>
          {!evidenceError && files.length === 0 && !loading && <Empty>Chưa có tệp dự án đã xác minh trong nguồn độ phủ tuyến.</Empty>}
          {files.length > 0 && <div className="max-h-32 space-y-2 overflow-y-auto overscroll-contain">
          {files.map((file, idx) => <label className="flex items-start gap-2 text-xs" key={file.id}>
            <input type="checkbox" className="mt-0.5" checked={selected.includes(file.id)} disabled={selected.length >= 100 && !selected.includes(file.id)}
              onChange={e => {
                setTouched(prev => ({ ...prev, files: true }))
                setSelected(ids => e.target.checked ? [...ids, file.id] : ids.filter(id => id !== file.id))
                if (error) setError('')
                if (fieldErrors.evidenceFileIds) setFieldErrors(prev => ({ ...prev, evidenceFileIds: undefined }))
              }} />
            <span className="min-w-0">
              <strong className="font-medium text-[var(--foreground)]">{file.kind === 'HANDOVER' ? `Biên bản bàn giao #${idx + 1}` : `Tài liệu bảo trì #${idx + 1}`}</strong>
              {file.provenance === 'TEST_ONLY' && <span className="ml-1.5 text-[11px] text-[var(--warning)]">· Dữ liệu kiểm thử</span>}
            </span>
          </label>)}
          </div>}
          {filesError && <p role="alert" className="text-xs text-[var(--danger)]">{filesError}</p>}
        </fieldset>
    </AppDialog>
  </PanelShell>
}
