import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, Users } from 'lucide-react'
import { Icon } from '../../../components/ui/Icon'
import { Pill } from '../../../components/ui/PanelKit'
import { ProjectMember } from './types'

const MEMBERSHIP_STATUS_LABEL: Record<string, { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' }> = {
  ACTIVE: { label: 'Đang hoạt động', tone: 'ok' },
  INACTIVE: { label: 'Ngưng hiệu lực', tone: 'neutral' },
  EXPIRED: { label: 'Hết hiệu lực', tone: 'neutral' },
  REVOKED: { label: 'Đã thu hồi', tone: 'bad' },
}

function formatViDate(value?: string | null): string {
  if (!value) return 'Chưa cập nhật'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value
}
import { HubProject } from '../projects/types'
import { PrimaryProjectManagerReadDto } from '../../../api/services/personnelService'
import { AddProjectMemberModal } from './AddProjectMemberModal'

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
  const canAdd = useAuthStore(state => state.user?.role === RoleCode.PROJECT_MANAGER)
  const today=new Date().toISOString().slice(0,10)
  const currentMembers=members.filter(m=>m.membership_status==='ACTIVE'&&!!m.valid_from&&m.valid_from<=today&&(!m.valid_to||m.valid_to>=today))
  const count=new Set(currentMembers.map(m=>m.user_id||m.id)).size
  const primaryListed=!!primaryPm&&members.some(m=>m.user_id===primaryPm.userId)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)

  return (
    <>
      <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex flex-col gap-4 font-body">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)] opacity-85" />
        
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]" />
              <h2 className="text-base font-bold text-[var(--foreground)] font-headline">
                Cơ cấu nhân sự thực hiện
              </h2>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)]">
              {memberError || currentMembers.some(m=>!m.user_id) ? 'Chưa tải đầy đủ số nhân sự' : `Số nhân sự: ${count}`}
            </span>
            {canAdd && <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-bold transition shadow-2xs cursor-pointer"
              title="Thêm Drone Operator hoặc Repair Crew vào dự án"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Thêm thành viên</span>
            </button>}
          </div>
        </div>

        {loading ? <p role="status" className="text-xs text-[var(--text-muted)]">Đang tải nhân sự dự án…</p> : <div className="text-xs text-[var(--text-secondary)] space-y-2">
          {primaryError ? <p role="alert" className="text-[var(--danger)]">{primaryError}</p> : primaryListed ? null : <p>PM chính: {primaryPm ? primaryPm.displayName || 'Chưa cập nhật tên' : 'Chưa có phân công PM chính'}</p>}
          {primaryPm && !primaryError && <p>Hiệu lực phân công từ <span className="tabular-nums font-medium text-[var(--foreground)]">{formatViDate(primaryPm.validFrom)}</span>{primaryPm.validTo ? <> đến <span className="tabular-nums font-medium text-[var(--foreground)]">{formatViDate(primaryPm.validTo)}</span></> : ''}</p>}
          {isSupervisor && <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeHistory} onChange={e => onChangeHistory?.(e.target.checked)} />Xem lịch sử thành viên</label>}
          {isSupervisor && <Link to="/sup/personnel" className="inline-block underline text-[var(--accent-ink)]">Đổi PM chính tại Nhân sự &amp; Phân quyền</Link>}
          {memberError && <p role="alert" className="text-[var(--danger)]">{memberError}</p>}
          {(memberError || primaryError) && <button type="button" className="underline text-[var(--accent-ink)] cursor-pointer" onClick={() => { void onReloadMembers() }}>Thử lại phân công</button>}
        </div>}
        {/* Personnel List */}
        {!loading && (members.length === 0 && !memberError ? (
          <div className="py-8 px-4 text-center border border-dashed border-[var(--border)] rounded-xl bg-[var(--surface-subtle)] flex flex-col items-center gap-2.5">
            <Users className="w-8 h-8 text-[var(--text-muted)]" />
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Không có thành viên trong phạm vi truy vấn hiện tại
            </div>
          </div>
        ) : (
          <div role="region" aria-label="Danh sách thành viên" tabIndex={members.length > 3 ? 0 : undefined}
            className="max-h-[174px] space-y-1.5 overflow-y-auto overscroll-contain rounded-xl">
            {members.map((mem) => {
              const isPrimary = primaryPm?.userId === mem.user_id
              const st = mem.membership_status ? MEMBERSHIP_STATUS_LABEL[mem.membership_status.toUpperCase()] : undefined
              return (
              <div
                key={mem.id}
                className="flex min-h-[54px] items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 transition-colors hover:border-[var(--accent-border)]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="relative shrink-0">
                    {mem.avatar ? <img
                      src={mem.avatar}
                      alt={mem.name}
                      className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--surface-raised)] shadow-xs"
                    /> : <span className="w-9 h-9 rounded-full ring-2 ring-[var(--surface-raised)] shadow-xs bg-[var(--surface-muted)] flex items-center justify-center text-xs font-semibold text-[var(--text-secondary)]">{mem.name.slice(0, 2)}</span>}
                    {mem.is_online && (
                      <span
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-[var(--surface-raised)]"
                        title="Đang trực tuyến"
                      />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--foreground)] break-words">{mem.name}</span>
                      {isPrimary && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]">
                          PM chính
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">{mem.role_title}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center">
                  <Pill tone={st?.tone ?? 'neutral'}>{st?.label ?? (mem.membership_status || 'Chưa cập nhật')}</Pill>
                </div>
              </div>
              )
            })}
          </div>
        ))}
      </div>

      {/* Modal Thêm Nhân Sự Vào Dự Án */}
      {canAdd && isAddModalOpen && <AddProjectMemberModal
        onClose={() => setIsAddModalOpen(false)}
        projectId={project.id}
        projectName={project.name || project.code || 'Dự án'}
        activeMemberIds={new Set(currentMembers.flatMap(member => member.user_id ? [member.user_id] : []))}
        onMemberAdded={onReloadMembers}
        showToast={showToast}
      />}
    </>
  )
}
