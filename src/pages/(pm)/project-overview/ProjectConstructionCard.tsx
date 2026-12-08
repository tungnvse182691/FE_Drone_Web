import { useCallback, useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { constructionEvidenceIds, constructionLifecycleService as api, type ConstructionAttempt, type ConstructionFile, type ConstructionView } from '../../../api/services/constructionLifecycleService'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, Field, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'

export function ProjectConstructionCard({ projectId, actorId, isSupervisor }: { projectId: string; actorId: string; isSupervisor: boolean }) {
  const [view, setView] = useState<ConstructionView | null>(null)
  const [files, setFiles] = useState<ConstructionFile[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [readError, setReadError] = useState('')
  const [evidenceError, setEvidenceError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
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

  const declarations = view?.actions.filter(a => a.kind === 'DeclareConstruction' && constructionEvidenceIds(a).length > 0) ?? []
  const isConfirmed = view?.constructionCompletion === 'CONFIRMED'
  const validSource = declarations.some(a => a.id === source)
  const locked = busy || loading || !!attempt.current
  const label = isSupervisor ? 'Xác nhận hoàn thành thi công' : 'Khai báo hoàn thành thi công'
  const statusPill = isConfirmed
    ? { tone: 'ok' as const, text: 'Đã xác nhận hoàn thành thi công' }
    : declarations.length > 0
      ? { tone: 'warn' as const, text: 'Đã khai báo · Chờ Giám sát xác nhận' }
      : { tone: 'neutral' as const, text: 'Chưa khai báo hoàn thành thi công' }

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
    if (!attempt.current && (!reason.trim() || reason.length > 2000 || selected.length > 100 || (isSupervisor ? !validSource : selected.length === 0))) {
      return
    }
    if (!acquire()) return
    setBusy(true); setError(''); setMessage(''); setFieldErrors({})
    try {
      if (!attempt.current) {
        if (!view || (isSupervisor && !validSource)) return
        attempt.current = api.prepare(view, actorId, { reason, evidenceFileIds: selected, sourceActionId: isSupervisor ? source : undefined }, files)
      }
      const result = await api.submit(attempt.current, signal)
      if (signal.aborted) return
      setView(result.view)
      setMessage(`Đã đối chiếu bản ghi ${result.action.id} trong vòng đời dự án.`)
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

  return <PanelShell icon="construction" title="Hoàn thành thi công"
    subtitle={isSupervisor
      ? 'Đối chiếu và xác nhận bản khai báo hoàn thành thi công của Chỉ huy trưởng vào hồ sơ vòng đời dự án.'
      : 'Gửi khai báo hoàn thành thi công kèm tệp minh chứng để Giám sát xác nhận vào hồ sơ vòng đời dự án.'}
    className="!p-5 !rounded-[16px]"
    actions={<div className="flex flex-wrap items-center gap-2">{view && <Pill tone={statusPill.tone}>{statusPill.text}</Pill>}<PanelButton disabled={locked} onClick={() => { if (controller.current) void load(controller.current.signal) }}>Tải lại</PanelButton></div>}>
    <Feedback error={readError || error} message={message} />
    {loading && <Loading />}
    {view && <>
      {view.actions.length > 0 && <div className="space-y-2">
        <SectionTitle icon="history">Bản ghi khai báo và xác nhận</SectionTitle>
        {view.actions.map(a => {
          const evIds = constructionEvidenceIds(a)
          return <div key={a.id} className="rg-subcard space-y-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-[var(--foreground)]">{a.kind === 'DeclareConstruction' ? 'Khai báo hoàn thành thi công' : 'Xác nhận hoàn thành thi công'}</strong>
              <span className="font-mono text-[11px] text-[var(--text-muted)]" title={a.id}>#{a.id.slice(0, 8)} · {new Date(a.at).toLocaleString('vi-VN')}</span>
            </div>
            {a.sourceActionId && <p className="text-[var(--text-secondary)]" title={a.sourceActionId}>Xác nhận cho bản khai báo <span className="font-mono">#{a.sourceActionId.slice(0, 8)}</span></p>}
            {evIds.length > 0 && <p className="text-[var(--text-secondary)]">Đính kèm {evIds.length} tệp minh chứng ({evIds.map(id => `#${id.slice(0, 8)}`).join(', ')})</p>}
          </div>
        })}
      </div>}
      <Feedback error={evidenceError} />
      {isConfirmed && !attempt.current ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
          Hoàn thành thi công của dự án đã được Giám sát xác nhận trong hồ sơ vòng đời.
        </div>
      ) : isSupervisor && declarations.length === 0 ? <Empty>Chưa có bản khai báo hoàn thành thi công kèm minh chứng từ PM để xác nhận.</Empty> : <>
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
            {declarations.map((a, idx) => <option key={a.id} value={a.id}>Khai báo #{idx + 1} · {new Date(a.at).toLocaleString('vi-VN')} (#{a.id.slice(0, 8)})</option>)}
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
          {files.map((file, idx) => <label className="flex items-start gap-2 text-xs" key={file.id} title={file.id}>
            <input type="checkbox" className="mt-0.5" checked={selected.includes(file.id)} disabled={selected.length >= 100 && !selected.includes(file.id)}
              onChange={e => {
                setTouched(prev => ({ ...prev, files: true }))
                setSelected(ids => e.target.checked ? [...ids, file.id] : ids.filter(id => id !== file.id))
                if (error) setError('')
                if (fieldErrors.evidenceFileIds) setFieldErrors(prev => ({ ...prev, evidenceFileIds: undefined }))
              }} />
            <span className="min-w-0">
              <strong className="font-medium text-[var(--foreground)]">{file.kind === 'HANDOVER' ? `Biên bản bàn giao #${idx + 1}` : `Tài liệu bảo trì #${idx + 1}`}</strong>
              <span className="ml-1.5 font-mono text-[11px] text-[var(--text-muted)]">#{file.id.slice(0, 8)}</span>
              {file.provenance === 'TEST_ONLY' && <span className="ml-1.5 text-[11px] text-[var(--warning)]">· Dữ liệu kiểm thử</span>}
            </span>
          </label>)}
          </div>}
          {filesError && <p role="alert" className="text-xs text-[var(--danger)]">{filesError}</p>}
        </fieldset>
        <div className="rg-footer">
          <PanelButton variant="primary" loading={busy} disabled={busy || loading} onClick={() => { void submit() }}>
            {attempt.current ? 'Đối chiếu lệnh đang chờ' : label}
          </PanelButton>
        </div>
      </>}
    </>}
  </PanelShell>
}
