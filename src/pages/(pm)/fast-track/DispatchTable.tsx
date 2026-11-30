import { fastTrackTypeName, fastTrackCrewLabel } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React, { useState } from 'react'
import { Icon } from '../../../components/ui/Icon'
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

function rowAction(item: DefectItem, policies: RepairPolicyView[] | null, policyError: string) {
  try {
    if (item.itemId && item.packageId && item.defectId && fastTrackPending(item.projectId, `assign:${item.itemId}`)) {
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
  if (item.crewReadState === 'ready' || item.assignedCrewId) return { kind: 'task', label: item.fieldTaskCode ? 'Xem nhiệm vụ · ' + item.fieldTaskCode : 'Xem nhiệm vụ' } as const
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
  const [isHovered, setIsHovered] = useState(false)
  const { names: typeNames } = useDefectTypeNames()

  const cfg = (() => {
    if (defect.severity === 'CRITICAL') {
      return {
        border: '#E6A8A8',
        gradient: 'linear-gradient(90deg, #B91C1C 0%, #7F1D1D 100%)',
        dot: '#B91C1C',
        halo: 'rgba(185, 28, 28, 0.15)',
        bgTint: 'linear-gradient(180deg, #FEF2F2 0%, #ffffff 45%)',
        hoverShadow: '0 12px 28px rgba(185, 28, 28, 0.15)'
      }
    }
    return {
      border: '#CBD5E1',
      gradient: 'linear-gradient(90deg, #64748B 0%, #475569 100%)',
      dot: '#64748B',
      halo: 'rgba(100, 116, 139, 0.15)',
      bgTint: '#FFFFFF',
      hoverShadow: '0 12px 28px rgba(100, 116, 139, 0.12)'
    }
  })()

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        border: `1.5px solid ${cfg.border}`,
        background: cfg.bgTint,
        transform: isHovered ? 'translateY(-4px)' : 'translateY(0)',
        boxShadow: isHovered
          ? cfg.hoverShadow
          : '0 1px 3px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="relative rounded-2xl p-4 flex flex-col justify-between group"
    >
      <div className="space-y-3">
        {/* Header thẻ: Mã khiếm khuyết & Mức độ */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: cfg.dot, boxShadow: `0 0 0 4px ${cfg.halo}` }}
            />
            <div>
              <span className="text-sm font-bold text-slate-800">
                {defect.defectTypeCode ? fastTrackTypeName(defect.defectTypeCode, typeNames) : 'Chưa có thông tin'}
              </span>
            </div>
          </div>

          {isSupervisor && <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-[11px] font-bold flex items-center justify-center">
            #{index + 1}
          </span>}
        </div>

        {/* Thông tin kỹ thuật từ CSDL */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-medium">Mức độ nghiêm trọng</span>
            <span className={`font-bold ${
              defect.severity === 'CRITICAL' ? 'text-rose-700' : defect.severity === 'HIGH' ? 'text-orange-700' : 'text-slate-800'
            }`}>
              {defectSeverity(defect.severity)}
            </span>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-medium">Trạng thái</span>
            <span className="font-bold text-slate-800">{defectStatus(defect.status)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700">
          <DefectRepairProfiles projectId={defect.projectId} profiles={defect.repairProfiles}
            isSupervisor={isSupervisor} incomplete={defect.repairProfilesIncomplete} hideCodes />
        </div>

        {/* Trạng thái thỏa mãn tiêu chuẩn xử lý nhanh */}
        <div className="pt-1">
          {isEligible ? (
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
              <Icon name="check_circle" size={13} className="text-emerald-600 shrink-0" />
              <span>{isSupervisor ? 'Đủ điều kiện xử lý nhanh' : 'Đủ điều kiện thi công'}</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                <Icon name="error" size={13} className="text-rose-600 shrink-0" />
                <span>Chưa đủ căn cứ thi công</span>
              </div>
              {missingReasons.length > 0 && (
                <p className="text-[10px] text-rose-600 leading-tight">
                  {defectNotice(missingReasons.join('; '))}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {!isSupervisor && defect.itemId && defect.packageId && <p className="mt-2 text-[11px] text-slate-600">
        Hạng mục trong gói sửa chữa
      </p>}
      {action?.reason && <p className="mt-2 text-xs text-amber-800">{action.reason}</p>}
      {action?.kind && <button type="button" className="rg-btn mt-3 self-start" onClick={onAction}>{action.label}</button>}

      {/* Footer thẻ */}
      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
        <div className="text-[11px] text-slate-500 truncate">
          Phụ trách: <strong className="text-slate-700">{fastTrackCrewLabel(defect)}</strong>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSetDetail()
          }}
          className="text-[#C9A227] hover:text-[#b08d20] font-bold text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <span>Chi tiết</span>
          <Icon name="chevron_right" size={14} />
        </button>
      </div>
    </div>
  )
}

export const DispatchTable: React.FC<DispatchTableProps> = ({
  loading, readError,
  filteredDefects, setDetailDefect, dispatchPolicies, policyError, onOpenPolicy, onOpenDispatch, onOpenTask,
  isSupervisor = false
}) => {
  return (
    <div className="space-y-4">
      {/* Grid danh sách thẻ */}
      {filteredDefects.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 space-y-2">
          <Icon name="inbox" size={36} className="text-slate-300 mx-auto" />
          <h4 className="font-bold text-slate-700 text-sm">{loading ? 'Đang đọc hồ sơ…' : readError ? 'Không đọc được hồ sơ' : 'Không có dữ liệu khiếm khuyết trên dự án này'}</h4>
          <p className="text-xs text-slate-400">
            {loading ? 'Đang tải dữ liệu dự án đã chọn.' : readError ? 'Xem thông báo lỗi phía trên; không dùng dữ liệu thay thế.' : 'CSDL hiện tại chưa ghi nhận khiếm khuyết nào khớp với bộ lọc được chọn.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDefects.map((defect, index) => {
            const action = isSupervisor || loading ? undefined : rowAction(defect, dispatchPolicies, policyError)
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
