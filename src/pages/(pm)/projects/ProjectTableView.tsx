import React from 'react'
import { Archive, ExternalLink, Lock, MapPin, Pencil } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { TableCellTitle, TablePagination } from '../../../components/ui/DataTable'
import { hasWarrantyData } from '../../../utils/projectWarranty'
import { ProjectLegalHoldBadge } from './ProjectLegalHoldBadge'
import { HubProject } from './types'
import { projectClosureAction, projectClosureLabel } from './projectClosureQuery'

interface ProjectTableViewProps {
  filteredProjects: HubProject[]
  totalProjectsCount: number
  isSupervisor?: boolean
  onNavigateDetail: (projectId: string) => void
  onOpenDetails: (project: HubProject, trigger: HTMLButtonElement) => void
  onOpenCloseModal?: (prj: HubProject) => void
  onOpenEditModal?: (prj: HubProject) => void
}

export const ProjectTableView: React.FC<ProjectTableViewProps> = ({
  filteredProjects,
  isSupervisor,
  onNavigateDetail,
  onOpenDetails,
  onOpenCloseModal,
  onOpenEditModal,
}) => {
  return (
    <div className="space-y-4">
      <section className="office-panel overflow-hidden" aria-labelledby="catalog-table-heading">
        <div className="section-head">
          <h2 id="catalog-table-heading">{isSupervisor ? 'Dự án trong phạm vi' : 'Dự án đã bàn giao'}</h2>
        </div>
        <div className="office-scroll-table" role="region" aria-label="Danh sách dự án" tabIndex={0}>
          <table className="rg-table text-left">
            <thead className="office-column-label">
              <tr>
                <th scope="col" className="office-stt">STT</th>
                <th scope="col">Dự án</th>
                <th scope="col">Tuyến</th>
                <th scope="col">PM phụ trách</th>
                <th scope="col" className="text-center">Tiến độ bảo hành</th>
                <th scope="col" className="text-center">Lỗi mở</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((prj, idx) => {
                const closureLabel =
                  prj.operationalClosure !== 'UNKNOWN'
                    ? projectClosureLabel(prj.operationalClosure)
                    : undefined
                const closeAction =
                  isSupervisor && onOpenCloseModal && projectClosureAction(prj)
                return (
                <tr key={prj.id}>
                  <td className="rg-stt-cell">{idx + 1}</td>
                  <td>
                    <TableCellTitle
                      title={prj.name}
                      onClick={() => onNavigateDetail(prj.id)}
                      meta={
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <span>{prj.code}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 inline" />
                            {prj.region || prj.location_detail || 'Chưa thiết lập địa bàn'}
                          </span>
                        </span>
                      }
                    />
                  </td>
                  <td>{prj.stationing_text || 'Chưa có lý trình'}</td>
                  <td>
                    {prj.is_assigned ? (
                      <div className="space-y-0.5">
                        <div className="font-semibold text-xs text-[var(--rg-text)]">
                          {prj.pm_name}
                        </div>
                        <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-muted)] font-mono">
                          {prj.pm_role_badge}
                        </span>
                      </div>
                    ) : (
                      <span className="text-amber-500 text-xs font-semibold italic">
                        Chưa phân công
                      </span>
                    )}
                  </td>
                  <td className="text-center">
                    <div className="font-mono font-bold text-xs text-[var(--rg-text)]">
                      {hasWarrantyData(prj) ? `${prj.warranty_passed_percent}%` : 'Chưa cập nhật'}
                    </div>
                    <div className="text-[11px] text-[var(--rg-text-muted)] font-mono mt-0.5">
                      {hasWarrantyData(prj) ? `Còn ${prj.days_remaining} ngày` : '—'}
                    </div>
                  </td>
                  <td className="text-center">
                    <span
                      className={`font-mono font-bold text-xs px-2.5 py-1 rounded-full border ${
                        prj.open_defects > 0
                          ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
                          : 'bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border-[var(--rg-border)]'
                      }`}
                    >
                      {Number.isFinite(prj.open_defects) ? prj.open_defects : '—'}
                    </span>
                  </td>
                  <td>
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                          prj.operationalClosure === 'CONFIRMED' || prj.status === 'CLOSED'
                            ? 'bg-slate-500/15 text-[var(--rg-text-secondary)] border-slate-500/30'
                            : prj.status === 'NEAR_EXPIRY'
                            ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
                            : prj.status === 'PENDING_ALIGNMENT'
                            ? 'bg-amber-500/15 text-amber-500 border-amber-500/35'
                            : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                        }`}
                      >
                        {closureLabel ?? prj.status_label}
                      </span>
                      <ProjectLegalHoldBadge projectId={prj.id} />
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <ArcButton variant="secondary" size="sm" aria-haspopup="dialog"
                        onClick={event => onOpenDetails(prj, event.currentTarget)}>
                        Chi tiết dự án
                      </ArcButton>
                      <ArcButton variant="ghost" size="sm" onClick={() => onNavigateDetail(prj.id)}>
                        {prj.status === 'CLOSED' ? <Archive className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                        <span>{prj.status === 'CLOSED' ? 'Tra cứu (BC10)' : 'Tổng quan'}</span>
                      </ArcButton>
                      {isSupervisor && onOpenEditModal && (
                        <ArcButton variant="secondary" size="sm" onClick={() => onOpenEditModal(prj)}
                          aria-label={`Sửa dự án ${prj.code}`}>
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa dự án</span>
                        </ArcButton>
                      )}
                      {closeAction && onOpenCloseModal && (
                        <ArcButton
                          variant="danger"
                          size="sm"
                          title={closeAction}
                          aria-label={closeAction}
                          onClick={() => onOpenCloseModal(prj)}
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </ArcButton>
                      )}
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <TablePagination
        currentPage={1}
        totalPages={1}
        totalItems={filteredProjects.length}
        onPageChange={() => {}}
        unitLabel="dự án"
      />
    </div>
  )
}
