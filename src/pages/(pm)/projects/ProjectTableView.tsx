import React from 'react'
import { Archive, ExternalLink, Lock, MapPin, Pencil } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { TableCellTitle } from '../../../components/ui/DataTable'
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
    <div className="office-scroll-table" role="region" aria-labelledby="catalog-table-heading" tabIndex={0}>
      <table className="rg-table office-project-table">
        <thead className="office-column-label">
          <tr>
            <th scope="col" className="office-stt">STT</th>
            <th scope="col">Dự án</th>
            <th scope="col">Tuyến</th>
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
              <td className="office-stt font-mono">{idx + 1}</td>
              <td>
                <TableCellTitle
                  title={prj.name}
                  onClick={() => onNavigateDetail(prj.id)}
                  meta={
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span className="office-short-label">{prj.code}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 inline" />
                        {prj.region || prj.location_detail || 'Chưa thiết lập địa bàn'}
                      </span>
                    </span>
                  }
                />
              </td>
              <td className="office-project-station">{prj.stationing_text || 'Chưa có lý trình'}</td>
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
                      <span>Sửa</span>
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
  )
}
