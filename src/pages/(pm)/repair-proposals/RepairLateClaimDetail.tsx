import { shortDisplayCode } from '../../../utils/shortDisplayCodes'
import React, { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { RoleCode } from '../../../types/enums'
import {
  formatLateClaimMissingReason,
  LATE_CLAIM_ENTRY_LABEL,
  LATE_CLAIM_STATE_LABEL,
  LateClaimConflictError,
  lateClaimErrorText,
  repairLateClaimService,
  type LateClaimContext,
  type LateClaimDecisionKind,
  type LateClaimEvidenceReadbackDto,
} from '../../../api/services/repairLateClaimService'
import { proposalStateLabel } from './proposalLabels'

const vnDateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function formatVnTime(value?: string | null, emptyText = 'Chưa có dữ liệu'): string {
  if (!value || !Number.isFinite(Date.parse(value))) return emptyText
  return `${vnDateTime.format(new Date(value))} (UTC+07:00)`
}

function LateClaimEvidenceCard({
  ctx,
  evidence,
}: {
  ctx: LateClaimContext
  evidence: LateClaimEvidenceReadbackDto
}) {
  const epoch = useAuthStore(s => s.authEpoch)
  const [expanded, setExpanded] = useState(false)
  const metaQuery = useQuery({
    queryKey: ['late-claim-evidence-meta', epoch, ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId, evidence.fileId],
    queryFn: ({ signal }) => repairLateClaimService.readEvidenceMetadata(ctx, evidence.fileId, signal),
    enabled: expanded,
    staleTime: 30_000,
    retry: false,
  })
  const contentQuery = useQuery({
    queryKey: ['late-claim-evidence-content', epoch, ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId, evidence.fileId],
    queryFn: ({ signal }) => repairLateClaimService.readEvidenceContent(ctx, evidence.fileId, signal),
    enabled: expanded,
    staleTime: 30_000,
    meta: { image: true },
    retry: false,
  })
  const blobUrl = useBlobUrl(expanded ? contentQuery.data : undefined)

  return (
    <div
      data-testid="late-claim-evidence-item"
      className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 space-y-2 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-mono font-semibold text-[var(--foreground)] break-all">
            Ảnh sau sửa chữa · <span title={evidence.fileId}>{shortDisplayCode(evidence.fileId, 'FILE')}</span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)] break-all">
            SHA-256: <span className="font-mono">{evidence.checksumSha256}</span>
            {evidence.fileVersion ? ` · Pin nguồn tệp (không phải If-Match hồ sơ): ${evidence.fileVersion}` : ''}
          </p>
          {evidence.claimedCapturedAt && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Thời điểm chụp Crew khai báo (chưa xác minh): {formatVnTime(evidence.claimedCapturedAt)}
            </p>
          )}
        </div>
        <ArcButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setExpanded(v => !v)}
          data-testid="late-claim-evidence-toggle"
        >
          {expanded ? 'Ẩn ảnh AFTER' : 'Xem ảnh AFTER riêng tư'}
        </ArcButton>
      </div>

      {expanded && (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
          {metaQuery.data && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Tệp: <span className="font-mono">{metaQuery.data.originalName || shortDisplayCode(evidence.fileId, 'FILE')}</span>
              {metaQuery.data.status ? ` · Trạng thái: ${metaQuery.data.status}` : ''}
            </p>
          )}
          {metaQuery.isError && (
            <p role="alert" className="text-[11px] text-[var(--danger)]">
              Không đọc được metadata tệp: {lateClaimErrorText(metaQuery.error)}
            </p>
          )}
          {contentQuery.isFetching && (
            <p role="status" className="text-[11px] text-[var(--text-muted)]">
              Đang tải ảnh AFTER riêng tư theo phiên xác thực…
            </p>
          )}
          {contentQuery.isError && (
            <div role="alert" className="text-[11px] text-[var(--danger)] space-y-1">
              <p>Không tải được ảnh AFTER: {lateClaimErrorText(contentQuery.error)}</p>
              <button type="button" className="underline" onClick={() => void contentQuery.refetch()}>
                Thử lại ảnh
              </button>
            </div>
          )}
          {blobUrl && (
            <img
              src={blobUrl}
              alt={`Ảnh AFTER ${evidence.fileId}`}
              className="max-h-[45dvh] max-w-full rounded-lg border border-[var(--border)] object-contain bg-slate-950"
            />
          )}
        </div>
      )}
    </div>
  )
}

export interface RepairLateClaimDetailProps {
  ctx: LateClaimContext
  claimId: string
  taskCode?: string | null
  formalRepairState: string
  onBack: () => void
  onChanged?: () => void
}

export const RepairLateClaimDetail: React.FC<RepairLateClaimDetailProps> = ({
  ctx,
  claimId,
  taskCode,
  formalRepairState,
  onBack,
  onChanged,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const queryClient = useQueryClient()

  const detailKey = ['repair-late-claim-detail', epoch, user?.id, user?.role, ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId, claimId] as const
  const detailQuery = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => repairLateClaimService.detail(ctx, claimId, signal),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

  const [decision, setDecision] = useState<LateClaimDecisionKind | ''>('')
  const [reason, setReason] = useState('')
  const [evidenceReviewed, setEvidenceReviewed] = useState(false)
  const [originalTimeUnverifiedAcknowledged, setOriginalTimeUnverifiedAcknowledged] = useState(false)
  const [noRetroactiveAuthorityAcknowledged, setNoRetroactiveAuthorityAcknowledged] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [pendingTick, setPendingTick] = useState(0)

  useEffect(() => {
    setDecision('')
    setReason('')
    setEvidenceReviewed(false)
    setOriginalTimeUnverifiedAcknowledged(false)
    setNoRetroactiveAuthorityAcknowledged(false)
    setSubmitError('')
    setSubmitNotice('')
  }, [epoch, user?.id, claimId])

  const pending = useMemo(
    () => repairLateClaimService.pendingDecision(ctx, claimId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId, claimId, epoch, user?.id, pendingTick],
  )

  const detail = detailQuery.data
  const latestSubmission = useMemo(() => {
    if (!detail) return null
    if (detail.latestSubmissionId) {
      return detail.history.find(h => h.id === detail.latestSubmissionId) ?? null
    }
    const submissions = detail.history.filter(h => h.kind === 'SUBMITTED')
    return submissions.at(-1) ?? detail.history.at(-1) ?? null
  }, [detail])

  const latestSource = latestSubmission?.source ?? detail?.history.find(h => h.source)?.source ?? null
  const canDecide = isPM && detail?.state === 'PENDING_PM'

  const acceptAcksComplete =
    evidenceReviewed && originalTimeUnverifiedAcknowledged && noRetroactiveAuthorityAcknowledged
  const formValid =
    !!decision &&
    reason.trim().length > 0 &&
    reason.trim().length <= 2000 &&
    (decision !== 'ACCEPT_RESULT' || acceptAcksComplete)

  const handleDecisionSubmit = async (replayPending = false) => {
    if (!detail || submitting) return
    if (!replayPending && !formValid) return
    setSubmitting(true)
    setSubmitError('')
    setSubmitNotice('')
    try {
      const result = await repairLateClaimService.decide(
        ctx,
        claimId,
        {
          decision: (replayPending && pending ? pending.decision : decision) as LateClaimDecisionKind,
          reason: replayPending && pending ? pending.reason : reason,
          evidenceReviewed,
          originalTimeUnverifiedAcknowledged,
          noRetroactiveAuthorityAcknowledged,
        },
        detail.etag,
        { replayPending },
      )
      if (useAuthStore.getState().authEpoch !== epoch) return
      queryClient.setQueryData(detailKey, result.detail)
      void queryClient.invalidateQueries({
        queryKey: ['repair-late-claims-list', epoch, user?.id, user?.role, ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId],
      })
      const msg = result.replayed
        ? 'Đã đối chiếu kết quả thao tác trước (replay) và tải lại trạng thái hiện hành của hồ sơ.'
        : 'Đã ghi quyết định hồ sơ khai báo muộn. Trạng thái sửa chữa chính thức không tự thay đổi.'
      setSubmitNotice(msg)
      useToastStore.getState().show('success', msg, 'amber')
      setDecision('')
      setReason('')
      setEvidenceReviewed(false)
      setOriginalTimeUnverifiedAcknowledged(false)
      setNoRetroactiveAuthorityAcknowledged(false)
      onChanged?.()
    } catch (err) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      setSubmitError(lateClaimErrorText(err))
      if (err instanceof LateClaimConflictError) {
        void detailQuery.refetch()
      }
    } finally {
      if (useAuthStore.getState().authEpoch === epoch) {
        setSubmitting(false)
        setPendingTick(n => n + 1)
      }
    }
  }

  return (
    <div data-testid="late-claim-detail" className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ArcButton type="button" variant="secondary" size="sm" onClick={onBack}>
          ← Danh sách hồ sơ khai báo muộn
        </ArcButton>
        <ArcButton
          type="button"
          variant="secondary"
          size="sm"
          disabled={detailQuery.isFetching}
          onClick={() => void detailQuery.refetch()}
        >
          Đọc lại hồ sơ
        </ArcButton>
      </div>

      {detailQuery.isPending && <SkeletonLayout variant="detail" />}
      {detailQuery.isError && (
        <ErrorState
          title="Không đọc được chi tiết hồ sơ khai báo muộn"
          message={lateClaimErrorText(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      )}

      {detail && (
        <>
          {/* Ba vùng trạng thái độc lập theo contract D1 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3" data-testid="late-claim-three-states">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">1. Hồ sơ khai báo ngoại lệ</p>
              <p className="text-sm font-bold text-[var(--foreground)]" data-testid="late-claim-state-label">
                {LATE_CLAIM_STATE_LABEL[detail.state]}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] font-mono">
                {detail.state} · Phiên bản r{detail.revision}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">2. Sửa chữa chính thức</p>
              <p className="text-sm font-bold text-[var(--foreground)]" data-testid="late-claim-formal-state">
                {proposalStateLabel(formalRepairState)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Độc lập với hồ sơ ngoại lệ; không tự chuyển Confirmed/Resolved.
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1">
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">3. Xác minh thời gian & thẩm quyền</p>
              <ul className="space-y-0.5 text-[11px] text-amber-900 dark:text-amber-200" data-testid="late-claim-false-flags">
                <li>• Giờ gốc đã xác minh: <strong>Không (false)</strong></li>
                <li>• Tạo quyền thi công hồi tố: <strong>Không (false)</strong></li>
                <li>• Tự hoàn tất sửa chữa chính thức: <strong>Không (false)</strong></li>
              </ul>
            </div>
          </div>

          {/* Tóm tắt bối cảnh */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-1.5">
            <h6 className="text-xs font-bold text-[var(--foreground)]">Thông tin hồ sơ & ngữ cảnh</h6>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
              <p>Mã hồ sơ: <span className="font-mono text-[var(--foreground)] break-all">{detail.id}</span></p>
              <p>Nhiệm vụ: <span className="font-mono text-[var(--foreground)] break-all" title={taskCode || detail.taskId}>{shortDisplayCode(taskCode || detail.taskId, 'TASK')}</span></p>
              <p>Tổ đội khai báo: <span className="font-mono text-[var(--foreground)] break-all" title={detail.crewId}>{shortDisplayCode(detail.crewId, 'CREW')}</span></p>
              <p>Bản nộp xét duyệt hiện hành: <span className="font-mono text-[var(--foreground)] break-all">{detail.latestSubmissionId || 'Chưa có submission'}</span></p>
              <p>Dự án / Gói / Hạng mục: <span className="font-mono break-all">{detail.projectId.slice(0, 8)} / {detail.packageId.slice(0, 8)} / {detail.itemId.slice(0, 8)}</span></p>
              <p>START Origin ID: <span className="font-mono break-all">{detail.startOriginId}</span></p>
            </div>
          </div>

          {/* Thời gian và nguồn signed readback (D2) */}
          {latestSource && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-2" data-testid="late-claim-times">
              <h6 className="text-xs font-bold text-[var(--foreground)]">Thời gian & nguồn đối soát đã ký (Signed Readback)</h6>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-[var(--surface-subtle)] p-2 border border-[var(--border-subtle)]">
                  <p className="text-[var(--text-muted)]">START do Crew ghi nhận — chưa xác minh</p>
                  <p className="font-mono font-semibold text-[var(--foreground)]">{formatVnTime(latestSource.claimedStartAt)}</p>
                </div>
                <div className="rounded-lg bg-[var(--surface-subtle)] p-2 border border-[var(--border-subtle)]">
                  <p className="text-[var(--text-muted)]">FINISH do Crew ghi nhận — chưa xác minh</p>
                  <p className="font-mono font-semibold text-[var(--foreground)]">
                    {formatVnTime(latestSource.claimedFinishAt, 'Chưa đủ nguồn FINISH')}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--surface-subtle)] p-2 border border-[var(--border-subtle)]">
                  <p className="text-[var(--text-muted)]">Server nhận START lúc</p>
                  <p className="font-mono text-[var(--foreground)]">{formatVnTime(latestSource.startReceivedAt)}</p>
                </div>
                <div className="rounded-lg bg-[var(--surface-subtle)] p-2 border border-[var(--border-subtle)]">
                  <p className="text-[var(--text-muted)]">Cửa sổ quyền gốc</p>
                  <p className="font-mono text-[var(--foreground)]">
                    {formatVnTime(latestSource.originalWindowStart)} → {formatVnTime(latestSource.originalWindowEnd)}
                  </p>
                </div>
              </div>
              <details className="text-[11px] text-[var(--text-muted)]">
                <summary className="cursor-pointer font-medium">Tham chiếu nguồn đã ký (ID / hash đối soát)</summary>
                <div className="mt-1.5 space-y-0.5 font-mono break-all">
                  <p>startBindingId: {latestSource.startBindingId}</p>
                  <p>startContentHash: {latestSource.startContentHash}</p>
                  <p>deviceRegistrationId: {latestSource.deviceRegistrationId}</p>
                  <p>finishOriginId: {latestSource.finishOriginId || '—'}</p>
                  <p>finishContentHash: {latestSource.finishContentHash || '—'}</p>
                </div>
              </details>
            </div>
          )}

          {/* Bản nộp hiện hành & Ảnh AFTER riêng tư (D3 & D4) */}
          {latestSubmission && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h6 className="text-xs font-bold text-[var(--foreground)]">
                  Nội dung đang xét ({LATE_CLAIM_ENTRY_LABEL[latestSubmission.kind]})
                </h6>
                <span className="text-[11px] text-[var(--text-muted)] font-mono">
                  Server ghi lúc: {formatVnTime(latestSubmission.recordedAt)}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-[var(--foreground)] bg-[var(--surface-subtle)] rounded-lg p-2.5 border border-[var(--border-subtle)]">
                {latestSubmission.reason}
              </p>

              {(latestSubmission.missingReasons?.length ?? 0) > 0 && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 space-y-1">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Thiếu nguồn tại thời điểm ghi entry (snapshot — không phải điều kiện hiệu lực hiện tại):
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900 dark:text-amber-200">
                    {(latestSubmission.missingReasons ?? []).map(code => (
                      <li key={code}>
                        {formatLateClaimMissingReason(code)} <span className="font-mono opacity-75">({code})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <p className="font-semibold text-[var(--foreground)]">
                  Ảnh AFTER riêng tư ({(latestSubmission.evidence ?? []).length})
                </p>
                {(latestSubmission.evidence ?? []).length === 0 ? (
                  <p className="text-[var(--text-muted)]">Bản nộp chưa đính kèm ảnh AFTER.</p>
                ) : (
                  (latestSubmission.evidence ?? []).map(ev => (
                    <LateClaimEvidenceCard key={ev.fileId} ctx={ctx} evidence={ev} />
                  ))
                )}
              </div>
            </div>
          )}

          {/* PM có thể đọc lại biên nhận sau khi hồ sơ rời trạng thái chờ quyết định. */}
          {(canDecide || (isPM && pending?.received)) && (
            <section
              data-testid={canDecide ? 'late-claim-decision-form' : undefined}
              className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4 space-y-3"
            >
              <h6 className="text-xs font-bold text-[var(--foreground)]">Quyết định của Chỉ huy trưởng (PM)</h6>

              {pending && (
                <div
                  role="alert"
                  data-testid="late-claim-pending-journal"
                  className="rounded-lg border border-amber-500/40 bg-amber-500/12 p-3 space-y-2 text-xs"
                >
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    {pending.conflict
                      ? 'Hồ sơ đã thay đổi trên máy chủ (409). Hãy đọc lại chi tiết mới nhất rồi xác nhận ý định mới.'
                      : pending.received
                        ? 'Đã nhận biên nhận quyết định. Đọc lại để kiểm tra trạng thái hồ sơ.'
                        : 'Lệnh quyết định trước chưa rõ kết quả. Có thể gửi lại nguyên vẹn cùng Idempotency-Key & If-Match gốc.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {!pending.conflict && (
                      <ArcButton
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={submitting}
                        onClick={() => void handleDecisionSubmit(true)}
                      >
                        {pending.received ? 'Đọc lại quyết định đã ghi' : 'Thử lại đúng lệnh đã lưu'}
                      </ArcButton>
                    )}
                    <ArcButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={submitting}
                      onClick={() => {
                        repairLateClaimService.discardPendingDecision(ctx, claimId)
                        setPendingTick(n => n + 1)
                        void detailQuery.refetch()
                      }}
                    >
                      Bỏ lệnh chờ & đọc lại hồ sơ
                    </ArcButton>
                  </div>
                </div>
              )}

              {canDecide && (
                <>
                  <RgSelect
                    label="Quyết định xử lý hồ sơ ngoại lệ"
                    required
                    placeholder="Chọn quyết định..."
                    value={decision}
                    disabled={submitting}
                    onValueChange={val => {
                      setDecision(val as LateClaimDecisionKind)
                      setSubmitError('')
                      // Reset checkboxes whenever switching decision so none is ever pre-checked
                      setEvidenceReviewed(false)
                      setOriginalTimeUnverifiedAcknowledged(false)
                      setNoRetroactiveAuthorityAcknowledged(false)
                    }}
                    options={[
                      { value: 'REQUEST_SUPPLEMENT', label: 'Yêu cầu Crew bổ sung (REQUEST_SUPPLEMENT)' },
                      { value: 'REJECT', label: 'Từ chối hồ sơ ngoại lệ (REJECT)' },
                      { value: 'ACCEPT_RESULT', label: 'Chấp nhận kết quả ngoại lệ (ACCEPT_RESULT)' },
                    ]}
                  />

                  <RgTextarea
                    label="Lý do quyết định (bắt buộc, tối đa 2.000 ký tự)"
                    required
                    rows={3}
                    maxLength={2000}
                    disabled={submitting}
                    value={reason}
                    onValueChange={setReason}
                    placeholder={
                      decision === 'REQUEST_SUPPLEMENT'
                        ? 'Ghi rõ nguồn còn thiếu và phần Crew cần bổ sung...'
                        : decision === 'REJECT'
                          ? 'Nêu căn cứ từ chối hồ sơ khai báo muộn sau khi đối soát...'
                          : 'Nêu chứng cứ đã xem, kết luận kết quả và căn cứ chấp nhận ngoại lệ...'
                    }
                  />

                  {decision === 'ACCEPT_RESULT' && (
                    <div
                      data-testid="late-claim-accept-acks"
                      className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 space-y-2"
                    >
                      <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                        Bắt buộc xác nhận cả 3 cam kết độc lập trước khi ghi ACCEPT_RESULT:
                      </p>
                      <RgCheckbox
                        checked={evidenceReviewed}
                        disabled={submitting}
                        onCheckedChange={checked => setEvidenceReviewed(!!checked)}
                        label="Tôi đã xem chứng cứ kết quả."
                      />
                      <RgCheckbox
                        checked={originalTimeUnverifiedAcknowledged}
                        disabled={submitting}
                        onCheckedChange={checked => setOriginalTimeUnverifiedAcknowledged(!!checked)}
                        label="Tôi hiểu giờ START/FINISH gốc chưa được xác minh."
                      />
                      <RgCheckbox
                        checked={noRetroactiveAuthorityAcknowledged}
                        disabled={submitting}
                        onCheckedChange={checked => setNoRetroactiveAuthorityAcknowledged(!!checked)}
                        label="Tôi hiểu quyết định này không cấp quyền hồi tố hoặc tự hoàn tất sửa chữa chính thức."
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <ArcButton
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={submitting}
                      disabled={submitting || !formValid || (!!pending && !pending.conflict)}
                      onClick={() => void handleDecisionSubmit(false)}
                      data-testid="late-claim-decision-submit"
                    >
                      {submitting ? 'Đang gửi quyết định...' : 'Xác nhận quyết định PM'}
                    </ArcButton>
                  </div>
                </>
              )}

              {submitError && (
                <p role="alert" data-testid="late-claim-decision-error" className="text-xs text-[var(--danger)]">
                  {submitError}
                </p>
              )}
              {submitNotice && (
                <p role="status" className="text-xs text-[var(--success)]">
                  {submitNotice}
                </p>
              )}
            </section>
          )}

          {/* Timeline toàn bộ lịch sử (D3) */}
          <details className="group/lc-history border-t border-[var(--border)] pt-3 space-y-2" open={detail.history.length <= 4}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-[var(--foreground)] [&::-webkit-details-marker]:hidden">
              <span>Lịch sử hồ sơ khai báo muộn ({detail.history.length})</span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                <span className="group-open/lc-history:hidden">Mở rộng</span>
                <span className="hidden group-open/lc-history:inline">Thu gọn</span>
              </span>
            </summary>
            <ol className="divide-y divide-[var(--border-subtle)]">
              {detail.history.map(entry => (
                <li
                  key={entry.id}
                  className="py-2.5 first:pt-0 last:pb-0 space-y-1 text-[11px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--foreground)]">
                      {LATE_CLAIM_ENTRY_LABEL[entry.kind] || entry.kind}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      Server ghi lúc: {formatVnTime(entry.recordedAt)}
                    </span>
                  </div>
                  <p className="text-[var(--text-muted)] font-mono break-all">Actor: {entry.actorId}</p>
                  {entry.reason && <p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{entry.reason}</p>}
                  {entry.missingReasons.length > 0 && (
                    <p className="text-amber-700 dark:text-amber-300">
                      Snapshot thiếu nguồn: {entry.missingReasons.join(', ')}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </div>
  )
}
