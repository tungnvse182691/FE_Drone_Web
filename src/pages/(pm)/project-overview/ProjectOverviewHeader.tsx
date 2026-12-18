import React from 'react'
import { Lock } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { HubProject } from '../projects/types'
import { projectClosureAction } from '../projects/projectClosureQuery'
import type { GeometrySubmission } from '../../../api/services/geometrySubmissionService'

interface ProjectOverviewHeaderProps {
  submission?: GeometrySubmission | null
  submissionLoading?: boolean
  submissionError?: string
  submissionReady?: boolean
  onRetrySubmission?: () => void
  project: HubProject
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
  onCloseProject?: () => void
}

export const ProjectOverviewHeader: React.FC<ProjectOverviewHeaderProps> = ({
  submission,
  submissionLoading = false,
  submissionError = '',
  submissionReady = false,
  onRetrySubmission,
  project,
  basePath,
  isSupervisor,
  onNavigate,
  onCloseProject,
}) => {
  const closeAction = isSupervisor && onCloseProject && projectClosureAction(project)
  const dossierPath =
    `${basePath}/projects/${project.id}/alignment` +
    (submission?.status === 'CONFIRMED' && submission.roadSectionId && submission.confirmedRouteVersionId
      ? `?${new URLSearchParams({
          draftId: submission.draftId,
          roadSectionId: submission.roadSectionId!,
          routeVersionId: submission.confirmedRouteVersionId!,
        })}`
      : '')

  return (
    <section className="office-panel project-dossier">
      <div className="section-head">
        <h2>Tuyến và hình học</h2>
        {closeAction && (
          <ArcButton type="button" variant="danger" size="sm" onClick={onCloseProject}>
            <Lock size={16} aria-hidden="true" /> {closeAction}
          </ArcButton>
        )}
      </div>
      <div className="office-project-stack office-filter">
        {project.status === 'CLOSED' && (
          <dl className="project-summary">
            <div><dt>Người đóng</dt><dd>{project.closed_by || 'Chưa cập nhật'}</dd></div>
            <div><dt>Ngày đóng</dt><dd>{project.closed_at
              ? new Date(project.closed_at).toLocaleDateString('vi-VN') : 'Chưa cập nhật'}</dd></div>
            {project.closed_reason && <div><dt>Kết luận</dt><dd>{project.closed_reason}</dd></div>}
            {project.retention_until && <div><dt>Hạn lưu trữ</dt><dd>{project.retention_until}</dd></div>}
          </dl>
        )}
        {project.status === 'RESTRICTED' && <p>Dự án đang tạm dừng vận hành</p>}
          <p role="status">
            {submissionLoading
              ? 'Đang đọc hồ sơ tuyến từ máy chủ…'
              : submissionError ||
                (submission?.status === 'CONFIRMED'
                  ? 'Hình học đã xác nhận. PM quản lý và công bố phân đoạn.'
                  : submission?.status === 'REJECTED'
                  ? ['Đã từ chối', submission.currentReview?.number, submission.currentReview?.rejectionReason].filter(Boolean).join(' · ')
                  : submission?.status === 'SUBMITTED'
                  ? 'Đã trình — chờ Giám sát xác nhận hình học.'
                  : project.server_facts?.routes.length
                  ? 'Chưa có hồ sơ trình; tim tuyến hiện hành vẫn được đọc từ server.'
                  : 'Chưa có hồ sơ trình')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {submissionError && (
              <ArcButton type="button" variant="secondary" size="sm" onClick={onRetrySubmission}>
                Thử lại hồ sơ tuyến
              </ArcButton>
            )}
            {submission && !submissionLoading && !submissionError && (
              <ArcButton type="button" variant="primary" size="sm" onClick={() => onNavigate(dossierPath)}>
                Xem hồ sơ tuyến
              </ArcButton>
            )}
            {!submission && submissionReady && !isSupervisor && (
              <ArcButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
              >
                Thiết lập tim tuyến
              </ArcButton>
            )}
          </div>
      </div>
    </section>
  )
}
