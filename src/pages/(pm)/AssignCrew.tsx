import React, { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardCheck, ShieldAlert, Users2 } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { PageHeader } from '../../components/ui/PageHeader'
import { InputField } from '../../components/ui/InputField'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { repairService, AssignableRepairItem } from '../../api/services/repairService'
import { fastTrackService } from '../../api/services/fastTrackService'
import { fastTrackFormSources, type FastTrackSource } from '../../api/services/fastTrackFormSources'
import { useToastStore } from '../../store/toastStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { fieldTimeInput, parseFieldDueAt } from '../../utils/fieldDueAt'

export const AssignCrew: React.FC = () => {
  const toast = useToastStore()
  const submitGuard = useSubmitGuard()
  const [items, setItems] = useState<AssignableRepairItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedItemKey, setSelectedItemKey] = useState('')
  const [crews, setCrews] = useState<Array<{ id: string; name: string }>>([])
  const [crewId, setCrewId] = useState('')
  const [deadline, setDeadline] = useState(() =>
    fieldTimeInput(new Date(Date.now() + 3 * 86400000).toISOString()).slice(0, 10),
  )
  const [src, setSrc] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error'
    sources: FastTrackSource[]
    issues: string[]
  }>({ status: 'idle', sources: [], issues: [] })
  const [srcId, setSrcId] = useState('')
  const srcSeq = useRef(0)
  const [result, setResult] = useState<null | {
    itemCode: string
    crewName: string
    taskId: string
    projectId: string
    state: 'confirmed' | 'pending'
    note?: string
    itemId: string
    packageId: string
  }>(null)
  const [safetyNotes, setSafetyNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [params] = useSearchParams()
  const preselected = useRef(false)
  const [navNote, setNavNote] = useState('')

  const errText = (err: unknown): string => {
    const e = err as {
      response?: { status?: number; data?: { detail?: string; title?: string; code?: string } }
      message?: string
    }
    const detail =
      e?.response?.data?.detail ||
      e?.response?.data?.title ||
      e?.response?.data?.code ||
      e?.message ||
      'Lỗi không xác định'
    return e?.response?.status ? `HTTP ${e.response.status}: ${detail}` : detail
  }

  const loadItems = async () => {
    try {
      setIsLoading(true)
      setLoadError(null)
      setItems(await repairService.fetchAssignableItems())
    } catch (err) {
      setLoadError(errText(err))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadItems()
  }, [])

  useEffect(() => {
    if (isLoading || preselected.current) return
    const pid = params.get('projectId')
    const pkg = params.get('packageId')
    const iid = params.get('itemId')
    if (!pid) return
    preselected.current = true
    if (loadError) return
    const pool = items.filter(
      (it) =>
        it.projectId === pid &&
        (!pkg || it.packageId === pkg) &&
        (!iid || it.itemId === iid) &&
        it.mode === 'Normal',
    )
    if (pool.length === 1) {
      setSelectedItemKey(`${pool[0].projectId}:${pool[0].itemId}`)
      setNavNote('')
    } else if (pool.length === 0) {
      setNavNote(
        'Hạng mục được chọn không còn ở trạng thái chờ giao (ReadyToAssign) hoặc không phải hạng mục Normal.',
      )
    } else {
      setNavNote('Gói có nhiều hạng mục chờ giao — chọn hạng mục cần giao trong danh sách.')
    }
  }, [isLoading, items, params, loadError])

  const selected = items.find((it) => `${it.projectId}:${it.itemId}` === selectedItemKey) || null
  const due = parseFieldDueAt(deadline + 'T23:59:59')
  const deadlineError = !Number.isFinite(due) ? 'Chọn ngày hoàn thành hợp lệ (UTC+07:00).' : ''

  useEffect(() => {
    setCrews([])
    setCrewId('')
    if (!selected) return
    let active = true
    fastTrackService
      .getCrews(selected.projectId)
      .then((rows) => {
        if (active) setCrews(rows.map((c) => ({ id: c.id, name: c.name })))
      })
      .catch((err) => {
        if (active) toast.error('Không tải được danh sách đội thi công: ' + errText(err))
      })
    return () => {
      active = false
    }
  }, [selectedItemKey])

  useEffect(() => {
    const my = ++srcSeq.current
    setSrcId('')
    if (!selected) {
      setSrc({ status: 'idle', sources: [], issues: [] })
      return
    }
    setSrc({ status: 'loading', sources: [], issues: [] })
    const normalSources = {
      ...fastTrackFormSources,
      surveyIdForDetection: (projectId: string, detectionId: string) =>
        repairService.surveyIdForRepairDetection(projectId, selected.defectId, detectionId),
    }
    normalSources
      .derive({
        projectId: selected.projectId,
        defectId: selected.defectId,
        packageId: selected.packageId,
        itemId: selected.itemId,
        obligationId: selected.obligationId,
      })
      .then((r) => {
        if (srcSeq.current !== my) return
        setSrc({
          status: r.sources.length ? 'ready' : 'error',
          sources: r.sources,
          issues: r.issues,
        })
        if (r.sources.length === 1) setSrcId(r.sources[0].id)
      })
      .catch((err) => {
        if (srcSeq.current === my) setSrc({ status: 'error', sources: [], issues: [errText(err)] })
      })
  }, [selectedItemKey])

  const chosenSource = src.sources.find((x) => x.id === srcId) || null

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return toast.error('Chọn hạng mục cần giao việc.')
    if (selected.mode !== 'Normal')
      return toast.error('Hạng mục Fast Track được giao ở màn Điều phối nhanh.')
    if (!crewId) return toast.error('Chọn đội thi công.')
    if (!safetyNotes.trim()) return toast.error('Nhập chỉ dẫn và biện pháp an toàn giao thông.')
    if (deadlineError) return toast.error(deadlineError)
    if (!chosenSource)
      return toast.error(
        src.status === 'ready'
          ? 'Chọn nguồn khuyết tật hợp lệ do máy chủ xác định.'
          : 'Chưa xác định được nguồn khuyết tật của hạng mục; không thể giao việc.',
      )
    if (result?.state === 'pending' && result.itemId === selected.itemId)
      return toast.error('Lệnh giao trước đó chưa đối chiếu xong; bấm "Đối chiếu lại" thay vì gửi lệnh mới.')
    if (!submitGuard.acquire()) return
    try {
      setSubmitting(true)
      const crewName = crews.find((c) => c.id === crewId)?.name || 'Crew đã chọn'
      const out = await repairService.assignNormalItem({
        projectId: selected.projectId,
        packageId: selected.packageId,
        itemId: selected.itemId,
        defectId: selected.defectId,
        crewId,
        dueAt: new Date(due).toISOString(),
        instructions: safetyNotes.trim(),
        sourceKind: chosenSource.pins.sourceKind as 'REPORTER' | 'SURVEY',
        surveyId: chosenSource.pins.surveyId || undefined,
        pins: {
          segmentSetId: chosenSource.pins.segmentSetId ?? null,
          layoutRevisionId: chosenSource.pins.layoutRevisionId ?? null,
          slabId: chosenSource.pins.slabId ?? null,
          mapPublicationId: chosenSource.pins.mapPublicationId ?? null,
          crsProfileRevisionId: chosenSource.pins.crsProfileRevisionId ?? null,
        },
      })
      setResult({
        itemCode: selected.itemCode,
        crewName,
        taskId: out.taskId,
        projectId: selected.projectId,
        state: 'confirmed',
        itemId: selected.itemId,
        packageId: selected.packageId,
      })
      toast.success(`Đã giao ${selected.itemCode} cho ${crewName}.`)
      setSelectedItemKey('')
      setSafetyNotes('')
      await loadItems()
    } catch (err) {
      const pend = err as { taskId?: string; pendingReconcile?: boolean; message?: string }
      if (pend.pendingReconcile && pend.taskId) {
        setResult({
          itemCode: selected.itemCode,
          crewName: crews.find((c) => c.id === crewId)?.name || 'Crew đã chọn',
          taskId: pend.taskId,
          projectId: selected.projectId,
          state: 'pending',
          note: pend.message,
          itemId: selected.itemId,
          packageId: selected.packageId,
        })
        toast.warning(`Đã gửi giao ${selected.itemCode}; chờ đối chiếu kết quả.`)
      } else toast.error('Không giao được việc: ' + errText(err))
    } finally {
      submitGuard.release()
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        breadcrumbs={[
          { label: 'Đề xuất sửa chữa', to: '/pm/proposals' },
          { label: 'Phân công đội thi công' },
        ]}
        title="Phân công đội thi công"
        subtitle="Chỉ định tổ đội hiện trường thực hiện hạng mục đã được phê duyệt."
      />

      {result && (
        <div
          data-testid="assign-result"
          className={`rg-holo-card p-4 text-xs ${
            result.state === 'confirmed'
              ? 'border-emerald-500/45 bg-emerald-500/10'
              : 'border-amber-500/45 bg-amber-500/10'
          }`}
        >
          <p role="status" className="font-semibold text-[var(--rg-text)]">
            {result.state === 'confirmed'
              ? `Đã giao ${result.itemCode} cho ${result.crewName}.`
              : `Đã gửi lệnh giao ${result.itemCode} cho ${result.crewName} nhưng chưa xác nhận được kết quả — cần đối chiếu.`}
          </p>
          {result.note && (
            <p className="mt-1 break-words text-[var(--rg-text-secondary)]">{result.note}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {result.state === 'confirmed' && (
              <Link
                data-testid="assign-view-task"
                to={`/pm/field-tasks?tab=MEASUREMENTS&projectId=${result.projectId}&highlightCode=${result.taskId}`}
                className="font-semibold underline text-[#f97316]"
              >
                Xem nhiệm vụ
              </Link>
            )}
            {result.state === 'pending' && (
              <ActionButton
                label="Đối chiếu lại"
                pendingLabel="Đang đối chiếu"
                successLabel="Đã xác nhận"
                onAction={async () => {
                  try {
                    await repairService.readAssignment(
                      result.projectId,
                      result.packageId,
                      result.itemId,
                      result.taskId,
                    )
                    setResult({ ...result, state: 'confirmed', note: undefined })
                    toast.success(`Đã giao ${result.itemCode} cho ${result.crewName}.`)
                    await loadItems()
                  } catch (err) {
                    toast.error('Chưa đối chiếu được: ' + errText(err))
                  }
                }}
              />
            )}
            <ArcButton variant="ghost" size="sm" onClick={() => setResult(null)}>
              Ẩn
            </ArcButton>
          </div>
          <details className="mt-2.5 text-[var(--rg-text-secondary)]">
            <summary className="cursor-pointer font-semibold">Chi tiết mã nhiệm vụ</summary>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono break-all">
              <span data-testid="assign-task-id">Mã nhiệm vụ: {result.taskId}</span>
              <CopyButton value={result.taskId} label="Sao chép mã" variant="outline" />
            </div>
          </details>
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <SkeletonLayout variant="split" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 rg-holo-card p-6">
            <form onSubmit={handleAssign} className="grid min-w-0 gap-4 sm:grid-cols-2">
              {loadError && (
                <div className="sm:col-span-2">
                  <ErrorState
                    title="Không tải được hạng mục chờ giao việc"
                    message={loadError}
                    onRetry={() => loadItems()}
                  />
                </div>
              )}

              <div className="min-w-0 sm:col-span-2">
                <label className="rg-label">Hạng mục cần giao việc</label>
                <select
                  aria-label="Hạng mục cần giao việc"
                  value={selectedItemKey}
                  onChange={(e) => setSelectedItemKey(e.target.value)}
                  className="rg-field w-full"
                >
                  <option value="">
                    {isLoading ? 'Đang tải...' : '— Chọn hạng mục chờ giao việc —'}
                  </option>
                  {items.map((it) => (
                    <option key={`${it.projectId}:${it.itemId}`} value={`${it.projectId}:${it.itemId}`}>
                      {it.projectName} · {it.packageCode} · {it.itemCode} ({it.mode})
                    </option>
                  ))}
                </select>
                {navNote && <p role="status" className="text-[11px] text-amber-500 mt-1">{navNote}</p>}
                {!isLoading && !loadError && items.length === 0 && (
                  <p className="text-[11px] text-[var(--rg-text-muted)] mt-1">
                    Không có hạng mục chờ giao việc. Hạng mục thông thường cần Giám sát duyệt trước khi giao.
                  </p>
                )}
                {selected && selected.mode !== 'Normal' && (
                  <p className="text-[11px] text-amber-500 mt-1">
                    Hạng mục Fast Track được giao ở màn Điều phối nhanh.
                  </p>
                )}
              </div>

              <div>
                <label className="rg-label">Chỉ định đội thi công</label>
                <select
                  aria-label="Đội thi công"
                  value={crewId}
                  onChange={(e) => setCrewId(e.target.value)}
                  disabled={!selected}
                  className="rg-field w-full"
                >
                  <option value="">{selected ? '— Chọn đội thi công —' : 'Chọn hạng mục trước'}</option>
                  {crews.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {selected && crews.length === 0 && (
                  <p className="text-[11px] text-[var(--rg-text-muted)] mt-1">
                    Dự án chưa có thành viên Crew còn hiệu lực.
                  </p>
                )}
              </div>

              <InputField
                label="Hạn chót hoàn thành"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
                error={deadlineError || undefined}
                helperText="Hạn tính đến 23:59:59 giờ Việt Nam."
              />

              <div className="min-w-0 sm:col-span-2">
                <label className="rg-label">Nguồn khuyết tật</label>
                {!selected && (
                  <p className="text-[11px] text-[var(--rg-text-muted)]">
                    Chọn hạng mục để đọc nguồn khuyết tật từ máy chủ.
                  </p>
                )}
                {src.status === 'loading' && (
                  <p role="status" className="text-[11px] text-[var(--rg-text-muted)]">
                    Đang đọc nguồn khuyết tật từ máy chủ…
                  </p>
                )}
                {src.status === 'ready' && src.sources.length === 1 && (
                  <input
                    readOnly
                    aria-label="Nguồn khuyết tật"
                    data-testid="assign-source"
                    value={src.sources[0].label}
                    className="rg-field w-full opacity-90"
                  />
                )}
                {src.status === 'ready' && src.sources.length > 1 && (
                  <select
                    aria-label="Nguồn khuyết tật"
                    data-testid="assign-source"
                    value={srcId}
                    onChange={(e) => setSrcId(e.target.value)}
                    className="rg-field w-full"
                  >
                    <option value="">— Chọn nguồn khuyết tật —</option>
                    {src.sources.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                )}
                {src.status === 'error' && (
                  <div data-testid="assign-source-error">
                    <ErrorState
                      title="Không xác định được nguồn khuyết tật"
                      message={src.issues.join(' · ') || 'Máy chủ không trả nguồn.'}
                    />
                  </div>
                )}
                {src.status === 'ready' && src.issues.length > 0 && (
                  <p className="text-[11px] text-amber-500 mt-1">{src.issues.join(' · ')}</p>
                )}
              </div>

              <div className="min-w-0 sm:col-span-2">
                <label className="rg-label">Biện pháp đảm bảo an toàn giao thông</label>
                <textarea
                  aria-label="Biện pháp đảm bảo an toàn giao thông"
                  value={safetyNotes}
                  onChange={(e) => setSafetyNotes(e.target.value)}
                  rows={3}
                  placeholder="Chỉ dẫn thi công và biện pháp an toàn giao thông..."
                  className="rg-field w-full"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <ArcButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={submitting}
                  disabled={submitting || !selected || !chosenSource || !!deadlineError}
                >
                  <Users2 className="w-4 h-4" />
                  <span>Ban hành lệnh giao việc</span>
                </ArcButton>
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <div className="rg-holo-card p-5 space-y-4">
              <h3 className="text-sm font-display font-bold text-[var(--rg-text)] flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#f97316]" />
                <span>Các bước phân công hiện trường</span>
              </h3>
              <ol className="space-y-3 text-xs text-[var(--rg-text-secondary)]">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316] font-bold flex items-center justify-center shrink-0 text-[11px]">
                    1
                  </span>
                  <div>
                    <strong className="text-[var(--rg-text)] block">Chọn đội chuyên môn</strong>
                    <span className="text-[11px] text-[var(--rg-text-muted)]">
                      Chỉ định tổ đội có năng lực phù hợp tính chất hư hỏng.
                    </span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[11px]">
                    2
                  </span>
                  <div>
                    <strong className="text-[var(--rg-text)] block">Đồng bộ qua di động</strong>
                    <span className="text-[11px] text-[var(--rg-text-muted)]">
                      Lệnh giao việc cùng GPS được chuyển đến tổ trưởng.
                    </span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[11px]">
                    3
                  </span>
                  <div>
                    <strong className="text-[var(--rg-text)] block">Ghi nhận và nghiệm thu</strong>
                    <span className="text-[11px] text-[var(--rg-text-muted)]">
                      Chụp ảnh trước/sau và lập nhật ký thi công.
                    </span>
                  </div>
                </li>
              </ol>
            </div>

            <div className="rg-holo-card border-amber-500/40 bg-amber-500/10 p-4 text-xs text-[var(--rg-text)] flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="font-semibold block mb-0.5 text-amber-400">
                  Lưu ý an toàn thi công
                </strong>
                Mọi vị trí thi công trên tuyến bắt buộc bố trí biển báo cảnh báo từ xa tối thiểu
                150m và người phân luồng giao thông.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
export default AssignCrew
