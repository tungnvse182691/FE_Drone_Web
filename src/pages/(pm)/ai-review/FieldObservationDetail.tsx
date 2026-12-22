import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { RoleCode } from '../../../types/enums'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { formatDefectTypeLabel, surveyService } from '../../../api/services/surveyService'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'
import { missingReasonText } from '../../(sup)/evidence-closeout/acceptanceLabels'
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
  knownStopConditionLabel,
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
  return vnDateTime.format(new Date(value))
}

function observationTypeLabel(code?: string | null) {
  if (!code) return 'Chưa xác định loại lỗi'
  const label = formatDefectTypeLabel(code)
  return label !== code ? label : drawerDefectType(undefined, code, 'Chưa xác định loại lỗi')
}

function ObservationBeforePhoto({ evidence, index }: { evidence: FieldObservationEvidenceDto; index: number }) {
  const epoch = useAuthStore(s => s.authEpoch)
  const query = useQuery({
    queryKey: ['field-observation-photo', epoch, evidence.fileId],
    queryFn: ({ signal }) => fieldObservationService.readEvidenceContent(evidence.fileId, signal),
    enabled: !!evidence.fileId,
    staleTime: 30_000,
    meta: { image: true },
    retry: false,
  })
  const blobUrl = useBlobUrl(query.data)
  const { latitude, longitude } = evidence
  const gps = typeof latitude === 'number' && typeof longitude === 'number' &&
    Number.isFinite(latitude) && Number.isFinite(longitude)
    ? [latitude.toFixed(6), longitude.toFixed(6)].join(', ')
    : undefined

  return (
    <figure data-testid="observation-before-photo" className="overflow-hidden rounded-lg border border-[var(--border)]">
      <div className="flex aspect-video items-center justify-center bg-[var(--surface-subtle)]">
        {query.isPending && <p role="status" className="text-sm text-[var(--text-muted)]">Đang tải ảnh…</p>}
        {query.isError && (
          <div className="space-y-2 p-4 text-sm">
            <p role="alert" className="text-[var(--danger)]">{fieldObservationErrorText(query.error)}</p>
            <ArcButton type="button" size="sm" variant="secondary" onClick={() => void query.refetch()}>Thử lại</ArcButton>
          </div>
        )}
        {blobUrl && <img src={blobUrl} alt={'Ảnh hiện trạng ' + (index + 1)} className="h-full w-full object-contain" />}
      </div>
      <figcaption className="space-y-1 p-3 text-sm text-[var(--text-secondary)]">
        <p className="font-medium text-[var(--foreground)]">Ảnh hiện trạng {index + 1}</p>
        {evidence.capturedAt && <p>Chụp lúc {formatTime(evidence.capturedAt)}</p>}
        {gps && <p>GPS ảnh: {gps}</p>}
      </figcaption>
    </figure>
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
        ? 'Đã cập nhật kết quả của lần lưu trước.'
        : 'Đã lưu quyết định.'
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
    <div data-testid="field-observation-detail" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ArcButton type="button" size="sm" variant="secondary" onClick={onBack}>
          ← Về danh sách lỗi hiện trường
        </ArcButton>
        {detail && <ArcButton type="button" size="sm" variant="secondary" disabled={detailQuery.isFetching}
          onClick={() => void detailQuery.refetch()}>Tải lại</ArcButton>}
      </div>

      {detailQuery.isPending && <SkeletonLayout variant="detail" />}
      {detailQuery.isError && (
        <ErrorState
          title="Không tải được ghi nhận hiện trường"
          message={fieldObservationErrorText(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      )}

      {detail && (
        <>
          <header className="rg-holo-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-sm text-[var(--text-secondary)]">Ghi nhận của đội hiện trường</p>
                <h2 className="break-words text-xl font-bold text-[var(--foreground)]">{observationTypeLabel(detail.defectTypeCode)}</h2>
              </div>
              {canDecide && <ArcButton type="button" onClick={() => setDecisionOpen(true)}>Xử lý ghi nhận</ArcButton>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--text-secondary)]">
              <span data-testid="observation-state-badge"
                className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-2.5 py-0.5 text-sm font-semibold text-[var(--accent-ink)]">
                {detail.state === 'FAST_TRACK_READY' ? 'Đủ điều kiện sửa nhanh' : FIELD_OBSERVATION_STATE_LABEL[detail.state] || 'Chưa xác định trạng thái'}
              </span>
              {detail.severity != null && <span>{FIELD_OBSERVATION_SEVERITY_LABEL[detail.severity] || 'Chưa xác định mức độ'}</span>}
              {detail.observedAt && <span>Ghi nhận lúc {formatTime(detail.observedAt)}</span>}
            </div>
            {detail.taskId && (
              <Link className="rg-link inline-block text-sm"
                to={'/pm/field-tasks?' + new URLSearchParams({ projectId, highlightCode: detail.taskId })}>
                Xem nhiệm vụ ghi nhận
              </Link>
            )}
            {detail.description && <p className="whitespace-pre-wrap break-words border-t border-[var(--border-subtle)] pt-3 text-sm text-[var(--foreground)]">{detail.description}</p>}
          </header>

          {detail.defectId && (
            <div
              data-testid="observation-linked-defect"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <p className="font-semibold">Lỗi đã có trong Kho lỗi</p>
              <Link
                to={`/pm/defect-stock/${encodeURIComponent(detail.defectId)}?projectId=${encodeURIComponent(projectId)}&from=field-observations&observationId=${encodeURIComponent(observationId)}`}
                className="font-semibold underline text-[var(--accent-ink)]"
              >
                Xem chi tiết lỗi
              </Link>
              {isPM && detail.state === 'KEEP_NEW' && <Link className="rg-btn rg-btn-primary"
                to={'/pm/defect-stock?' + new URLSearchParams({ projectId, tab: 'measurement', focusDefectId: detail.defectId })}>
                Thêm lỗi vào nhóm
              </Link>}
            </div>
          )}


          {detail.state === 'FAST_TRACK_READY' && (
            <section data-testid="observation-fast-track-ready" className="rg-holo-card space-y-2 p-4 text-sm">
              <h3 className="font-semibold">Sửa nhanh tại hiện trường</h3>
              {detail.repair ? (
                <Link
                  to={`/pm/field-tasks?projectId=${encodeURIComponent(projectId)}&highlightCode=${encodeURIComponent(detail.repair.taskId)}`}
                  data-testid="observation-open-child-task"
                  className="inline-flex items-center font-semibold underline text-[var(--accent-ink)]"
                >
                  Xem nhiệm vụ sửa chữa
                </Link>
              ) : (
                <p data-testid="observation-repair-null" className="text-[var(--text-secondary)]">Chưa có nhiệm vụ sửa chữa để mở.</p>
              )}
            </section>
          )}

          {detail.reasonCodes.length > 0 && (
            <section className="rg-holo-card space-y-2 p-4 text-sm" data-testid="observation-reason-codes">
              <h3 className="font-semibold">Điều kiện cần xem lại</h3>
              <ul className="list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
                {[...new Set(detail.reasonCodes.map(code => {
                  const label = formatObservationReasonCode(code)
                  return label.startsWith('Mã lý do từ máy chủ:')
                    ? 'Máy chủ ghi nhận thêm điều kiện cần kiểm tra.'
                    : label.split(' (')[0]
                }))].map(label => <li key={label}>{label}</li>)}
              </ul>
            </section>
          )}

          <section className="rg-holo-card space-y-3 p-4 sm:p-5">
            <h3 className="font-semibold">Ảnh trước sửa chữa</h3>
            {detail.evidence?.length ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {detail.evidence.map((evidence, index) => <ObservationBeforePhoto key={evidence.fileId} evidence={evidence} index={index} />)}
              </div>
            ) : <p className="text-sm text-[var(--text-muted)]">Chưa có ảnh đính kèm.</p>}
          </section>

          <div className="grid gap-4 lg:grid-cols-2 [&:empty]:hidden">
            {!!detail.measurements?.length && (
              <section className="rg-holo-card space-y-2 p-4 text-sm" data-testid="observation-measurements">
                <h3 className="font-semibold">Số đo hiện trường</h3>
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {detail.measurements.map((measurement, index) => {
                    const label = FIELD_MEASUREMENT_TYPES.find(type => type.enumName.toLowerCase() === measurement.type.toLowerCase())?.label || 'Số đo khác'
                    const reason = measurement.unknownReason ? missingReasonText(measurement.unknownReason) : undefined
                    return <li key={measurement.sampleId || index} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{label}</span>
                      {measurement.state === 'KNOWN' && measurement.value != null ? (
                        <span className="font-medium">{measurement.value.toLocaleString('vi-VN')} {measurement.unit}</span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">
                          {reason && reason !== measurement.unknownReason ? reason : 'Chưa xác minh'}
                        </span>
                      )}
                    </li>
                  })}
                </ul>
              </section>
            )}

            {!!detail.stopConditions && Object.keys(detail.stopConditions).length > 0 && (
              <section className="rg-holo-card space-y-2 p-4 text-sm" data-testid="observation-stop-conditions">
                <h3 className="font-semibold">Kiểm tra an toàn</h3>
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {Object.entries(detail.stopConditions).map(([key, value]) => (
                    <li key={key} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{knownStopConditionLabel(key) || 'Điều kiện khác'}</span>
                      <span className={value === true ? 'font-semibold text-[var(--danger)]' : 'text-[var(--text-secondary)]'}>
                        {value === true ? 'Cần dừng thi công' : value === false ? 'Không ghi nhận' : 'Chưa xác minh'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {canDecide && <CrewMatchingCandidates key={observationId + detail.version} projectId={projectId} sourceId={observationId} matching={matching} selected={linkDefectId} select={(id, version) => {
            setLinkDefectId(id)
            setTargetVersion(version)
            setDecision(id ? 'LINK_EXISTING' : '')
            if (id) setDecisionOpen(true)
          }} />}

          {submitNotice && <p role="status" className="text-xs text-[var(--success)]">{submitNotice}</p>}
          {canDecide && (
            <>
              <AppDialog open={decisionOpen} onOpenChange={setDecisionOpen} preventClose={busy} size="sm"
                title="Xử lý ghi nhận"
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
                    Lưu quyết định
                  </ArcButton>
                </>}>
                <section ref={formSectionRef} data-testid="observation-decision-form" className="space-y-3">
                  {pending && (
                    <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/12 p-2.5 space-y-2">
                      <p className="text-[11px] text-amber-900 dark:text-amber-200">
                        {pending.conflict
                          ? 'Hồ sơ đã thay đổi. Tải lại trước khi lưu quyết định mới.'
                          : 'Chưa xác nhận được kết quả lần lưu trước. Bạn có thể gửi lại yêu cầu đó.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {!pending.conflict && (
                          <ArcButton type="button" size="sm" variant="primary" disabled={busy} onClick={() => void handleSubmit(true)}>
                            Gửi lại quyết định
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
                          Bỏ yêu cầu đang chờ và tải lại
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

                  {decision === 'LINK_EXISTING' && defectsQuery.isError && <ErrorState
                    message={fieldObservationErrorText(defectsQuery.error)} onRetry={() => void defectsQuery.refetch()} />}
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
                        label: [d.defectCode || 'DEF-' + d.id.slice(0, 8).toUpperCase(), observationTypeLabel(d.defectTypeCode)].join(' · '),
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
                    Cần ảnh trước sửa chữa để tạo lỗi mới. Bạn có thể yêu cầu đội hiện trường bổ sung.
                  </p>}
                  {submitError && <p role="alert" className="text-xs text-[var(--danger)]">{submitError}</p>}
                </section>
              </AppDialog>
            </>
          )}

          {/* Lịch sử */}
          {detail.history.length > 0 && (
            <section className="rg-holo-card space-y-3 p-4 text-sm">
              <h3 className="font-semibold">Lịch sử xử lý</h3>
              <ol className="divide-y divide-[var(--border-subtle)] text-sm">
                {detail.history.map(h => (
                  <li key={h.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold text-[var(--foreground)]">{formatObservationHistoryEvent(h.kind, h.decision)}</span>
                      <span className="text-[var(--text-muted)]">{formatTime(h.recordedAt)}</span>
                    </div>
                    {h.reason && <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{h.reason}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  )
}
