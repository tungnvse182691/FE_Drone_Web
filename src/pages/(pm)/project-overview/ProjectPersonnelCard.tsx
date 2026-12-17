import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import React from 'react'
import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { Icon } from '../../../components/ui/Icon'
import { ProjectMember } from './types'
import { HubProject } from '../projects/types'
import { PrimaryProjectManagerReadDto } from '../../../api/services/personnelService'
import { ProjectMemberDirectory } from './ProjectMemberDirectory'

interface ProjectPersonnelCardProps {
  loading: boolean
  memberError?: string | null
  primaryError?: string | null
  primaryPm?: PrimaryProjectManagerReadDto | null
  includeHistory?: boolean
  onChangeHistory?: (value: boolean) => void
  members: ProjectMember[]
  project: HubProject
  onReloadMembers: () => Promise<boolean>
  showToast?: (msg: string) => void
}

export const ProjectPersonnelCard: React.FC<ProjectPersonnelCardProps> = ({
  members, loading,
  project,
  memberError, primaryError, primaryPm, includeHistory = false, onChangeHistory,
  onReloadMembers,
  showToast = () => {}
}) => {
  const isSupervisor = useAuthStore(state => state.user?.role === RoleCode.SUPERVISOR)
  return (
    <div className="min-w-0 space-y-4">
      <section className="office-panel" aria-labelledby="project-team-heading">
        <div className="section-head"><h2 id="project-team-heading">Cơ cấu nhân sự thực hiện</h2></div>
        {loading && includeHistory ? <p role="status" className="office-filter text-sm text-[var(--text-muted)]">Đang tải nhân sự dự án…</p> : <div className="office-filter space-y-2 text-sm text-[var(--text-secondary)]">
          {primaryError ? <p role="alert" className="text-rose-700">{primaryError}</p> : <p>PM chính: {primaryPm ? primaryPm.displayName || 'Chưa cập nhật tên' : 'Chưa có phân công PM chính'}</p>}
          {primaryPm && !primaryError && <p>Hiệu lực từ {primaryPm.validFrom}{primaryPm.validTo ? ` đến ${primaryPm.validTo}` : ''}</p>}
          {isSupervisor && <label className="flex gap-2"><input type="checkbox" checked={includeHistory} onChange={e => onChangeHistory?.(e.target.checked)} />Xem lịch sử thành viên</label>}
          {isSupervisor && <Link to="/sup/personnel" className="inline-block underline text-[var(--accent-ink)]">Đổi PM chính: Nhân sự → Điều chuyển &amp; Bàn giao dự án</Link>}
          {includeHistory && memberError && <p role="alert" className="text-rose-700">{memberError}</p>}
          {((includeHistory && memberError) || primaryError) && <button type="button" className="underline text-[var(--accent-ink)] cursor-pointer" onClick={() => { void onReloadMembers() }}>Thử lại phân công</button>}
        </div>}
        {/* Personnel List */}
        {isSupervisor && includeHistory && !loading && (members.length === 0 && !memberError ? (
          <div className="py-8 px-4 text-center border border-dashed border-[var(--border)] rounded-xl bg-[var(--surface-subtle)] flex flex-col items-center gap-2.5">
            <Users className="w-8 h-8 text-[var(--text-muted)]" />
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Không có thành viên trong phạm vi truy vấn hiện tại
            </div>
          </div>
        ) : (
          <div role="region" aria-label="Danh sách thành viên" tabIndex={members.length > 3 ? 0 : undefined}
            className="max-h-60 overflow-y-auto overscroll-contain divide-y divide-[var(--border)]">
            <div className="office-column-label office-card-heading"><span className="office-stt">STT</span><span>Thành viên</span></div>
            {members.map((mem, index) => (
              <div
                key={mem.id}
                className="flex min-h-[54px] items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 transition-colors hover:border-[var(--accent-border)]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-xs">{index + 1}</span>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative shrink-0">
                      {mem.avatar ? <img
                        src={mem.avatar}
                        alt={mem.name}
                        className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--surface-raised)] shadow-xs"
                      /> : <span className="w-9 h-9 rounded-full ring-2 ring-[var(--surface-raised)] shadow-xs bg-[var(--surface-muted)] flex items-center justify-center text-xs text-[var(--text-secondary)]">{mem.name.slice(0, 2)}</span>}
                      {mem.is_online && (
                        <span
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-[var(--surface-raised)]"
                          title="Đang trực tuyến"
                        />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="text-xs font-bold text-[var(--foreground)] break-words">{mem.name}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{mem.role_title}</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)] uppercase">
                    {primaryPm?.userId===mem.user_id?'PM CHÍNH':mem.role_code}
                  </span>
                  <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <Icon name="verified_user" size={13} className="text-[var(--accent-ink)]" />
                    <span>{mem.membership_status || 'Chưa cập nhật trạng thái'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </section>
      {!(isSupervisor && includeHistory) && <ProjectMemberDirectory
        projectId={project.id}
        projectName={project.name}
        projectActive={project.status === 'ACTIVE' && project.operationalClosure !== 'CONFIRMED'}
        showToast={showToast}
        onReloadMembers={onReloadMembers}
      />}
    </div>
  )
}
