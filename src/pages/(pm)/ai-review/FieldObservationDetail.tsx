import { shortDisplayCode } from '../../../utils/shortDisplayCodes'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { RoleCode } from '../../../types/enums'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { surveyService } from '../../../api/services/surveyService'
import { unifiedField } from '../../../api/services/unifiedFieldService'
import { PointRecurrencePicker } from './PointRecurrencePicker'
import { CrewMatchingCandidates } from './CrewMatchingCandidates'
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
import {
  drawerDefectType,
  formatObservationHistoryEvent,
  formatStopConditionLabel,
} from './drawerPresentation'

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
          <p className="font-semibold text-[var(--foreground)]">
            Ảnh hiện trạng trước sửa chữa · <span className="font-mono text-[11px] text-[var(--text-muted)]">#{evidence.fileId.slice(0, 8).toUpperCase()}</span>
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {hasGps
              ? `GPS chụp thực tế: ${evidence.latitude!.toFixed(6)}, ${evidence.longitude!.toFixed(6)} (không tự gắn vào tim tuyến)`
              : 'Ảnh chưa có tọa độ GPS.'}
            {evidence.capturedAt ? ` · Chụp lúc: ${formatTime(evidence.capturedAt)}` : ''}
          </p>
          <details className="text-[10.5px] text-[var(--text-muted)]">
            <summary className="cursor-pointer hover:text-[var(--foreground)]">Thông tin đối soát tệp</summary>
            <p className="font-mono break-all mt-0.5">Mã tệp: {evidence.fileId}</p>
            <p className="font-mono break-all">SHA-256: {evidence.checksumSha256}</p>
          </details>
        </div>
        <ArcButton type="button" size="sm" variant="secondary" onClick={() => setOpen(v => !v)}>
          {open ? 'Ẩn ảnh hiện trạng' : 'Xem ảnh hiện trạng'}
        </ArcButton>
      </div>
      {open && (
        <div className="border-t border-[var(--border-subtle)] pt-2">
          {query.isFetching && <p role="status" className="text-[11px] text-[var(--text-muted)]">Đang tải ảnh hiện trạng…</p>}
          {query.isError && (
            <p role="alert" className="text-[11px] text-[var(--danger)]">
              Không tải được ảnh hiện trạng: {fieldObservationErrorText(query.error)}
            </p>
          )}
          {blobUrl && (
            <img
              src={blobUrl}
              alt={`Ảnh hiện trạng trước sửa chữa #${evidence.fileId.slice(0, 8).toUpperCase()}`}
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

  const [decisionOpen, setDecisionOpen] = useState(false)
  const [decision, setDecision] = useState<FieldObservationDecisionKind | ''>('')
  const [reason, setReason] = useState('')
  const [previousConfirmation, setPreviousConfirmation] = useState('')
  const [linkDefectId, setLinkDefectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [pendingTick, setPendingTick] = useState(0)

  useEffect(() => {
    setDecisionOpen(false)
    setDecision('')
    setReason('')
    setLinkDefectId('')
    setPreviousConfirmation('')
    setTargetVersion(undefined)
    setSubmitError('')
    setSubmitNotice('')
    setSubmitAttempted(false)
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
        version?: string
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
  const [targetVersion, setTargetVersion] = useState<string>()
  const matching = useQuery({
    queryKey: ['unified-field-candidates', epoch, user?.id, user?.role, projectId, observationId, detail?.version],
    queryFn: ({ signal }) => unifiedField.candidates(projectId, observationId, undefined, signal),
    enabled: isPM && detail?.state === 'PENDING_PM',
    retry: false,
  })
  const canDecide = isPM && detail?.state === 'PENDING_PM'
  // Chỉ chặn trước khi máy chủ trả mảng evidence rỗng tường minh; nếu response thiếu field evidence (undefined) thì để BE kiểm tra và bắt 409 field_observation_before_photo_required.
  const missingBeforePhotoForKeepNew = decision === 'KEEP_NEW' && Array.isArray(detail?.evidence) && detail.evidence.length === 0
  const decisionError = submitAttempted && !decision ? 'Vui lòng chọn hướng xử lý lỗi phát sinh.' : ''
  const linkDefectError = submitAttempted && decision === 'LINK_EXISTING' && !linkDefectId
    ? 'Vui lòng chọn khiếm khuyết hiện có trong dự án để liên kết.'
    : ''
  const reasonTrimmed = reason.trim()
  const reasonError = submitAttempted && !reasonTrimmed
    ? 'Vui lòng nhập lý do quyết định.'
    : reasonTrimmed.length > 2000
      ? 'Lý do quyết định tối đa 2.000 ký tự.'
      : ''
  const formValid =
    !!decision &&
    !missingBeforePhotoForKeepNew &&
    reasonTrimmed.length > 0 &&
    reasonTrimmed.length <= 2000 &&
    (decision !== 'LINK_EXISTING' || !!linkDefectId)

  const [beforePhotoError, setBeforePhotoError] = useState(false)
  const formSectionRef = useRef<HTMLElement>(null)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const current = () => mounted.current && useAuthStore.getState().authEpoch === epoch
  const handleSubmit = async (replayPending = false) => {
    if (!detail || busy) return
    if (!replayPending) {
      setSubmitAttempted(true)
      if (missingBeforePhotoForKeepNew) {
        setBeforePhotoError(true)
        return
      }
      if (!formValid) {
        requestAnimationFrame(() => {
          const invalidEl = formSectionRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
          invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          invalidEl?.focus?.()
        })
        return
      }
    }
    setBusy(true)
    setBeforePhotoError(false)
    setSubmitError('')
    setSubmitNotice('')
    try {
      let linkVersion = targetVersion
      if (!replayPending && decision === 'LINK_EXISTING' && !linkVersion) {
        const { defect } = await surveyService.getDefectById(projectId, linkDefectId)
        if (!defect.version) throw new Error('Khiếm khuyết thiếu phiên bản. Chưa gửi quyết định liên kết.')
        linkVersion = defect.version
      }
      if (!current()) return
      const result = await fieldObservationService.decide(
        projectId,
        observationId,
        {
          decision: (replayPending && pending ? pending.decision : decision) as FieldObservationDecisionKind,
          reason: replayPending && pending ? pending.reason : reason,
          previousPointConfirmationId: decision === 'KEEP_NEW' ? previousConfirmation || undefined : undefined,
          defectVersion: decision === 'LINK_EXISTING' ? linkVersion : undefined,
          defectId: replayPending && pending ? pending.defectId : decision === 'LINK_EXISTING' ? linkDefectId : undefined,
        },
        detail.etag,
        { replayPending },
      )
      if (!current()) return
      queryClient.setQueryData(detailKey, result.detail)
      void queryClient.invalidateQueries({ queryKey: ['field-observations-list', epoch, user?.id, user?.role, projectId] })
      for (const key of ['unified-points', 'unified-point', 'unified-point-history']) {
        void queryClient.invalidateQueries({ queryKey: [key, epoch, user?.id, user?.role, projectId] })
      }
      invalidateRepairWorkflow(queryClient, epoch, user?.id, user?.role, projectId)
      const msg = result.replayed
        ? 'Đã đối chiếu kết quả thao tác trước (replay) và cập nhật trạng thái hiện hành.'
        : 'Đã ghi quyết định xử lý lỗi phát sinh hiện trường.'
      setDecisionOpen(false)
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
          {isPM && detail.state === 'PENDING_PM' && <CrewMatchingCandidates key={observationId + detail.version} projectId={projectId} sourceId={observationId} matching={matching} selected={linkDefectId} select={(id, version) => {
            setLinkDefectId(id)
            setTargetVersion(version)
            setDecision(id ? 'LINK_EXISTING' : '')
            if (id) setDecisionOpen(true)
          }} />}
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
              <p>Loại khiếm khuyết: <strong className="text-[var(--foreground)]">{detail.defectTypeCode ? drawerDefectType(detail.defectTypeCode, detail.defectTypeCode) : 'Chưa xác định'}</strong></p>
              <p>Mức độ nghiêm trọng: <strong className="text-[var(--foreground)]">{detail.severity ? FIELD_OBSERVATION_SEVERITY_LABEL[detail.severity] || `Mức ${detail.severity}` : 'Chưa xác định'}</strong></p>
              <p>Thời điểm ghi nhận: <span className="font-mono text-[var(--foreground)]">{formatTime(detail.observedAt)}</span></p>
              <p>Nhiệm vụ nguồn: <span className="font-mono text-[var(--foreground)]" title={detail.taskId || undefined}>{shortDisplayCode(detail.taskId, 'TASK') || '—'}</span></p>
            </div>
            {detail.description && (
              <p className="whitespace-pre-wrap break-words rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2.5 text-[var(--foreground)]">
                {detail.description}
              </p>
            )}
            <details data-testid="observation-technical-details" className="text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
              <summary className="cursor-pointer hover:text-[var(--foreground)] select-none font-medium">
                Thông tin đối soát kỹ thuật
              </summary>
              <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10.5px] break-all">
                <div>
                  <p>Mã hồ sơ: {detail.id}</p>
                  <CopyButton value={detail.id} label="Sao chép mã ghi nhận đầy đủ" variant="plain" />
                </div>
                <p>Mã nhiệm vụ nguồn: {detail.taskId || '—'}</p>
                <p>Mã tổ đội: <span title={detail.crewId || undefined}>{shortDisplayCode(detail.crewId, 'CREW') || '—'}</span></p>
                {detail.grantId && <p>Mã cấp quyền: <span title={detail.grantId}>{shortDisplayCode(detail.grantId, 'GRANT')}</span></p>}
                {detail.checklistVersion && <p>Phiên bản checklist: {detail.checklistVersion}</p>}
              </div>
            </details>
          </div>

          {/* Liên kết Defect sau KEEP_NEW / LINK_EXISTING */}
          {detail.defectId && (
            <div
              data-testid="observation-linked-defect"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <p className="font-bold text-emerald-700 dark:text-emerald-300">Khiếm khuyết đã liên kết</p>
                <p className="font-mono text-[11px] text-[var(--foreground)]" title={detail.defectId}>DEF-{detail.defectId.slice(0, 8).toUpperCase()}</p>
              </div>
              <Link
                to={`/pm/ai-inbox/defects/${encodeURIComponent(detail.defectId)}?project=${encodeURIComponent(projectId)}&from=field-observations&observationId=${encodeURIComponent(observationId)}`}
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
                Đạt chuẩn xử lý nhanh — Chưa tự động cấp quyền thi công
              </p>
              <p className="text-[11px] text-amber-900 dark:text-amber-200">
                Lưu ý nghiệp vụ: Tổ đội bắt buộc nhận việc, bắt đầu nhiệm vụ, đo đạc/đánh giá và gọi <strong>execution-start trực tuyến</strong> được máy chủ chấp nhận trước khi thực hiện. Không dùng hồ sơ khai báo muộn để bỏ qua bước xác nhận trực tuyến.
              </p>
              {detail.repair ? (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 space-y-1 text-[11px]">
                  <p className="font-mono" title={detail.repair.packageId}>Gói sửa chữa: {shortDisplayCode(detail.repair.packageId, 'PKG')}</p>
                  <p className="font-mono" title={detail.repair.taskId}>Nhiệm vụ con: {shortDisplayCode(detail.repair.taskId, 'TASK')}</p>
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
                  Hạng mục sửa chữa đã hủy hoặc liên kết nhiệm vụ con không còn hiệu lực. Hồ sơ chỉ lưu lịch sử, không mở nhiệm vụ giả.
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
                  <li key={code}>{formatObservationReasonCode(code)}</li>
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
                          Đã đo: {m.value} {m.unit || ''}
                        </span>
                      ) : (
                        <span className="ml-2 font-semibold text-amber-700 dark:text-amber-300">
                          Chưa xác minh được số đo{m.unknownReason ? ` — ${m.unknownReason}` : ''}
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
                      <span className="font-medium text-[var(--foreground)]">{formatStopConditionLabel(k)}</span>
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
                          ? 'Có điều kiện dừng'
                          : val === false
                            ? 'Đã kiểm, không có điều kiện dừng'
                            : 'Chưa xác minh — không coi là an toàn'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Ảnh hiện trạng trước sửa chữa */}
          <div className="space-y-2">
            <h6 className="font-bold text-[var(--foreground)]">
              Minh chứng ảnh hiện trạng trước sửa chữa ({detail.evidence?.length ?? 0})
            </h6>
            {!detail.evidence?.length ? (
              <p className="text-[var(--text-muted)]">Hồ sơ chưa có ảnh hiện trạng trước sửa chữa đính kèm.</p>
            ) : (
              detail.evidence.map(ev => <ObservationBeforePhoto key={ev.fileId} evidence={ev} />)
            )}
          </div>

          {submitNotice && <p role="status" className="text-xs text-[var(--success)]">{submitNotice}</p>}
          {canDecide && (
            <>
              <ArcButton type="button" size="sm" onClick={() => setDecisionOpen(true)}>Quyết định xử lý lỗi phát sinh</ArcButton>
              <AppDialog open={decisionOpen} onOpenChange={setDecisionOpen} preventClose={busy} size="sm"
                title="Quyết định xử lý lỗi phát sinh"
                footer={<>
                  <ArcButton type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setDecisionOpen(false)}>Hủy</ArcButton>
                  <ArcButton
                    type="button"
                    size="sm"
                    variant="primary"
                    loading={busy}
                    disabled={busy || (!!pending && !pending.conflict)}
                    onClick={() => void handleSubmit(false)}
                    data-testid="observation-decision-submit"
                  >
                    Xác nhận quyết định PM
                  </ArcButton>
                </>}>
                <section ref={formSectionRef} data-testid="observation-decision-form" className="space-y-3">
                  {pending && (
                    <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/12 p-2.5 space-y-2">
                      <p className="text-[11px] text-amber-900 dark:text-amber-200">
                        {pending.conflict
                          ? 'Hồ sơ đã thay đổi trên máy chủ (409). Hãy đọc lại rồi xác nhận ý định mới.'
                          : 'Lệnh quyết định trước chưa rõ kết quả. Có thể thử lại nguyên vẹn yêu cầu đã gửi.'}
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
                    error={decisionError || undefined}
                    disabled={busy}
                    onValueChange={v => {
                      const nextDecision = v as FieldObservationDecisionKind
                      setDecision(nextDecision)
                      if (nextDecision !== 'LINK_EXISTING') setLinkDefectId('')
                      setTargetVersion(undefined)
                      setBeforePhotoError(false)
                      setSubmitError('')
                    }}
                    options={[
                      { value: 'REQUEST_SUPPLEMENT', label: 'Yêu cầu đội hiện trường bổ sung hồ sơ' },
                      { value: 'KEEP_NEW', label: 'Tạo khiếm khuyết mới' },
                      { value: 'LINK_EXISTING', label: 'Liên kết khiếm khuyết hiện có' },
                      { value: 'REJECT', label: 'Từ chối hồ sơ phát sinh' },
                    ]}
                  />

                  {decision === 'LINK_EXISTING' && (
                    <RgSelect
                      label="Khiếm khuyết hiện có trong dự án"
                      required
                      error={linkDefectError || undefined}
                      placeholder={
                        defectsQuery.isPending
                          ? 'Đang tải danh sách khiếm khuyết dự án...'
                          : defectsQuery.data?.length
                            ? 'Chọn khiếm khuyết đích...'
                            : 'Dự án chưa có khiếm khuyết hợp lệ để liên kết'
                      }
                      value={linkDefectId}
                      disabled={busy || (!defectsQuery.data?.length && !linkDefectId)}
                      onValueChange={id => { setLinkDefectId(id); setTargetVersion(defectsQuery.data?.find(d => d.id === id)?.version) }}
                      options={[...(linkDefectId && !defectsQuery.data?.some(d => d.id === linkDefectId) ? [{ value: linkDefectId, label: 'Khiếm khuyết từ gợi ý đã chọn' }] : []), ...(defectsQuery.data ?? []).map(d => ({
                        value: d.id,
                        label: `${d.defectCode || `DEF-${d.id.slice(0, 8).toUpperCase()}`} · ${d.defectTypeCode ? drawerDefectType(d.defectTypeCode, d.defectTypeCode) : 'Khiếm khuyết'}`,
                      }))]}
                    />
                  )}

                  {decision === 'KEEP_NEW' && <PointRecurrencePicker projectId={projectId} sourceId={observationId}
                    selected={previousConfirmation} onSelect={setPreviousConfirmation} />}
                  <RgTextarea
                    label="Lý do quyết định"
                    required
                    description="Tối đa 2.000 ký tự."
                    error={reasonError || undefined}
                    rows={3}
                    maxLength={2000}
                    value={reason}
                    disabled={busy}
                    onValueChange={setReason}
                    placeholder="Nêu căn cứ quyết định xử lý lỗi phát sinh..."
                  />

                  {(beforePhotoError || missingBeforePhotoForKeepNew) && <p role="alert" data-testid="observation-before-photo-error" className="text-xs text-[var(--danger)] font-medium">
                    Cần ảnh hiện trạng trước sửa chữa đã được xác minh để tạo khiếm khuyết mới. Hãy chọn &ldquo;Yêu cầu đội hiện trường bổ sung hồ sơ&rdquo; để nhận ảnh ở lần nộp mới.
                  </p>}
                  {submitError && <p role="alert" className="text-xs text-[var(--danger)]">{submitError}</p>}
                </section>
              </AppDialog>
            </>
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
                      <span className="font-semibold text-[var(--foreground)]">{formatObservationHistoryEvent(h.kind, h.decision)}</span>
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
