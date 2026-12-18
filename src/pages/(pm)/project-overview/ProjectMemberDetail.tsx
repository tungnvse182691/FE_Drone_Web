import { useInfiniteQuery, useQuery, type UseInfiniteQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { pm12InfiniteQueryOptions, type Pm12Session } from '../../../api/pm12'
import { personnelMessage, PersonnelUiError } from '../../../api/services/personnelScreen'
import { projectContactsQuery } from '../../../api/services/projectQueries'
import { PmContact } from '../../../components/ui/PmDetailControls'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { RoleCode } from '../../../types/enums'
import { crewTaskUrl, crewTime, taskKinds, taskStates } from '../field-tasks/crewWorkflow'

export const memberRoleLabels = { PM: 'Chỉ huy trưởng dự án', CREW: 'Đội hiện trường', OPERATOR: 'Người điều khiển bay' }

export interface DirectoryMember {
  membershipId: string
  userId: string
  role: keyof typeof memberRoleLabels
  displayName?: string | null
  validFrom?: string
  validTo?: string | null
  status?: string | null
}

export type MemberDetailView = 'contact' | 'assignments'

interface MemberScope {
  member: DirectoryMember
  projectId: string
  session: Pm12Session
}

interface DetailProps extends MemberScope {
  view: MemberDetailView
  open: boolean
  onClose: () => void
  restoreFocus: () => void
  projectName: string
}

export function memberAssignmentAction(viewer: string, role: DirectoryMember['role']) {
  if (role === 'CREW' && (viewer === RoleCode.PROJECT_MANAGER || viewer === RoleCode.SUPERVISOR)) return 'Xem nhiệm vụ'
  if (role === 'OPERATOR' && viewer === RoleCode.PROJECT_MANAGER) return 'Xem chuyến bay'
}

export function ProjectMemberDetail({ view, open, onClose, restoreFocus, projectName, ...scope }: DetailProps) {
  const { member, session } = scope
  const assignments = memberAssignmentAction(session[2], member.role)
  if (view === 'assignments' && !assignments) return null
  const name = member.displayName?.trim() || 'Chưa cập nhật tên'
  const context = `${projectName} · ${memberRoleLabels[member.role]}`
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose() }}>
    <DialogContent className="team-member-dialog" title={view === 'contact' ? 'Liên hệ thành viên' : assignments!}
      description={view === 'contact' ? context : `${name} · ${context}`}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {view === 'contact' ? <MemberContact {...scope} name={name} />
          : member.role === 'CREW' ? <CrewAssignments {...scope} /> : <OperatorAssignments {...scope} />}
      </div>
    </DialogContent>
  </Dialog>
}

const sameId = (actual: string | null | undefined, expected: string) =>
  actual?.toLowerCase() === expected.toLowerCase()

function MemberContact({ member, projectId, session, name }: MemberScope & { name: string }) {
  const query = useQuery({
    ...projectContactsQuery(session, projectId),
    retry: false,
    select: contacts => contacts.find(contact =>
      sameId(contact.membershipId, member.membershipId) && sameId(contact.userId, member.userId)) ?? null,
  })

  if (query.isPending) return <p role="status">Đang tải thông tin liên hệ…</p>
  if (query.isError) return <ErrorState title="Không tải được thông tin liên hệ"
    message={personnelMessage(query.error)} onRetry={() => { void query.refetch() }} />
  if (!query.data) return <p>Chưa có thông tin liên hệ của thành viên này trong dự án.</p>
  return <div className="team-contact">
    <PmContact name={name} email={query.data.email} phone={query.data.phoneNumber} />
  </div>
}

interface Assignment {
  id: string
  label: string
  state: string
  note?: string
  path?: string
}

const isTaskId = (value?: string | null): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  && value !== '00000000-0000-0000-0000-000000000000'

function CrewAssignments({ member, projectId, session }: MemberScope) {
  const basePath = session[2] === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  // Operations tasks use the Crew account's user ID.
  const crewId = member.userId
  const query = useInfiniteQuery({
    ...pm12InfiniteQueryOptions(session, 'SearchOperationsTasks', { projectId, crewId, limit: 20 }),
    select: data => data.pages.flatMap(page => (page.items ?? []).map(task => {
      if (!isTaskId(task.taskId) || !sameId(task.projectId, projectId) || !sameId(task.crewId, crewId)) {
        throw new PersonnelUiError('Nhiệm vụ trả về không khớp với dự án hoặc thành viên đã chọn.')
      }
      return {
        id: task.taskId,
        label: [taskKinds[task.kind ?? ''] ?? 'Nhiệm vụ hiện trường', task.taskCode].filter(Boolean).join(' · '),
        state: taskStates[task.state ?? ''] ?? 'Chưa cập nhật',
        note: task.dueAt ? `Hạn ${crewTime(task.dueAt)}` : undefined,
        path: crewTaskUrl(projectId, task.taskId, basePath),
      }
    })),
  })
  return <AssignmentList query={query} subject="nhiệm vụ" />
}

const flightStates: Record<string, string> = { OFFERED: 'Đã giao', ACCEPTED: 'Đã nhận', DECLINED: 'Đã từ chối' }

function OperatorAssignments({ member, projectId, session }: MemberScope) {
  const query = useInfiniteQuery({
    ...pm12InfiniteQueryOptions(session, 'searchProjectDroneMissions', { projectId, operatorId: member.userId, limit: 20 }),
    select: data => data.pages.flatMap(page => (page.items ?? []).map(mission => {
      if (!mission.missionId || !sameId(mission.projectId, projectId) || !sameId(mission.operatorId, member.userId)) {
        throw new PersonnelUiError('Chuyến bay trả về không khớp với dự án hoặc thành viên đã chọn.')
      }
      return {
        id: mission.missionId,
        label: ['Chuyến bay', mission.missionCode].filter(Boolean).join(' · '),
        state: flightStates[mission.state ?? ''] ?? 'Chưa cập nhật',
        note: mission.needsSupplement ? 'Cần bổ sung' : undefined,
        path: `/pm/drone-mission/${encodeURIComponent(mission.missionId)}?` + new URLSearchParams({ mode: 'b6', projectId }),
      }
    })),
  })
  return <AssignmentList query={query} subject="chuyến bay" />
}

function AssignmentList({ query, subject }: { query: UseInfiniteQueryResult<Assignment[]>; subject: string }) {
  if (query.isPending) return <p role="status">Đang tải {subject}…</p>
  if (query.isError && !query.isFetchNextPageError) return <ErrorState title={`Không tải được ${subject}`}
    message={personnelMessage(query.error)} onRetry={() => { void query.refetch() }} />
  const rows = [...new Map(query.data?.map(row => [row.id, row])).values()]
  if (!rows.length && !query.hasNextPage) return <p>Không có {subject} được giao trong dự án này.</p>

  return <div className="space-y-3">
    <ul className="divide-y divide-[var(--line)]" aria-label={`Danh sách ${subject}`}>
      {rows.map((row, index) => <li key={row.id} className="flex items-start gap-3 py-2">
        <span className="shrink-0 font-mono text-[var(--muted)]">{index + 1}</span>
        <div className="min-w-0">
          {row.path ? <Link className="rg-link font-semibold" to={row.path}>{row.label}</Link>
            : <p className="font-semibold">{row.label}</p>}
          <p>{row.state}</p>
          {row.note && <p className="text-[var(--muted)]">{row.note}</p>}
        </div>
      </li>)}
    </ul>
    {query.isFetchNextPageError && <ErrorState title={`Không tải thêm được ${subject}`}
      message={personnelMessage(query.error)} onRetry={() => { void query.fetchNextPage() }} />}
    {query.hasNextPage && !query.isFetchNextPageError && <Button type="button" size="sm" variant="secondary"
      loading={query.isFetchingNextPage} disabled={query.isFetching}
      onClick={() => { void query.fetchNextPage() }}>Tải thêm {subject}</Button>}
  </div>
}
