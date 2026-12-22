import { repairScopeDecimalError } from '../../../utils/repairScopeDecimal'
import React, { useEffect, useState } from 'react'
import { Send, Wrench } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgNumberField, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import type { RouteSegmentOption, UnassignedDefectItem, ProposalCreateApi } from './types'
import { ProposalBOQCard } from './ProposalBOQCard'
import { ProposalSourcePanel } from './ProposalSourcePanel'
import { ProposalChainagePicker } from './ProposalChainagePicker'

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
  const sourceKey = picked && `${formRouteId}:${picked.id}`
  const [openedSource, setOpenedSource] = useState<string>()
  useEffect(() => {
    setOpenedSource(undefined)
  }, [isCreateModalOpen, sourceKey])
  const bounds = createApi?.chainage.bounds
  const decimalError = createApi && !createApi.locked && repairScopeDecimalError(createApi.fields)

  return (
    <PageModalSlot
      isOpen={isCreateModalOpen}
      onClose={() => setIsCreateModalOpen(false)}
      breadcrumbs={[
        { label: 'Gói đề xuất sửa chữa', onClick: () => setIsCreateModalOpen(false) },
        { label: 'Khởi tạo gói đề xuất' },
      ]}
      title="Tạo gói sửa chữa"
      subtitle="Chọn dự án, lý trình, khiếm khuyết và lập phương án kỹ thuật TCVN."
      backLabel="Quay lại danh mục"
    >
      <div className="rg-holo-card p-6 space-y-5 text-xs">
        <div className={picked ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6' : ''}>
          <div className="space-y-5 min-w-0">
            {decimalError && createApi && [createApi.fields.fromMeters, createApi.fields.toMeters, createApi.fields.offsetFromMeters, createApi.fields.offsetToMeters].every(value => String(value).trim() !== '') && <p role="alert" className="text-[var(--danger)]">{decimalError}</p>}
            {createApi?.error && <ErrorState title="Lỗi tạo gói đề xuất" message={createApi.error} />}
            {createApi?.onResumeOriginal && (
              <ArcButton type="button" variant="secondary" size="sm" onClick={createApi.onResumeOriginal}>
                Mở biểu mẫu xử lý nhanh đang giữ lệnh để đối chiếu
              </ArcButton>
            )}

            <fieldset disabled={createApi?.busy || createApi?.locked} className="space-y-5 border-0 p-0 m-0 min-w-0">
              {!createApi && <div className="space-y-1.5">
                <span className="rg-label block">
                  {createApi ? 'Căn cứ đề xuất hạng mục' : 'Tên gói đề xuất công việc'}{' '}
                  <span className="text-rose-500">*</span>
                </span>
                <RgInput
                  hideLabel
                  label="Căn cứ đề xuất gói"
                  type="text"
                  value={formPackageName}
                  maxLength={2000}
                  onChange={(e) => setFormPackageName(e.target.value)}
                  placeholder="Nhập căn cứ đề xuất"
                  className="w-full font-semibold"
                />
              </div>}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="rg-label block">
                    {createApi ? 'Dự án chịu trách nhiệm' : 'Tuyến đường phụ trách'}{' '}
                    <span className="text-rose-500">*</span>
                  </span>
                  <RgSelect
                    hideLabel
                    label="Dự án đề xuất gói"
                    placeholder={availableRoutes.length === 0 ? 'Chưa có dữ liệu dự án' : 'Chọn dự án theo hồ sơ'}
                    value={formRouteId}
                    onValueChange={handleRouteChange}
                    options={[
                      { value: '', label: availableRoutes.length === 0 ? 'Chưa có dữ liệu dự án' : 'Chọn dự án theo hồ sơ' },
                      ...availableRoutes.map((r) => ({ value: r.id, label: r.name })),
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="rg-label block">
                    {createApi ? 'Bộ phân đoạn tham chiếu' : 'Phân đoạn lý trình'}{' '}
                    {!createApi && <span className="text-rose-500">*</span>}
                  </span>
                  <RgSelect
                    hideLabel
                    label="Bộ phân đoạn đề xuất gói"
                    value={formSegmentId}
                    onValueChange={handleSegmentChange}
                    options={[
                      {
                        value: createApi ? '' : 'ALL',
                        label: createApi ? 'Không ghim bộ phân đoạn — phạm vi theo lý trình' : 'Toàn tuyến',
                      },
                      ...currentRouteSegments
                        .filter((s) => s.id !== 'ALL')
                        .map((s) => ({ value: s.id, label: `${s.code} - ${s.name}` })),
                    ]}
                  />
                  {createApi && currentRouteSegments.length === 0 && (
                    <p className="text-[11px] text-[var(--rg-text-muted)]">
                      {formRouteId
                        ? 'Chưa có bộ phân đoạn đã công bố cho phiên bản tuyến hiện hành.'
                        : 'Chọn dự án trước để tải bộ phân đoạn đã công bố.'}
                    </p>
                  )}
                </div>
              </div>

              {createApi ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <span className="rg-label block">Luồng đề xuất</span>
                    <RgSelect
                      hideLabel
                      label="Luồng đề xuất sửa chữa"
                      value={createApi.fields.mode}
                      onValueChange={(value) => createApi.onChange('mode', value)}
                      options={[
                        { value: 'NORMAL', label: 'Thông thường — Giám sát duyệt' },
                        { value: 'FAST_TRACK', label: 'Xử lý nhanh — Giao việc có điều kiện' },
                      ]}
                    />
                  </div>

                  <div className="space-y-2 p-4 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                    <p role="status" className="font-semibold text-[var(--rg-text)]">
                      {bounds
                        ? `Phạm vi lý trình hợp lệ: ${bounds.min.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} – ${bounds.max.toLocaleString('vi-VN', { maximumFractionDigits: 20 })} m`
                        : createApi.chainage.status}
                    </p>
                    <p className="text-[var(--rg-text-secondary)]">Độ lệch ngang xác định phạm vi ngang mặt đường, không phải sai số lý trình.</p>
                    <ProposalChainagePicker selectedDefectOnly projectId={formRouteId} defectId={picked?.id || ''} segmentSetId={formSegmentId}
                      bounds={bounds} disabled={createApi.busy || createApi.locked}
                      onConfirm={range => {
                        createApi.onChange('fromMeters', range.fromMeters)
                        createApi.onChange('toMeters', range.toMeters)
                      }} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['fromMeters', 'toMeters', 'offsetFromMeters', 'offsetToMeters'] as const).map(
                        (key, i) => {
                          const isChainage = key === 'fromMeters' || key === 'toMeters'
                          const error =
                            !createApi.locked && isChainage ? createApi.chainage.errors[key] : undefined
                          return (
                            <div key={key} className="space-y-1">
                              <span className="block text-[var(--rg-text-secondary)]">
                                {[
                                  'Lý trình bắt đầu (m)',
                                  'Lý trình kết thúc (m)',
                                  'Độ lệch ngang từ (m)',
                                  'Độ lệch ngang đến (m)',
                                ][i]}
                              </span>
                              <RgNumberField
                                hideLabel
                                label={[
                                  'Lý trình bắt đầu đề xuất',
                                  'Lý trình kết thúc đề xuất',
                                  'Độ lệch ngang từ đề xuất',
                                  'Độ lệch ngang đến đề xuất',
                                ][i]}
                                step="any"
                                min={isChainage ? bounds?.min : undefined}
                                max={isChainage ? bounds?.max : undefined}
                                value={createApi.fields[key]}
                                onValueChange={(val) => createApi.onChange(key, val)}
                                error={error}
                                className="font-mono"
                              />
                            </div>
                          )
                        },
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="rg-label block">Phiên bản danh sách kiểm tra</span>
                    <RgInput
                      hideLabel
                      label="Phiên bản danh sách kiểm tra"
                      maxLength={200}
                      value={createApi.fields.checklistVersion}
                      onChange={(e) => createApi.onChange('checklistVersion', e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="rg-label block">
                      Đơn vị thi công dự kiến <span className="text-rose-500">*</span>
                    </span>
                    <RgInput
                      hideLabel
                      label="Đơn vị thi công dự kiến"
                      type="text"
                      list="project-contractor-options"
                      value={formContractor}
                      onChange={(e) => setFormContractor(e.target.value)}
                      placeholder={
                        projectMembers.length > 0
                          ? 'Chọn từ nhân sự dự án hoặc nhập tên đội thi công...'
                          : 'Nhập tên đội thi công...'
                      }
                      className="w-full font-semibold"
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
                    <span className="rg-label block">
                      Thời gian thi công dự kiến (ngày) <span className="text-rose-500">*</span>
                    </span>
                    <RgNumberField
                      hideLabel
                      label="Thời gian thi công dự kiến (ngày)"
                      min={1}
                      max={30}
                      step={1}
                      value={formDurationDays}
                      onValueChange={(val) =>
                        setFormDurationDays(Math.max(1, parseInt(val, 10) || 1))
                      }
                      className="w-full font-mono font-semibold"
                    />
                  </div>
                </div>
              )}

              <ProposalBOQCard
                unassignedDefects={unassignedDefects}
                handleToggleDefect={handleToggleDefect}
                modalCalculations={modalCalculations}
                projectId={formRouteId}
                readStatus={formRouteId ? createApi?.defectReadStatus : undefined}
                onRetry={createApi?.onRetryDefects}
              />

              <div className="space-y-2.5 pt-3 border-t border-[var(--rg-border)]">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-[var(--rg-text)] uppercase text-[11px] flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#f97316]" />
                    <span>
                      {createApi ? 'Phương án và căn cứ sửa chữa' : 'Phương án kỹ thuật sửa chữa'} <span className="text-rose-500">*</span>
                    </span>
                  </span>
                  <span className="text-[11px] text-[#f97316] bg-[#f97316]/12 px-2.5 py-0.5 rounded-full border border-[#f97316]/35 font-medium">
                    {createApi?.fields.mode === 'FAST_TRACK'
                      ? 'PM đề xuất xử lý nhanh — giao có điều kiện'
                      : 'PM đề xuất thông thường — Giám sát duyệt'}
                  </span>
                </div>

                <RgTextarea
                  hideLabel
                  label="Phương án và căn cứ sửa chữa"
                  rows={3}
                  value={formTechnicalMethod}
                  maxLength={2000}
                  onChange={(e) => setFormTechnicalMethod(e.target.value)}
                  placeholder="Nhập phương án và căn cứ sửa chữa cho khiếm khuyết được chọn..."
                  className="leading-relaxed"
                />
              </div>
            </fieldset>
          </div>

          {picked && createApi && (
            <details
              key={sourceKey}
              onToggle={(event) => setOpenedSource(event.currentTarget.open ? sourceKey : undefined)}
              className="min-w-0 space-y-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4"
            >
              <summary className="cursor-pointer font-semibold text-[var(--accent-ink)]">
                Xem nguồn và minh chứng
              </summary>
              {openedSource === sourceKey && (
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
              )}
            </details>
          )}
        </div>

        <StickyFormFooter>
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
              createApi && (createApi.busy || (!createApi.locked && (!createApi.chainage.canSubmit || !!decimalError))),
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
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
