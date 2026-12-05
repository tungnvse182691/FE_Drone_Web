import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ClipboardCheck, Hammer, Truck, Wrench } from 'lucide-react'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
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
import { RepairItemActions } from './RepairItemActions'
import { NotificationSupervisorPanel } from './NotificationSupervisorPanel'
import { RepairSubmissionDetails } from './RepairSubmissionDetails'
import { useToastStore } from '../../../store/toastStore'

export interface ProposalDetailModalProps {
  selectedPackageForDetail: ProposalWorkPackage | null
  setSelectedPackageForDetail: React.Dispatch<React.SetStateAction<ProposalWorkPackage | null>>
  isSupervisor: boolean
  isPM: boolean
  handleQuickApprove: (id: string, code: string) => void
  handleSubmitDraftPackage: (id: string, code: string) => void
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
  setSelectedPackageForDetail,
  isSupervisor,
  isPM,
}) => {
  const auth = useAuthStore()
  const toast = useToastStore()
  const navigate = useNavigate()
  const scope = `${auth.authEpoch}:${selectedPackageForDetail?.route_id}:${selectedPackageForDetail?.id}`
  const latest = useRef(scope)
  latest.current = scope

  const [read, setRead] = useState<{ scope: string; items: RepairItem[] } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [itemId, setItemId] = useState('')
  const [submissionItemId, setSubmissionItemId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [details, setDetails] = useState<{ scope: string; rows: Record<string, DetailRead> }>({
    scope: '',
    rows: {},
  })

  useEffect(() => {
    const c = new AbortController()
    setRead(null)
    setError('')
    setMessage('')
    setItemId('')
    setSubmissionItemId('')
    setReason('')
    if (selectedPackageForDetail) {
      repairWorkflowService
        .items(selectedPackageForDetail.route_id, selectedPackageForDetail.id, c.signal)
        .then((items) => {
          if (!c.signal.aborted) setRead({ scope, items })
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(exportError(e))
        })
    }
    return () => c.abort()
  }, [scope, reload])

  const items = read?.scope === scope ? read.items : []

  useEffect(() => {
    const c = new AbortController()
    if (!selectedPackageForDetail || !read || read.scope !== scope) {
      setDetails({ scope, rows: {} })
      return
    }
    setDetails({ scope, rows: {} })
    for (const it of read.items) {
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
  }, [read])

  const detailOf = (id: string): DetailRead | undefined =>
    details.scope === scope ? details.rows[id] : undefined

  if (!selectedPackageForDetail) return null

  const { route_id: projectId, id: packageId } = selectedPackageForDetail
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
  const selectedApproval = newApprovalItems.find((item) => item.id === itemId)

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
      if (latest.current !== scope) return
      setRead((current) =>
        current?.scope === scope
          ? {
              scope,
              items: current.items.map((item) => (item.id === confirmed.id ? confirmed : item)),
            }
          : current,
      )
      setItemId('')
      setReason('')
      const ok = 'Đã phê duyệt hạng mục sửa chữa.'
      setMessage(ok)
      toast.show('success', ok, 'amber')
      window.dispatchEvent(new Event('repair-workflow-refresh'))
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

  const detailRows = items.map((i) => detailOf(i.id))
  const planLoading = items.length > 0 && detailRows.some((d) => !d)
  const planErrors = detailRows
    .filter((d): d is DetailRead => !!d && !!d.error)
    .map((d) => d.error as string)
  const plans = [
    ...new Set(detailRows.map((d) => d?.item?.repairPlan?.trim()).filter((p): p is string => !!p)),
  ]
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
    <PageModalSlot
      isOpen={Boolean(selectedPackageForDetail)}
      onClose={() => setSelectedPackageForDetail(null)}
      breadcrumbs={[
        { label: 'Gói đề xuất sửa chữa', onClick: () => setSelectedPackageForDetail(null) },
        { label: selectedPackageForDetail.code || selectedPackageForDetail.title },
      ]}
      title={selectedPackageForDetail.title}
      subtitle={`${selectedPackageForDetail.route_name} · ${selectedPackageForDetail.chainage_display}`}
      badge={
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
      }
      backLabel="Quay lại danh mục"
    >
      <div className="space-y-5 text-xs">
        {error && <ErrorState title="Lỗi xử lý gói đề xuất" message={error} />}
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

        <div className="rg-holo-card p-4 space-y-2 border-[#f97316]/35">
          <div className="font-bold text-[var(--rg-text)] flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-[#f97316]" />
            <span>Phương án kỹ thuật sửa chữa (PM đề xuất)</span>
          </div>
          {planLoading && !plans.length && (
            <p className="text-[var(--rg-text-muted)]">Đang đọc phương án từ chi tiết hạng mục…</p>
          )}
          {plans.map((p, i) => (
            <p key={i} className="text-[var(--rg-text-secondary)] leading-relaxed whitespace-pre-wrap">
              {p}
            </p>
          ))}
          {!planLoading && !plans.length && !planErrors.length && items.length > 0 && (
            <p className="text-[var(--rg-text-muted)]">
              Chi tiết hạng mục đã đọc nhưng không có nội dung phương án.
            </p>
          )}
          {planErrors.length > 0 && (
            <ErrorState
              title={`Không đọc được chi tiết hạng mục (${planErrors.length}/${items.length})`}
              message={[...new Set(planErrors)].join(' · ')}
            />
          )}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
          <section aria-label="Hồ sơ và hạng mục sửa chữa" className="xl:col-span-2 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-display font-bold text-sm text-[var(--rg-text)]">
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
                          <span className="text-[var(--rg-text-muted)]">Phạm vi: </span>
                          <span className="font-mono text-[#f97316]">
                            {selectedPackageForDetail.chainage_display}
                          </span>
                        </div>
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
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <aside aria-label="Xử lý hồ sơ" className="space-y-4">
            {newApprovalItems.length > 0 && (
              <div className="rg-holo-card p-4 space-y-3">
                <h4 className="font-display font-bold text-sm text-[var(--rg-text)] flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-emerald-500" />
                  <span>Phê duyệt hạng mục thông thường</span>
                </h4>
                <label className="block space-y-1 text-[var(--rg-text-secondary)]">
                  <span>Hạng mục thông thường cần duyệt</span>
                  <select
                    aria-label="Hạng mục thông thường cần phê duyệt"
                    value={selectedApproval?.id ?? ''}
                    disabled={busy}
                    onChange={(event) => {
                      setItemId(event.target.value)
                      setReason('')
                    }}
                    className="rg-field w-full"
                  >
                    <option value="">Chọn hạng mục từ hồ sơ</option>
                    {newApprovalItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        Hạng mục {items.indexOf(item) + 1} · {proposalStateLabel(item.state)}
                      </option>
                    ))}
                  </select>
                </label>
                <textarea
                  aria-label="Lý do phê duyệt hạng mục thông thường"
                  placeholder="Nhập căn cứ phê duyệt"
                  value={reason}
                  disabled={busy}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={2000}
                  className="rg-field w-full"
                />
                <ActionButton
                  label="Phê duyệt hạng mục thông thường"
                  pendingLabel="Đang gửi…"
                  successLabel="Đã phê duyệt"
                  onAction={async () => {
                    if (selectedApproval) await approve(selectedApproval)
                  }}
                />
                <p data-testid="sup-reject-limit" className="text-[11px] text-[var(--rg-text-muted)]">
                  Hiện hồ sơ đang chờ Giám sát phê duyệt. Chức năng yêu cầu sửa hoặc từ chối chưa khả dụng cho trạng thái này.
                </p>
              </div>
            )}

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

            <RepairItemActions
              projectId={selectedPackageForDetail.route_id}
              packageId={selectedPackageForDetail.id}
              items={items}
              isPM={isPM}
              isSupervisor={isSupervisor}
              onDone={() => setReload((n) => n + 1)}
            />
          </aside>
        </div>
      </div>
    </PageModalSlot>
  )
}
