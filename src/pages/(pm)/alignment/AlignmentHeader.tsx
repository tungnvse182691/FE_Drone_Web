import React, { useId } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import { AssignedProjectOption } from './types'

const controlSize = 'inline-flex h-9 min-w-0 max-w-full items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60'
export const alignmentControl = `${controlSize} border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100`
export const alignmentPrimary = `${controlSize} border-transparent bg-[#C44D0A] text-white hover:bg-[#A83E08]`
const actionGroup = 'flex min-w-0 flex-wrap items-center gap-2 empty:hidden'

export interface AlignmentHeaderProps {
  routeAction?: React.ReactNode
  alignmentActions?: React.ReactNode
  segmentActions?: React.ReactNode
  recoveryActions?: React.ReactNode
  notices?: (string | false | null | undefined)[]
  serverDraftStatus?: string | null
  loading?: boolean
  commandBusy?: boolean
  saveDisabledReason?: string
  confirmDisabledReason?: string
  basePath: string
  alignmentStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'
  selectedProjectId: string
  assignedProjects: AssignedProjectOption[]
  importedLengthKm: number
  branchesTotalLengthKm?: number
  totalProjectLengthKm?: number
  branchesCount?: number
  currentCoords?: [number, number][]
  isSupervisor: boolean
  onSwitchProject: (id: string) => void
  onOpenImportModal: () => void
  onClearMainline?: () => void
  onSubmitAlignment: () => void
  onLockAlignment: () => void
}

export const AlignmentHeader: React.FC<AlignmentHeaderProps> = ({
  basePath,
  routeAction, alignmentActions, segmentActions, recoveryActions,
  notices = [], serverDraftStatus, loading = false,
  commandBusy = false,
  saveDisabledReason = '',
  confirmDisabledReason = 'Chưa đọc điều kiện xác nhận.',
  alignmentStatus,
  selectedProjectId,
  assignedProjects,
  importedLengthKm,
  branchesTotalLengthKm = 0,
  totalProjectLengthKm,
  branchesCount = 0,
  currentCoords = [],
  isSupervisor,
  onSwitchProject,
  onOpenImportModal,
  onClearMainline,
  onSubmitAlignment,
  onLockAlignment,
}) => {
  const navigate = useNavigate()
  const saveReasonId = useId()
  const saveBlocker = saveDisabledReason || (commandBusy ? 'Đang lưu hoặc đọc lại hồ sơ; vui lòng chờ.' : '')
  const displayTotalKm = totalProjectLengthKm !== undefined ? totalProjectLengthKm : importedLengthKm
  const displayedMeters = (km: number) => Math.round((km >= 1 ? Number(km.toFixed(2)) : km) * 1000)
  const showMainlineLength = displayedMeters(displayTotalKm) !== displayedMeters(importedLengthKm)

  return (
    <section className="bg-white rounded-xl px-5 py-3.5 shadow-2xs border border-brand-border flex flex-col gap-3">
      <div className="flex flex-col gap-1 min-w-0 w-full">
        {/* Breadcrumb & Status */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <nav aria-label="Breadcrumb" className="flex flex-wrap min-w-0 items-center gap-1.5 text-slate-500 font-medium">
            <button
              onClick={() => navigate(`${basePath}/dashboard`)}
              className="hover:text-[#A94109] transition-colors cursor-pointer"
            >
              Trang chủ
            </button>
            <Icon name="chevron_right" size={14} className="text-slate-400" />
            <button
              onClick={() => navigate(`${basePath}/projects`)}
              className="hover:text-[#A94109] transition-colors cursor-pointer"
            >
              Dự án
            </button>
            <Icon name="chevron_right" size={14} className="text-slate-400" />
            <span className="text-slate-800 font-semibold truncate">Thiết lập tim tuyến &amp; Phân đoạn</span>
          </nav>

          <span className="text-slate-300">•</span>

          {/* Trạng thái tim tuyến Badge */}
          {!serverDraftStatus && alignmentStatus !== 'CONFIRMED' && displayTotalKm <= 0 && (!currentCoords || currentCoords.length === 0) ? (
            <span className="inline-flex items-center gap-1.5 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200 text-slate-600 font-semibold text-[11px]">
              Chưa có tim tuyến
            </span>
          ) : (
            <>
              {alignmentStatus === 'REJECTED' && <span className="text-xs font-semibold text-rose-700">Đã từ chối — PM cần sửa hồ sơ và trình lại</span>}
              {alignmentStatus === 'SUBMITTED' && <span className="text-xs font-semibold text-blue-700">Đã trình — chờ Giám sát xác nhận</span>}
              {alignmentStatus === 'DRAFT' && serverDraftStatus === 'DRAFT' && (
                <span className="inline-flex items-center gap-1.5 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 text-amber-800 font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  Bản nháp
                </span>
              )}
              {alignmentStatus === 'PENDING_APPROVAL' && (
                <span className="inline-flex items-center gap-1.5 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 text-blue-800 font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  Chờ duyệt
                </span>
              )}
              {alignmentStatus === 'CONFIRMED' && (
                <span className="inline-flex items-center gap-1.5 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 text-emerald-800 font-bold text-[11px]">
                  <Icon name="verified_user" size={14} className="text-emerald-600" />
                  Đã duyệt
                </span>
              )}
            </>
          )}
        </div>

        {loading && <p role="status" className="text-xs text-slate-500">Đang tải hồ sơ tuyến...</p>}
        {[...new Set(notices)].map(notice => notice && (
          <p key={notice} role="status" className="text-xs text-slate-600 break-words">{notice}</p>
        ))}
        {/* Project Title & Project Switcher */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
          <h1 className="w-full min-w-0 text-lg font-bold text-brand-dark tracking-tight">
            Quản Lý Hình Học Tuyến &amp; Phân Đoạn Lý Trình
          </h1>
          <span className="hidden lg:inline text-slate-300">|</span>

          {/* Dropdown chọn dự án PM phụ trách */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 bg-[#FFF3E9] border border-[#E9A77E] px-2.5 py-1 rounded-xl shadow-2xs">
            <Icon name="domain" size={14} className="text-brand-gold shrink-0" />
            <span className="text-[11px] font-semibold text-slate-600">Dự án phụ trách:</span>
            <select
              value={selectedProjectId}
              onChange={(e) => onSwitchProject(e.target.value)}
              className="min-w-0 max-w-full flex-1 text-xs font-bold text-slate-900 bg-transparent outline-none cursor-pointer hover:text-[#8F7212] transition-colors"
            >
              {assignedProjects.length === 0 ? (
                <option value="">Đang tải dự án...</option>
              ) : (
                assignedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name?.trim() ? p.name : 'Chưa có thông tin tên'}
                  </option>
                ))
              )}
            </select>
          </div>

          {displayTotalKm > 0 ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="flex items-center gap-1 text-[11px] font-mono font-bold text-amber-900 bg-amber-100/80 border border-amber-300/80 px-2 py-0.5 rounded shadow-2xs">
                Tổng L = {displayTotalKm >= 1 ? `${displayTotalKm.toFixed(2)} km` : `${Math.round(displayTotalKm * 1000)} mét`}
              </span>
              {showMainlineLength && <span className="flex items-center gap-1 text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                Trục chính: {importedLengthKm >= 1 ? `${importedLengthKm.toFixed(2)} km` : `${Math.round(importedLengthKm * 1000)} m`}
                {branchesCount > 0 ? ` • ${branchesCount} nhánh phụ: ${branchesTotalLengthKm >= 1 ? `${branchesTotalLengthKm.toFixed(2)} km` : `${Math.round(branchesTotalLengthKm * 1000)} m`}` : ''}
              </span>}
            </div>
          ) : (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
              {serverDraftStatus ? 'Chưa có chiều dài đã xác nhận' : 'Chưa có dữ liệu chiều dài'}
            </span>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2.5 border-t border-brand-border pt-3">
        {routeAction && <div role="group" aria-label="Chọn tuyến" className={actionGroup}>{routeAction}</div>}
        <div role="group" aria-label="Thao tác tim tuyến" className={actionGroup}>
        {/* PM: Import Coordinates Button (Only allowed when in DRAFT) */}
        {!isSupervisor && ['DRAFT','REJECTED'].includes(alignmentStatus) && (
          <button
            onClick={onOpenImportModal}
            className={alignmentControl}
            type="button"
          >
            <Icon name="upload_file" size={14} className="text-slate-500" />
            <span>Nhập Tuyến / Tọa độ</span>
          </button>
        )}

        {/* PM: Clear Mainline Button (Strictly only when DRAFT - never allowed when CONFIRMED) */}
        {!isSupervisor && ['DRAFT','REJECTED'].includes(alignmentStatus) && onClearMainline && (currentCoords.length > 0 || importedLengthKm > 0) && (
          <button
            onClick={() => {
              if (confirm('Bạn có chắc chắn muốn xóa toàn bộ tim tuyến trục chính và các mốc lý trình của dự án này không? Bản đồ sẽ trở về trạng thái trống để bạn nhập hoặc vẽ lại từ đầu.')) {
                onClearMainline()
              }
            }}
            className={`${controlSize} border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100`}
            type="button"
            title="Xóa toàn bộ tim tuyến trục chính để nhập hoặc vẽ lại từ đầu"
          >
            <Icon name="delete" size={14} className="text-rose-600" />
            <span>Xóa tuyến</span>
          </button>
        )}

        {/* PM: Submit Approval */}
        {!isSupervisor && (
          <span
            className={saveBlocker ? 'inline-flex min-w-0 cursor-not-allowed [&>button:disabled]:pointer-events-none' : 'inline-flex min-w-0'}
            title={saveBlocker || undefined}
            tabIndex={saveBlocker ? 0 : undefined}
            aria-describedby={saveBlocker ? saveReasonId : undefined}
          >
            <button
              onClick={onSubmitAlignment}
              disabled={commandBusy || !!saveDisabledReason}
              aria-describedby={saveBlocker ? saveReasonId : undefined}
              className={`${
                alignmentStatus === 'CONFIRMED'
                  ? `${controlSize} border-slate-200 bg-slate-100 text-slate-400`
                  : alignmentStatus === 'PENDING_APPROVAL'
                  ? `${controlSize} border-blue-200 bg-blue-50 text-blue-700`
                  : commandBusy || saveDisabledReason ? alignmentControl : alignmentPrimary
              }`}
              type="button"
            >
              <Icon name="send" size={14} />
              <span>
                {alignmentStatus === 'SUBMITTED' ? 'Đã trình Giám sát' : alignmentStatus === 'PENDING_APPROVAL'
                  ? 'Đã trình duyệt tim tuyến'
                  : alignmentStatus === 'CONFIRMED'
                  ? 'Đã khóa tim tuyến'
                  : 'Lưu bản nháp'}
              </span>
            </button>
            {saveBlocker && <span id={saveReasonId} className="sr-only">{saveBlocker}</span>}
          </span>
        )}

        {/* Supervisor: Lock Baseline */}
        {isSupervisor && (
          <>
          <button
            onClick={onLockAlignment}
            disabled={commandBusy || !!confirmDisabledReason}
            title={confirmDisabledReason || 'Xác nhận phiên bản bản nháp đã xem trước'}
            className={
              alignmentStatus === 'CONFIRMED'
                ? `${controlSize} border-transparent bg-emerald-600 text-white`
                : commandBusy || confirmDisabledReason ? alignmentControl : alignmentPrimary
            }
            type="button"
          >
            <Icon name="lock" size={14} />
            <span>{alignmentStatus === 'CONFIRMED' ? 'Đã khóa tim tuyến' : 'Xác nhận & Khóa tim tuyến'}</span>
          </button>
          {confirmDisabledReason && alignmentStatus !== 'CONFIRMED' && <p role="status" className="order-last basis-full text-xs text-slate-600 break-words">{confirmDisabledReason}</p>}
          </>
        )}
          {alignmentActions}
        </div>
        {segmentActions && <div role="group" aria-label="Thao tác phân đoạn" className={actionGroup}>{segmentActions}</div>}
        <div role="group" aria-label="Tải lại và đối chiếu" className={actionGroup}>{recoveryActions}</div>
      </div>
    </section>
  )
}
