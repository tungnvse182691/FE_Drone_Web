import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { repairWorkflowService, type DefectRepairProfile } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { repairStateLabel } from '../../(sup)/evidence-closeout/acceptanceLabels'
import { defectStatus } from '../fast-track/defectPresentation'

export function useDefectRepairProfiles(projectId?: string) {
  const epoch = useAuthStore(s => s.authEpoch)
  const actor = useAuthStore(s => s.user?.id)
  return useQuery({
    queryKey: ['defect-repair-profiles', epoch, actor, projectId],
    queryFn: ({ signal }) => repairWorkflowService.defectProfiles(projectId!, signal),
    enabled: !!actor && !!projectId,
    staleTime: 0,
    retry: false,
  })
}

export function DefectRepairProfiles({ profiles, projectId, isSupervisor, loading, incomplete }: {
  profiles?: DefectRepairProfile[]
  projectId: string
  isSupervisor?: boolean
  loading?: boolean
  incomplete?: boolean
  hideCodes?: boolean
}) {
  if (loading) return <span role="status" className="text-[11px] text-[var(--text-muted)]">Đang tải hồ sơ sửa chữa…</span>
  if (!profiles || (incomplete && !profiles.length)) return <span className="text-[11px] text-[var(--text-muted)]">Chưa xác định được tình trạng hồ sơ sửa chữa</span>
  if (!profiles.length) return <span className="text-[11px] text-[var(--text-muted)]">Chưa có hồ sơ sửa chữa</span>

  return (
    <div className="min-w-0 space-y-1.5 pt-1" onClick={event => event.stopPropagation()}>
      {incomplete && <p className="text-[11px] text-amber-600 dark:text-amber-300">Chưa đọc được đầy đủ hồ sơ sửa chữa.</p>}
      <ul className="space-y-1.5">
        {profiles.map(profile => (
          <li key={profile.packageId} className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2 text-[11px] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-[var(--foreground)]">Hồ sơ sửa chữa hiện có</strong>
              <Link
                className="font-semibold text-[var(--accent-ink)] underline"
                to={`${isSupervisor ? '/sup' : '/pm'}/proposals?${new URLSearchParams({ projectId, repairPackageId: profile.packageId })}`}
              >
                Mở gói sửa chữa
              </Link>
            </div>
            {profile.items.length ? (
              <ul className="space-y-1 text-[var(--text-secondary)]">
                {profile.items.map(item => {
                  const taskMeta = [
                    item.taskCode ? `Nhiệm vụ ${item.taskCode}` : null,
                    item.assignedCrewName ? `Đội: ${item.assignedCrewName}` : null,
                    item.taskStatus ? defectStatus(item.taskStatus) : null,
                  ].filter(Boolean)
                  return (
                    <li key={item.id} className="space-y-0.5">
                      <div>
                        <span className="font-medium text-[var(--foreground)]">
                          {item.mode === 'Normal' ? 'Sửa chữa thông thường' : item.mode === 'FastTrack' ? 'Xử lý nhanh' : 'Chưa xác định loại'}
                        </span>
                        {' · '}
                        {repairStateLabel(item.state)}
                      </div>
                      {taskMeta.length > 0 && (
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {taskMeta.join(' · ')}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-[var(--text-muted)]">Chưa có hạng mục sửa chữa</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
