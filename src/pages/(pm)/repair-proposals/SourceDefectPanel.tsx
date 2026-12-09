import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ClipboardCheck, FileSearch, ImageOff, Images, Maximize2, Ruler, Wrench, X } from 'lucide-react'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { Empty, Feedback, Loading, PanelButton, PanelShell, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { DEFECT_TYPE_LABELS } from '../../../api/services/surveyService'
import { defectSeverity, defectStatus, fastTrackTime, fastTrackTypeName } from '../fast-track/defectPresentation'
import { workflowCollection } from '../../../api/services/workflowCollection'
import { fieldTaskReadService, type FieldMeasurement } from '../../../api/services/fieldTaskReadService'
import { fieldTaskCodeLabel, fieldTaskStatusLabel } from '../../../api/services/fieldTaskService'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'

interface SourceDefectOrigin {
  kind?: string | null
  id?: string | null
  caseId?: string | null
}

interface SourceDefect {
  defectId: string
  defectTypeCode?: string | null
  severity?: string | null
  status?: string | null
  geometryWkt?: string | null
  srid?: number | null
  dataKind?: string | null
  version?: string | null
  sources?: SourceDefectOrigin[] | null
  missingSections?: string[] | null
  evidence?: Array<{ evidenceId: string; contentPath?: string | null; sourceKind?: string | null; capturedAt?: string | null }> | null
}

interface ItemDetailSnapshot {
  repairPlan?: string | null
  checklistVersion?: string | null
  mode?: string | null
  state?: string | null
  sourceContext?: {
    scope?: {
      routeLabel?: string | null
      fromMeters?: number | null
      toMeters?: number | null
      offsetFromMeters?: number | null
      offsetToMeters?: number | null
    } | null
  } | null
}

interface FieldMeasurementPhoto {
  fileId: string
  purpose?: string | null
  capturedAt?: string | null
  mediaType?: string | null
}

interface AuthorizedFieldTaskSummary {
  id: string
  taskCode?: string | null
  status?: string | null
  mode?: string | null
  purpose?: string | null
  requiredMeasurementType?: number
  instructions?: string | null
  submission?: {
    id: string
    revision: number
    readiness?: string | null
    observedChainageMeters?: number | null
    measurements: FieldMeasurement[]
    evidence: FieldMeasurementPhoto[]
  } | null
  pmReview?: {
    decision: string
    reason: string
    occurredAt: string
  } | null
}

const MISSING_SECTION_LABELS: Record<string, string> = {
  AI_SOURCE_UNAVAILABLE: 'Endpoint source-defect chưa trả ảnh/chi tiết phát hiện AI (AI_SOURCE_UNAVAILABLE).',
  SOURCE_EVIDENCE_UNAVAILABLE: 'Endpoint source-defect chưa trả ảnh minh chứng nguồn gốc (SOURCE_EVIDENCE_UNAVAILABLE).',
}

function formatSourceOrigin(src: SourceDefectOrigin): { label: string; code: string } {
  const kind = (src.kind || '').toUpperCase()
  const shortId = src.id ? src.id.slice(-6).toUpperCase() : ''
  if (kind === 'AIDETECTION' || kind === 'AI_DETECTION') {
    return { label: 'Phát hiện Drone AI', code: shortId ? `DET-${shortId}` : 'AI Detection' }
  }
  if (kind === 'REPORT' || kind === 'CITIZEN_REPORT') {
    return { label: 'Phản ánh người dân', code: shortId ? `RPT-${shortId}` : 'Report' }
  }
  if (kind === 'FIELDOBSERVATION' || kind === 'FIELD_OBSERVATION') {
    return { label: 'Ghi nhận hiện trường', code: shortId ? `OBS-${shortId}` : 'Field Observation' }
  }
  return { label: src.kind || 'Nguồn khác', code: shortId || '—' }
}

function reviewDecisionLabel(decision?: string | null): string {
  const up = (decision || '').toUpperCase()
  if (up === 'CONFIRM' || up === 'APPROVED' || up === 'PASS') return 'PM đã thẩm định đạt'
  if (up === 'REJECT' || up === 'REJECTED') return 'PM từ chối'
  if (up === 'REQUEST_RECHECK' || up === 'RECHECK') return 'Yêu cầu đo lại'
  return decision ? defectStatus(decision) : 'Chưa thẩm định'
}

function InfoPair({ label, value, mono = false, full = false }: { label: string; value: React.ReactNode; mono?: boolean; full?: boolean }) {
  return (
    <div className={`min-w-0 space-y-0.5 ${full ? 'sm:col-span-2' : ''}`}>
      <dt className="text-xs text-[var(--rg-text-muted)] font-medium">{label}</dt>
      <dd className={`text-sm font-semibold text-[var(--rg-text)] break-words ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  )
}

/**
 * Khiếm khuyết gốc & hồ sơ đo đạc của hạng mục (xếp dọc 1 cột, không nested multi-column):
 * - GET …/items/{itemId}/source-defect (PM/Sup)
 * - GET …/items/{itemId} (khi showProposalSummary = true)
 * - GET /projects/{p}/field-inspection-tasks + submission + history + evidence content (PM/Sup được BE cấp quyền)
 */
export const SourceDefectPanel: React.FC<{
  projectId: string
  packageId: string
  items: RepairItem[]
  autoLoad?: boolean
  showProposalSummary?: boolean
}> = ({ projectId, packageId, items, autoLoad = false, showProposalSummary = false }) => {
  const { names: typeNames } = useDefectTypeNames()
  const [itemId, setItemId] = useState(items[0]?.id || '')
  useEffect(() => { if (!items.some((i) => i.id === itemId)) setItemId(items[0]?.id || '') }, [items, itemId])

  const [data, setData] = useState<SourceDefect | null>(null)
  const [itemDetail, setItemDetail] = useState<ItemDetailSnapshot | null>(null)
  const [fieldTasks, setFieldTasks] = useState<AuthorizedFieldTaskSummary[]>([])
  const [fieldTasksError, setFieldTasksError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [errorDetails, setErrorDetails] = useState('')
  const [images, setImages] = useState<Record<string, string>>({})
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)
  const imagesRef = useRef<Record<string, string>>({})
  const itemSeq = useRef(0)
  const request = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)
  const [imgError, setImgError] = useState('')

  const revokeAllImages = useCallback(() => {
    Object.values(imagesRef.current).forEach((u) => URL.revokeObjectURL(u))
    imagesRef.current = {}
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      itemSeq.current++
      request.current?.abort()
      revokeAllImages()
    }
  }, [revokeAllImages])

  useEffect(() => {
    itemSeq.current++
    request.current?.abort()
    revokeAllImages()
    setData(null)
    setItemDetail(null)
    setFieldTasks([])
    setFieldTasksError('')
    setLoading(false)
    setError('')
    setErrorDetails('')
    setImages({})
    setLightbox(null)
    setImgError('')
  }, [itemId, projectId, packageId, revokeAllImages])

  const fetchAuthorizedBlobImage = useCallback(async (key: string, apiPath: string, mySeq: number, signal?: AbortSignal) => {
    const r = await apiClient.get<Blob>(apiPath, { responseType: 'blob', signal })
    if (!r.data.type.startsWith('image/')) throw new Error('Máy chủ không trả nội dung ảnh.')
    const nextUrl = URL.createObjectURL(r.data)
    if (!mountedRef.current || itemSeq.current !== mySeq) {
      URL.revokeObjectURL(nextUrl)
      return
    }
    const prev = imagesRef.current[key]
    if (prev && prev !== nextUrl) URL.revokeObjectURL(prev)
    imagesRef.current = { ...imagesRef.current, [key]: nextUrl }
    setImages({ ...imagesRef.current })
  }, [])

  const load = useCallback(async () => {
    if (!itemId) return
    const item = items.find((row) => row.id === itemId)
    if (!item) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const my = ++itemSeq.current
    setLoading(true)
    setError('')
    setErrorDetails('')
    setFieldTasksError('')
    setData(null)
    setItemDetail(null)
    setFieldTasks([])
    setImgError('')
    revokeAllImages()
    setImages({})

    try {
      const [srcResult, detailResult, fieldResult] = await Promise.allSettled([
        apiClient.get<SourceDefect>(
          `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}/source-defect`,
          { signal: controller.signal },
        ),
        showProposalSummary
          ? apiClient.get<ItemDetailSnapshot>(
              `/projects/${projectId}/repair-packages/${packageId}/items/${itemId}`,
              { signal: controller.signal },
            )
          : Promise.resolve(null),
        (async () => {
          const rows = await workflowCollection<{ id: string; projectId: string; defectIds?: string[] | null; defectId?: string }>(
            `/projects/${projectId}/field-inspection-tasks`,
            projectId,
            controller.signal,
          )
          const matched = rows.filter((t) => t.defectId === item.defectId || t.defectIds?.includes(item.defectId)).slice(0, 5)
          const summaries: AuthorizedFieldTaskSummary[] = []
          for (const t of matched) {
            if (controller.signal.aborted) break
            const read = await fieldTaskReadService.read(projectId, t.id, controller.signal)
            const rawTask = read.task as unknown as {
              taskCode?: string | null
              status?: string | null
              mode?: string | null
              purpose?: string | null
              requiredMeasurementType?: number
              instructions?: string | null
            }
            const sub = read.submission as unknown as {
              id: string
              revision: number
              readiness?: string | null
              measurements?: FieldMeasurement[]
              evidence?: FieldMeasurementPhoto[]
              locationProof?: { observedChainageMeters?: number | null } | null
            } | null
            const reviews = read.history.details?.reviews ?? []
            const latestReview = sub
              ? reviews
                  .filter((r) => r.submissionId === sub.id)
                  .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
                  .at(-1)
              : reviews.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)).at(-1)
            summaries.push({
              id: t.id,
              taskCode: rawTask.taskCode,
              status: rawTask.status,
              mode: rawTask.mode,
              purpose: rawTask.purpose,
              requiredMeasurementType: rawTask.requiredMeasurementType,
              instructions: rawTask.instructions,
              submission: sub
                ? {
                    id: sub.id,
                    revision: sub.revision,
                    readiness: sub.readiness,
                    observedChainageMeters: sub.locationProof?.observedChainageMeters ?? null,
                    measurements: sub.measurements ?? [],
                    evidence: (sub.evidence ?? []).filter((ev) => Boolean(ev?.fileId)),
                  }
                : null,
              pmReview: latestReview
                ? { decision: latestReview.decision, reason: latestReview.reason, occurredAt: latestReview.occurredAt }
                : null,
            })
          }
          return summaries
        })(),
      ])

      if (!mountedRef.current || itemSeq.current !== my) return

      if (detailResult.status === 'fulfilled' && detailResult.value) {
        setItemDetail(detailResult.value.data)
      }

      if (fieldResult.status === 'fulfilled') {
        setFieldTasks(fieldResult.value)
        const autoPhotos = fieldResult.value
          .flatMap((t) => (t.submission?.evidence ?? []).map((ev) => ({ taskId: t.id, fileId: ev.fileId })))
          .slice(0, 4)
        for (const photo of autoPhotos) {
          if (controller.signal.aborted) break
          const key = `field:${photo.taskId}:${photo.fileId}`
          void fetchAuthorizedBlobImage(
            key,
            `/projects/${encodeURIComponent(projectId)}/field-inspection-tasks/${encodeURIComponent(photo.taskId)}/evidence/${encodeURIComponent(photo.fileId)}/content`,
            my,
            controller.signal,
          ).catch(() => {})
        }
      } else {
        setFieldTasksError(exportError(fieldResult.reason))
      }

      if (srcResult.status === 'fulfilled') {
        const d = srcResult.value.data
        if (d?.defectId !== item.defectId) throw new Error('Khiếm khuyết gốc không khớp hạng mục đang xem.')
        setData(d)
      } else {
        throw srcResult.reason
      }
    } catch (e) {
      if (mountedRef.current && itemSeq.current === my) {
        const details = exportError(e)
        setErrorDetails(details)
        setError(
          /^HTTP 403\b/.test(details)
            ? 'Bạn không có quyền xem khiếm khuyết gốc của hạng mục này.'
            : /^HTTP 404\b/.test(details)
              ? 'Không tìm thấy hồ sơ nguồn của hạng mục này.'
              : 'Không tải được hồ sơ nguồn. Vui lòng thử lại.',
        )
      }
    } finally {
      if (mountedRef.current && itemSeq.current === my) setLoading(false)
    }
  }, [itemId, items, projectId, packageId, showProposalSummary, revokeAllImages, fetchAuthorizedBlobImage])

  useEffect(() => {
    if (autoLoad && itemId) {
      void load()
    }
  }, [autoLoad, itemId, load])

  const openSourceImage = async (ev: NonNullable<SourceDefect['evidence']>[number]) => {
    const my = itemSeq.current
    setImgError('')
    try {
      if (!ev.contentPath || !/^\/(?:api\/v1\/)?(?:projects|cases)\/[\w/-]+$/.test(ev.contentPath)) {
        throw new Error('Máy chủ chưa cung cấp đường dẫn ảnh hợp lệ.')
      }
      const path = ev.contentPath.startsWith('/api/v1') ? ev.contentPath.slice('/api/v1'.length) : ev.contentPath
      await fetchAuthorizedBlobImage(ev.evidenceId, path, my, request.current?.signal)
    } catch (e) {
      if (mountedRef.current && itemSeq.current === my) {
        setImgError(`Không mở được ảnh (quyền được kiểm lại mỗi lần): ${exportError(e)}`)
      }
    }
  }

  const openFieldImage = async (taskId: string, fileId: string) => {
    const my = itemSeq.current
    setImgError('')
    try {
      const path = `/projects/${encodeURIComponent(projectId)}/field-inspection-tasks/${encodeURIComponent(taskId)}/evidence/${encodeURIComponent(fileId)}/content`
      await fetchAuthorizedBlobImage(`field:${taskId}:${fileId}`, path, my, request.current?.signal)
    } catch (e) {
      if (mountedRef.current && itemSeq.current === my) {
        setImgError(`Không mở được ảnh đo đạc hiện trường: ${exportError(e)}`)
      }
    }
  }

  if (!items.length) return null
  const scope = itemDetail?.sourceContext?.scope
  const sources = data?.sources ?? []

  return (
    <PanelShell
      icon={<FileSearch size={18} aria-hidden="true" />}
      title="Khiếm khuyết gốc & Minh chứng nguồn"
      data-testid="source-defect-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {items.length > 1 ? (
          <select
            aria-label="Chọn hạng mục"
            className="rg-field !w-auto text-sm"
            value={itemId}
            onChange={(e) => {
              request.current?.abort()
              ++itemSeq.current
              setItemId(e.target.value)
              setData(null)
              setItemDetail(null)
              setFieldTasks([])
              setLoading(false)
              setError('')
            }}
          >
            {items.map((i, index) => (
              <option key={i.id} value={i.id}>
                Hạng mục {index + 1}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-[var(--rg-text-muted)]">Dữ liệu nguồn theo hạng mục hiện hành</span>
        )}
        <PanelButton variant="secondary" loading={loading} disabled={loading || !itemId} onClick={() => { void load() }}>
          {data ? 'Tải lại hồ sơ nguồn' : 'Xem khiếm khuyết gốc'}
        </PanelButton>
      </div>

      <Feedback error={error || imgError} />
      {errorDetails && (
        <details className="text-xs break-words">
          <summary className="cursor-pointer">Thông tin lỗi để đối soát</summary>
          <p className="mt-1 text-[var(--rg-text-muted)]">{errorDetails}</p>
        </details>
      )}
      {loading && <Loading>Đang đọc hồ sơ nguồn, kết quả đo đạc và minh chứng…</Loading>}

      {(data || itemDetail || fieldTasks.length > 0) && (
        <div className="space-y-4">
          {/* 1. Khiếm khuyết gốc & Nguồn phát hiện */}
          {data && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-3">
              <SectionTitle icon={<FileSearch size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />}>
                Khiếm khuyết gốc &amp; Nguồn phát hiện
              </SectionTitle>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                <InfoPair
                  label="Loại hư hỏng"
                  value={DEFECT_TYPE_LABELS[data.defectTypeCode?.toUpperCase() || ''] || fastTrackTypeName(data.defectTypeCode, typeNames)}
                />
                <InfoPair label="Mức độ" value={defectSeverity(data.severity ?? undefined)} />
                <InfoPair label="Trạng thái" value={defectStatus(data.status)} />
                <InfoPair label="Vị trí hình học" value={data.geometryWkt ? 'Có dữ liệu hình học' : 'Chưa có hình học'} />
              </dl>

              {sources.length > 0 && (
                <div className="space-y-1.5 pt-2.5 border-t border-[var(--border)]">
                  <p className="text-xs font-medium text-[var(--rg-text-muted)]">Nguồn phát hiện liên kết</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {sources.map((src, idx) => {
                      const fmt = formatSourceOrigin(src)
                      return (
                        <span
                          key={`${src.kind || 'src'}-${src.id || idx}`}
                          data-testid="source-origin-chip"
                          title={src.id || undefined}
                          className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-sm font-medium text-[var(--rg-text)]"
                        >
                          <span>{fmt.label}</span>
                          <span className="font-mono font-bold text-[var(--accent-ink)]">{fmt.code}</span>
                          {src.id && <CopyButton value={src.id} label="" variant="plain" />}
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}

              <details className="text-xs pt-1">
                <summary className="cursor-pointer text-[var(--rg-text-muted)] hover:text-[var(--rg-text)]">
                  Thông tin đối soát
                </summary>
                <div className="mt-2 space-y-1.5 text-xs text-[var(--rg-text-secondary)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--rg-text-muted)]">Mã khiếm khuyết:</span>
                    <span className="font-mono truncate max-w-[220px]" title={data.defectId}>{data.defectId}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--rg-text-muted)]">Nguồn dữ liệu:</span>
                    <span>{data.dataKind === 'CURRENT_SOURCE' ? 'Khiếm khuyết hiện tại' : 'Chưa xác định'}</span>
                  </div>
                  {data.geometryWkt && (
                    <div className="font-mono text-[11px] break-words text-[var(--rg-text-muted)]">
                      {data.geometryWkt}{data.srid ? ` (SRID ${data.srid})` : ''}
                    </div>
                  )}
                </div>
              </details>
            </section>
          )}

          {/* Phương án & phạm vi (chỉ hiển thị khi mở ở modal độc lập DefectPhotoModal, không lặp trong ProposalDetailModal) */}
          {showProposalSummary && itemDetail && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-3" data-testid="proposal-plan-scope-card">
              <SectionTitle icon={<Wrench size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />}>
                Phương án kỹ thuật &amp; Phạm vi đề xuất
              </SectionTitle>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                <InfoPair label="Chế độ xử lý" value={itemDetail.mode === 'Normal' ? 'Sửa chữa thông thường (NORMAL)' : itemDetail.mode || '—'} />
                {scope?.routeLabel && <InfoPair label="Tuyến đường" value={scope.routeLabel} />}
                {scope && (scope.fromMeters != null || scope.toMeters != null) && (
                  <InfoPair label="Phạm vi lý trình" value={`${scope.fromMeters ?? '—'} → ${scope.toMeters ?? '—'} m`} mono />
                )}
                {scope && (scope.offsetFromMeters != null || scope.offsetToMeters != null) && (
                  <InfoPair label="Độ lệch ngang" value={`${scope.offsetFromMeters ?? '—'} → ${scope.offsetToMeters ?? '—'} m`} mono />
                )}
                {itemDetail.checklistVersion && <InfoPair label="Phiên bản checklist" value={itemDetail.checklistVersion} />}
              </dl>
              {itemDetail.repairPlan && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--rg-surface)] p-3 text-sm text-[var(--rg-text)] leading-relaxed">
                  <p className="text-xs font-medium text-[var(--rg-text-muted)] mb-1">Phương án kỹ thuật đề xuất</p>
                  <p>{itemDetail.repairPlan}</p>
                </div>
              )}
            </section>
          )}

          {/* 2. Kết quả đo đạc hiện trường & Thẩm định PM */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-3" data-testid="source-field-measurements">
            <SectionTitle icon={<Ruler size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />}>
              Kết quả đo đạc hiện trường &amp; Thẩm định PM
            </SectionTitle>

            {fieldTasksError && (
              <p role="alert" className="text-sm text-rose-500">
                Không đọc được nhiệm vụ đo đạc hiện trường: {fieldTasksError}
              </p>
            )}

            {!fieldTasksError && fieldTasks.length === 0 && (
              <Empty icon={<ClipboardCheck size={16} className="text-[var(--accent-ink)] shrink-0" aria-hidden="true" />}>
                Chưa có nhiệm vụ đo đạc hiện trường gắn với khiếm khuyết này.
              </Empty>
            )}

            {fieldTasks.map((t) => {
              const knownMeasurements = (t.submission?.measurements ?? []).filter((m) => m.state === 'KNOWN' && m.value != null)
              const reqTypeLabel =
                typeof t.requiredMeasurementType === 'number'
                  ? FIELD_MEASUREMENT_TYPES.find((m) => m.code === t.requiredMeasurementType)?.label || `Loại #${t.requiredMeasurementType}`
                  : '—'
              return (
                <div key={t.id} className="rounded-xl border border-[var(--border)] bg-[var(--rg-surface)] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[var(--accent-ink)]" title={t.taskCode || t.id}>
                      {fieldTaskCodeLabel(t.taskCode)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="neutral">{fieldTaskStatusLabel(t.status)}</Pill>
                      {t.pmReview && (
                        <Pill tone={t.pmReview.decision === 'CONFIRM' ? 'ok' : 'warn'}>
                          {reviewDecisionLabel(t.pmReview.decision)}
                        </Pill>
                      )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                    <InfoPair label="Hạng mục đo yêu cầu" value={reqTypeLabel} />
                    {t.submission && (
                      <InfoPair label="Bản nộp đo đạc" value={`Phiên bản ${t.submission.revision} · ${defectStatus(t.submission.readiness)}`} />
                    )}
                    {typeof t.submission?.observedChainageMeters === 'number' && (
                      <InfoPair label="Lý trình quan sát" value={`${t.submission.observedChainageMeters} m`} mono />
                    )}
                    {t.instructions && <InfoPair label="Yêu cầu hiện trường" value={t.instructions} />}
                    {t.pmReview && (
                      <InfoPair
                        full
                        label="Thẩm định của PM"
                        value={
                          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              {reviewDecisionLabel(t.pmReview.decision)}
                              {t.pmReview.reason ? ` — ${t.pmReview.reason}` : ''}
                            </span>
                            <span className="text-xs font-normal text-[var(--rg-text-muted)] whitespace-nowrap">
                              ({fastTrackTime(t.pmReview.occurredAt)})
                            </span>
                          </span>
                        }
                      />
                    )}
                  </dl>

                  {knownMeasurements.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                      {knownMeasurements.map((m, idx) => {
                        const typeLabel = FIELD_MEASUREMENT_TYPES.find((x) => x.enumName === m.type)?.label || m.type || 'Thông số đo'
                        const extra = [m.instrument && `Thiết bị: ${m.instrument}`, m.method && `Phương pháp: ${m.method}`].filter(Boolean).join(' · ')
                        return (
                          <div
                            key={`${t.id}-m-${idx}`}
                            data-testid="field-measurement-value"
                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--rg-text)]">{typeLabel}</p>
                              {extra && <p className="text-xs text-[var(--rg-text-muted)]">{extra}</p>}
                            </div>
                            <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                              {m.value} {m.unit || ''}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {t.submission && t.submission.evidence.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                      <p className="text-xs font-semibold text-[var(--rg-text-secondary)]">
                        Ảnh minh chứng đo đạc ({t.submission.evidence.length})
                      </p>
                      <div className="space-y-2.5">
                        {t.submission.evidence.map((ev) => {
                          const key = `field:${t.id}:${ev.fileId}`
                          const imgSrc = images[key]
                          return (
                            <div key={ev.fileId} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Pill tone="neutral">{ev.purpose || 'MEASUREMENT'}</Pill>
                                  <span className="text-[var(--rg-text-muted)] whitespace-nowrap">
                                    {ev.capturedAt ? new Date(ev.capturedAt).toLocaleString('vi-VN') : 'Chưa có thời điểm chụp'}
                                  </span>
                                </div>
                                {imgSrc ? (
                                  <button
                                    type="button"
                                    onClick={() => setLightbox({ src: imgSrc, alt: `Ảnh minh chứng đo đạc ${fieldTaskCodeLabel(t.taskCode)}` })}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                                  >
                                    <Maximize2 className="w-3.5 h-3.5" />
                                    <span>Phóng lớn</span>
                                  </button>
                                ) : (
                                  <PanelButton onClick={() => { void openFieldImage(t.id, ev.fileId) }}>Mở ảnh đo đạc</PanelButton>
                                )}
                              </div>
                              {imgSrc && (
                                <img
                                  data-testid="field-evidence-photo"
                                  alt={`Ảnh minh chứng đo đạc ${fieldTaskCodeLabel(t.taskCode)}`}
                                  src={imgSrc}
                                  onClick={() => setLightbox({ src: imgSrc, alt: `Ảnh minh chứng đo đạc ${fieldTaskCodeLabel(t.taskCode)}` })}
                                  className="w-full h-56 object-contain rounded-lg border border-[var(--border)] bg-black/5 cursor-zoom-in"
                                />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </section>

          {/* 3. Ảnh nguồn AI / Phản ánh */}
          {data && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2.5">
              <SectionTitle icon={<Images size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />}>
                Ảnh nguồn AI / Phản ánh
              </SectionTitle>
              {!data.evidence?.length ? (
                <div className="space-y-2">
                  <Empty icon={<ImageOff size={16} className="text-[var(--accent-ink)] shrink-0" aria-hidden="true" />}>
                    Chưa có ảnh nguồn được cấp quyền từ máy chủ.
                  </Empty>
                  {!!data.missingSections?.length && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-[var(--rg-text-muted)] hover:text-[var(--rg-text)]">
                        Xem chi tiết kỹ thuật
                      </summary>
                      <ul className="mt-1.5 list-disc pl-5 text-xs text-[var(--rg-text-muted)] space-y-0.5">
                        {[...new Set(data.missingSections.map((code) => MISSING_SECTION_LABELS[code] || `Thiếu phần dữ liệu nguồn (${code}).`))].map((label) => (
                          <li key={label}>{label}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {data.evidence.map((ev) => {
                    const imgSrc = images[ev.evidenceId]
                    return (
                      <li key={ev.evidenceId} className="rounded-lg border border-[var(--border)] bg-[var(--rg-surface)] p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono">{ev.evidenceId.slice(0, 8)}</span>
                            <Pill tone="neutral">{ev.sourceKind || 'Nguồn chưa rõ'}</Pill>
                            <span className="text-[var(--rg-text-muted)] whitespace-nowrap">
                              {ev.capturedAt ? new Date(ev.capturedAt).toLocaleString('vi-VN') : 'Chưa có thời điểm chụp'}
                            </span>
                          </div>
                          {imgSrc ? (
                            <button
                              type="button"
                              onClick={() => setLightbox({ src: imgSrc, alt: `Bằng chứng ${ev.evidenceId.slice(0, 8)}` })}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>Phóng lớn</span>
                            </button>
                          ) : (
                            <PanelButton onClick={() => { void openSourceImage(ev) }}>Mở ảnh</PanelButton>
                          )}
                        </div>
                        {imgSrc && (
                          <img
                            alt={`Bằng chứng ${ev.evidenceId.slice(0, 8)}`}
                            src={imgSrc}
                            onClick={() => setLightbox({ src: imgSrc, alt: `Bằng chứng ${ev.evidenceId.slice(0, 8)}` })}
                            className="w-full h-56 object-contain rounded-lg border border-[var(--border)] bg-black/5 cursor-zoom-in"
                          />
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-5xl max-h-[90vh] w-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="w-full flex items-center justify-between text-white text-sm">
              <span className="font-medium truncate">{lightbox.alt}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng ảnh phóng lớn"
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={lightbox.src} alt={lightbox.alt} className="max-h-[82vh] w-auto max-w-full object-contain rounded-xl border border-white/20 bg-black" />
          </div>
        </div>
      )}
    </PanelShell>
  )
}
