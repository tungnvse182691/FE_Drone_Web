import React, { useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'

export interface DrawerMergedReportsListProps {
  selectedCase: TriageCase
  cases: TriageCase[]
  isSupervisor?: boolean
  onUnlinkReport: (childId: string) => void
}

export const DrawerMergedReportsList: React.FC<DrawerMergedReportsListProps> = ({
  selectedCase,
  cases,
  isSupervisor = false,
  onUnlinkReport,
}) => {
  // State quản lý báo cáo con đang được mở xem ảnh đối chiếu
  const [comparingReportCode, setComparingReportCode] = useState<string | null>(null)
  const [zoomedImage, setZoomedImage] = useState<{ url: string; title: string } | null>(null)

  if (!selectedCase.linked_report_ids || selectedCase.linked_report_ids.length === 0) {
    return null
  }

  return (
    <div className="p-3.5 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl space-y-3">
      {/* Tiêu đề nhóm */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
          <Icon name="link" size={16} className="text-[var(--accent-ink)]" />
          <span>Báo cáo hiện trường đã gộp ({selectedCase.linked_report_ids.length})</span>
        </span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/12 text-purple-700 dark:text-purple-300 border border-purple-500/25">
          Hồ sơ gốc
        </span>
      </div>

      <p className="text-[11px] text-[var(--text-secondary)] leading-normal">
        Các phản ánh hư hỏng tại vị trí lân cận đã được gộp vào hồ sơ này. Bấm vào từng báo cáo để xem lại ảnh lỗi cũ hoặc đối chiếu trước khi ra quyết định tách.
      </p>

      {/* Danh sách báo cáo đã gộp */}
      <div className="space-y-2.5">
        {selectedCase.linked_report_ids.map((code, index) => {
          const secondary = cases.find((c) => c.code === code || c.id === code)
          const dupInfo = selectedCase.cluster_duplicates?.find((d) => d.code === code)
          const displayChannel =
            secondary?.reporter_channel ||
            secondary?.source_label ||
            dupInfo?.source ||
            'Ứng dụng Người dân'
          const displayReporter =
            secondary?.reporter_name || dupInfo?.reporter || 'Chưa có thông tin tên'
          const displayDesc =
            secondary?.description ||
            'Phản ánh hư hỏng mặt đường tại vị trí lân cận đã được gộp bằng chứng'
          const displayImage =
            secondary?.image_url ||
            selectedCase.image_url ||
            ''
          const displayTime = secondary?.created_at || selectedCase.created_at || 'Tiếp nhận gần đây'
          const displayGps = secondary?.gps || selectedCase.gps

          const isComparing = comparingReportCode === code
          const reportLabel = 'Phản ánh ' + (index + 1)

          return (
            <div
              key={code}
              className={`border rounded-xl transition-all ${
                isComparing
                  ? 'bg-amber-500/10 border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                  : 'bg-[var(--surface-raised)] border-[var(--border)] hover:border-[var(--accent-border)]'
              } p-3 text-xs shadow-2xs space-y-3`}
            >
              {/* Dòng tóm tắt báo cáo */}
              <div className="flex items-center justify-between gap-3">
                <div
                  className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
                  onClick={() => setComparingReportCode(isComparing ? null : code)}
                  title="Bấm để xem ảnh và đối chiếu lỗi cũ"
                >
                  {/* Thumbnail ảnh với hiệu ứng xem nhanh */}
                  <div className="relative group/thumb w-14 h-12 rounded-lg overflow-hidden border border-[var(--border)] bg-slate-900 shrink-0">
                    {displayImage ? (
                      <img
                        src={displayImage}
                        alt={reportLabel}
                        className="w-full h-full object-cover group-hover/thumb:scale-110 transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[8px] text-[var(--text-muted)] text-center leading-tight px-0.5">Chưa có ảnh từ máy chủ</div>
                    )}
                    <div className="absolute inset-0 bg-black/30 group-hover/thumb:bg-black/10 flex items-center justify-center text-white transition-colors">
                      <Icon name="search" size={14} />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[var(--foreground)] text-xs">
                        {reportLabel}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] font-medium border border-[var(--border)]">
                        {displayChannel}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {displayTime}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--foreground)] font-semibold truncate mt-0.5">
                      {displayReporter}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] italic truncate mt-0.5">
                      "{displayDesc}"
                    </p>
                  </div>
                </div>

                {/* Các nút thao tác */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setComparingReportCode(isComparing ? null : code)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      isComparing
                        ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-[var(--accent)] shadow-2xs'
                        : 'bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] border-[var(--border)]'
                    }`}
                    title={isComparing ? 'Đóng so sánh' : 'Xem ảnh và đối chiếu lỗi cũ'}
                  >
                    <Icon name={isComparing ? 'expand_less' : 'visibility'} size={14} />
                    <span>{isComparing ? 'Thu gọn' : 'Xem ảnh lỗi cũ'}</span>
                  </button>

                  {!isSupervisor && (
                    <button
                      type="button"
                      onClick={() => onUnlinkReport(secondary?.id || code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-xs font-semibold transition-colors cursor-pointer"
                      title="Tách phản ánh này khỏi hồ sơ gốc để chuyển thành hồ sơ độc lập"
                    >
                      <Icon name="link_off" size={14} />
                      <span>Tách hồ sơ</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Panel xem ảnh & đối chiếu song song khi bấm xem */}
              {isComparing && (
                <div className="pt-3 border-t border-amber-500/25 space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Icon name="compare" size={15} className="text-[var(--accent-ink)]" />
                      <span>Đối chiếu hiện trường: Ảnh hồ sơ chính vs Báo cáo đã gộp</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setComparingReportCode(null)}
                      className="text-[var(--text-muted)] hover:text-[var(--foreground)] cursor-pointer"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Cột 1: Ảnh của ca chính */}
                    <div className="space-y-1.5 bg-[var(--surface-raised)] p-2.5 rounded-lg border border-[var(--border)]">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[var(--foreground)]">1. Ảnh hồ sơ chính</span>
                        <button
                          type="button"
                          onClick={() => setZoomedImage({ url: selectedCase.image_url, title: 'Ảnh hồ sơ chính' })}
                          className="text-[10px] text-[var(--accent-ink)] hover:underline font-semibold flex items-center gap-0.5"
                        >
                          <Icon name="zoom_in" size={12} />
                          <span>Phóng to</span>
                        </button>
                      </div>
                      <div className="w-full h-36 rounded-md overflow-hidden bg-slate-900 border border-[var(--border-subtle)]">
                        <img
                          src={selectedCase.image_url}
                          alt="Ảnh hồ sơ chính"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono flex items-center justify-between">
                        <span>GPS: {selectedCase.gps.lat}°, {selectedCase.gps.lng}°</span>
                        <span>{selectedCase.created_at}</span>
                      </div>
                    </div>

                    {/* Cột 2: Ảnh của báo cáo con */}
                    <div className="space-y-1.5 bg-[var(--surface-raised)] p-2.5 rounded-lg border border-[var(--border)]">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[var(--foreground)]">2. Ảnh Báo cáo đã gộp ({reportLabel})</span>
                        <button
                          type="button"
                          onClick={() => setZoomedImage({ url: displayImage, title: `Báo cáo đã gộp: ${reportLabel}` })}
                          className="text-[10px] text-[var(--accent-ink)] hover:underline font-semibold flex items-center gap-0.5"
                        >
                          <Icon name="zoom_in" size={12} />
                          <span>Phóng to</span>
                        </button>
                      </div>
                      <div className="w-full h-36 rounded-md overflow-hidden bg-slate-900 border border-[var(--border-subtle)]">
                        {displayImage ? (
                          <img
                            src={displayImage}
                            alt="Ảnh báo cáo đã gộp"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">Chưa có ảnh từ máy chủ</div>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono flex items-center justify-between">
                        <span>GPS: {displayGps?.lat ?? selectedCase.gps.lat}°, {displayGps?.lng ?? selectedCase.gps.lng}°</span>
                        <span>{displayTime}</span>
                      </div>
                    </div>
                  </div>

                  {/* Thông tin chi tiết phản ánh người dân */}
                  <div className="p-2.5 bg-[var(--surface-raised)] rounded-lg border border-[var(--border)] text-xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Người gửi: <strong>{displayReporter}</strong></span>
                      <span>Kênh tiếp nhận: <strong>{displayChannel}</strong></span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] italic pt-1 border-t border-[var(--border-subtle)]">
                      Nội dung phản ánh ban đầu: "{displayDesc}"
                    </p>
                  </div>

                  {/* Hành động quyết định nếu phát hiện gộp sai */}
                  {!isSupervisor && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Nếu đây là 2 hư hỏng riêng biệt, hãy bấm tách để quản lý thành ca độc lập:
                      </span>
                      <button
                        type="button"
                        onClick={() => onUnlinkReport(secondary?.id || code)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                      >
                        <Icon name="link_off" size={14} />
                        <span>Xác nhận tách hồ sơ này</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <PageModalSlot
        isOpen={Boolean(zoomedImage)}
        onClose={() => setZoomedImage(null)}
        breadcrumbs={[
          { label: 'Hồ sơ phản ánh', onClick: () => setZoomedImage(null) },
          { label: zoomedImage?.title || 'Ảnh chi tiết' },
        ]}
        title={zoomedImage?.title || 'Ảnh hiện trường'}
        backLabel="Đóng ảnh"
        keepBackButton
      >
        {zoomedImage && (
          <div className="rg-holo-card p-4 bg-black/85 flex items-center justify-center min-h-[380px]">
            <img
              src={zoomedImage.url}
              alt={zoomedImage.title}
              className="max-h-[75vh] max-w-full object-contain rounded-xl"
            />
          </div>
        )}
      </PageModalSlot>
    </div>
  )
}
