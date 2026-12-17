import { Pill } from '../../../components/ui/PanelKit'
import { Button as ArcButton } from '@/components/arc/button/button'
import { warrantyStatus } from './warrantyStatus'
import React from 'react'
import { LegalHoldProject } from '../../../types/domain'
import { retentionService } from '../../../api/services/retentionService'

export interface LegalHoldCardProps {
  legalHoldProjects: LegalHoldProject[]
  isSupervisor: boolean
  handleToggleLegalHold: (projectId: string) => void
  onOpenLegalHoldModal?: (project: LegalHoldProject, create?: boolean) => void
  onViewProjectDetail?: (project: LegalHoldProject) => void
}

export const LegalHoldCard: React.FC<LegalHoldCardProps> = ({
  legalHoldProjects,
  isSupervisor,
  handleToggleLegalHold,
  onOpenLegalHoldModal,
  onViewProjectDetail
}) => {
  return (
    <section className="office-support-panel" aria-labelledby="legal-hold-projects-title">
      <div className="office-support-head"><h2 id="legal-hold-projects-title">Hồ sơ lưu trữ</h2></div>
      {legalHoldProjects.length === 0 ? (
        <p className="office-support-empty">Chưa có hồ sơ trong phạm vi dự án này.</p>
      ) : (
        <>
          <div className="office-support-row office-support-columns" aria-hidden="true">
            <span>STT</span><span>Dự án / Bảo hành</span><span>Trạng thái và thao tác</span>
          </div>
          <ol>
            {legalHoldProjects.map((project, index) => {
              let pending = false
              try { pending = !!retentionService.pendingLegalHold(project.project_id) } catch { pending = isSupervisor }
              const status = project.is_legal_hold
                ? 'Đang phong tỏa'
                : project.hold_read_error ? 'Không đọc được lệnh' : 'Chưa xác định'
              return (
                <li className="office-support-row" key={project.project_id}>
                  <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
                  <div>
                    <strong className="office-support-title">{project.project_name}</strong>
                    <div className="office-support-meta">
                      {project.project_code && <span className="office-support-code">{project.project_code}</span>}
                      {project.warranty_end_iso && <span>Bảo hành đến {project.warranty_end_date}</span>}
                      <span>{warrantyStatus(project.warranty_end_iso)}</span>
                    </div>
                  </div>
                  <div className="office-support-actions">
                    <Pill tone={project.is_legal_hold ? 'bad' : project.hold_read_error ? 'warn' : 'neutral'}>
                      {status}
                      {project.is_legal_hold && project.hold_read_error && ' · Có lệnh chưa đọc được'}
                    </Pill>
                    {onViewProjectDetail && (
                      <ArcButton type="button" size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => onViewProjectDetail(project)}>
                        Xem hồ sơ
                      </ArcButton>
                    )}
                    {isSupervisor && (
                      <>
                        <ArcButton
                          type="button" size="sm" variant="secondary"
                          aria-haspopup="dialog" onClick={() => onOpenLegalHoldModal ? onOpenLegalHoldModal(project) : handleToggleLegalHold(project.project_id)}
                        >
                          {pending ? 'Đối chiếu yêu cầu' : project.is_legal_hold ? 'Giải tỏa lệnh' : 'Thiết lập phong tỏa'}
                        </ArcButton>
                        {project.is_legal_hold && !pending && onOpenLegalHoldModal && (
                          <ArcButton type="button" size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => onOpenLegalHoldModal(project, true)}>
                            Thêm lệnh
                          </ArcButton>
                        )}
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
