import { useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, UserPlus } from 'lucide-react'
import { pm12InfiniteQueryOptions, selectPm12Session, type Pm12Response } from '../../../api/pm12'
import { personnelMessage } from '../../../api/services/personnelScreen'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { Button } from '@/components/arc/button/button'
import { AddProjectMemberModal } from './AddProjectMemberModal'
import { ProjectMemberDetail, memberAssignmentAction, memberRoleLabels as roles, type DirectoryMember, type MemberDetailView } from './ProjectMemberDetail'

type MemberRole = keyof typeof roles

interface Props {
  projectId: string
  projectName: string
  projectActive: boolean
  onReloadMembers?: () => Promise<boolean>
  showToast: (message: string) => void
}

export function ProjectMemberDirectory(props: Props) {
  const session = useAuthStore(useShallow(selectPm12Session))
  return session && <MemberDirectory key={JSON.stringify([...session, props.projectId])} {...props} session={session} />
}

function MemberDirectory({
  projectId, projectName, projectActive, onReloadMembers, showToast, session,
}: Props & { session: NonNullable<ReturnType<typeof selectPm12Session>> }) {
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<MemberRole | ''>('')
  const [adding, setAdding] = useState(false)
  const [detail, setDetail] = useState<{ member: DirectoryMember; view: MemberDetailView }>()
  const [detailOpen, setDetailOpen] = useState(false)
  const detailTrigger = useRef<HTMLButtonElement>(null)
  const scope = pm12InfiniteQueryOptions(session, 'ListOperationsProjectMembers', {
    projectId, search, role: role || undefined, limit: 20,
  })
  const query = useInfiniteQuery({ ...scope, select: selectMembers })
  const rows = query.data ?? []
  const failed = query.isError && !query.isFetchNextPageError
  const canAdd = session[2] === RoleCode.PROJECT_MANAGER && projectActive && query.isSuccess

  function showDetail(trigger: HTMLButtonElement, member: DirectoryMember, view: MemberDetailView) {
    detailTrigger.current = trigger
    setDetail({ member, view })
    setDetailOpen(true)
  }

  async function refresh() {
    const queryKey = scope.queryKey.slice(0, -1)
    await client.cancelQueries({ queryKey })
    await client.invalidateQueries({ queryKey, refetchType: 'none' })
    void client.invalidateQueries({ predicate: ({ queryKey: key }) =>
      (key[0] === 'pm12' && key[4] === 'W40' && key[6] === `/projects/${projectId}/assignees`) ||
      (key[0] === 'field-action-crews' && key[4] === projectId),
    })
    void onReloadMembers?.().catch(() => undefined)
    const result = await query.refetch()
    return result.isSuccess
  }

  return (
    <section className="office-panel office-staff" aria-label="Danh bạ dự án">
      <div className="section-head">
        <h2>Danh bạ dự án</h2>
        {canAdd && <Button type="button" size="sm" onClick={() => setAdding(true)}>
          <UserPlus size={16} aria-hidden="true" /> Thêm thành viên
        </Button>}
      </div>
      <div className="office-line office-filter">
        <input type="search" maxLength={255} className="rg-field min-w-0 flex-1 basis-48"
          aria-label="Tìm nhân sự dự án" placeholder="Tìm theo tên thành viên"
          value={search} onChange={event => setSearch(event.target.value)} />
        <select className="rg-field max-w-full" aria-label="Vai trò thành viên"
          value={role} onChange={event => setRole(event.target.value as MemberRole | '')}>
          <option value="">Tất cả vai trò</option>
          <option value="CREW">{roles.CREW}</option>
          <option value="OPERATOR">{roles.OPERATOR}</option>
        </select>
        <Button type="button" size="sm" variant="secondary" disabled={!search && !role}
          onClick={() => { setSearch(''); setRole('') }}>Đặt lại</Button>
      </div>
      {query.isPending && <p role="status" className="text-sm">Đang tải danh bạ dự án…</p>}
      {failed && <ErrorState title="Không tải được danh bạ dự án"
        message={personnelMessage(query.error)} onRetry={() => { void query.refetch() }} />}
      {!query.isPending && !query.isError && rows.length === 0 && <EmptyState embedded title="Không có thành viên phù hợp" />}
      {!failed && rows.length > 0 && (
        <>
          <div aria-hidden="true" className="office-staff-columns office-column-label">
            <span className="office-stt">STT</span><span>Thành viên</span><span className="office-staff-role">Vai trò</span>
            <span>Trạng thái</span>
          </div>
          <ul aria-label="Thành viên hiện hành">
            {rows.map((row, index) => {
              const name = row.displayName?.trim() || 'Chưa cập nhật tên'
              const initials = row.displayName?.trim().split(/\s+/).slice(-2).map(word => word[0]).join('')
              const assignment = memberAssignmentAction(session[2], row.role)
              return <li key={row.membershipId}>
                <details>
                  <summary className="office-staff-columns">
                    <span className="office-stt font-mono" aria-label={`Số thứ tự ${index + 1}`}>{index + 1}</span>
                    <span className="office-person">
                      {initials && <span aria-hidden="true" className="office-person-initials uppercase">{initials}</span>}
                      <strong>{name}</strong>
                    </span>
                    <span className={`office-staff-role w-fit max-w-full rounded-full px-2 py-1 text-xs font-medium ${row.role === 'CREW'
                      ? 'bg-emerald-500/10 text-[var(--success)]'
                      : 'bg-sky-500/10 text-[var(--info)]'}`}>{roles[row.role]}</span>
                    <span className={`office-membership ${row.status === 'ACTIVE' ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}`}>
                      {row.status === 'ACTIVE' ? 'Đang tham gia' : 'Chưa cập nhật'}
                    </span>
                    <ChevronDown aria-hidden="true" size={16} />
                  </summary>
                  <div className="office-line office-member-actions">
                    <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                      onClick={event => showDetail(event.currentTarget, row, 'contact')}>Liên hệ</Button>
                    {assignment && <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
                      onClick={event => showDetail(event.currentTarget, row, 'assignments')}>{assignment}</Button>}
                  </div>
                </details>
              </li>
            })}
          </ul>
        </>
      )}
      {query.isFetchNextPageError && <p role="alert" className="px-3 py-2 text-sm">{personnelMessage(query.error)}</p>}
      {!failed && query.hasNextPage && <div className="p-3">
        <Button type="button" size="sm" variant="secondary" loading={query.isFetchingNextPage}
          disabled={query.isFetching} onClick={() => { void query.fetchNextPage() }}>
          {query.isFetchNextPageError ? 'Thử tải tiếp' : 'Tải thêm'}
        </Button>
      </div>}
      {detail && <ProjectMemberDetail {...detail} open={detailOpen} onClose={() => setDetailOpen(false)}
        restoreFocus={() => detailTrigger.current?.focus()} projectId={projectId} projectName={projectName} session={session} />}
      {adding && session[2] === RoleCode.PROJECT_MANAGER && projectActive && <AddProjectMemberModal
        onClose={() => setAdding(false)}
        projectId={projectId}
        projectName={projectName}
        activeMemberIds={new Set(rows.flatMap(row => row.userId ? [row.userId] : []))}
        onMemberAdded={refresh}
        showToast={showToast}
      />}
    </section>
  )
}

function selectMembers(data: { pages: Pm12Response<'ListOperationsProjectMembers'>[] }) {
  const rows = (data.pages ?? []).flatMap(page => page.items ?? [])
  const members = new Map<string, DirectoryMember>()
  for (const { membershipId, userId, role, displayName, status } of rows) {
    if (!membershipId || !userId || (role !== 'CREW' && role !== 'OPERATOR')) {
      throw new Error('Danh bạ dự án trả thiếu định danh hoặc sai vai trò.')
    }
    members.set(membershipId, { membershipId, userId, role, displayName, status })
  }
  return [...members.values()]
}
