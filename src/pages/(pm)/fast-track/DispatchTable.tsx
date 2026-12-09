import { shortDisplayCodes } from '../../../utils/shortDisplayCodes'
import { fastTrackTypeName, fastTrackCrewLabel } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { ChevronRight, CircleAlert, CircleCheck } from 'lucide-react'
import { DefectItem } from './types'
import { defectNotice, defectSeverity, defectStatus } from './defectPresentation'
import { DefectRepairProfiles } from '../repair-proposals/DefectRepairProfiles'
import type { RepairPolicyView } from '../../../api/services/fastTrackService'
import { fastTrackPending } from '../../../api/services/fastTrackJournal'
import { dispatchPreparation } from './dispatchPreparation'

interface DispatchTableProps {
  loading?: boolean
  readError?: string
  filteredDefects: DefectItem[]
  setDetailDefect: (defect: DefectItem | null) => void
  dispatchPolicies: RepairPolicyView[] | null
  policyError: string
  onOpenPolicy: () => void
  onOpenDispatch: (item: DefectItem) => void
  onOpenTask: (item: DefectItem) => void
  isSupervisor?: boolean
}

function rowAction(item: DefectItem, policies: RepairPolicyView[] | null, policyError: string, taskLabel?: string) {
  const taskAction = { kind: 'task', label: taskLabel ? `Xem nhiệm vụ ${taskLabel}` : 'Xem nhiệm vụ', title: item.fieldTaskCode || undefined, reason: undefined } as const
  const canOpenTask = item.crewReadState === 'ready' || !!item.assignedCrewId
  try {
    const pending = item.itemId && item.packageId && item.defectId
      ? fastTrackPending(item.projectId, `assign:${item.itemId}`) : null
    if (pending?.reconciled && canOpenTask) return taskAction
    if (pending) {
      return { kind: 'dispatch', label: 'Đối chiếu lệnh đã gửi' } as const
    }
  } catch {
    return { reason: 'Không đọc được lệnh giao việc đang lưu.' }
  }
  if (!item.defectId) return { reason: item.violationReason || 'Chưa đọc được hồ sơ hạng mục.' }
  if (!item.itemId) {
    const prep = dispatchPreparation(item)
    return prep.label ? { kind: 'detail', ...prep } as const : { reason: prep.reason }
  }
  if (item.canAssign && item.packageId) {
    if (!item.checklistVersion || !item.defectTypeCode) return { reason: 'Chưa đọc được loại lỗi hoặc checklist của hạng mục.' }
    if (item.originProjectId) return { kind: 'dispatch', label: 'Kiểm tra nguồn và chính sách dự án gốc' } as const
    if (!policies) return { kind: 'dispatch', label: 'Kiểm tra điều kiện giao',
      reason: policyError || 'Chưa đọc đủ chính sách để xác định hạng mục có thể giao.' } as const
    const match = policies.some(policy => policy.state === 'PUBLISHED' && policy.revision != null &&
      policy.defectTypeCode === item.defectTypeCode && policy.checklistVersion === item.checklistVersion)
    return match ? { kind: 'dispatch', label: 'Giao việc' } as const : { kind: 'policy', label: 'Cấu hình chính sách' } as const
  }
  if (canOpenTask) return taskAction
  if (item.crewReadState === 'forbidden') return { reason: 'Không có quyền đọc nhiệm vụ của hạng mục.' }
  if (item.crewReadState === 'error') return { reason: 'Không đọc được dữ liệu giao việc của hạng mục.' }
  return { reason: `Chưa thể giao việc ở trạng thái ${defectStatus(item.status)}.` }
}

const DefectCard: React.FC<{
  defect: DefectItem
  index: number
  isSupervisor: boolean
  action?: ReturnType<typeof rowAction>
  onAction: () => void
  onSetDetail: () => void
}> = ({ defect, index, isSupervisor, action, onAction, onSetDetail }) => {
  const isEligible = defect.isFastTrackEligible
  const missingReasons = defect.violationReason ? [defect.violationReason] : []
  const { names: typeNames } = useDefectTypeNames()
  const isCritical = defect.severity === 'CRITICAL'
  const shortDefectCode = defect.code ? defect.code.replace(/\s*·\s*FT.*$/, '') : ''
  const isUnplannedNewDefect = !defect.itemId && (action?.kind === 'detail' || (isSupervisor && !defect.repairProfilesIncomplete))
  const hasAssignedInfo = Boolean(defect.assignedCrew?.trim()) || defect.crewReadState === 'forbidden' || defect.crewReadState === 'error'
  const showProfiles = Boolean(defect.repairProfilesIncomplete) || Boolean(defect.repairProfiles?.length)

  return (
    <div
      className={`relative rg-holo-card rounded-2xl p-4 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 overflow-hidden ${
        isCritical ? 'border-rose-500/40' : ''
      }`}
    >
      {isCritical && <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--danger)]" />}

      <div className="space-y-3">
        {/* Header thẻ: Loại khiếm khuyết & mã ngắn */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isCritical ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                }`}
              />
              <span className="text-sm font-semibold text-[var(--foreground)] truncate" title={defect.defectTypeCode ? fastTrackTypeName(defect.defectTypeCode, typeNames) : undefined}>
                {defect.defectTypeCode ? fastTrackTypeName(defect.defectTypeCode, typeNames) : 'Chưa có thông tin'}
              </span>
            </div>
            {shortDefectCode && (
              <span className="inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                {shortDefectCode}
              </span>
            )}
          </div>

          {isSupervisor && (
            <span className="w-6 h-6 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-muted)] text-[11px] font-semibold flex items-center justify-center shrink-0">
              #{index + 1}
            </span>
          )}
        </div>

        {/* Metadata gọn gàng trên một dải phẳng (không card-in-card) */}
        <div className="grid grid-cols-2 gap-3 border-y border-[var(--border-subtle)] py-2 text-xs">
          <div className="min-w-0">
            <span className="text-[11px] text-[var(--text-muted)] block">Mức độ</span>
            <span className={`font-semibold ${
              isCritical
                ? 'text-[var(--danger)]'
                : defect.severity === 'HIGH'
                  ? 'text-[var(--accent-ink)]'
                  : 'text-[var(--foreground)]'
            }`}>
              {defectSeverity(defect.severity)}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[11px] text-[var(--text-muted)] block">Trạng thái</span>
            <span className="font-semibold text-[var(--foreground)]">{defectStatus(defect.status)}</span>
          </div>
        </div>

        {showProfiles && (
          <div className="text-[11px] text-[var(--text-secondary)]">
            <DefectRepairProfiles projectId={defect.projectId} profiles={defect.repairProfiles}
              isSupervisor={isSupervisor} incomplete={defect.repairProfilesIncomplete} hideCodes />
          </div>
        )}

        {/* Trạng thái phương án / điều kiện xử lý nhanh */}
        <div>
          {isUnplannedNewDefect ? (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--surface-subtle)] px-2.5 py-1 rounded-full border border-[var(--border)]">
              <span>Chưa lập phương án</span>
            </div>
          ) : isEligible ? (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 px-2.5 py-1 rounded-full border border-emerald-500/25">
              <CircleCheck aria-hidden size={13} className="shrink-0" />
              <span>{isSupervisor ? 'Đủ điều kiện xử lý nhanh' : 'Đủ điều kiện thi công'}</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--danger)] bg-rose-500/12 px-2.5 py-1 rounded-full border border-rose-500/25">
                <CircleAlert aria-hidden size={13} className="shrink-0" />
                <span>Chưa đủ căn cứ thi công</span>
              </div>
              {missingReasons.length > 0 && (
                <p className="text-[11px] text-[var(--danger)] leading-snug whitespace-pre-line">
                  {defectNotice(missingReasons.join('; '))}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {action?.reason && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{action.reason}</p>}
      {action?.kind && (
        <ArcButton
          type="button"
          size="sm"
          variant={action.kind === 'dispatch' ? 'primary' : 'secondary'}
          className="mt-3 self-start"
          title={'title' in action ? action.title : undefined}
          onClick={onAction}
        >
          {action.label}
        </ArcButton>
      )}

      {/* Footer thẻ */}
      <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs gap-2">
        <div className="text-[11px] text-[var(--text-secondary)] truncate space-y-0.5" title={hasAssignedInfo ? fastTrackCrewLabel(defect) : undefined}>
          {hasAssignedInfo ? (
            <div>
              Phụ trách: <strong className="text-[var(--foreground)]">{fastTrackCrewLabel(defect)}</strong>
            </div>
          ) : (
            <span className="text-[var(--text-muted)]">Chưa phân công</span>
          )}
          {defect.fieldTaskCode && (
            <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
              Nhiệm vụ: {defect.fieldTaskCode}
            </div>
          )}
        </div>
        <ArcButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            onSetDetail()
          }}
          className="text-[var(--accent-ink)] font-semibold text-xs gap-1 shrink-0"
        >
          <span>Chi tiết</span>
          <ChevronRight aria-hidden size={14} />
        </ArcButton>
      </div>
    </div>
  )
}

export const DispatchTable: React.FC<DispatchTableProps> = ({
  loading, readError,
  filteredDefects, setDetailDefect, dispatchPolicies, policyError, onOpenPolicy, onOpenDispatch, onOpenTask,
  isSupervisor = false
}) => {
  const taskLabels = shortDisplayCodes(filteredDefects.flatMap(defect => defect.fieldTaskCode ? [defect.fieldTaskCode] : []), 'TASK')
  return (
    <div className="space-y-4">
      {/* Grid danh sách thẻ */}
      {loading ? (
        <SkeletonLayout variant="grid" />
      ) : filteredDefects.length === 0 ? (
        <EmptyState
          title={readError ? 'Không đọc được hồ sơ' : 'Không có dữ liệu khiếm khuyết trên dự án này'}
          description={
            readError
              ? 'Xem thông báo lỗi phía trên; không dùng dữ liệu thay thế.'
              : 'CSDL hiện tại chưa ghi nhận khiếm khuyết nào khớp với bộ lọc được chọn.'
          }
          icon="inbox"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDefects.map((defect, index) => {
            const action = isSupervisor || loading ? undefined : rowAction(defect, dispatchPolicies, policyError, defect.fieldTaskCode ? taskLabels.get(defect.fieldTaskCode) : undefined)
            return (
              <DefectCard
                key={defect.id}
                defect={defect}
                index={index}
                isSupervisor={isSupervisor}
                action={action}
                onSetDetail={() => setDetailDefect(defect)}
                onAction={() => {
                  if (action?.kind === 'dispatch') onOpenDispatch(defect)
                  if (action?.kind === 'policy') onOpenPolicy()
                  if (action?.kind === 'task') onOpenTask(defect)
                  if (action?.kind === 'detail') setDetailDefect(defect)
                }}
              />
            )
          })}
        </div>
      )}

    </div>
  )
}
