import React from 'react'
import { Send, Wrench } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import type { RouteSegmentOption, UnassignedDefectItem, ProposalCreateApi } from './types'
import { ProposalBOQCard } from './ProposalBOQCard'
import { ProposalSourcePanel } from './ProposalSourcePanel'

export interface CreateProposalModalProps {
  createApi?: ProposalCreateApi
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
  projectMembers = [],
  createApi,
}) => {
  const picked = createApi ? unassignedDefects.find((d) => d.selected) : undefined
  const bounds = createApi?.chainage.bounds

  return (
    <PageModalSlot
      isOpen={isCreateModalOpen}
      onClose={() => setIsCreateModalOpen(false)}
      breadcrumbs={[
        { label: 'Gói đề xuất sửa chữa', onClick: () => setIsCreateModalOpen(false) },
        { label: 'Khởi tạo gói đề xuất' },
      ]}
      title="Khởi tạo gói đề xuất sửa chữa kỹ thuật"
      subtitle="Chọn dự án, lý trình, khiếm khuyết và lập phương án kỹ thuật TCVN."
      backLabel="Quay lại danh mục"
    >
      <div className="rg-holo-card p-6 space-y-5 text-xs">
        <div className={picked ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6' : ''}>
          <div className="space-y-5 min-w-0">
            {createApi?.error && <ErrorState title="Lỗi tạo gói đề xuất" message={createApi.error} />}
            {createApi?.onResumeOriginal && (
              <ArcButton type="button" variant="secondary" size="sm" onClick={createApi.onResumeOriginal}>
                Mở biểu mẫu xử lý nhanh đang giữ lệnh để đối chiếu
              </ArcButton>
            )}

            <fieldset disabled={createApi?.busy || createApi?.locked} className="space-y-5">
              <div className="space-y-1.5">
                <label className="rg-label">
                  {createApi ? 'Căn cứ đề xuất hạng mục' : 'Tên gói đề xuất công việc'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formPackageName}
                  maxLength={2000}
                  aria-label="Căn cứ đề xuất gói"
                  onChange={(e) => setFormPackageName(e.target.value)}
                  placeholder="Nhập căn cứ đề xuất"
                  className="rg-field w-full font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="rg-label">
                    {createApi ? 'Dự án chịu trách nhiệm' : 'Tuyến đường phụ trách'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formRouteId}
                    aria-label="Dự án đề xuất gói"
                    onChange={(e) => handleRouteChange(e.target.value)}
                    className="rg-field w-full font-semibold"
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
                  <label className="rg-label">
                    {createApi ? 'Bộ phân đoạn tham chiếu' : 'Phân đoạn lý trình'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formSegmentId}
                    aria-label="Bộ phân đoạn đề xuất gói"
                    onChange={(e) => handleSegmentChange(e.target.value)}
                    className="rg-field w-full font-semibold"
                  >
                    <option value={createApi ? '' : 'ALL'}>
                      {createApi ? 'Không ghim bộ phân đoạn — phạm vi theo lý trình' : 'Toàn tuyến'}
                    </option>
                    {currentRouteSegments
                      .filter((s) => s.id !== 'ALL')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} - {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {createApi ? (
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="rg-label">Luồng đề xuất</span>
                    <select
                      aria-label="Luồng đề xuất sửa chữa"
                      value={createApi.fields.mode}
                      onChange={(e) => createApi.onChange('mode', e.target.value)}
                      className="rg-field w-full"
                    >
                      <option value="NORMAL">Thông thường — Giám sát duyệt</option>
                      <option value="FAST_TRACK">Xử lý nhanh — Giao việc có điều kiện</option>
                    </select>
                  </label>

                  <div className="space-y-2 p-4 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                    <p role="status" className="font-semibold text-[var(--rg-text)]">
                      {bounds
                        ? `Phạm vi lý trình hợp lệ: ${bounds.min.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} – ${bounds.max.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} m`
                        : createApi.chainage.status}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['fromMeters', 'toMeters', 'offsetFromMeters', 'offsetToMeters'] as const).map(
                        (key, i) => {
                          const isChainage = key === 'fromMeters' || key === 'toMeters'
                          const error =
                            !createApi.locked && isChainage ? createApi.chainage.errors[key] : undefined
                          return (
                            <div key={key}>
                              <label className="block space-y-1">
                                <span className="text-[var(--rg-text-secondary)]">
                                  {[
                                    'Từ lý trình (m)',
                                    'Đến lý trình (m)',
                                    'Độ lệch từ (m)',
                                    'Độ lệch đến (m)',
                                  ][i]}
                                </span>
                                <input
                                  type="number"
                                  step="any"
                                  min={isChainage ? bounds?.min : undefined}
                                  max={isChainage ? bounds?.max : undefined}
                                  aria-label={[
                                    'Từ lý trình đề xuất',
                                    'Đến lý trình đề xuất',
                                    'Độ lệch từ đề xuất',
                                    'Độ lệch đến đề xuất',
                                  ][i]}
                                  aria-invalid={error ? true : undefined}
                                  aria-describedby={error ? `proposal-${key}-error` : undefined}
                                  value={createApi.fields[key]}
                                  onChange={(e) => createApi.onChange(key, e.target.value)}
                                  className="rg-field w-full font-mono"
                                />
                              </label>
                              {error && (
                                <p id={`proposal-${key}-error`} className="mt-1 text-rose-500">
                                  {error}
                                </p>
                              )}
                            </div>
                          )
                        },
                      )}
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="rg-label">Phiên bản danh sách kiểm tra</span>
                    <input
                      aria-label="Phiên bản danh sách kiểm tra"
                      maxLength={200}
                      value={createApi.fields.checklistVersion}
                      onChange={(e) => createApi.onChange('checklistVersion', e.target.value)}
                      className="rg-field w-full"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="rg-label">
                      Đơn vị thi công dự kiến <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      list="project-contractor-options"
                      value={formContractor}
                      onChange={(e) => setFormContractor(e.target.value)}
                      placeholder={
                        projectMembers.length > 0
                          ? 'Chọn từ nhân sự dự án hoặc nhập tên đội thi công...'
                          : 'Nhập tên đội thi công...'
                      }
                      className="rg-field w-full font-semibold"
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

                  <div className="space-y-1.5">
                    <label className="rg-label">
                      Thời gian thi công dự kiến (ngày) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={formDurationDays}
                      onChange={(e) =>
                        setFormDurationDays(Math.max(1, parseInt(e.target.value) || 1))
                      }
                      className="rg-field w-full font-mono font-semibold"
                    />
                  </div>
                </div>
              )}

              <ProposalBOQCard
                unassignedDefects={unassignedDefects}
                handleToggleDefect={handleToggleDefect}
                modalCalculations={modalCalculations}
                projectId={formRouteId}
              />

              <div className="space-y-2.5 pt-3 border-t border-[var(--rg-border)]">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="font-bold text-[var(--rg-text)] uppercase text-[11px] flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#f97316]" />
                    <span>
                      Phương án kỹ thuật sửa chữa <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  <span className="text-[11px] text-[#f97316] bg-[#f97316]/12 px-2.5 py-0.5 rounded-full border border-[#f97316]/35 font-medium">
                    {createApi?.fields.mode === 'FAST_TRACK'
                      ? 'PM đề xuất xử lý nhanh — giao có điều kiện'
                      : 'PM đề xuất thông thường — Giám sát duyệt'}
                  </span>
                </div>

                <textarea
                  rows={3}
                  value={formTechnicalMethod}
                  aria-label="Phương án đề xuất gói"
                  maxLength={2000}
                  onChange={(e) => setFormTechnicalMethod(e.target.value)}
                  placeholder="Nhập phương án kỹ thuật sửa chữa cho khiếm khuyết được chọn..."
                  className="rg-field w-full leading-relaxed"
                />
              </div>
            </fieldset>
          </div>

          {picked && createApi && (
            <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4">
              <ProposalSourcePanel
                key={`${formRouteId}:${picked.id}`}
                projectId={formRouteId}
                defectId={picked.id}
                defectCode={picked.code}
                segmentSetLabel={(() => {
                  const s = currentRouteSegments.find((x) => x.id === formSegmentId)
                  return s ? `${s.code} - ${s.name}` : undefined
                })()}
                range={createApi.fields}
              />
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--rg-border)] flex flex-wrap items-center justify-end gap-2.5">
          <ArcButton type="button" variant="secondary" size="sm" onClick={() => setIsCreateModalOpen(false)}>
            Hủy bỏ
          </ArcButton>
          {!createApi && (
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => handleSaveDraft(false)}>
              Lưu bản nháp
            </ArcButton>
          )}
          <ArcButton
            type="button"
            variant="primary"
            size="sm"
            loading={Boolean(createApi?.busy)}
            disabled={Boolean(
              createApi && (createApi.busy || (!createApi.locked && !createApi.chainage.canSubmit)),
            )}
            onClick={() => handleSaveDraft(true)}
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {createApi
                ? createApi.busy
                  ? 'Đang đối chiếu…'
                  : createApi.locked
                  ? 'Tiếp tục / Đối chiếu yêu cầu'
                  : 'Gửi đề xuất'
                : 'Khóa & Trình duyệt ngay'}
            </span>
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
