import React, { useEffect, useState } from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { RouteSegmentOption, UnassignedDefectItem, ProposalCreateApi } from './types'
import { ProposalBOQCard } from './ProposalBOQCard'
import { ProposalSourcePanel } from './ProposalSourcePanel'

export interface CreateProposalModalProps {
  createApi?:ProposalCreateApi
  isCreateModalOpen: boolean
  setIsCreateModalOpen: (open: boolean) => void
  formPackageName: string
  setFormPackageName: (name: string) => void
  formRouteId: string
  handleRouteChange: (routeId: string) => void
  availableRoutes: { id: string; name: string; code: string }[]
  formSegmentId: string
  handleSegmentChange: (segId: string) => void
  currentRouteSegments: RouteSegmentOption[]
  currentSegment: RouteSegmentOption | undefined
  currentRoute: { id: string; name: string; code: string } | undefined
  formContractor: string
  setFormContractor: (c: string) => void
  formDurationDays: number
  setFormDurationDays: (d: number) => void
  formTechnicalMethod: string
  setFormTechnicalMethod: (method: string) => void
  unassignedDefects: UnassignedDefectItem[]
  handleToggleDefect: (id: string) => void
  handleUpdateDefectSolution?: (id: string, solution: string) => void
  modalCalculations: { count: number; description: string }
  handleSaveDraft: (andSubmit: boolean) => void
  projectMembers?: any[]
}

export const CreateProposalModal: React.FC<CreateProposalModalProps> = ({
  isCreateModalOpen,
  setIsCreateModalOpen,
  formPackageName,
  setFormPackageName,
  formRouteId,
  handleRouteChange,
  availableRoutes,
  formSegmentId,
  handleSegmentChange,
  currentRouteSegments,
  currentSegment: _currentSegment,
  currentRoute: _currentRoute,
  formContractor,
  setFormContractor,
  formDurationDays,
  setFormDurationDays,
  formTechnicalMethod,
  setFormTechnicalMethod,
  unassignedDefects,
  handleToggleDefect,
  modalCalculations,
  handleSaveDraft,
  projectMembers = [], createApi,
}) => {
  const picked = createApi ? unassignedDefects.find((d) => d.selected) : undefined
  const sourceKey = picked && `${formRouteId}:${picked.id}`
  const [openedSource, setOpenedSource] = useState<string>()
  useEffect(() => { setOpenedSource(undefined) }, [isCreateModalOpen, sourceKey])
  if (!isCreateModalOpen) return null
  const bounds = createApi?.chainage.bounds

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="w-full max-w-6xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-brand-border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="p-5 bg-slate-50 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-brand-gold shrink-0">
              <Icon name="add" className="text-xl text-brand-gold" />
            </div>
            <div>
              <h3 className="text-base font-bold text-brand-dark">Tạo gói sửa chữa</h3>
            </div>
          </div>
          <button
            onClick={() => setIsCreateModalOpen(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Icon name="close" className="text-xl" />
          </button>
        </div>

        {/* Modal Body */}
        <div className={`grid flex-1 min-h-0 overflow-y-auto ${picked ? 'items-start lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
        <div className="min-w-0 p-4 sm:p-5 space-y-3 text-xs">
          {createApi?.error&&<p role="alert" className="text-rose-700">{createApi.error}</p>}
          {createApi?.onResumeOriginal&&<button type="button" onClick={createApi.onResumeOriginal} className="rg-btn text-[#8C6D1F]">Mở biểu mẫu xử lý nhanh đang giữ lệnh để đối chiếu</button>}
          <fieldset disabled={createApi?.busy||createApi?.locked} className="space-y-4">
          {/* Chọn Tuyến đường & Phân đoạn */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700 uppercase text-[11px]">
                {createApi?'Dự án chịu trách nhiệm':'Tuyến đường phụ trách'} <span className="text-rose-500">*</span>
              </label>
              <select
                  value={formRouteId} aria-label="Dự án đề xuất gói"
                onChange={(e) => handleRouteChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold cursor-pointer"
              >
                <option value="">Chọn dự án theo hồ sơ</option>
                {availableRoutes.length === 0 ? (
                  <option value="">Chưa có dữ liệu dự án</option>
                ) : (
                  availableRoutes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700 uppercase text-[11px]">
                {createApi?'Bộ phân đoạn tham chiếu':'Phân đoạn lý trình'} {!createApi && <span className="text-rose-500">*</span>}
              </label>
              <select
                value={formSegmentId} aria-label="Bộ phân đoạn đề xuất gói"
                onChange={(e) => handleSegmentChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold cursor-pointer"
              >
                <option value={createApi?'':'ALL'}>
                  {createApi?'Không ghim bộ phân đoạn — phạm vi theo lý trình':'Toàn tuyến'}
                </option>
                {currentRouteSegments.filter(s => s.id !== 'ALL').map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Danh sách khiếm khuyết & Khối lượng kỹ thuật */}
          <ProposalBOQCard
            unassignedDefects={unassignedDefects}
            handleToggleDefect={handleToggleDefect}
            modalCalculations={modalCalculations}
            projectId={formRouteId}
            readStatus={formRouteId ? createApi?.defectReadStatus : undefined}
            onRetry={createApi?.onRetryDefects}
          />

          {createApi ? <div className="space-y-3">
            <label className="block font-semibold">Luồng đề xuất<select aria-label="Luồng đề xuất sửa chữa" value={createApi.fields.mode} onChange={e=>createApi.onChange('mode',e.target.value)} className="block h-9 w-full px-3 border border-slate-200 rounded-xl bg-slate-50"><option value="NORMAL">Thông thường — Giám sát duyệt</option><option value="FAST_TRACK">Xử lý nhanh — Giao việc có điều kiện</option></select></label>
            <div className="space-y-1.5">
              <p role="status" className="font-semibold text-slate-700">
                {bounds
                  ? `Phạm vi lý trình hợp lệ: ${bounds.min.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} – ${bounds.max.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} m`
                  : createApi.chainage.status}
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(['fromMeters', 'toMeters', 'offsetFromMeters', 'offsetToMeters'] as const).map((key, i) => {
                  const isChainage = key === 'fromMeters' || key === 'toMeters'
                  const error = !createApi.locked && isChainage ? createApi.chainage.errors[key] : undefined
                  return (
                    <div key={key}>
                      <label>
                        {['Từ lý trình (m)', 'Đến lý trình (m)', 'Độ lệch từ (m)', 'Độ lệch đến (m)'][i]}
                        <input
                          type="number"
                          step="any"
                          min={isChainage ? bounds?.min : undefined}
                          max={isChainage ? bounds?.max : undefined}
                          aria-label={['Từ lý trình đề xuất', 'Đến lý trình đề xuất', 'Độ lệch từ đề xuất', 'Độ lệch đến đề xuất'][i]}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `proposal-${key}-error` : undefined}
                          value={createApi.fields[key]}
                          onChange={e => createApi.onChange(key, e.target.value)}
                          className="block h-9 w-full px-3 border border-slate-200 rounded-xl bg-slate-50"
                        />
                      </label>
                      {error && <p id={`proposal-${key}-error`} className="mt-1 text-rose-700">{error}</p>}
                    </div>
                  )
                })}
              </div>
            </div>
            <label className="block">Phiên bản danh sách kiểm tra<input aria-label="Phiên bản danh sách kiểm tra" maxLength={200} value={createApi.fields.checklistVersion} onChange={e=>createApi.onChange('checklistVersion',e.target.value)} className="block h-9 w-full px-3 border border-slate-200 rounded-xl bg-slate-50"/></label>
          </div> : <>          {/* Tổ đội thi công & Thời gian dự kiến */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700 uppercase text-[11px]">
                Đơn vị thi công dự kiến <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  list="project-contractor-options"
                  value={formContractor}
                  onChange={(e) => setFormContractor(e.target.value)}
                  placeholder={projectMembers.length > 0 ? "Chọn từ nhân sự dự án hoặc nhập tên đội thi công..." : "Nhập tên đội thi công (ví dụ: Đội duy tu bảo dưỡng 01...)"}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold"
                />
                {projectMembers.length > 0 && (
                  <datalist id="project-contractor-options">
                    {projectMembers.map((m: any) => (
                      <option
                        key={m.membershipId || m.userId}
                        value={m.displayName ? `${m.displayName} (${m.role || 'Đội thi công'})` : m.role}
                      />
                    ))}
                  </datalist>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700 uppercase text-[11px]">
                Thời gian thi công dự kiến (ngày) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={formDurationDays}
                onChange={(e) => setFormDurationDays(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold"
              />
            </div>
          </div>

</>}

          {/* Tên gói */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700 uppercase text-[11px]">
              {createApi?'Căn cứ đề xuất hạng mục':'Tên gói đề xuất công việc'} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={formPackageName}
              maxLength={2000}
              aria-label="Căn cứ đề xuất gói"
              onChange={(e) => setFormPackageName(e.target.value)}
              placeholder="Nhập căn cứ đề xuất"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold"
            />
          </div>

          {/* Phương án kỹ thuật sửa chữa tổng quát */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="font-bold text-slate-800 uppercase text-[11px] flex items-center gap-1.5">
                <Icon name="build" className="text-sm text-brand-gold" />
                <span>Phương án kỹ thuật sửa chữa <span className="text-rose-500">*</span></span>
              </label>
            </div>

            <textarea
              rows={3}
              value={formTechnicalMethod} aria-label="Phương án đề xuất gói" maxLength={2000}
              onChange={(e) => setFormTechnicalMethod(e.target.value)}
              placeholder="Nhập phương án kỹ thuật sửa chữa cho khiếm khuyết được chọn..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-gold leading-relaxed"
            />
          </div>
          </fieldset>
        </div>
        {picked && createApi && (
          <details className="min-w-0 space-y-3 border-t lg:border-t-0 lg:border-l border-slate-200 p-4"
            onToggle={event => setOpenedSource(event.currentTarget.open ? sourceKey : undefined)} key={sourceKey}>
            <summary className="cursor-pointer font-semibold text-brand-navy">Xem nguồn và minh chứng</summary>
            {openedSource === sourceKey && <ProposalSourcePanel key={`${formRouteId}:${picked.id}`} projectId={formRouteId} defectId={picked.id} defectCode={picked.code} segmentSetLabel={(() => { const s = currentRouteSegments.find((x) => x.id === formSegmentId); return s ? `${s.code} - ${s.name}` : undefined })()} range={createApi.fields} />}
          </details>
        )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            onClick={() => setIsCreateModalOpen(false)}
            type="button"
            className="px-4 py-2 rounded-xl bg-white text-slate-700 text-xs font-semibold border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Hủy bỏ
          </button>
          {!createApi && <button
            onClick={() => handleSaveDraft(false)}
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Lưu bản nháp</span>
          </button>}
          <button
            disabled={createApi && (createApi.busy || (!createApi.locked && !createApi.chainage.canSubmit))}
            onClick={() => handleSaveDraft(true)}
            type="button"
            className="px-5 py-2 rounded-xl bg-brand-gold hover:bg-[#B38E1F] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Icon name="send" className="text-sm" />
            <span>{createApi?createApi.busy?'Đang đối chiếu…':createApi.locked?'Tiếp tục / Đối chiếu yêu cầu':'Gửi đề xuất':'Khóa & Trình duyệt ngay'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
