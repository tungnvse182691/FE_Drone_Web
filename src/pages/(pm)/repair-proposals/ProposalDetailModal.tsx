import React, { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ClipboardCheck, Hammer, Truck } from 'lucide-react'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { useCaseNavigationState } from '../ai-review/CaseNavigationGuard'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import {
  proposalModeLabel,
  proposalResultLabel,
  proposalStateLabel,
  proposalStatusLabel,
} from './proposalLabels'
import type { ProposalWorkPackage } from './types'
import { repairWorkflowService, type RepairItem } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { exportError } from '../../../api/services/projectExportService'
import { RepairItemActionTrigger } from './RepairItemActions'
import { NotificationSupervisorPanel } from './NotificationSupervisorPanel'
import { SourceDefectPanel } from './SourceDefectPanel'
import { RepairSubmissionDetails } from './RepairSubmissionDetails'
import { useToastStore } from '../../../store/toastStore'

export interface ProposalDetailModalProps {
  selectedPackageForDetail: ProposalWorkPackage
  initialItems: RepairItem[]
  isSupervisor: boolean
  isPM: boolean
}

type DetailRead = { item?: RepairItem; error?: string }

const STATE_BADGE = (state: string) =>
  state === 'Confirmed' || state === 'ReadyToAssign'
    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35'
    : state === 'AwaitingApproval'
    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/35'
    : ['Assigned', 'InProgress', 'Submitted', 'Reviewed'].includes(state)
    ? 'bg-[#f97316]/15 text-[#fb923c] border border-[#f97316]/35'
    : 'bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]'

export const ProposalDetailModal: React.FC<ProposalDetailModalProps> = ({
  selectedPackageForDetail,
  initialItems,
  isSupervisor,
  isPM,
}) => {
  const authUser = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const auth = { user: authUser, authEpoch }
  const toast = useToastStore.getState()
  const navigate = useNavigate()
  const scope = `${auth.authEpoch}:${selectedPackageForDetail?.route_id}:${selectedPackageForDetail?.id}`
  const latest = useRef(scope)
  latest.current = scope

  const [read, setRead] = useState<{ scope: string; items: RepairItem[] } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [approvalScope, setApprovalScope] = useState('')
  const approvalOpen = isSupervisor && approvalScope === scope
  const [itemId, setItemId] = useState('')
  const [submissionItemId, setSubmissionItemId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [reloadFailed, setReloadFailed] = useState(false)
  const [details, setDetails] = useState<{ scope: string; rows: Record<string, DetailRead> }>({
    scope: '',
    rows: {},
  })
  const queryClient = useQueryClient()
  useCaseNavigationState(Boolean(reason.trim()), busy)

  useEffect(() => {
    if (!reload) return
    const controller = new AbortController()
    setReloadFailed(false)
    repairWorkflowService
      .items(selectedPackageForDetail.route_id, selectedPackageForDetail.id, controller.signal)
      .then((nextItems) => {
        if (!controller.signal.aborted) setRead({ scope, items: nextItems })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        console.error('Không tải được hạng mục sửa chữa', err)
        setReloadFailed(true)
      })
    return () => controller.abort()
  }, [scope, reload])

  const items = read?.scope === scope ? read.items : initialItems

  useEffect(() => {
    const c = new AbortController()
    setDetails({ scope, rows: {} })
    for (const it of items) {
      repairWorkflowService
        .detail(selectedPackageForDetail.route_id, selectedPackageForDetail.id, it.id, c.signal)
        .then((d) => {
          if (!c.signal.aborted) {
            setDetails((o) =>
              o.scope === scope ? { scope, rows: { ...o.rows, [it.id]: { item: d } } } : o,
            )
          }
        })
        .catch((e) => {
          if (!c.signal.aborted) {
            setDetails((o) =>
              o.scope === scope
                ? { scope, rows: { ...o.rows, [it.id]: { error: exportError(e) } } }
                : o,
            )
          }
        })
    }
    return () => c.abort()
  }, [items, scope])

  const detailOf = (id: string): DetailRead | undefined =>
    details.scope === scope ? details.rows[id] : undefined

  const { route_id: projectId, id: packageId } = selectedPackageForDetail
  const refreshWorkflowQueries = () => {
    if (useAuthStore.getState().authEpoch === auth.authEpoch) {
      invalidateRepairWorkflow(queryClient, auth.authEpoch, auth.user?.id, auth.user?.role, projectId)
    }
  }
  const pendingApprovals = new Map<
    string,
    NonNullable<ReturnType<typeof repairWorkflowService.pending>>
  >()
  const approvalErrors = new Map<string, string>()
  const normalItems = isSupervisor ? items.filter((item) => item.mode === 'Normal') : []
  for (const item of normalItems) {
    try {
      const pending = repairWorkflowService.pending(projectId, packageId, item.id, 'approve')
      if (pending) pendingApprovals.set(item.id, pending)
    } catch (err) {
      approvalErrors.set(item.id, exportError(err))
    }
  }
  const newApprovalItems = normalItems.filter(
    (item) =>
      item.state === 'AwaitingApproval' &&
      !pendingApprovals.has(item.id) &&
      !approvalErrors.has(item.id),
  )
  const dialogPending = pendingApprovals.get(itemId)
  const dialogItem = (dialogPending ? normalItems : newApprovalItems).find(item => item.id === itemId)

  const approve = async (approvalItem: RepairItem) => {
    if (!isSupervisor || busy || approvalErrors.has(approvalItem.id)) return
    const pending = pendingApprovals.get(approvalItem.id)
    if (!pending && (approvalItem.state !== 'AwaitingApproval' || !reason.trim())) return
    setBusy(true)
    setError('')
    try {
      const confirmed = await repairWorkflowService.decide(
        projectId,
        packageId,
        approvalItem.id,
        'approve',
        pending?.body.reason ?? reason,
      )
      refreshWorkflowQueries()
      if (latest.current !== scope) return
      setRead({
        scope,
        items: items.map((item) => (item.id === confirmed.id ? confirmed : item)),
      })
      setApprovalScope('')
      setItemId('')
      setReason('')
      const ok = 'Đã phê duyệt hạng mục sửa chữa.'
      setMessage(ok)
      toast.show('success', ok, 'amber')
    } catch (err) {
      if (latest.current !== scope) return
      let msg = exportError(err)
      try {
        if (repairWorkflowService.pending(projectId, packageId, approvalItem.id, 'approve')?.received) {
          msg = `Lệnh phê duyệt đã gửi nhưng chưa đọc lại được kết quả từ máy chủ (${msg}). Hãy chọn “Đối chiếu quyết định đã gửi” ở hạng mục.`
        }
      } catch {
        /* Hiển thị lỗi tại hạng mục. */
      }
      setError(msg)
    } finally {
      setBusy(false)
    }
  }


  const decided = items.filter(
    (i) =>
      i.state === 'Confirmed' ||
      (i.mode === 'Normal' &&
        ['ReadyToAssign', 'Assigned', 'InProgress', 'Submitted', 'Reviewed'].includes(i.state)),
  ).length
  const dispatchTo = (id: string) => {
    navigate(
      `/pm/repair-batches/assign?${new URLSearchParams({
        projectId: selectedPackageForDetail.route_id,
        packageId: selectedPackageForDetail.id,
        itemId: id,
      })}`,
    )
  }

  return (
    <article aria-labelledby="repair-package-detail-title" className="w-full space-y-5 text-sm">
      <div className="space-y-5">
        <header className="rg-holo-card p-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 id="repair-package-detail-title" className="font-display text-lg sm:text-xl font-bold text-[var(--rg-text)]">
              {selectedPackageForDetail.title}
            </h1>
            <p className="text-sm text-[var(--rg-text-secondary)]">
              Dự án: <strong className="text-[var(--rg-text)]">{selectedPackageForDetail.route_name}</strong> ·{' '}
              <span className="font-mono">{selectedPackageForDetail.chainage_display}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedPackageForDetail.code && (
              <CopyButton
                value={selectedPackageForDetail.code}
                label={selectedPackageForDetail.code}
                variant="outline"
              />
            )}
            <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f97316]/15 text-[#fb923c] border border-[#f97316]/35">
              {items.length
                ? [
                    ...new Set(
                      items.map((i) => `${proposalModeLabel(i.mode)}: ${proposalStateLabel(i.state)}`),
                    ),
                  ].join(' · ')
                : proposalStatusLabel(selectedPackageForDetail.status_label)}
            </span>
          </div>
        </header>

        {!approvalOpen && error && <ErrorState title="Lỗi xử lý gói đề xuất" message={error} />}
        {reloadFailed && (
          <ErrorState
            title="Không thể cập nhật danh sách hạng mục sửa chữa"
            message="Vui lòng thử tải lại danh sách hạng mục từ máy chủ."
            onRetry={() => setReload((n) => n + 1)}
          />
        )}
        {message && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-400 flex items-center gap-2 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedPackageForDetail.date_range ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          <div className="rg-holo-card p-4">
            <span className="text-[11px] text-[var(--rg-text-muted)] font-semibold block">
              Số lượng khiếm khuyết
            </span>
            <span className="font-display text-xl font-bold text-[var(--rg-text)] mt-1 block">
              {selectedPackageForDetail.defect_count} khiếm khuyết
            </span>
          </div>
          <div className="rg-holo-card p-4">
            <span className="text-[11px] text-[var(--rg-text-muted)] font-semibold block">
              Số lượng hạng mục
            </span>
            <span className="font-display text-xl font-bold text-[var(--rg-text)] mt-1 block">
              {items.length} hạng mục
            </span>
          </div>
          {selectedPackageForDetail.date_range && (
            <div className="rg-holo-card p-4 border-[#f97316]/40">
              <span className="text-[11px] text-[#f97316] font-semibold block">Hạn kế hoạch</span>
              <span className="text-lg font-mono font-bold text-[var(--rg-text)] mt-1 block">
                {selectedPackageForDetail.date_range}
              </span>
            </div>
          )}
        </div>



        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-4 2xl:gap-6 items-start">
          <section aria-label="Hồ sơ và hạng mục sửa chữa" className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-display font-bold text-base text-[var(--rg-text)]">
                Danh sách hạng mục sửa chữa ({items.length})
              </h4>
              <span className="text-xs font-mono text-[#f97316] font-semibold">
                Đã phê duyệt: {decided}/{items.length}
              </span>
            </div>

            {items.length === 0 ? (
              <EmptyState embedded title="Chưa có hạng mục sửa chữa chi tiết" />
            ) : (
              <div className="rg-holo-card divide-y divide-[var(--rg-border)] overflow-hidden">
                {items.map((item, i) => {
                  const d = detailOf(item.id)
                  const pending = pendingApprovals.get(item.id)
                  const approvalError = approvalErrors.get(item.id)
                  return (
                    <div key={item.id} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-[var(--rg-text)]">
                          Hạng mục {i + 1}
                        </span>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold ${STATE_BADGE(item.state)}`}
                          >
                            {proposalModeLabel(item.mode)}: {proposalStateLabel(item.state)}
                          </span>
                          <ArcButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setSubmissionItemId(submissionItemId === item.id ? '' : item.id)
                            }
                          >
                            {submissionItemId === item.id ? 'Ẩn hồ sơ kết quả' : 'Xem hồ sơ kết quả'}
                          </ArcButton>
                          {isPM && item.mode === 'Normal' && item.state === 'ReadyToAssign' && (
                            <ArcButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => dispatchTo(item.id)}
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Giao việc</span>
                            </ArcButton>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-[var(--rg-text-secondary)] md:grid-cols-2">
                        <div>
                          <span className="text-[var(--rg-text-muted)]">Danh sách kiểm tra: </span>
                          {!d ? (
                            <span>Đang đọc chi tiết…</span>
                          ) : d.error ? (
                            <span className="text-rose-500">Không đọc được chi tiết hạng mục</span>
                          ) : (
                            <strong className="text-[var(--rg-text)]">
                              {d.item?.checklistVersion || 'Chưa có'}
                            </strong>
                          )}
                        </div>
                        <div className="md:col-span-2">
                          <span className="text-[var(--rg-text-muted)]">Phương án: </span>
                          {!d ? (
                            <span>Đang đọc chi tiết…</span>
                          ) : d.error ? (
                            <span role="alert" className="text-rose-500">
                              {d.error}
                            </span>
                          ) : (
                            <span className="text-[var(--rg-text)] whitespace-pre-wrap">
                              {d.item?.repairPlan?.trim() ||
                                'Chi tiết hạng mục không có nội dung phương án.'}
                            </span>
                          )}
                        </div>
                        {isSupervisor &&
                          item.mode === 'Normal' &&
                          item.state !== 'AwaitingApproval' && (
                            <div data-testid="approval-readonly">
                              <span className="text-[var(--rg-text-muted)]">Kết quả: </span>
                              <strong className="text-[var(--rg-text)]">
                                {proposalResultLabel(d?.item?.result || item.result)}
                              </strong>
                              {item.effectiveDecisionId && ' · Đã có quyết định hiệu lực'}
                            </div>
                          )}
                      </div>

                      {approvalError && <ErrorState message={approvalError} />}
                      {pending && (
                        <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35">
                          <p className="whitespace-pre-wrap text-[var(--rg-text)]">
                            Căn cứ phê duyệt: {pending.body.reason}
                          </p>
                          <ActionButton
                            label="Đối chiếu quyết định đã gửi"
                            pendingLabel="Đang đối chiếu"
                            successLabel="Đã đối chiếu"
                            onAction={() => approve(item)}
                          />
                        </div>
                      )}
                      {submissionItemId === item.id && (
                        <RepairSubmissionDetails
                          projectId={selectedPackageForDetail.route_id}
                          packageId={selectedPackageForDetail.id}
                          item={item}
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <RepairItemActionTrigger
                          projectId={selectedPackageForDetail.route_id}
                          packageId={selectedPackageForDetail.id}
                          item={isSupervisor && !isPM ? (d?.item ?? item) : item}
                          itemIndex={items.indexOf(item)}
                          isPM={isPM}
                          isSupervisor={isSupervisor}
                          onDone={() => {
                            refreshWorkflowQueries()
                            setReload((n) => n + 1)
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <aside aria-label="Xử lý hồ sơ" className="min-w-0 space-y-4">
            <SourceDefectPanel key={scope} projectId={projectId} packageId={packageId} items={items} autoLoad />
            {newApprovalItems.length > 0 && (
              <ArcButton type="button" variant="secondary" size="sm" disabled={busy}
                onClick={() => { setError(''); setApprovalScope(scope) }}>
                Phê duyệt hạng mục thông thường
              </ArcButton>
            )}
            <AppDialog open={approvalOpen} onOpenChange={open => { if (!open) setApprovalScope('') }}
              title="Phê duyệt hạng mục thông thường" size="sm" preventClose={busy}
              footer={<>
                <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setApprovalScope('')}>Hủy</ArcButton>
                <ArcButton type="button" size="sm" loading={busy}
                  disabled={busy || !dialogItem || (!dialogPending && !reason.trim())}
                  onClick={() => { if (dialogItem) void approve(dialogItem) }}>
                  {dialogPending ? 'Đối chiếu quyết định đã gửi' : 'Xác nhận phê duyệt'}
                </ArcButton>
              </>}>
              <div className="space-y-3">
                <label className="block space-y-1 text-[var(--rg-text-secondary)]">
                  <span>Hạng mục thông thường cần duyệt</span>
                  <select
                    aria-label="Hạng mục thông thường cần phê duyệt"
                    value={dialogItem?.id ?? ''}
                    disabled={busy || !!dialogPending}
                    onChange={(event) => {
                      setItemId(event.target.value)
                      setReason('')
                    }}
                    className="rg-field w-full"
                  >
                    <option value="">Chọn hạng mục từ hồ sơ</option>
                    {(dialogItem && dialogPending ? [dialogItem] : newApprovalItems).map((item) => (
                      <option key={item.id} value={item.id}>
                        Hạng mục {items.indexOf(item) + 1} · {proposalStateLabel(item.state)}
                      </option>
                    ))}
                  </select>
                </label>
                <textarea
                  aria-label="Lý do phê duyệt hạng mục thông thường"
                  placeholder="Nhập căn cứ phê duyệt"
                  value={dialogPending?.body.reason ?? reason}
                  disabled={busy || !!dialogPending}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={2000}
                  className="rg-field w-full"
                />
                <p data-testid="sup-reject-limit" className="text-[11px] text-[var(--rg-text-muted)]">
                  Hiện hồ sơ đang chờ Giám sát phê duyệt. Chức năng yêu cầu sửa hoặc từ chối chưa khả dụng cho trạng thái này.
                </p>
                {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
              </div>
            </AppDialog>

            {isPM && (
              <NotificationSupervisorPanel
                key={scope}
                projectId={selectedPackageForDetail.route_id}
                packageId={selectedPackageForDetail.id}
                items={items}
              />
            )}

            {items.some((i) => i.mode === 'FastTrack') && (
              <div className="flex flex-wrap gap-2">
                {items
                  .filter((i) => i.mode === 'FastTrack')
                  .map((item) => (
                    <ArcButton
                      key={item.id}
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        navigate(
                          `${isSupervisor ? '/sup' : '/pm'}/fast-track?${new URLSearchParams({
                            projectId: selectedPackageForDetail.route_id,
                            defectId: selectedPackageForDetail.defect_id || '',
                            itemId: item.id,
                            open: 'prepare',
                          })}`,
                        )
                      }
                    >
                      <Hammer className="w-3.5 h-3.5 text-[#f97316]" />
                      <span>
                        {isPM
                          ? 'Điều phối xử lý nhanh có điều kiện'
                          : 'Đọc độ phủ & điều phối xử lý nhanh'}{' '}
                        · Hạng mục {items.findIndex((row) => row.id === item.id) + 1}
                      </span>
                    </ArcButton>
                  ))}
              </div>
            )}
          </aside>
        </div>
        <footer className="border-t border-[var(--rg-border)] pt-3 text-xs text-[var(--rg-text-muted)]">
          Người lập: <strong className="text-[var(--rg-text)]">{selectedPackageForDetail.created_by_name}</strong> ·{' '}
          {selectedPackageForDetail.created_at}
        </footer>
      </div>
    </article>
  )
}
