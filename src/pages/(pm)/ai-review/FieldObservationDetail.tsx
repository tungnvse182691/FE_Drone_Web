import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { RoleCode } from '../../../types/enums'
import { workflowCollection } from '../../../api/services/workflowCollection'
import {
  FIELD_OBSERVATION_SEVERITY_LABEL,
  FIELD_OBSERVATION_STATE_LABEL,
  fieldObservationErrorText,
  fieldObservationService,
  formatObservationReasonCode,
  type FieldObservationDecisionKind,
  type FieldObservationEvidenceDto,
} from '../../../api/services/fieldObservationService'

const vnDateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatTime(value?: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa có thời gian'
  return `${vnDateTime.format(new Date(value))} (UTC+07:00)`
}

function ObservationBeforePhoto({ evidence }: { evidence: FieldObservationEvidenceDto }) {
  const epoch = useAuthStore(s => s.authEpoch)
  const [open, setOpen] = useState(false)
  const query = useQuery({
    queryKey: ['field-observation-photo', epoch, evidence.fileId],
    queryFn: ({ signal }) => fieldObservationService.readEvidenceContent(evidence.fileId, signal),
    enabled: open && !!evidence.fileId,
    staleTime: 30_000,
    meta: { image: true },
    retry: false,
  })
  const blobUrl = useBlobUrl(open ? query.data : undefined)
  const hasGps =
    typeof evidence.latitude === 'number' &&
    typeof evidence.longitude === 'number' &&
    Number.isFinite(evidence.latitude) &&
    Number.isFinite(evidence.longitude)

  return (
    <div
      data-testid="observation-before-photo"
      className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 space-y-2 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-mono font-semibold text-[var(--foreground)] break-all">
            Ảnh BEFORE · {evidence.fileId}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] break-all">
            SHA-256: <span className="font-mono">{evidence.checksumSha256}</span>
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {hasGps
              ? `GPS chụp thực tế: ${evidence.latitude!.toFixed(6)}, ${evidence.longitude!.toFixed(6)} (không tự gắn vào tim tuyến)`
              : 'Ảnh chưa có tọa độ GPS.'}
            {evidence.capturedAt ? ` · Chụp lúc: ${formatTime(evidence.capturedAt)}` : ''}
          </p>
        </div>
        <ArcButton type="button" size="sm" variant="secondary" onClick={() => setOpen(v => !v)}>
          {open ? 'Ẩn ảnh BEFORE' : 'Xem ảnh BEFORE'}
        </ArcButton>
      </div>
      {open && (
        <div className="border-t border-[var(--border-subtle)] pt-2">
          {query.isFetching && <p role="status" className="text-[11px] text-[var(--text-muted)]">Đang tải ảnh BEFORE riêng tư…</p>}
          {query.isError && (
            <p role="alert" className="text-[11px] text-[var(--danger)]">
              Không tải được ảnh BEFORE: {fieldObservationErrorText(query.error)}
            </p>
          )}
          {blobUrl && (
            <img
              src={blobUrl}
              alt={`Ảnh BEFORE ${evidence.fileId}`}
              className="max-h-[45dvh] max-w-full rounded-lg border border-[var(--border)] object-contain bg-slate-950"
            />
          )}
        </div>
      )}
    </div>
  )
}

export interface FieldObservationDetailProps {
  projectId: string
  observationId: string
  onBack: () => void
  onChanged?: () => void
}

export const FieldObservationDetail: React.FC<FieldObservationDetailProps> = ({
  projectId,
  observationId,
  onBack,
  onChanged,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const queryClient = useQueryClient()

  const detailKey = ['field-observation-detail', epoch, user?.id, user?.role, projectId, observationId] as const
  const detailQuery = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => fieldObservationService.detail(projectId, observationId, signal),
    enabled: !!projectId && !!observationId,
    staleTime: 0,
    retry: false,
  })

  const [decision, setDecision] = useState<FieldObservationDecisionKind | ''>('')
  const [reason, setReason] = useState('')
  const [linkDefectId, setLinkDefectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [pendingTick, setPendingTick] = useState(0)

  useEffect(() => {
    setDecision('')
    setReason('')
    setLinkDefectId('')
    setSubmitError('')
    setSubmitNotice('')
  }, [epoch, user?.id, projectId, observationId])

  const defectsQuery = useQuery({
    queryKey: ['field-observation-link-defects', epoch, projectId],
    queryFn: ({ signal }) =>
      workflowCollection<{
        id: string
        projectId: string
        defectCode?: string
        defectTypeCode?: string
        status?: string
      }>(`/projects/${projectId}/defects`, projectId, signal),
    enabled: isPM && decision === 'LINK_EXISTING' && !!projectId,
    staleTime: 60_000,
    retry: false,
  })

  const pending = useMemo(
    () => fieldObservationService.pendingDecision(projectId, observationId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, observationId, epoch, user?.id, pendingTick],
  )

  const detail = detailQuery.data
  const canDecide = isPM && detail?.state === 'PENDING_PM'
  const formValid =
    !!decision &&
    reason.trim().length > 0 &&
    reason.trim().length <= 2000 &&
    (decision !== 'LINK_EXISTING' || !!linkDefectId)

  const [beforePhotoError, setBeforePhotoError] = useState(false)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const current = () => mounted.current && useAuthStore.getState().authEpoch === epoch
  const handleSubmit = async (replayPending = false) => {
    if (!detail || busy) return
    if (!replayPending && !formValid) return
    setBusy(true)
    setBeforePhotoError(false)
    setSubmitError('')
    setSubmitNotice('')
    try {
      const result = await fieldObservationService.decide(
        projectId,
        observationId,
        {
          decision: (replayPending && pending ? pending.decision : decision) as FieldObservationDecisionKind,
          reason: replayPending && pending ? pending.reason : reason,
          defectId: replayPending && pending ? pending.defectId : decision === 'LINK_EXISTING' ? linkDefectId : undefined,
        },
        detail.etag,
        { replayPending },
      )
      if (!current()) return
      queryClient.setQueryData(detailKey, result.detail)
      void queryClient.invalidateQueries({ queryKey: ['field-observations-list', epoch, user?.id, user?.role, projectId] })
      const msg = result.replayed
        ? 'Đã đối chiếu kết quả thao tác trước (replay) và cập nhật trạng thái hiện hành.'
        : 'Đã ghi quyết định xử lý lỗi phát sinh hiện trường.'
      setSubmitNotice(msg)
      useToastStore.getState().show('success', msg, 'amber')
      setDecision('')
      setReason('')
      setLinkDefectId('')
      onChanged?.()
    } catch (err) {
      if (!current()) return
      const response = (err as { response?: { status?: number; data?: { code?: string } } })?.response
      const intendedDecision = replayPending ? pending?.decision : decision
      if (intendedDecision === 'KEEP_NEW' && response?.status === 409 && response.data?.code === 'field_observation_before_photo_required') {
        setBeforePhotoError(true)
      } else {
        setSubmitError(fieldObservationErrorText(err))
      }
      void detailQuery.refetch()
    } finally {
      if (current()) {
        setBusy(false)
        setPendingTick(n => n + 1)
      }
    }
  }

  return (
    <div data-testid="field-observation-detail" className="rg-holo-card p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ArcButton type="button" size="sm" variant="secondary" onClick={onBack}>
          ← Danh sách lỗi phát sinh hiện trường
        </ArcButton>
        <ArcButton type="button" size="sm" variant="secondary" disabled={detailQuery.isFetching} onClick={() => void detailQuery.refetch()}>
          Đọc lại hồ sơ
        </ArcButton>
      </div>

      {detailQuery.isPending && <SkeletonLayout variant="detail" />}
      {detailQuery.isError && (
        <ErrorState
          title="Không đọc được chi tiết lỗi phát sinh hiện trường"
          message={fieldObservationErrorText(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      )}

      {detail && (
        <>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--foreground)] font-mono">
                OBS-{detail.id.slice(0, 8).toUpperCase()}
              </h3>
              <span
                data-testid="observation-state-badge"
                className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-ink)]"
              >
                {FIELD_OBSERVATION_STATE_LABEL[detail.state] || detail.state}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
              <p>Nhiệm vụ nguồn: <span className="font-mono text-[var(--foreground)]">{detail.taskId || '—'}</span></p>
              <p>Crew ghi nhận: <span className="font-mono text-[var(--foreground)]">{detail.crewId || '—'}</span></p>
              <p>Loại khiếm khuyết: <strong className="text-[var(--foreground)]">{detail.defectTypeCode || 'Chưa xác định'}</strong></p>
              <p>Mức độ nghiêm trọng: <strong className="text-[var(--foreground)]">{detail.severity ? FIELD_OBSERVATION_SEVERITY_LABEL[detail.severity] || `Mức ${detail.severity}` : 'Chưa xác định'}</strong></p>
              <p>Thời điểm ghi nhận: <span className="font-mono">{formatTime(detail.observedAt)}</span></p>
              <p>Grant liên quan: <span className="font-mono">{detail.grantId || 'Không gắn grant'}</span></p>
              {detail.checklistVersion && <p>Checklist Version: <span className="font-mono">{detail.checklistVersion}</span></p>}
            </div>
            {detail.description && (
              <p className="whitespace-pre-wrap break-words rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5 text-[var(--foreground)]">
                {detail.description}
              </p>
            )}
          </div>

          {/* Liên kết Defect sau KEEP_NEW / LINK_EXISTING */}
          {detail.defectId && (
            <div
              data-testid="observation-linked-defect"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">Khiếm khuyết đã liên kết</p>
                <p className="font-mono text-[11px] text-[var(--foreground)]">DEF-{detail.defectId.slice(0, 8).toUpperCase()} ({detail.defectId})</p>
              </div>
              <Link
                to={`/pm/defects/${encodeURIComponent(detail.defectId)}/verify-a?project=${encodeURIComponent(projectId)}`}
                className="font-semibold underline text-[var(--accent-ink)]"
              >
                Mở chi tiết khiếm khuyết →
              </Link>
            </div>
          )}

          {/* G14: Khối FAST_TRACK_READY & Nhiệm vụ sửa chữa con */}
          {detail.state === 'FAST_TRACK_READY' && (
            <div
              data-testid="observation-fast-track-ready"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2"
            >
              <p className="font-bold text-amber-900 dark:text-amber-200">
                Đạt chuẩn Fast Track (FAST_TRACK_READY) — Chưa tự động cấp quyền thi công
              </p>
              <p className="text-[11px] text-amber-900 dark:text-amber-200">
                Lưu ý nghiệp vụ: Crew bắt buộc nhận việc, bắt đầu nhiệm vụ, đo đạc/đánh giá và gọi <strong>execution-start trực tuyến</strong> được máy chủ chấp nhận trước khi thi công. Không dùng hồ sơ khai báo muộn để vượt điều kiện START trực tuyến.
              </p>
              {detail.repair ? (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 space-y-1 text-[11px]">
                  <p className="font-mono">Package: {detail.repair.packageId}</p>
                  <p className="font-mono">Item: {detail.repair.itemId} · Version: {detail.repair.version}</p>
                  <p className="font-mono">Nhiệm vụ con (Task): {detail.repair.taskId}</p>
                  <p className="font-mono">Assignment: {detail.repair.assignmentId}</p>
                  <div className="pt-1.5">
                    <Link
                      to={`/pm/field-tasks?projectId=${encodeURIComponent(projectId)}&highlightCode=${encodeURIComponent(detail.repair.taskId)}`}
                      data-testid="observation-open-child-task"
                      className="inline-flex items-center font-semibold underline text-[var(--accent-ink)]"
                    >
                      Mở nhiệm vụ sửa chữa con →
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-secondary)]" data-testid="observation-repair-null">
                  Hạng mục sửa chữa đã hủy hoặc liên kết nhiệm vụ con không còn hiệu lực (repair: null). Hồ sơ chỉ lưu lịch sử, không mở nhiệm vụ giả.
                </p>
              )}
            </div>
          )}

          {/* Reason Codes */}
          {detail.reasonCodes.length > 0 && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1.5" data-testid="observation-reason-codes">
              <p className="font-bold text-amber-900 dark:text-amber-200">Lý do chuyển PM / điều kiện chưa đạt ({detail.reasonCodes.length})</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-900 dark:text-amber-200">
                {detail.reasonCodes.map(code => (
                  <li key={code}>
                    {formatObservationReasonCode(code)} <span className="font-mono opacity-75">({code})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Phạm vi tuyến, số đo & stop conditions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {detail.measurements && detail.measurements.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2" data-testid="observation-measurements">
                <h6 className="font-bold text-[var(--foreground)]">Số đo hiện trường ({detail.measurements.length})</h6>
                <ul className="space-y-1.5 text-[11px]">
                  {detail.measurements.map((m, i) => (
                    <li key={m.sampleId || i} className="rounded-lg bg-[var(--surface-subtle)] p-2 border border-[var(--border-subtle)]">
                      <span className="font-semibold text-[var(--foreground)]">{m.type}</span>
                      {m.state === 'KNOWN' ? (
                        <span className="ml-2 font-mono text-emerald-700 dark:text-emerald-300">
                          KNOWN: {m.value} {m.unit || ''}
                        </span>
                      ) : (
                        <span className="ml-2 font-semibold text-amber-700 dark:text-amber-300">
                          UNKNOWN (chưa xác minh){m.unknownReason ? ` — ${m.unknownReason}` : ''}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {detail.stopConditions && Object.keys(detail.stopConditions).length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2" data-testid="observation-stop-conditions">
                <h6 className="font-bold text-[var(--foreground)]">Điều kiện dừng (Stop Conditions)</h6>
                <ul className="space-y-1 text-[11px]">
                  {Object.entries(detail.stopConditions).map(([k, val]) => (
                    <li key={k} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 border border-[var(--border-subtle)]">
                      <span className="font-mono text-[var(--foreground)]">{k}</span>
                      <span
                        className={
                          val === true
                            ? 'font-bold text-[var(--danger)]'
                            : val === false
                              ? 'font-semibold text-emerald-600 dark:text-emerald-300'
                              : 'font-semibold text-amber-700 dark:text-amber-300'
                        }
                      >
                        {val === true
                          ? 'Có điều kiện dừng (true)'
                          : val === false
                            ? 'Đã kiểm, không thấy (false)'
                            : 'Chưa xác minh (null — không coi là an toàn)'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Ảnh BEFORE */}
          <div className="space-y-2">
            <h6 className="font-bold text-[var(--foreground)]">
              Minh chứng ảnh BEFORE ({detail.evidence?.length ?? 0})
            </h6>
            {!detail.evidence?.length ? (
              <p className="text-[var(--text-muted)]">Hồ sơ chưa có ảnh BEFORE đính kèm.</p>
            ) : (
              detail.evidence.map(ev => <ObservationBeforePhoto key={ev.fileId} evidence={ev} />)
            )}
          </div>

          {/* Form PM Quyết định */}
          {canDecide && (
            <section
              data-testid="observation-decision-form"
              className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4 space-y-3"
            >
              <h6 className="text-xs font-bold text-[var(--foreground)]">Quyết định của Chỉ huy trưởng (PM)</h6>

              {pending && (
                <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/12 p-2.5 space-y-2">
                  <p className="text-[11px] text-amber-900 dark:text-amber-200">
                    {pending.conflict
                      ? 'Hồ sơ đã thay đổi trên máy chủ (409). Hãy đọc lại rồi xác nhận ý định mới.'
                      : 'Lệnh quyết định trước chưa rõ kết quả. Có thể thử lại nguyên vẹn cùng Idempotency-Key & originId gốc.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {!pending.conflict && (
                      <ArcButton type="button" size="sm" variant="primary" disabled={busy} onClick={() => void handleSubmit(true)}>
                        Thử lại đúng lệnh
                      </ArcButton>
                    )}
                    <ArcButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        fieldObservationService.discardPendingDecision(projectId, observationId)
                        setPendingTick(n => n + 1)
                        void detailQuery.refetch()
                      }}
                    >
                      Bỏ lệnh chờ & đọc lại
                    </ArcButton>
                  </div>
                </div>
              )}

              <RgSelect
                label="Hướng xử lý lỗi phát sinh"
                required
                placeholder="Chọn quyết định..."
                value={decision}
                disabled={busy}
                onValueChange={v => {
                  setDecision(v as FieldObservationDecisionKind)
                  setBeforePhotoError(false)
                  setSubmitError('')
                }}
                options={[
                  { value: 'REQUEST_SUPPLEMENT', label: 'Yêu cầu Crew bổ sung hồ sơ' },
                  { value: 'KEEP_NEW', label: 'Tạo khiếm khuyết mới (KEEP_NEW)' },
                  { value: 'LINK_EXISTING', label: 'Liên kết khiếm khuyết hiện có (LINK_EXISTING)' },
                  { value: 'REJECT', label: 'Từ chối hồ sơ phát sinh (REJECT)' },
                ]}
              />

              {decision === 'LINK_EXISTING' && (
                <RgSelect
                  label="Chọn khiếm khuyết hiện có trong dự án (defectId)"
                  required
                  placeholder={
                    defectsQuery.isPending
                      ? 'Đang tải danh sách khiếm khuyết dự án...'
                      : defectsQuery.data?.length
                        ? 'Chọn khiếm khuyết đích...'
                        : 'Dự án chưa có khiếm khuyết hợp lệ để liên kết'
                  }
                  value={linkDefectId}
                  disabled={busy || !defectsQuery.data?.length}
                  onValueChange={setLinkDefectId}
                  options={(defectsQuery.data ?? []).map(d => ({
                    value: d.id,
                    label: `${d.defectCode || `DEF-${d.id.slice(0, 8).toUpperCase()}`} · ${d.defectTypeCode || 'Khiếm khuyết'}`,
                  }))}
                />
              )}

              <RgTextarea
                label="Lý do quyết định (bắt buộc, tối đa 2.000 ký tự)"
                required
                rows={3}
                maxLength={2000}
                value={reason}
                disabled={busy}
                onValueChange={setReason}
                placeholder="Nêu căn cứ quyết định xử lý lỗi phát sinh..."
              />

              {beforePhotoError && <p role="alert" className="text-xs text-[var(--danger)]">
                Cần ảnh trước sửa chữa (BEFORE) đã xác minh (VERIFIED) để tạo khiếm khuyết. Chọn Yêu cầu Crew bổ sung hồ sơ để nhận ảnh ở lần nộp mới.
              </p>}
              {submitError && <p role="alert" className="text-xs text-[var(--danger)]">{submitError}</p>}
              {submitNotice && <p role="status" className="text-xs text-[var(--success)]">{submitNotice}</p>}

              <div className="flex justify-end">
                <ArcButton
                  type="button"
                  size="sm"
                  variant="primary"
                  loading={busy}
                  disabled={busy || !formValid || (!!pending && !pending.conflict)}
                  onClick={() => void handleSubmit(false)}
                  data-testid="observation-decision-submit"
                >
                  Xác nhận quyết định PM
                </ArcButton>
              </div>
            </section>
          )}

          {/* Lịch sử */}
          {detail.history.length > 0 && (
            <details className="group/obs-history border-t border-[var(--border)] pt-3 space-y-2" open={detail.history.length <= 3}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-bold text-[var(--foreground)] [&::-webkit-details-marker]:hidden">
                <span>Lịch sử xử lý ({detail.history.length})</span>
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  <span className="group-open/obs-history:hidden">Mở rộng</span>
                  <span className="hidden group-open/obs-history:inline">Thu gọn</span>
                </span>
              </summary>
              <ol className="divide-y divide-[var(--border-subtle)] text-[11px]">
                {detail.history.map(h => (
                  <li key={h.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold text-[var(--foreground)]">{h.kind || h.decision || 'Sự kiện'}</span>
                      <span className="font-mono text-[var(--text-muted)]">{formatTime(h.recordedAt)}</span>
                    </div>
                    {h.reason && <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{h.reason}</p>}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </div>
  )
}
