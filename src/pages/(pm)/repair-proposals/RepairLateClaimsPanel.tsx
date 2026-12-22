import { shortDisplayCode, shortDisplayCodes } from '../../../utils/shortDisplayCodes'
import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect } from '../../../components/ui/FormControls'
import { EmptyState, ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import {
  LATE_CLAIM_STATE_LABEL,
  lateClaimErrorText,
  repairLateClaimService,
  type LateClaimContext,
  type LateClaimListItemDto,
  type LateClaimState,
} from '../../../api/services/repairLateClaimService'
import { RepairLateClaimDetail } from './RepairLateClaimDetail'

const vnShortTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatCreatedAt(value: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa có thời điểm'
  return `${vnShortTime.format(new Date(value))} (UTC+07:00)`
}

export interface RepairLateClaimsPanelProps {
  ctx: LateClaimContext
  taskCode?: string | null
  formalRepairState: string
}

export const RepairLateClaimsPanel: React.FC<RepairLateClaimsPanelProps> = ({
  ctx,
  taskCode,
  formalRepairState,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)
  const [stateFilter, setStateFilter] = useState<LateClaimState | 'ALL'>('ALL')
  const [afterId, setAfterId] = useState<string | null>(null)
  const [accumulated, setAccumulated] = useState<LateClaimListItemDto[]>([])
  const crewLabels = shortDisplayCodes(accumulated.map(item => item.crewId), 'CREW')
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null)

  const contextKey = `${epoch}:${user?.id}:${user?.role}:${ctx.projectId}:${ctx.packageId}:${ctx.itemId}:${ctx.taskId}:${stateFilter}`

  // Reset pagination cursor and selection whenever context or filter changes
  useEffect(() => {
    setAfterId(null)
    setAccumulated([])
    setSelectedClaimId(null)
  }, [contextKey])

  const listQuery = useQuery({
    queryKey: ['repair-late-claims-list', epoch, user?.id, user?.role, ctx.projectId, ctx.packageId, ctx.itemId, ctx.taskId, stateFilter, afterId],
    queryFn: ({ signal }) => repairLateClaimService.list(ctx, { limit: 50, afterId, state: stateFilter }, signal),
    enabled: !!ctx.projectId && !!ctx.packageId && !!ctx.itemId && !!ctx.taskId,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

  useEffect(() => {
    if (!listQuery.data) return
    if (!afterId) {
      setAccumulated(listQuery.data.items)
    } else {
      setAccumulated(prev => {
        const seen = new Set(prev.map(i => i.id))
        const next = [...prev]
        for (const item of listQuery.data!.items) {
          if (!seen.has(item.id)) next.push(item)
        }
        return next
      })
    }
  }, [listQuery.data, afterId])

  if (selectedClaimId) {
    return (
      <RepairLateClaimDetail
        ctx={ctx}
        claimId={selectedClaimId}
        taskCode={taskCode}
        formalRepairState={formalRepairState}
        onBack={() => setSelectedClaimId(null)}
        onChanged={() => {
          setAfterId(null)
          void listQuery.refetch()
        }}
      />
    )
  }

  return (
    <div data-testid="repair-late-claims-panel" className="space-y-3 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="w-full sm:w-64">
          <RgSelect
            label="Lọc trạng thái hồ sơ khai báo muộn"
            value={stateFilter}
            onValueChange={val => setStateFilter(val as LateClaimState | 'ALL')}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'PENDING_PM', label: 'Chờ PM đối soát (PENDING_PM)' },
              { value: 'DRAFT', label: 'Crew đang chuẩn bị (DRAFT)' },
              { value: 'SUPPLEMENT_REQUIRED', label: 'Cần Crew bổ sung (SUPPLEMENT_REQUIRED)' },
              { value: 'ACCEPTED_RESULT_ONLY', label: 'Đã chấp nhận kết quả ngoại lệ' },
              { value: 'REJECTED', label: 'Hồ sơ ngoại lệ bị từ chối' },
            ]}
          />
        </div>
        <ArcButton
          type="button"
          size="sm"
          variant="secondary"
          disabled={listQuery.isFetching}
          onClick={() => {
            setAfterId(null)
            void listQuery.refetch()
          }}
        >
          Tải lại danh sách
        </ArcButton>
      </div>

      {listQuery.isPending && accumulated.length === 0 && <SkeletonLayout variant="table" />}

      {listQuery.isError && (
        <ErrorState
          title="Không đọc được danh sách hồ sơ khai báo muộn"
          message={lateClaimErrorText(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
        />
      )}

      {!listQuery.isPending && !listQuery.isError && accumulated.length === 0 && (
        <EmptyState
          title="Chưa có hồ sơ khai báo muộn"
          description="Nhiệm vụ sửa chữa này chưa có hồ sơ khai báo muộn nào trong bộ lọc hiện tại."
          icon="history_toggle_off"
        />
      )}

      {accumulated.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--text-muted)]">
            Hiển thị {accumulated.length} hồ sơ (thứ tự ID tăng theo máy chủ, không tự suy diễn mới nhất trước).
          </p>
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]">
            {accumulated.map(item => (
              <div
                key={item.id}
                data-testid="late-claim-row"
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[var(--foreground)]">
                      <span title={taskCode || item.taskId}>{shortDisplayCode(taskCode || item.taskId, 'TASK')}</span>
                    </span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--foreground)]">
                      {LATE_CLAIM_STATE_LABEL[item.state]}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">r{item.revision}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] break-all">
                    Tổ đội khai báo: <span className="font-mono" title={item.crewId}>{crewLabels.get(item.crewId)}</span> · Tạo lúc: {formatCreatedAt(item.createdAt)}
                  </p>
                </div>
                <ArcButton
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setSelectedClaimId(item.id)}
                  data-testid="late-claim-open-detail"
                >
                  Xem chi tiết
                </ArcButton>
              </div>
            ))}
          </div>
          {listQuery.data?.nextAfterId && (
            <div className="flex justify-center pt-1">
              <ArcButton
                type="button"
                size="sm"
                variant="secondary"
                disabled={listQuery.isFetching}
                onClick={() => setAfterId(listQuery.data!.nextAfterId)}
                data-testid="late-claim-load-more"
              >
                {listQuery.isFetching ? 'Đang tải thêm...' : 'Tải trang tiếp theo'}
              </ArcButton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
