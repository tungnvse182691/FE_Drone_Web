import React from 'react'
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  FolderPlus,
  GitBranch,
  Lock,
  MapPin,
  Pencil,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { StaggerReveal } from '../../../components/ui/StateBlocks'
import { displayKm } from '../../../utils/projectDistanceDisplay'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { ProjectLegalHoldBadge } from './ProjectLegalHoldBadge'
import { HubProject } from './types'
import { projectClosureAction, projectClosureLabel } from './projectClosureQuery'

interface ProjectGridViewProps {
  filteredProjects: HubProject[]
  isSupervisor: boolean
  onOpenCreateModal: () => void
  onNavigateAlignment: (projectId: string) => void
  onNavigateDetail: (projectId: string) => void
  onOpenCloseModal?: (prj: HubProject) => void
  onOpenEditModal?: (prj: HubProject) => void
}

export const ProjectGridView: React.FC<ProjectGridViewProps> = ({
  filteredProjects,
  isSupervisor,
  onOpenCreateModal,
  onNavigateAlignment,
  onNavigateDetail,
  onOpenCloseModal,
  onOpenEditModal,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {filteredProjects.map((prj, idx) => {
        const isRestrictedForCurrentPM = !isSupervisor && prj.is_restricted_for_pm
        const closureLabel =
          prj.operationalClosure !== 'UNKNOWN'
            ? projectClosureLabel(prj.operationalClosure)
            : undefined
        const closeAction =
          isSupervisor && onOpenCloseModal && projectClosureAction(prj)

        return (
          <StaggerReveal key={prj.id} index={idx}>
            <div className="rg-holo-card flex flex-col overflow-hidden group relative h-full hover:border-[#f97316]/55 transition-all">
              {isRestrictedForCurrentPM && (
                <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-sm p-5 flex flex-col items-center justify-center text-center gap-3 select-none">
                  <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col gap-1 max-w-xs">
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="text-xs text-rose-300 font-semibold">Hạn chế truy cập</span>
                    </div>
                    <span className="text-sm text-white font-bold mt-1">
                      Dự án ngoài phạm vi phụ trách
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Bạn chỉ xem được các tuyến được Giám sát chỉ định.
                    </p>
                  </div>
                </div>
              )}

              {/* Banner */}
              <div
                className={`relative flex flex-col justify-between gap-2 px-3 py-2.5 border-b border-[var(--rg-border)] overflow-hidden ${
                  prj.image_url ? 'min-h-32 bg-black/40' : 'bg-[var(--rg-surface-subtle)]'
                }`}
              >
                {prj.image_url && (
                  <>
                    <div
                      className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                      style={{ backgroundImage: `url('${prj.image_url}')` }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/20" />
                  </>
                )}

                <div className="relative flex flex-wrap items-start justify-between gap-1.5">
                  <span className="font-mono px-2.5 py-0.5 max-w-full break-all bg-black/70 border border-white/20 rounded-lg text-[11px] text-[#fb923c] font-bold">
                    {prj.code}
                  </span>

                  <div className="flex flex-wrap items-center justify-end gap-1">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border ${
                        prj.operationalClosure === 'CONFIRMED' || prj.status === 'CLOSED'
                          ? 'bg-slate-900/80 text-slate-200 border-slate-600'
                          : prj.status === 'NEAR_EXPIRY'
                          ? 'bg-rose-950/90 text-rose-300 border-rose-500/50 font-bold'
                          : prj.status === 'PENDING_ALIGNMENT'
                          ? 'bg-amber-950/90 text-amber-300 border-amber-500/50'
                          : 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          prj.operationalClosure === 'CONFIRMED' || prj.status === 'CLOSED'
                            ? 'bg-slate-400'
                            : prj.status === 'NEAR_EXPIRY'
                            ? 'bg-rose-400'
                            : prj.status === 'PENDING_ALIGNMENT'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      {closureLabel ??
                        (prj.status_label === 'Chưa thiết lập tim tuyến'
                          ? 'Chưa có tim tuyến'
                          : prj.status_label)}
                    </span>
                    <ProjectLegalHoldBadge projectId={prj.id} />
                  </div>
                </div>

                <div
                  className={`relative flex items-start gap-1.5 text-xs ${
                    prj.image_url ? 'text-white/95' : 'text-[var(--rg-text-secondary)]'
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5 text-[#fb923c] shrink-0 mt-0.5" />
                  <span className="font-mono min-w-0 break-words">
                    {prj.server_data_loaded && prj.kml_status !== prj.stationing_text
                      ? `${prj.kml_status} · ${prj.stationing_text}`
                      : prj.stationing_text}
                  </span>
                </div>
              </div>

              {/* Body */}
              <div className="p-4 flex flex-col flex-1 justify-between gap-3.5">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-[var(--rg-text)] group-hover:text-[#f97316] transition-colors leading-snug">
                      {prj.name}
                    </h3>
                    {isSupervisor && onOpenEditModal && (
                      <ArcButton
                        variant="ghost"
                        size="sm"
                        onClick={() => onOpenEditModal(prj)}
                        aria-label={`Sửa dự án ${prj.code}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </ArcButton>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-[var(--rg-text-secondary)]">
                    <MapPin className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
                    <span className="truncate">
                      Địa bàn:{' '}
                      <strong
                        className={
                          prj.region || prj.location_detail
                            ? 'text-[var(--rg-text)] font-semibold'
                            : 'text-[var(--rg-text-muted)] font-normal italic'
                        }
                      >
                        {prj.region || prj.location_detail || 'Chưa thiết lập địa bàn'}
                      </strong>
                    </span>
                  </div>

                  {/* PM block */}
                  {prj.is_assigned ? (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {prj.pm_avatar ? (
                          <img
                            alt={prj.pm_name}
                            className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-[var(--rg-border)]"
                            src={prj.pm_avatar}
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#f97316]/20 border border-[#f97316]/40 text-[#f97316] font-bold text-xs flex items-center justify-center shrink-0">
                            {prj.pm_name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs text-[var(--rg-text)] truncate font-semibold">
                            {prj.pm_name}
                          </span>
                          <span className="text-[10px] text-[var(--rg-text-muted)] truncate font-mono">
                            {prj.pm_email}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/30 text-[10px] font-bold shrink-0">
                        {prj.pm_role_badge}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs text-amber-500 font-bold">
                          {prj.server_facts?.primaryError
                            ? 'Không tải được PM chính'
                            : 'Chưa phân công PM'}
                        </span>
                        <span className="text-[10px] text-[var(--rg-text-muted)] truncate">
                          {prj.server_facts?.primaryError
                            ? 'Chưa xác minh được phân công hiện tại'
                            : 'Cần PM trước khi kích hoạt tuyến'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Warranty progress */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-[var(--rg-text-muted)] font-medium">
                        {prj.status === 'NEAR_EXPIRY' ? (
                          <span className="text-rose-500 font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Cần lập hồ sơ bàn giao
                          </span>
                        ) : (
                          'Thời hạn bảo hành'
                        )}
                      </span>
                      <span
                        className={`font-mono font-bold text-right ${
                          prj.status === 'NEAR_EXPIRY' ? 'text-rose-500' : 'text-[var(--rg-text)]'
                        }`}
                      >
                        {!hasWarrantyData(prj) ? (
                          prj.warranty_read_error ? (
                            'Không tải được'
                          ) : (
                            prj.warranty_message || 'Chưa có dữ liệu'
                          )
                        ) : (
                          <>
                            {prj.warranty_passed_percent}%{' '}
                            <span className="font-normal text-[var(--rg-text-muted)] text-[11px]">
                              (Còn {prj.days_remaining}d)
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="w-full bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] h-2 rounded-full overflow-hidden">
                      {hasWarrantyData(prj) && (
                        <div
                          className={`h-full rounded-full rg-bar-fill transition-all duration-500 ${
                            prj.status === 'NEAR_EXPIRY'
                              ? 'bg-rose-500'
                              : prj.status === 'PENDING_ALIGNMENT'
                              ? 'bg-slate-400'
                              : 'bg-gradient-to-r from-[#f97316] to-[#fb923c]'
                          }`}
                          style={{
                            width: Number.isFinite(prj.warranty_passed_percent)
                              ? `${Math.max(0, Math.min(100, prj.warranty_passed_percent))}%`
                              : '0%',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Specs */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="p-2 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                      <span className="text-[10px] text-[var(--rg-text-muted)] block">
                        Chiều dài
                      </span>
                      <span className="font-mono text-xs font-bold text-[var(--rg-text)]">
                        {Number.isFinite(prj.length_km)
                          ? displayKm(prj.length_km!)
                          : prj.geometry_read_error
                          ? 'Lỗi đọc'
                          : '—'}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                      <span className="text-[10px] text-[var(--rg-text-muted)] block">Lỗi mở</span>
                      <span
                        className={`font-mono text-xs font-bold ${
                          prj.open_defects > 0 ? 'text-rose-500' : 'text-[var(--rg-text)]'
                        }`}
                      >
                        {Number.isFinite(prj.open_defects) ? `${prj.open_defects} điểm` : '—'}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)]">
                      <span className="text-[10px] text-[var(--rg-text-muted)] block">
                        Gói sửa
                      </span>
                      <span className="font-mono text-xs font-bold text-[var(--rg-text)]">
                        {Number.isFinite(prj.repair_packages) ? `${prj.repair_packages} gói` : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-[var(--rg-border)] flex items-center gap-2">
                  {prj.status === 'CLOSED' ? (
                    <ArcButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onNavigateDetail(prj.id)}
                      className="flex-1"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Tra cứu hồ sơ lưu trữ</span>
                    </ArcButton>
                  ) : prj.status === 'PENDING_ALIGNMENT' ? (
                    <ArcButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onNavigateAlignment(prj.id)}
                      className="flex-1"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-[#f97316]" />
                      <span>Xem thiết lập tuyến</span>
                    </ArcButton>
                  ) : (
                    <ArcButton
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigateDetail(prj.id)}
                      className="flex-1"
                    >
                      <span>Vào quản lý dự án</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </ArcButton>
                  )}

                  {closeAction && onOpenCloseModal && (
                    <ArcButton
                      variant="danger"
                      size="sm"
                      title={closeAction}
                      aria-label={closeAction}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenCloseModal(prj)
                      }}
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </ArcButton>
                  )}
                </div>
              </div>
            </div>
          </StaggerReveal>
        )
      })}

      {isSupervisor && (
        <StaggerReveal index={filteredProjects.length}>
          <div
            role="button"
            tabIndex={0}
            onClick={onOpenCreateModal}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpenCreateModal()
              }
            }}
            className="rg-holo-card border-dashed border-[#f97316]/50 p-6 flex flex-col items-center justify-center text-center gap-3.5 hover:border-[#f97316] transition cursor-pointer min-h-[340px] h-full group"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#f97316]/12 border border-[#f97316]/35 text-[#f97316] flex items-center justify-center transition-transform group-hover:scale-105">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div className="flex flex-col gap-1 max-w-xs">
              <h4 className="text-sm font-bold text-[var(--rg-text)] font-display">
                Tạo hồ sơ dự án mới
              </h4>
              <p className="text-xs text-[var(--rg-text-muted)] leading-relaxed">
                Khởi tạo hồ sơ quản lý bảo hành công trình &amp; chỉ định 1 PM chính.
              </p>
            </div>
            <ArcButton variant="primary" size="sm" onClick={onOpenCreateModal}>
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Mở form khởi tạo</span>
            </ArcButton>
          </div>
        </StaggerReveal>
      )}
    </div>
  )
}
