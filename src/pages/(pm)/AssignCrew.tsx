import { RepairLocationPanel } from './repair-proposals/RepairLocationPanel'
import { shortDisplayCode, shortDisplayCodes } from '../../utils/shortDisplayCodes'
import { CopyButton } from '../../components/arc/copy-button/copy-button'
import React, { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateRepairWorkflow } from '../../api/services/repairQueryInvalidation'
import { Link, useSearchParams } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { repairService, AssignableRepairItem } from '../../api/services/repairService'
import { fastTrackService } from '../../api/services/fastTrackService'
import { fastTrackFormSources, type FastTrackSource } from '../../api/services/fastTrackFormSources'
import { Users2, ClipboardCheck } from 'lucide-react'
import { useToastStore } from '../../store/toastStore'
import { useAuthStore } from '../../store/authStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { fieldTimeInput } from '../../utils/fieldDueAt'
import { validateFutureDueAt } from '../../utils/taskDeadline'
import { dueAtValidationMessage } from '../../utils/errorNormalizer'
import { CaseNavigationGuard, useCaseNavigationState } from './ai-review/CaseNavigationGuard'

type PendingAssignment = ReturnType<typeof repairService.pendingNormalAssignments>[number]

const assignmentKey = ({ projectId, packageId, itemId }: PendingAssignment) => `${projectId}:${packageId}:${itemId}`

export const AssignCrew: React.FC = () => (
  <CaseNavigationGuard recordParameter="itemId"><AssignCrewContent /></CaseNavigationGuard>
)

const AssignCrewContent: React.FC = () => {
  const toast = useToastStore()
  const submitGuard = useSubmitGuard()
  const authEpoch = useAuthStore(s => s.authEpoch)
  const queryClient = useQueryClient()
  const [items, setItems] = useState<AssignableRepairItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedItemKey, setSelectedItemKey] = useState('')
  const [crews, setCrews] = useState<Array<{ id: string; name: string }>>([])
  const [crewId, setCrewId] = useState('')
  const [deadline, setDeadline] = useState(() => fieldTimeInput(new Date(Date.now() + 3 * 86400000).toISOString()).slice(0, 10))
  // Nguồn khuyết tật lấy từ Defect/hạng mục qua GET (source-defect + dataset), không mặc định REPORTER và không nhập tay surveyId.
  const [src, setSrc] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error'; sources: FastTrackSource[]; issues: string[] }>({ status: 'idle', sources: [], issues: [] })
  const [srcId, setSrcId] = useState('')
  const srcSeq = useRef(0)
  const [results, setResults] = useState<PendingAssignment[]>([])
  const [safetyNotes, setSafetyNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Điều hướng từ danh sách/modal gói: ?projectId=&packageId=&itemId= → chọn sẵn hạng mục, không bắt nhập tay.
  const [params] = useSearchParams()
  const projectId = params.get('projectId') || ''
  const preselected = useRef(false)
  const mounted = useRef(true)
  const [navNote, setNavNote] = useState('')
  const [fieldError, setFieldError] = useState<{ field: string; message: string }>()
  const [confirmed, setConfirmed] = useState<{ projectId: string; itemCode: string; crewName: string; taskId: string }>()
  const [crewStatus, setCrewStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  useCaseNavigationState(!confirmed && Boolean(crewId || safetyNotes.trim()), submitting)

  const errText = (err: unknown): string => {
    const e = err as { response?: { status?: number; data?: { detail?: string; title?: string; code?: string } }; message?: string }
    const detail = e?.response?.data?.detail || e?.response?.data?.title || e?.response?.data?.code || e?.message || 'Lỗi không xác định'
    return e?.response?.status ? `HTTP ${e.response.status}: ${detail}` : detail
  }

  useEffect(() => {
    try { setResults(repairService.pendingNormalAssignments()) } catch (err) { toast.error('Không đọc được lệnh giao việc đang chờ: ' + errText(err)) }
  }, [authEpoch, projectId])

  const refreshPending = () => {
    try {
      const pending = repairService.pendingNormalAssignments()
      setResults(pending)
      return pending
    } catch (err) {
      toast.error('Không đọc được lệnh giao việc đang chờ: ' + errText(err))
      return []
    }
  }

  useEffect(() => {
    mounted.current = true
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    setItems([])
    setLoadError(projectId ? null : 'Liên kết chưa xác định dự án của hạng mục.')
    setIsLoading(Boolean(projectId))
    if (projectId) {
      void repairService.fetchAssignableItems(projectId, controller.signal)
        .then(rows => { if (current()) setItems(rows) })
        .catch(err => { if (current()) setLoadError(errText(err)) })
        .finally(() => { if (current()) setIsLoading(false) })
    }
    return () => { controller.abort(); mounted.current = false }
  }, [authEpoch, projectId])

  useEffect(() => {
    if (isLoading || preselected.current) return
    const pid = params.get('projectId'), pkg = params.get('packageId'), iid = params.get('itemId')
    if (!pid) return
    preselected.current = true
    if (loadError) return
    const pool = items.filter((it) => it.projectId === pid && (!pkg || it.packageId === pkg) && (!iid || it.itemId === iid) && it.mode === 'Normal')
    if (pool.length === 1) { setSelectedItemKey(`${pool[0].projectId}:${pool[0].itemId}`); setNavNote('') }
    else if (pool.length === 0) setNavNote('Hạng mục được chọn không còn chờ giao sửa chữa thường.')
    else setNavNote('Gói có nhiều hạng mục chờ giao — chọn hạng mục cần giao trong danh sách.')
  }, [isLoading, items, params, loadError])

  const selected = items.find((it) => `${it.projectId}:${it.itemId}` === selectedItemKey) || null
  const selectedPending = results.some(result =>
    result.projectId === selected?.projectId && result.packageId === selected?.packageId && result.itemId === selected?.itemId)
  const [serverDeadlineError, setServerDeadlineError] = useState('')
  const dueAt = deadline + 'T23:59:59'
  useEffect(() => { setServerDeadlineError(''); setFieldError(undefined) }, [selectedItemKey, authEpoch])
  useEffect(() => { setConfirmed(undefined) }, [authEpoch])

  const crewCodes = shortDisplayCodes(crews.map(crew => crew.id), 'CREW')
  const nameCounts = new Map<string, number>()
  for (const crew of crews) {
    const name = crew.name.trim().toLocaleLowerCase('vi')
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
  }
  const crewLabel = (crew: (typeof crews)[number]) =>
    (nameCounts.get(crew.name.trim().toLocaleLowerCase('vi')) ?? 0) > 1
      ? crew.name + ' · ' + crewCodes.get(crew.id)
      : crew.name
  const crewProject = selected?.mode === 'Normal' ? selected.projectId : undefined

  useEffect(() => {
    setCrews([])
    setCrewId('')
    setCrewStatus(crewProject ? 'loading' : 'idle')
    if (!crewProject) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    fastTrackService.getCrews(crewProject, controller.signal)
      .then(rows => {
        if (!current()) return
        setCrews(rows.map(c => ({ id: c.id, name: c.name })))
        setCrewStatus('ready')
      })
      .catch(() => { if (current()) setCrewStatus('error') })
    return () => controller.abort()
  }, [crewProject, authEpoch])

  useEffect(() => {
    const my = ++srcSeq.current
    const current = () => srcSeq.current === my && useAuthStore.getState().authEpoch === authEpoch
    setSrcId('')
    if (selected?.mode !== 'Normal') { setSrc({ status: 'idle', sources: [], issues: [] }); return }
    setSrc({ status: 'loading', sources: [], issues: [] })
    // Chỉ Normal dùng resolver trực tiếp; giữ nguyên resolver và hành vi FastTrack.
    const normalSources = { ...fastTrackFormSources, surveyIdForDetection: (projectId: string, detectionId: string) => repairService.surveyIdForRepairDetection(projectId, selected.defectId, detectionId) }
    normalSources.derive({ projectId: selected.projectId, defectId: selected.defectId, packageId: selected.packageId, itemId: selected.itemId, obligationId: selected.obligationId })
      .then((r) => { if (!current()) return; setSrc({ status: r.sources.length ? 'ready' : 'error', sources: r.sources, issues: r.issues }); if (r.sources.length === 1) setSrcId(r.sources[0].id) })
      .catch((err) => { if (current()) setSrc({ status: 'error', sources: [], issues: [errText(err)] }) })
    return () => { srcSeq.current++ }
  }, [selected, authEpoch])
  const chosenSource = src.sources.find((x) => x.id === srcId) || null

  const errorFor = (field: string) => fieldError?.field === field ? fieldError.message : undefined
  const clearError = (field: string) => setFieldError(error => error?.field === field ? undefined : error)

  const confirmAssignment = (result: Pick<PendingAssignment, 'projectId' | 'packageId' | 'itemId' | 'itemCode' | 'crewName'> & { taskId: string }) => {
    const session = useAuthStore.getState()
    if (session.authEpoch !== authEpoch) return
    invalidateRepairWorkflow(queryClient, authEpoch, session.user?.id, session.user?.role, result.projectId)
    if (!mounted.current) return
    setConfirmed(result)
    setResults(rows => rows.filter(row => assignmentKey(row) !== assignmentKey(result)))
    setItems(rows => rows.filter(row => row.projectId !== result.projectId || row.packageId !== result.packageId || row.itemId !== result.itemId))
  }

  const handleAssign = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selected) return toast.error('Chọn hạng mục cần giao việc.')
    if (selected.mode !== 'Normal') return toast.error('Hạng mục Fast Track được giao ở màn Điều phối nhanh.')
    const form = e.currentTarget
    const rejectField = (field: string, message: string) => {
      setFieldError({ field, message })
      const input = form?.elements.namedItem(field) as HTMLElement | null
      input?.focus()
    }
    const crew = crews.find(entry => entry.id === crewId)
    if (!crew) return rejectField('crew', 'Chọn đội thi công.')
    const invalidDeadline = validateFutureDueAt(dueAt)
    if (invalidDeadline) return rejectField('deadline', invalidDeadline)
    if (!chosenSource) return rejectField('source', 'Chọn nguồn khiếm khuyết.')
    if (!safetyNotes.trim()) return rejectField('instructions', 'Nhập chỉ dẫn và biện pháp an toàn giao thông.')
    if (selectedPending) return toast.error('Lệnh giao trước đó chưa đối chiếu xong; bấm "Đối chiếu lại" thay vì gửi lệnh mới.')
    if (!submitGuard.acquire()) return
    try {
      setSubmitting(true)
      setServerDeadlineError('')
      setFieldError(undefined)
      const crewName = crewLabel(crew)
      const { taskId } = await repairService.assignNormalItem({
        projectId: selected.projectId,
        packageId: selected.packageId,
        itemId: selected.itemId,
        defectId: selected.defectId,
        crewId,
        crewName,
        dueAt,
        instructions: safetyNotes.trim(),
        sourceKind: chosenSource.pins.sourceKind as 'REPORTER' | 'SURVEY',
        surveyId: chosenSource.pins.surveyId || undefined,
        pins: { segmentSetId: chosenSource.pins.segmentSetId ?? null, layoutRevisionId: chosenSource.pins.layoutRevisionId ?? null, slabId: chosenSource.pins.slabId ?? null, mapPublicationId: chosenSource.pins.mapPublicationId ?? null, crsProfileRevisionId: chosenSource.pins.crsProfileRevisionId ?? null },
      })
      confirmAssignment({ ...selected, crewName, taskId })
    } catch (err) {
      if (!mounted.current || useAuthStore.getState().authEpoch !== authEpoch) return
      const pending = refreshPending()
      if (errText(err).includes('1000')) { setFieldError({field:'instructions',message:'Chỉ dẫn quá dài, vui lòng rút gọn nội dung'}); return }
      const rejectedDeadline = dueAtValidationMessage(err)
      if (rejectedDeadline) {
        setServerDeadlineError(rejectedDeadline)
        setFieldError({ field: 'deadline', message: rejectedDeadline })
        return
      }
      if (pending.some(entry => entry.projectId === selected.projectId && entry.packageId === selected.packageId && entry.itemId === selected.itemId)) {
        toast.warning(`Chưa xác nhận được kết quả giao ${selected.itemCode}. Vui lòng đối chiếu lại.`)
      } else toast.error('Không giao được việc: ' + errText(err))
    } finally {
      submitGuard.release()
      if (mounted.current && useAuthStore.getState().authEpoch === authEpoch) setSubmitting(false)
    }
  }

  const reconcileAssignment = async (result: PendingAssignment) => {
    if (!submitGuard.acquire()) return
    setSubmitting(true)
    try {
      const { taskId } = await repairService.reconcileNormalAssignment(result)
      confirmAssignment({ ...result, taskId })
    } catch (err) {
      if (!mounted.current || useAuthStore.getState().authEpoch !== authEpoch) return
      refreshPending()
      toast.error('Chưa đối chiếu được: ' + errText(err))
    } finally {
      submitGuard.release()
      if (mounted.current && useAuthStore.getState().authEpoch === authEpoch) setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-brand-dark tracking-tight">
          Phân Công Đội Thi Công
        </h1>
      </div>

      {confirmed && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-sm">
          <p role="status" className="font-semibold text-[var(--success)]">Đã giao {confirmed.itemCode} cho {confirmed.crewName}.</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <Link className="font-semibold text-[var(--accent-ink)] underline" to={'/pm/field-tasks?' + new URLSearchParams({ projectId: confirmed.projectId, taskId: confirmed.taskId })}>Xem nhiệm vụ</Link>
            <Link className="text-[var(--text-secondary)] underline" to={'/pm/proposals?' + new URLSearchParams({ projectId: confirmed.projectId })}>Về gói sửa chữa</Link>
          </div>
        </div>
      )}

      {results.filter(result => result.projectId === projectId).map(result => (
        <div key={assignmentKey(result)} data-testid="assign-result" className="p-4 rounded-xl border text-xs bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300">
          <p role="status" className="font-semibold">Chưa xác nhận được kết quả giao {result.itemCode} cho {result.crewName}.</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" className="font-semibold underline" disabled={submitting} onClick={() => void reconcileAssignment(result)}>Đối chiếu lại</button>
          </div>
          {result.taskId && <details className="mt-2">
            <summary className="cursor-pointer">Chi tiết</summary>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono break-all">
              <span data-testid="assign-task-id" title={result.taskId}>ID nhiệm vụ: {shortDisplayCode(result.taskId, 'TASK')}</span>
              <CopyButton value={result.taskId} label="Sao chép ID nhiệm vụ" />
            </div>
          </details>}
        </div>
      ))}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Cột trái: Card Form phân công */}
        <div className="lg:col-span-2">
          <Card className="p-4 sm:p-6">
            <form onSubmit={handleAssign} noValidate className="grid min-w-0 gap-4 sm:grid-cols-2">
              {loadError && (
                <div role="alert" className="p-3 text-xs text-rose-600 dark:text-rose-400 bg-rose-500/12 border border-rose-500/35 rounded-lg sm:col-span-2">
                  Không tải được hạng mục chờ giao việc: {loadError}
                </div>
              )}
              <div className="min-w-0 sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
                  Hạng Mục Cần Giao Việc
                </label>
                <select
                  aria-label="Hạng mục cần giao việc"
                  value={selectedItemKey}
                  onChange={(e) => {
                    setSrcId('')
                    setNavNote('')
                    setSelectedItemKey(e.target.value)
                  }}
                  disabled={submitting}
                  className="w-full px-3.5 py-2 text-sm bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f97316]/35 cursor-pointer"
                >
                  <option value="">{isLoading ? 'Đang tải...' : '— Chọn hạng mục chờ giao việc —'}</option>
                  {items.map((it) => (
                    <option key={`${it.projectId}:${it.itemId}`} value={`${it.projectId}:${it.itemId}`}>
                      {it.itemCode} ({it.mode === 'Normal' ? 'Sửa chữa thường' : 'Điều phối nhanh'})
                    </option>
                  ))}
                </select>
                {navNote && <p role="status" className="text-[11px] text-amber-700 mt-1">{navNote}</p>}
                {!isLoading && !loadError && items.length === 0 && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Chưa có hạng mục chờ giao việc. Hạng mục thường cần Giám sát duyệt trước khi giao.
                  </p>
                )}
                {selected && selected.mode !== 'Normal' && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Hạng mục Fast Track được giao ở màn Điều phối nhanh (cần chính sách đã công bố), không giao ở đây.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
                  Chỉ Định Đội Thi Công
                </label>
                <select
                  aria-label="Đội thi công"
                  name="crew"
                  aria-invalid={!!errorFor('crew')}
                  aria-describedby={errorFor('crew') ? 'assign-crew-error' : undefined}
                  value={crewId}
                  onChange={(e) => { setCrewId(e.target.value); clearError('crew') }}
                  disabled={crewStatus !== 'ready' || submitting}
                  className="w-full px-3.5 py-2 text-sm bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f97316]/35 cursor-pointer"
                >
                  <option value="">{selected ? '— Chọn đội thi công —' : 'Chọn hạng mục trước'}</option>
                  {crews.map((c) => (
                    <option key={c.id} value={c.id}>{crewLabel(c)}</option>
                  ))}
                </select>
                {errorFor('crew') && <p id="assign-crew-error" role="alert" className="mt-1 text-xs text-[var(--danger)]">{errorFor('crew')}</p>}
                {crewStatus === 'loading' && <p role="status" className="mt-1 text-xs text-[var(--text-muted)]">Đang tải đội thi công…</p>}
                {crewStatus === 'error' && <p role="alert" className="mt-1 text-xs text-[var(--danger)]">Không tải được danh sách đội thi công.</p>}
                {crewStatus === 'ready' && crews.length === 0 && (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Dự án chưa có đội thi công còn hiệu lực.</p>
                )}
              </div>

              <div>
                <InputField
                  label="Hạn Chót Hoàn Thành"
                  name="deadline"
                  type="date"
                  value={deadline}
                  aria-describedby="assign-deadline-details"
                  aria-invalid={!!(serverDeadlineError || errorFor('deadline'))}
                  onChange={(e) => { setDeadline(e.target.value); setServerDeadlineError(''); clearError('deadline') }}
                  disabled={submitting}
                  required
                />
                <p id="assign-deadline-details" role={serverDeadlineError || errorFor('deadline') ? 'alert' : undefined} className={serverDeadlineError || errorFor('deadline') ? 'mt-1 text-xs text-[var(--danger)]' : 'mt-1 text-xs text-[var(--text-muted)]'}>
                  {serverDeadlineError || errorFor('deadline') || 'Hạn tính đến 23:59:59 giờ Việt Nam.'}
                </p>
              </div>

              <div className="min-w-0 sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
                  Nguồn Khuyết Tật
                </label>
                {!selected && <p className="text-[11px] text-[var(--text-muted)]">Chọn hạng mục để đọc nguồn khuyết tật từ máy chủ.</p>}
                {src.status === 'loading' && <p role="status" className="text-[11px] text-[var(--text-muted)]">Đang đọc nguồn khuyết tật từ máy chủ…</p>}
                {src.status === 'ready' && src.sources.length === 1 && (
                  <p data-testid="assign-source" className="break-words rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-secondary)]">{src.sources[0].label}</p>
                )}
                {src.status === 'ready' && src.sources.length > 1 && (
                  <select aria-label="Nguồn khuyết tật" data-testid="assign-source" name="source" aria-invalid={!!errorFor('source')} aria-describedby={errorFor('source') ? 'assign-source-field-error' : undefined} value={srcId} disabled={submitting} onChange={(e) => { setSrcId(e.target.value); clearError('source') }} className="w-full px-3.5 py-2 text-sm bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f97316]/35 cursor-pointer">
                    <option value="">— Chọn nguồn khuyết tật —</option>
                    {src.sources.map((x) => (<option key={x.id} value={x.id}>{x.label}</option>))}
                  </select>
                )}
                {errorFor('source') && <p id="assign-source-field-error" role="alert" className="mt-1 text-xs text-[var(--danger)]">{errorFor('source')}</p>}
                {src.status === 'error' && (
                  <div role="alert" data-testid="assign-source-error" className="p-3 text-xs text-rose-600 dark:text-rose-400 bg-rose-500/12 border border-rose-500/35 rounded-lg">
                    Không xác định được nguồn khuyết tật của hạng mục nên khóa giao việc: {src.issues.join(' · ') || 'máy chủ không trả nguồn.'}
                  </div>
                )}
                {src.status === 'ready' && src.issues.length > 0 && <p className="text-[11px] text-amber-700 mt-1">{src.issues.join(' · ')}</p>}
              </div>

              <div className="min-w-0 sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
                  Biện Pháp Đảm Bảo An Toàn Giao Thông
                </label>
                <textarea
                  aria-label="Biện pháp đảm bảo an toàn giao thông"
                  name="instructions"
                  aria-invalid={!!errorFor('instructions')}
                  aria-describedby={errorFor('instructions') ? 'assign-instructions-error' : undefined}
                  value={safetyNotes}
                  disabled={submitting}
                  onChange={(e) => { setSafetyNotes(e.target.value); clearError('instructions') }}
                  rows={3}
                  placeholder="Chỉ dẫn thi công và biện pháp an toàn giao thông..."
                  className="w-full px-3.5 py-2 text-sm bg-[var(--surface-raised)] text-[var(--foreground)] border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#f97316]/35"
                />
                {errorFor('instructions') && <p id="assign-instructions-error" role="alert" className="mt-1 text-xs text-[var(--danger)]">{errorFor('instructions')}</p>}
                {selected?.obligationId && chosenSource && <div><RepairLocationPanel projectId={selected.projectId} itemId={selected.itemId} obligationId={selected.obligationId} pins={{...chosenSource.pins,routeVersionId:chosenSource.routeVersionId}} human={safetyNotes.trim()} /></div>}
              </div>

              {selected?.mode === 'Normal' && <Button type="submit" disabled={submitting || selectedPending || src.status !== 'ready' || crewStatus === 'loading' || crewStatus === 'error'} className="w-full sm:col-span-2 sm:w-auto sm:justify-self-end" size="lg" icon={<Users2 className="w-4 h-4" />}>
                Ban Hành Lệnh Giao Việc
              </Button>}
            </form>
          </Card>
        </div>

        <Card className="p-5">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Sau khi giao việc
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Mở nhiệm vụ để theo dõi đội thi công và hồ sơ hiện trường trước khi chuyển nghiệm thu.
          </p>
        </Card>
      </div>
    </div>
  )
}
