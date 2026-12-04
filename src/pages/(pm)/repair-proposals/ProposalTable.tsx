import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import { ProposalWorkPackage } from './types'
import { ProposalFilterBar } from './ProposalFilterBar'
import { ProposalTableRow } from './ProposalTableRow'

export interface ProposalTableProps {
  onReadPackage?:(pkg:ProposalWorkPackage)=>void
  loading: boolean
  hasList: boolean
  readError: string
  onRetry: () => void
  searchTerm: string
  onSearchChange: (val: string) => void
  activeFilterTab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT'
  onTabChange: (tab: 'ALL' | 'SUBMITTED' | 'DECIDED' | 'DISPATCHED' | 'DRAFT') => void
  stats: {
    total: number
    draft: number
    submitted: number
    decided: number
    dispatched: number
  }
  packages: ProposalWorkPackage[]
  paginatedPackages: ProposalWorkPackage[]
  filteredPackages: ProposalWorkPackage[]
  currentPage: number
  totalPages: number
  pageSize: number
  onSetPage: (page: number) => void
  basePath: string
  isSupervisor: boolean
  isPM: boolean
  onSubmitDraft: (id: string, code: string) => void
  onDeleteDraft: (id: string, code: string) => void
  onQuickApprove: (id: string, code: string) => void
  showToast: (msg: string) => void

  // Inline Filter Props
  advRoute: string
  onRouteFilterChange: (route: string) => void
  advScale: string
  onScaleFilterChange: (scale: string) => void
  advContractor: string
  onContractorFilterChange: (contractor: string) => void
  onResetFilters: () => void
  projects?: any[]
}

export const ProposalTable: React.FC<ProposalTableProps> = ({
  searchTerm,
  onReadPackage,
  loading,
  hasList,
  readError,
  onRetry,
  onSearchChange,
  activeFilterTab,
  onTabChange,
  stats,
  packages,
  paginatedPackages,
  filteredPackages,
  currentPage,
  totalPages,
  pageSize,
  onSetPage,
  basePath,
  isSupervisor,
  isPM,
  onSubmitDraft,
  onDeleteDraft,
  onQuickApprove,
  showToast,
  advRoute,
  onRouteFilterChange,
  advScale,
  onScaleFilterChange,
  advContractor,
  onContractorFilterChange,
  onResetFilters,
  projects = [],
}) => {
  const navigate = useNavigate()
  const [activeMenu, setActiveMenu] = useState<{
    pkg: ProposalWorkPackage
    openUpwards: boolean
    top?: number
    bottom?: number
    right: number
  } | null>(null)

  useEffect(() => {
    if (!activeMenu) return
    const handleClose = () => setActiveMenu(null)
    window.addEventListener('scroll', handleClose, true)
    window.addEventListener('resize', handleClose)
    return () => {
      window.removeEventListener('scroll', handleClose, true)
      window.removeEventListener('resize', handleClose)
    }
  }, [activeMenu])

  const handleToggleMenu = (pkg: ProposalWorkPackage, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (activeMenu?.pkg.id === pkg.id) {
      setActiveMenu(null)
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const openUpwards = spaceBelow < 210 && spaceAbove > 140

    setActiveMenu({
      pkg,
      openUpwards,
      right: Math.max(16, window.innerWidth - rect.right),
      top: openUpwards ? undefined : rect.bottom + 6,
      bottom: openUpwards ? window.innerHeight - rect.top + 6 : undefined
    })
  }

  return (
    <div className="bg-white rounded-[20px] p-3 sm:p-4 shadow-2xs border border-[#E2E5E9] space-y-4 font-body">
      {/* Search & Filter Component */}
      <ProposalFilterBar
        searchTerm={searchTerm}
        onSearchChange={onSearchChange}
        activeFilterTab={activeFilterTab}
        onTabChange={onTabChange}
        stats={hasList ? stats : undefined}
        onSetPage={onSetPage}
        advRoute={advRoute}
        onRouteFilterChange={onRouteFilterChange}
        advScale={advScale}
        onScaleFilterChange={onScaleFilterChange}
        advContractor={advContractor}
        onContractorFilterChange={onContractorFilterChange}
        onResetFilters={onResetFilters}
        projects={projects}
      />

      {readError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <p>{readError}</p>
          <button type="button" className="rg-btn" onClick={onRetry}>Thử lại</button>
        </div>
      )}
      {loading ? (
        <p role="status" className="rounded-xl border border-brand-border px-4 py-5 text-sm text-slate-600">Đang tải gói sửa chữa…</p>
      ) : hasList && <>
      <div className="overflow-x-auto w-full rounded-xl border border-[#EDEFF2] bg-white">
        <table className="w-full min-w-[720px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8F9FA] border-b border-[#EDEFF2] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <th className="py-3 px-3 min-w-[180px]">Gói sửa chữa</th>
              <th className="py-3 px-3 ">Khiếm khuyết</th>
              <th className="py-3 px-3 ">Lượt thi công</th>
              <th className="py-3 px-3 ">Người lập / Ngày trình</th>
              <th className="py-3 px-3 ">Trạng thái</th>
              <th className="py-3 px-3 " title="Số hạng mục đã có quyết định phê duyệt; không phải tiến độ thi công">Phê duyệt</th>
              <th className="py-3 px-3 text-right w-[12%]">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedPackages.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  {packages.length ? 'Không có gói sửa chữa phù hợp với bộ lọc.' : 'Chưa có gói sửa chữa trong phạm vi này.'}
                </td>
              </tr>
            ) : (
              paginatedPackages.map((pkg) => (
                <ProposalTableRow
                  key={pkg.id}
                  pkg={pkg}
                  onReadPackage={onReadPackage}
                  basePath={basePath}
                  isSupervisor={isSupervisor}
                  isPM={isPM}
                  onSubmitDraft={onSubmitDraft}
                  onDeleteDraft={onDeleteDraft}
                  onQuickApprove={onQuickApprove}
                  showToast={showToast}
                  isMenuActive={activeMenu?.pkg.id === pkg.id}
                  onToggleMenu={handleToggleMenu}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Table Pagination / Footer */}
      {filteredPackages.length > 0 && <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-slate-500">
        <span>
          Hiển thị{' '}
          <strong className="text-slate-800">
            {filteredPackages.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} -{' '}
            {Math.min(currentPage * pageSize, filteredPackages.length)}
          </strong>{' '}
          trên tổng số <strong className="text-slate-800">{filteredPackages.length}</strong> gói đề xuất
        </span>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onSetPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            type="button"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-600 border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            title="Trang trước"
          >
            <Icon name="chevron_left" size={16} />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
            <button
              key={pageNum}
              onClick={() => onSetPage(pageNum)}
              type="button"
              className={`w-7 h-7 rounded font-medium flex items-center justify-center transition-colors cursor-pointer text-xs ${
                currentPage === pageNum
                  ? 'bg-brand-gold text-white font-bold'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {pageNum}
            </button>
          ))}

          <button
            onClick={() => onSetPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            type="button"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-600 hover:bg-slate-100 border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            title="Trang kế tiếp"
          >
            <Icon name="chevron_right" size={16} />
          </button>
        </div>
      </div>}
      </>}

      {/* Floating Menu Tùy Chọn */}
      {activeMenu && packages.some(pkg => pkg.id === activeMenu.pkg.id) && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setActiveMenu(null)}
          />
          <div
            style={{
              ...(activeMenu.openUpwards
                ? { bottom: `${activeMenu.bottom}px` }
                : { top: `${activeMenu.top}px` }),
              right: `${activeMenu.right}px`
            }}
            className={`fixed z-50 w-52 bg-white rounded-lg shadow-xl border border-slate-200 py-1 text-left text-xs ${
              activeMenu.openUpwards ? 'slide-in-from-bottom-2' : 'slide-in-from-top-2'
            }`}
          >
            <div className="px-3 py-1 mb-1 border-b border-slate-100 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 truncate">
                {activeMenu.pkg.title}
              </span>
            </div>
            <button
              disabled={!activeMenu.pkg.code}
              title={!activeMenu.pkg.code ? 'Máy chủ chưa cung cấp mã gói' : undefined}
              onClick={() => {
                navigator.clipboard.writeText(activeMenu.pkg.code)
                showToast('Đã sao chép mã gói.')
                setActiveMenu(null)
              }}
              className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-normal transition cursor-pointer"
            >
              <Icon name="content_copy" size={14} className="text-slate-500" />
              <span>Sao chép mã gói</span>
            </button>
            <button
              onClick={() => {
                if(onReadPackage)onReadPackage(activeMenu.pkg);else navigate(`${basePath}/proposals/${activeMenu.pkg.id}`)
                setActiveMenu(null)
              }}
              className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-normal transition cursor-pointer"
            >
              <Icon name="visibility" size={14} className="text-slate-500" />
              <span>Thẩm định chi tiết</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
export default ProposalTable
