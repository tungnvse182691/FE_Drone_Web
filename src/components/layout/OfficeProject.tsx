import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Combobox } from '@/components/arc/combobox/combobox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import { ChevronDown } from 'lucide-react'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { useAuthStore } from '../../store/authStore'
import { officeProjectDestination, officeProjectRoute } from './officeProjectRoute'

const preferenceKey = 'roadguard.office.project'
type Preference = { actor: string; projectId: string }
const RecordProjectContext = createContext<((projectId: string) => () => void) | null>(null)

function readPreference(): Preference | null {
  try {
    return JSON.parse(sessionStorage.getItem(preferenceKey) ?? 'null')
  } catch {
    return null
  }
}

function writePreference(preference: Preference | null) {
  try {
    if (preference) sessionStorage.setItem(preferenceKey, JSON.stringify(preference))
    else sessionStorage.removeItem(preferenceKey)
  } catch {
    // The current tab still retains its in-memory selection.
  }
}

useAuthStore.subscribe((next, previous) => {
  if (
    next.status === 'logging-out' ||
    next.status === 'authenticating' ||
    (previous.user && (next.user?.id !== previous.user.id || next.user?.role !== previous.user.role))
  ) writePreference(null)
})

export function useRecordProject(projectId?: string | null) {
  const publish = useContext(RecordProjectContext)
  useLayoutEffect(() => {
    if (projectId) return publish?.(projectId)
  }, [projectId, publish])
}

export function useOfficeProject() {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore(s => s.user)
  const epoch = useAuthStore(s => s.authEpoch)
  const actor = JSON.stringify([user?.id, user?.role])
  const catalog = useQuery(projectCatalogQuery(epoch, user?.id, user?.role))
  const projects = catalog.data
  const [preference, setPreference] = useState(readPreference)
  const [record, setRecord] = useState<{ scope: string; projectId: string } | null>(null)
  const route = officeProjectRoute(location.pathname, location.search)
  // A list's in-page filters must not clear the identity of a mounted detail.
  const scope = JSON.stringify([epoch, actor, location.pathname, route?.dashboardAll ? 'dashboard' : route?.scopeRef])
  const publish = useMemo(() => (projectId: string) => {
    const next = { scope, projectId }
    setRecord(next)
    return () => setRecord(current => current === next ? null : current)
  }, [scope])
  const ref = route?.projectRef || (route?.pinned && record?.scope === scope ? record.projectId : null)
  const explicit = projects?.find(p => p.id === ref) ??
    (route?.path === 'surveys/create' && projects?.filter(p => p.code === ref).length === 1
      ? projects.find(p => p.code === ref) : undefined)
  const preferred = preference?.actor === actor
    ? projects?.find(p => p.id === preference.projectId) : undefined
  const selected = ref ? explicit : route?.pinned || route?.triage || route?.dashboardAll ? undefined : preferred ?? projects?.[0]

  useEffect(() => {
    if (!user?.id || !projects) return
    if (explicit) {
      const next = { actor, projectId: explicit.id }
      if (preference?.actor === actor && preference.projectId === next.projectId) return
      setPreference(next)
      writePreference(next)
    } else if (preference && !preferred) {
      setPreference(null)
      writePreference(null)
    }
  }, [actor, explicit, preference, preferred, projects, user?.id])

  const choose = (projectId: string) => {
    if (!projects?.some(p => p.id === projectId) || selected?.id === projectId) return
    if (route) {
      const existing = route.dashboardAll ? new URLSearchParams(location.search) : undefined
      navigate(officeProjectDestination(route, projectId, existing))
      return
    }
    const next = { actor, projectId }
    setPreference(next)
    writePreference(next)
  }

  const chooseDashboardAll = () => {
    if (route?.dashboardAll && route.scopeRef !== 'ALL') {
      navigate(officeProjectDestination(route, 'ALL', new URLSearchParams(location.search)))
    }
  }

  const chooseInboxScope = (projectId: 'ALL' | 'UNASSIGNED') => {
    if (route?.inbox && route.scopeRef !== projectId) navigate(officeProjectDestination(route, projectId))
  }

  return { location, scope, route, ref, selected, catalog, publish, choose, chooseDashboardAll, chooseInboxScope }
}

type OfficeProject = ReturnType<typeof useOfficeProject>

function inboxScopeLabel(scope: string | null) {
  return scope === 'UNASSIGNED' ? 'Hồ sơ chưa phân công' : 'Hồ sơ mọi dự án'
}

export function OfficeProjectSelect({ workspace }: { workspace: OfficeProject }) {
  const { route, selected, catalog, choose } = workspace
  const [open, setOpen] = useState(false)
  const options = useMemo(() => (catalog.data ?? []).map(project => ({
    value: project.id,
    label: project.code ? `${project.name} · ${project.code}` : project.name,
  })), [catalog.data])
  const isDashboardAll = Boolean(route?.dashboardAll && !selected && !route.projectRef)
  const label = selected?.name || (isDashboardAll ? 'Tất cả dự án' : route?.triage ? inboxScopeLabel(route.scopeRef) : catalog.isPending ? 'Đang tải dự án…' :
    !catalog.data && catalog.isError ? 'Lỗi tải dự án' :
    !options.length ? 'Chưa có dự án' : 'Chọn dự án')

  return <Popover open={open} onOpenChange={setOpen}>
    <Tooltip side="bottom" content={<span className="block [overflow-wrap:anywhere]">{label}</span>}>
      <PopoverTrigger type="button"
        className="rg-project-selector flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-left text-sm font-medium text-[var(--foreground)] hover:border-[var(--border-strong)] hover:bg-[var(--hover-bg)] aria-expanded:border-[var(--accent-border)]"
        aria-label={`Dự án đang làm việc · ${label}`}>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
      </PopoverTrigger>
    </Tooltip>
    <PopoverContent align="end" className="rg-project-selector-popover w-[min(22rem,calc(100vw-20px))]" aria-label="Dự án đang làm việc">
      {route?.dashboardAll && <div className="mb-2 pb-2 border-b border-[var(--rg-list-divider)]">
        <button
          type="button"
          aria-pressed={isDashboardAll}
          onClick={() => { workspace.chooseDashboardAll(); setOpen(false) }}
          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
            isDashboardAll
              ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]'
              : 'text-[var(--foreground)] hover:bg-[var(--hover-bg)] border border-transparent'
          }`}
        >
          <span>Tất cả dự án</span>
          {isDashboardAll && <span className="text-[11px] font-bold">✓</span>}
        </button>
      </div>}
      {catalog.isError && <div className="mb-2 flex items-center justify-between gap-2 text-xs" role="alert">
        <span>Không tải được danh mục dự án.</span>
        <ArcButton size="sm" variant="secondary" onClick={() => void catalog.refetch()}>Thử lại</ArcButton>
      </div>}
      {options.length ? <Combobox
        className="rg-project-selector-search"
        label="Dự án đang làm việc"
        placeholder="Tìm theo tên hoặc mã dự án"
        emptyMessage="Không tìm thấy dự án phù hợp"
        options={options}
        value={selected?.id ?? ''}
        onValueChange={projectId => {
          if (!projectId) return
          choose(projectId)
          setOpen(false)
        }}
      /> : !catalog.isError && <p className="text-sm text-[var(--text-secondary)]" role="status">
        {catalog.isPending ? 'Đang tải danh mục dự án…' : 'Tài khoản chưa có dự án được cấp quyền.'}
      </p>}
      {route?.inbox && <div className="mt-3 flex flex-wrap gap-1 border-t border-[var(--border)] pt-2" aria-label="Phạm vi phản ánh người dân">
        {(['ALL', 'UNASSIGNED'] as const).filter(value => value !== 'UNASSIGNED' || route.role === 'sup').map(value =>
          <ArcButton key={value} size="sm" variant="ghost" aria-pressed={route.scopeRef === value}
            onClick={() => { workspace.chooseInboxScope(value); setOpen(false) }}>
            {inboxScopeLabel(value)}
          </ArcButton>
        )}
      </div>}
    </PopoverContent>
  </Popover>
}

export function OfficeProjectOutlet({ workspace }: { workspace: OfficeProject }) {
  const { location, route, selected, ref, catalog, publish, scope } = workspace
  if (route && (!route.pinned || route.projectRef)) {
    const message = !catalog.data ? (catalog.isError ? 'Không tải được danh mục dự án.' : 'Đang tải danh mục dự án…') :
      ref && !selected ? 'Dự án trong liên kết không thuộc phạm vi truy cập của tài khoản.' :
      !catalog.data.length && !route.triage && !route.dashboardAll ? 'Tài khoản chưa có dự án được cấp quyền.' : null
    if (message) return <div className="p-4 text-sm text-[var(--text-secondary)]" role={catalog.isError ? 'alert' : 'status'}>
      {message}
    </div>

    if (selected && !route.pinned && !route.triage && !route.dashboardAll && !route.projectRef) {
      return <Navigate
        replace
        to={{ ...officeProjectDestination(route, selected.id, new URLSearchParams(location.search)), hash: location.hash }}
        state={location.state}
      />
    }
  }

  return <RecordProjectContext.Provider value={publish}>
    <Outlet key={scope} />
  </RecordProjectContext.Provider>
}
