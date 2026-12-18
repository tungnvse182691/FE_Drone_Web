import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { repairWorkflowService, type DefectRepairProfile } from '../../../api/services/repairWorkflowService'
import { useAuthStore } from '../../../store/authStore'
import { repairStateLabel } from '../../(sup)/evidence-closeout/acceptanceLabels'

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

export function DefectRepairProfiles({ profiles, projectId, isSupervisor, loading, incomplete, hideCodes = false }: {
  profiles?: DefectRepairProfile[]
  projectId: string
  isSupervisor?: boolean
  loading?: boolean
  incomplete?: boolean
  hideCodes?: boolean
}) {
  if (loading) return <span role="status">Đang tải hồ sơ sửa chữa…</span>
  if (!profiles || (incomplete && !profiles.length)) return <span>Chưa xác định được tình trạng hồ sơ sửa chữa</span>
  if (!profiles.length) return <span>Chưa có hồ sơ sửa chữa</span>

  return <details className="min-w-0" onClick={event => event.stopPropagation()}>
    <summary className="cursor-pointer text-[var(--warn)]">Hồ sơ sửa chữa ({profiles.length})</summary>
    {incomplete && <p>Chưa đọc được đầy đủ hồ sơ sửa chữa.</p>}
    <ul className="mt-1 space-y-2">
      {profiles.map(profile => <li key={profile.packageId} className="rounded border border-stone-200 bg-white p-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <strong>Gói sửa chữa</strong>
          <Link className="underline text-[var(--warn)]" to={`${isSupervisor ? '/sup' : '/pm'}/proposals?${new URLSearchParams({ projectId, repairPackageId: profile.packageId })}`}>{hideCodes ? 'Mở gói sửa chữa' : 'Mở gói'}</Link>
        </div>
        {profile.items.length ? <ul className="mt-1 space-y-0.5">
          {profile.items.map(item => <li key={item.id}>
            {item.mode === 'Normal' ? (hideCodes ? 'Sửa chữa thông thường' : 'Normal') : item.mode === 'FastTrack' ? (hideCodes ? 'Xử lý nhanh' : 'FastTrack') : 'Luồng chưa xác định'} · {repairStateLabel(item.state)}
          </li>)}
        </ul> : <p className="mt-1">Chưa có hạng mục</p>}
        {profile.allMandatoryResolved === true && <p className="mt-1">Các nghĩa vụ bắt buộc đã giải quyết</p>}
      </li>)}
    </ul>
  </details>
}
