import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { HubProject } from '../projects/types'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { projectClosureLabel } from '../projects/projectClosureQuery'

interface ProjectTimelineStepperProps {
  geometryStatus?: 'SUBMITTED' | 'REJECTED' | 'CONFIRMED' | null
  project: HubProject
  basePath: string
  isSupervisor?: boolean
  onNavigate: (path: string) => void
}

export const ProjectTimelineStepper: React.FC<ProjectTimelineStepperProps> = ({
  geometryStatus,
  project,
  basePath,
  isSupervisor = false,
  onNavigate
}) => {
  const warrantyReady = hasWarrantyData(project)
  const isAlignmentDone = geometryStatus === 'CONFIRMED' || geometryStatus === undefined && project.server_facts?.geometryState === 'CONFIRMED'
  const isClosed = project.status === 'CLOSED'
  const isSuspended = project.status === 'RESTRICTED'
  const isOperating = isAlignmentDone && !isClosed && !isSuspended
  const closureLabel = project.operationalClosure !== 'UNKNOWN' ? projectClosureLabel(project.operationalClosure) : undefined

  // Xác định giai đoạn hiện tại (1 - 4)
  const isEarlyClosedWithoutAlignment = isClosed && !isAlignmentDone
  const currentStageNum = isClosed ? 4 : isSuspended ? 3 : isAlignmentDone ? 3 : 2
  const currentStageLabel = isClosed
    ? (isEarlyClosedWithoutAlignment ? 'Đã đóng hồ sơ trước hạn (Chưa nạp tuyến)' : 'Giai đoạn: 04/04 • Đã đóng dự án')
    : isSuspended
    ? 'Giai đoạn: 03/04 • Tạm dừng vận hành'
    : isAlignmentDone
    ? 'Giai đoạn: 03/04 • Đang vận hành bảo hành'
    : 'Giai đoạn: 02/04 • Thiết lập tim tuyến'

  return (
    <div className="relative rg-holo-card rounded-[20px] p-6 overflow-hidden flex flex-col gap-4 font-body">
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)] opacity-85" />
      
      {/* Header card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 gap-2 border-b border-[var(--border-subtle)]">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]" />
            <h2 className="text-base font-bold text-[var(--foreground)] font-headline">
              Vòng đời quản lý dự án bảo hành
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <span className="font-mono text-xs px-3.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-bold border border-[var(--border)] shrink-0">
            {currentStageLabel}
          </span>
          {closureLabel && (
            <span className="px-3.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--foreground)] text-xs font-semibold border border-[var(--border)]">
              {closureLabel}
            </span>
          )}
        </div>
      </div>

      <div className="relative grid gap-4 pl-6 pt-2 sm:pl-8 2xl:grid-cols-2 2xl:pl-0">
        <div className="absolute bottom-4 left-3 top-3 w-0.5 -translate-x-1/2 bg-[var(--border)] sm:left-4 2xl:hidden" />

        {/* GIAI ĐOẠN 1: Khởi tạo dự án & Bàn giao tuyến */}
        <div className="relative flex min-w-0 items-stretch 2xl:pl-3">
          <div className="absolute -left-6 sm:-left-8 2xl:left-0 2xl:top-3.5 w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center ring-4 ring-[var(--surface-raised)] shadow-2xs border border-emerald-200">
            <Icon name="check" size={14} />
          </div>
          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-3.5 flex-1 shadow-2xs 2xl:pl-5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs text-[var(--foreground)] font-bold">
                Giai đoạn 1: Tiếp nhận bàn giao &amp; Khởi tạo dự án
              </span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {project.handover_date || 'Bàn giao khởi tạo'}
              </span>
            </div>
          </div>
        </div>

        {/* GIAI ĐOẠN 2: Thiết lập & Phê duyệt tim tuyến */}
        <div className="relative flex min-w-0 items-stretch 2xl:pl-3">
          <div
            className={`absolute -left-6 sm:-left-8 2xl:left-0 2xl:top-3.5 w-6 h-6 rounded-full flex items-center justify-center ring-4 ring-[var(--surface-raised)] shadow-2xs border ${
              isAlignmentDone
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : isClosed
                ? 'bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]'
                : 'bg-[var(--accent-subtle)] text-[var(--accent-ink)] border-[var(--accent-border)]'
            }`}
          >
            <Icon name={isAlignmentDone ? 'check' : isClosed ? 'remove' : 'play_arrow'} size={14} />
          </div>
          <div
            className={`border rounded-xl p-3.5 flex-1 shadow-2xs 2xl:pl-5 ${
              isAlignmentDone
                ? 'bg-[var(--surface-subtle)] border-[var(--border)]'
                : isClosed
                ? 'bg-[var(--surface-subtle)] border-[var(--border)] opacity-80'
                : 'bg-[var(--accent-subtle)] border-[var(--accent-border)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <span className="text-xs text-[var(--foreground)] font-bold">
                Giai đoạn 2: Thiết lập &amp; Phê duyệt tim tuyến (Baseline trắc địa)
              </span>
              <span className={`font-mono text-[11px] font-semibold ${
                isAlignmentDone
                  ? 'text-emerald-700'
                  : isClosed
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--accent-ink)]'
              }`}>
                {isAlignmentDone
                  ? 'Hình học đã xác nhận từ server'
                  : isClosed
                  ? 'Đã đóng trước khi thiết lập tuyến'
                  : 'Đang chờ PM nạp tuyến'}
              </span>
            </div>
            {(geometryStatus || isAlignmentDone || isClosed) && <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {geometryStatus === 'CONFIRMED' ? 'Hồ sơ hình học đã được Giám sát xác nhận từ máy chủ. Phân đoạn do PM quản lý và công bố.' : geometryStatus === 'REJECTED' ? 'Hồ sơ đã từ chối — PM sửa cùng bản nháp và trình lại.' : geometryStatus === 'SUBMITTED' ? 'Hồ sơ đã trình — chờ Giám sát xác nhận hình học. Phân đoạn do PM quản lý và công bố.' : isAlignmentDone ? (
                <>
                  Đã chuẩn hóa tim tuyến trục chính dài <strong className="text-[var(--foreground)]">{project.length_km} km</strong>, hệ quy chiếu WGS84 EPSG:4326. Giám sát đã ký duyệt khóa mốc lý trình bất biến.
                </>
              ) : isClosed ? (
                <>
                  Dự án đã được Giám sát thực hiện thủ tục đóng kết thúc bảo hành trước hạn khi chưa phát sinh hồ sơ tim tuyến trắc địa.
                </>
              ) : null}
            </p>}
            {!isAlignmentDone && !isClosed && geometryStatus !== 'SUBMITTED' && (
              <div className="mt-2.5">
                {!isSupervisor ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
                    className="px-3.5 py-1.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <Icon name="alt_route" size={14} />
                    <span>Vào thiết lập tim tuyến ngay</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-ink)] bg-[var(--surface-raised)] border border-[var(--accent-border)] px-3 py-1.5 rounded-lg font-medium">
                    <Icon name="schedule" size={14} />
                    <span>Trách nhiệm: Chỉ huy trưởng PM đang tiến hành nạp hồ sơ tim tuyến</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* GIAI ĐOẠN 3: Vận hành theo dõi & Khắc phục bảo hành */}
        <div className="relative flex min-w-0 items-stretch 2xl:pl-3">
          <div
            className={`absolute -left-6 sm:-left-8 2xl:left-0 2xl:top-3.5 w-6 h-6 rounded-full flex items-center justify-center ring-4 ring-[var(--surface-raised)] shadow-2xs border ${
              isClosed
                ? (isAlignmentDone ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]')
                : isSuspended
                ? 'rg-badge-warning'
                : isOperating
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent ring-[var(--accent-subtle)]'
                : 'bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]'
            }`}
          >
            {isClosed ? (
              isAlignmentDone ? <Icon name="check" size={14} /> : <Icon name="remove" size={14} />
            ) : isSuspended ? (
              <Icon name="pause" size={14} />
            ) : isOperating ? (
              <span className="text-[11px] font-bold">3</span>
            ) : (
              <Icon name="lock" size={14} />
            )}
          </div>
          <div
            className={`border rounded-xl p-3.5 flex-1 shadow-2xs 2xl:pl-5 ${
              isSuspended || isOperating
                ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)]'
                : isClosed
                ? 'bg-[var(--surface-subtle)] border-[var(--border)]'
                : 'bg-[var(--surface-subtle)] border-[var(--border)] opacity-75'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <span className="text-xs text-[var(--foreground)] font-bold flex items-center gap-1.5">
                <span>Giai đoạn 3: Vận hành theo dõi &amp; Khắc phục hư hỏng</span>
                {isOperating && (
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] inline-block" />
                )}
                {isSuspended && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold rg-badge-warning border">
                    TẠM DỪNG
                  </span>
                )}
              </span>
              <span className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                isClosed
                  ? (isAlignmentDone ? 'rg-badge-success' : 'rg-badge-neutral')
                  : 'rg-badge-warning'
              }`}>
                {isClosed
                  ? (isAlignmentDone ? 'Đã hoàn thành nghĩa vụ' : 'Không phát sinh chu trình vận hành')
                  : isSuspended
                  ? 'Chu trình tạm ngưng vận hành'
                  : warrantyReady ? `Chu trình lặp • Còn ${project.days_remaining} ngày` : 'Chưa cập nhật'}
              </span>
            </div>
            {(isClosed && !isAlignmentDone || isSuspended) && <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-2.5">
              {isClosed && !isAlignmentDone ? (
                <>Dự án kết thúc sớm và đóng băng hồ sơ lưu trữ trước khi bước vào chu trình theo dõi định kỳ và khảo sát bay Drone.</>
              ) : isSuspended ? (
                <>Dự án đang tạm dừng vận hành. Các hoạt động tạo yêu cầu bay Drone và lập gói sửa chữa mới đang tạm ngưng theo lệnh điều hành.</>
              ) : null}
            </p>}

          </div>
        </div>

        {/* GIAI ĐOẠN 4: Nghiệm thu đóng dự án & Lưu trữ hồ sơ số */}
        <div className="relative flex min-w-0 items-stretch 2xl:pl-3">
          <div
            className={`absolute -left-6 sm:-left-8 2xl:left-0 2xl:top-3.5 w-6 h-6 rounded-full flex items-center justify-center ring-4 ring-[var(--surface-raised)] shadow-2xs border ${
              isClosed
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]'
            }`}
          >
            <Icon name={isClosed ? 'check' : 'lock'} size={14} />
          </div>
          <div
            className={`border rounded-xl p-3.5 flex-1 shadow-2xs 2xl:pl-5 ${
              isClosed ? 'bg-emerald-50 border-emerald-200' : 'bg-[var(--surface-subtle)] border-[var(--border)] opacity-75'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <span className="text-xs text-[var(--foreground)] font-bold">
                Giai đoạn 4: Nghiệm thu đóng dự án &amp; Lưu trữ hồ sơ số
              </span>
              <span className="font-mono text-[11px] text-[var(--text-muted)] font-semibold">
                {isClosed ? (isEarlyClosedWithoutAlignment ? 'Đã đóng trước hạn' : 'Đã đóng dự án') : 'Hết hạn bảo hành & Sạch 100% lỗi'}
              </span>
            </div>
            {isClosed && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Dự án đã chính thức đóng kết thúc bảo hành vào ngày{' '}
                  <strong>
                    {project.closed_at
                      ? new Date(project.closed_at).toLocaleDateString('vi-VN')
                      : 'vừa qua'}
                  </strong>{' '}
                  bởi <strong>{project.closed_by || 'Giám sát viên'}</strong>. Toàn bộ hồ sơ trắc địa, nhật ký bay và nghiệm thu được chuyển sang kho số lưu trữ 5 năm.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

