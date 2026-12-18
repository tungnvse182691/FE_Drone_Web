import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { crewProblem, type CrewCommand, type RouteReservation } from '../../../api/services/crewTaskService'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { useAuthStore } from '../../../store/authStore'

export const crewPanel = 'panel pad stack'
export const crewInput = 'crew-input'
export const taskStates: Record<string, string> = {
  DRAFT: 'Chưa giao', OFFERED: 'Chờ nhận', AWAITING_REPLACEMENT: 'Chờ đổi đội', ACCEPTED: 'Đã nhận',
  SUBMITTED: 'Đã nộp', COMPLETED: 'Đã hoàn tất', CLOSED: 'Đã đóng',
}
// Some imported tasks carry a machine-generated KIND ? CODE placeholder.
export function crewTitle(task: { title?: string | null; taskCode?: string | null; kind: string }) {
  return task.taskCode && task.title === task.kind + ' ? ' + task.taskCode ? undefined : task.title?.trim()
}

export const taskKinds: Record<string, string> = { MEASURE: 'Đo hư hỏng', FIELD: 'Xác minh hiện trường', SURVEY: 'Khảo sát', NORMAL: 'Sửa theo kế hoạch' }
export const crewTime = (value?: string | null) => value
  ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  : 'Chưa ghi nhận'

export const crewDeadline = (value?: string | null) => value
  ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
  : 'Chưa ghi nhận'

export const crewRevisionLabel = (revisionId: string, revisionNo?: number | null) =>
  revisionNo == null ? revisionId : 'V' + revisionNo

export const crewTaskUrl = (projectId: string, crewTaskId?: string, basePath: '/pm' | '/sup' = '/pm') =>
  basePath + '/field-tasks?' + new URLSearchParams({ projectId, ...(crewTaskId && { crewTaskId }) })

export const crewPolicyUrl = (projectId: string, query: { draftId?: string; revisionId?: string; policyMode?: 'edit' } = {}) =>
  '/pm/field-tasks?' + new URLSearchParams({ view: 'policy', ...(projectId && { projectId }), ...query })

export function CrewPolicyLink({ projectId, revisionId, children }: { projectId: string; revisionId?: string; children: string }) {
  const { pathname, search } = useLocation()
  return <Link className="btn" to={crewPolicyUrl(projectId, revisionId ? { revisionId } : {})}
    state={{ crewPolicyBack: pathname + search }}>{children}</Link>
}

export function routeName(route: RouteReservation) {
  return route.sections?.map(section => section.name || section.code).filter(Boolean).join(' · ') || route.routeId
}

export function routeHolders(route: RouteReservation) {
  const holders = new Map((route.holds ?? []).map(hold => [hold.taskId, hold.taskCode]))
  if (route.heldByTaskId) holders.set(route.heldByTaskId, route.heldByTaskCode || holders.get(route.heldByTaskId))
  return Array.from(holders, ([taskId, taskCode]) => ({ taskId, taskCode }))
}

export function CrewError({ error, retry, projectId, basePath = '/pm' }: { error: unknown; retry?: () => void; projectId?: string; basePath?: '/pm' | '/sup' }) {
  if (!error) return null
  const problem = crewProblem(error)
  return <div role="alert" className="space-y-2 rounded-lg border border-[var(--line)] p-3">
    <p>{problem.message}</p>
    {problem.issues.some(issue => !issue.defectId) && <ul className="list-disc ps-5">
      {problem.issues.filter(issue => !issue.defectId).map((issue, index) => <li key={index}>{issue.section} · {issue.field} · {issue.reason}</li>)}
    </ul>}
    {problem.holder && projectId && <Link className="btn" to={crewTaskUrl(projectId, problem.holder, basePath)}>
      {problem.holderCode ? <>Việc <span className="mono">{problem.holderCode}</span> giữ tuyến</> : 'Xem công việc giữ tuyến'}
    </Link>}
    {retry && <button className="btn" type="button" onClick={retry}>Đọc lại dữ liệu</button>}
  </div>
}

export function useCrewProjects(projectId: string) {
  const user = useAuthStore(state => state.user)
  const epoch = useAuthStore(state => state.authEpoch)
  const catalog = useQuery({ ...projectCatalogQuery(epoch, user?.id, user?.role), enabled: !!user })
  const projects = catalog.data ?? []
  return { catalog, projects, allowed: projects.some(project => project.id === projectId), scope: epoch + ':' + user?.id }
}

export function CrewProjectSelect({ projectId, projects, onChange, disabled }: {
  projectId: string; projects: { id: string; name: string }[]; onChange: (id: string) => void; disabled?: boolean
}) {
  return <label className="grid gap-1">Dự án
    <select className={crewInput} value={projects.some(project => project.id === projectId) ? projectId : ''}
      disabled={disabled} onChange={event => onChange(event.target.value)}>
      <option value="">Chọn dự án</option>
      {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
  </label>
}

// Query scope begins with the auth epoch. Session storage keeps the same actor's pending work after a reload.
function actorFormScope(scope: string) {
  return scope.replace(/^\d+:/, '')
}

export function useCrewSession<T>(scope: string, initial: () => T) {
  const key = 'roadguard:crew:form:' + actorFormScope(scope)
  const [value, setValue] = useState(() => {
    const saved = sessionStorage.getItem(key)
    return saved ? JSON.parse(saved) as T : initial()
  })
  const latest = useRef(value)
  function update(change: (previous: T) => T) {
    const next = change(latest.current)
    latest.current = next
    sessionStorage.setItem(key, JSON.stringify(next))
    setValue(next)
  }
  function clear() {
    sessionStorage.removeItem(key)
    latest.current = initial()
    setValue(latest.current)
  }
  return { value, update, clear }
}

type Journal<B, R> = { command: CrewCommand<B>; receipt?: R }
const activeCommands = new Set<string>()

/** Keep ambiguous requests replayable after navigation. The receipt gates any subsequent readback. */
export function useCrewCommand<B extends object, R>(scope: string) {
  const key = 'roadguard:crew:' + scope
  const readEntry = () => {
    const value = sessionStorage.getItem(key)
    return value ? JSON.parse(value) as Journal<B, R> : null
  }
  const [entry, setEntry] = useState(readEntry)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const save = (value: Journal<B, R> | null) => {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
    if (mounted.current) setEntry(value)
  }
  async function run(request: { body: B; etag?: string }, send: (command: CrewCommand<B>) => Promise<R>,
    readback: (receipt: R, command: CrewCommand<B>) => Promise<void | (() => void)>) {
    if (activeCommands.has(key)) return
    activeCommands.add(key)
    setBusy(true)
    setError(null)
    try {
      const pending = readEntry()
      setEntry(pending)
      let current = pending
      if (!current) {
        current = { command: { ...request, key: crypto.randomUUID() } }
        save(current)
      }
      if (current.receipt === undefined) {
        let receipt: R
        try {
          receipt = await send(current.command)
        } catch (failure) {
          if (!crewProblem(failure).uncertain) save(null)
          throw failure
        }
        current = { ...current, receipt }
        save(current)
      }
      if (!mounted.current) return
      const finish = await readback(current.receipt!, current.command)
      if (!mounted.current) return
      finish?.()
      save(null)
    } catch (failure) {
      if (mounted.current) {
        setError(failure)
        throw failure
      }
    } finally {
      activeCommands.delete(key)
      if (mounted.current) setBusy(false)
    }
  }
  return { run, entry, busy, error }
}
