import { Link } from 'react-router-dom'
import { useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { ChevronDown, Search, UserPlus } from 'lucide-react'
import { pm12InfiniteQueryOptions, selectPm12Session, type Pm12Response } from '../../../api/pm12'
import { personnelMessage } from '../../../api/services/personnelScreen'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { Button } from '@/components/arc/button/button'
import './projectTeam.css'
import { AddProjectMemberModal } from './AddProjectMemberModal'
import { ProjectMemberDetail, memberAssignmentAction, memberRoleLabels as roles, type DirectoryMember, type MemberDetailView } from './ProjectMemberDetail'

type MemberRole = keyof typeof roles

interface Props {
  projectId: string
  projectName: string
  projectActive: boolean
  view?: 'operations' | 'memberships'
  onReloadMembers?: () => Promise<boolean>
  showToast: (message: string) => void
}

export function ProjectMemberDirectory(props: Props) {
  const session = useAuthStore(useShallow(selectPm12Session))
  return session && <MemberDirectory key={JSON.stringify([...session, props.projectId])} {...props} session={session} />
}

function MemberDirectory({
  projectId, projectName, projectActive, view = 'operations', onReloadMembers, showToast, session,
}: Props & { session: NonNullable<ReturnType<typeof selectPm12Session>> }) {
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<MemberRole | ''>('')
  const [sort, setSort] = useState<'' | 'name'>('')
  const [adding, setAdding] = useState(false)
  const [detail, setDetail] = useState<{ member: DirectoryMember; view: MemberDetailView }>()
  const [detailOpen, setDetailOpen] = useState(false)
  const detailTrigger = useRef<HTMLButtonElement>(null)
  const memberships = view === 'memberships'
  const operation = memberships ? 'ListProjectMembers' : 'ListOperationsProjectMembers'
  const filters = { projectId, search, role: role || undefined, limit: 20, sort: memberships && sort ? sort : undefined }
  const scope = pm12InfiniteQueryOptions(session, operation, filters)
  const query = useInfiniteQuery({ ...scope, gcTime: 0, select: selectMembers })
  const denied = isAxiosError(query.error) && [401, 403, 404].includes(query.error.response?.status ?? 0)
  const failed = query.isError && (!query.isFetchNextPageError || denied)
  const rows = failed ? [] : query.data ?? []
  const canAdd = session[2] === RoleCode.PROJECT_MANAGER && projectActive && query.isSuccess

  function showDetail(trigger: HTMLButtonElement, member: DirectoryMember, view: MemberDetailView) {
    detailTrigger.current = trigger
    setDetail({ member, view })
    setDetailOpen(true)
  }

  async function refresh() {
    const queryKey = scope.queryKey.slice(0, -1)
    void client.invalidateQueries({ predicate: ({ queryKey: key }) =>
      (key[0] === 'pm12' && key[4] === 'W40' && key[6] === `/projects/${projectId}/assignees`) ||
      (key[0] === 'field-action-crews' && key[4] === projectId),
    })
    void onReloadMembers?.().catch(() => undefined)
    try {
      await client.resetQueries({ queryKey }, { throwOnError: true })
      return true
    } catch {
      return false
    }
  }

  function actions(row: DirectoryMember) {
    const assignment = !memberships || row.status === 'ACTIVE' ? memberAssignmentAction(session[2], row.role) : undefined
    return <div className="office-line team-actions">
      <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
        onClick={event => showDetail(event.currentTarget, row, 'contact')}>Liên hệ</Button>
      {assignment && <Button type="button" size="sm" variant="secondary" aria-haspopup="dialog"
        onClick={event => showDetail(event.currentTarget, row, 'assignments')}>{assignment}</Button>}
    </div>
  }

  return (
    <div className="office-project-stack">
      <section className="office-panel office-staff" aria-label="Danh bạ dự án">
        <div className="section-head">
          <h2>Danh bạ dự án</h2>
          {memberships && <Link className="btn" to={'/sup/projects/' + encodeURIComponent(projectId)}>Hồ sơ dự án</Link>}
          {canAdd && <Button type="button" size="sm" onClick={() => setAdding(true)}>
            <UserPlus size={16} aria-hidden="true" /> Thêm thành viên
          </Button>}
        </div>
        <div className="office-line office-member-filters team-toolbar">
          <label className="office-member-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" maxLength={255} className="ux-field w-full min-w-0"
              aria-label="Tìm nhân sự dự án" placeholder="Tìm theo tên thành viên"
              value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <select className="ux-field max-w-full" aria-label="Vai trò thành viên"
            value={role} onChange={event => setRole(event.target.value as MemberRole | '')}>
            <option value="">Tất cả vai trò</option>
            {memberships && <option value="PM">{roles.PM}</option>}
            <option value="CREW">{roles.CREW}</option>
            <option value="OPERATOR">{roles.OPERATOR}</option>
          </select>
          {memberships && <select className="ux-field max-w-full" aria-label="Sắp xếp thành viên"
            value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
            <option value="">Thứ tự mặc định</option>
            <option value="name">Tên thành viên A–Z</option>
          </select>}
          <Button type="button" size="sm" variant="secondary" disabled={!search && !role && !sort}
            onClick={() => { setSearch(''); setRole(''); setSort('') }}>Đặt lại</Button>
        </div>
        {query.isPending && <p role="status" className="text-sm">Đang tải danh bạ dự án…</p>}
        {failed && <ErrorState title="Không tải được danh bạ dự án"
          message={personnelMessage(query.error)} onRetry={() => { void client.resetQueries({ queryKey: scope.queryKey, exact: true }) }} />}
        {!query.isPending && !query.isError && rows.length === 0 && <EmptyState embedded title="Không có thành viên phù hợp" />}
        {!failed && rows.length > 0 && memberships && (
          <table className="team-memberships" aria-label="Thành viên hiện hành">
            <thead><tr>
              <th className="pm-stt">STT</th><th>Họ tên</th><th>Vai trò</th>
              <th>Hiệu lực từ</th><th>Kết thúc</th><th>Trạng thái</th><th>Thao tác</th>
            </tr></thead>
            <tbody>{rows.map((row, index) => (
              <tr key={row.membershipId}>
                <td className="pm-stt">{index + 1}</td>
                <th scope="row">{row.displayName?.trim() || 'Chưa cập nhật tên'}</th>
                <td>{roles[row.role]}</td>
                <td>{memberDate(row.validFrom)}</td><td>{memberDate(row.validTo)}</td>
                <td>{row.status === 'ACTIVE' ? <span className="team-active">Hiện hành</span> : 'Chưa cập nhật'}</td>
                <td>{actions(row)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {!failed && rows.length > 0 && !memberships && (
          <>
            <div aria-hidden="true" className="office-staff-columns office-column-label">
              <span className="office-stt pm-stt">STT</span><span>Thành viên</span><span className="office-staff-role">Vai trò</span>
              <span>Trạng thái</span>
            </div>
            <ul key={JSON.stringify([search, role, sort])} aria-label="Thành viên hiện hành">
              {rows.map((row, index) => {
                const name = row.displayName?.trim() || 'Chưa cập nhật tên'
                const initials = row.displayName?.trim().split(/\s+/).slice(-2).map(word => word[0]).join('')
                return <li key={row.membershipId}>
                  <details open={index === 0}>
                    <summary className="office-staff-columns">
                      <span className="office-stt pm-stt" aria-label={`Số thứ tự ${index + 1}`}>{index + 1}</span>
                      <span className="office-person">
                        {initials && <span aria-hidden="true" className="office-person-initials uppercase">{initials}</span>}
                        <strong>{name}</strong>
                      </span>
                      <span className={`office-staff-role w-fit max-w-full rounded-full px-2 py-1 text-xs font-medium ${row.role === 'PM' ? 'bg-[var(--soft)] text-[var(--muted)]' : row.role === 'CREW'
                        ? 'bg-emerald-500/10 text-[var(--good)]'
                        : 'bg-sky-500/10 text-[var(--info)]'}`}>{roles[row.role]}</span>
                      <span className={`office-membership ${row.status === 'ACTIVE' ? 'text-[var(--good)]' : 'text-[var(--muted)]'}`}>
                        {row.status === 'ACTIVE' ? 'Đang tham gia' : 'Chưa cập nhật'}
                      </span>
                      <ChevronDown aria-hidden="true" size={16} />
                    </summary>
                    <div className="office-member-actions team-expanded">
                      <span>{projectName}</span>
                      {actions(row)}
                    </div>
                  </details>
                </li>
              })}
            </ul>
          </>
        )}
        {!failed && query.isFetchNextPageError && <p role="alert" className="px-3 py-2 text-sm">{personnelMessage(query.error)}</p>}
        {!failed && query.hasNextPage && <div className="p-3">
          <Button type="button" size="sm" variant="secondary" loading={query.isFetchingNextPage}
            disabled={query.isFetching} onClick={() => { void query.fetchNextPage() }}>
            {query.isFetchNextPageError ? 'Thử tải tiếp' : 'Tải thêm'}
          </Button>
        </div>}
        {!failed && detail && <ProjectMemberDetail {...detail} open={detailOpen} onClose={() => setDetailOpen(false)}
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
    </div>
  )
}

function selectMembers(data: { pages: Pm12Response<'ListProjectMembers'>[] }) {
  const rows = (data.pages ?? []).flatMap(page => page.items ?? [])
  const members = new Map<string, DirectoryMember>()
  for (const { membershipId, userId, role, displayName, status, validFrom, validTo } of rows) {
    if (!membershipId || !userId || (role !== 'CREW' && role !== 'OPERATOR' && role !== 'PM')) {
      throw new Error('Danh bạ dự án trả thiếu định danh hoặc sai vai trò.')
    }
    members.set(membershipId, { membershipId, userId, role, displayName, status, validFrom, validTo })
  }
  return [...members.values()]
}

function memberDate(value?: string | null) {
  return value?.split('-').reverse().join('/') || '—'
}
