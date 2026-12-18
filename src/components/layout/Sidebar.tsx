import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { SidebarTooltip } from '../v2/DashboardShell'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { prefetchRouteIntent } from '../../utils/routePrefetch'
import { useNavigationIntent } from './navigationIntent'
import brandLogoUrl from '@/assets/brand-logo.webp'
import { getNavGroups, isDirectPathActive, isSubItemActive } from '../../config/navigation'

export interface SidebarProps {
  collapsed: boolean
  dispatch?: boolean
}

function activeSidebarRoute(location: string) {
  const [url, hash] = location.split('#')
  const [rawPath, search] = url.split('?')
  const path = rawPath.replace(/\/+$/, '').toLowerCase()
  const params = new URLSearchParams(search)
  const tab = params.get('tab')

  if ((path === '/pm/dashboard' || path === '/sup/dashboard') &&
      (hash === 'work-calendar' || tab === 'schedule')) return { path: path.replace('dashboard', 'calendar') }
  if (path === '/pm/field-tasks') {
    return { path, itemId: params.get('view') === 'policy' ? 'pm-policy' : 'pm-field-tasks' }
  }
  if (path === '/pm/ai-inbox') {
    const itemId = tab === 'ai-candidates' && !params.has('caseId') ? 'pm-candidates'
      : tab === 'case-publication' ? 'pm-publication' : 'pm-ai-inbox'
    return { path, itemId }
  }
  if (/^\/pm\/(surveys|drone-mission)(\/|$)/.test(path)) return { path, itemId: 'pm-surveys' }
  if (/^\/pm\/(fast-track|dispatch)(\/|$)/.test(path)) return { path, itemId: 'pm-fast-track' }
  if (['/sup/system-control', '/sup/admin', '/sup/retention', '/sup/wf-12', '/sup/legal-hold'].includes(path)) {
    const itemId = tab === 'catalog' || tab === 'defect-catalog' ? 'sup-defect-catalog'
      : tab === 'accounts' || tab === 'personnel' ? 'sup-personnel' : 'sup-retention'
    return { path, itemId }
  }
  return { path }
}

export function Sidebar({ collapsed, dispatch = false }: SidebarProps) {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { pathname, search, hash, key: locationKey } = useLocation()
  const { markNavigating, scopePath } = useNavigationIntent()
  const navRef = useRef<HTMLElement>(null)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const roleLabel = isSupervisor ? 'Giám sát' : 'Chỉ huy trưởng'
  const displayName = user?.full_name || user?.email?.split('@')[0] || roleLabel
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase('vi')).join('')
  const navGroups = useMemo(() => {
    const groups = getNavGroups(user?.role)
    if (user?.role !== RoleCode.PROJECT_MANAGER) return groups
    // The bell and profile footer already expose these destinations.
    return groups.map(group => group.id !== 'reports' ? group : {
      ...group,
      items: group.items?.filter(item => item.path !== '/pm/notifications' && item.path !== '/pm/profile'),
    })
  }, [user?.role])

  const activeRoute = activeSidebarRoute(`${pathname}${search}${hash}`)
  const activeGroup = navGroups.find(group => group.directPath
    ? isDirectPathActive(activeRoute.path, group.directPath)
    : group.items?.some(item => activeRoute.itemId
      ? activeRoute.itemId === item.id
      : isSubItemActive(activeRoute.path, item)))
  const activeItem = activeGroup?.items?.find(item => activeRoute.itemId
    ? activeRoute.itemId === item.id
    : isSubItemActive(activeRoute.path, item))
  const activeGroupId = activeGroup?.id
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup?.items ? activeGroupId! : 'projects')
  const [openFlyoutId, setOpenFlyoutId] = useState<string | null>(null)

  useEffect(() => {
    if (activeItem && activeGroupId) setOpenGroup(activeGroupId)
  }, [activeGroupId, activeItem])

  useEffect(() => {
    setOpenFlyoutId(null)
  }, [collapsed, locationKey])

  const scrollToActive = () => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }

  useEffect(() => {
    if (!collapsed && activeGroupId === openGroup) scrollToActive()
  }, [activeGroupId, activeItem, collapsed, openGroup])

  const linkEvents = (path: string) => {
    const prefetch = dispatch ? undefined : () => prefetchRouteIntent(path, queryClient)
    return {
      onPointerDown: prefetch,
      onMouseEnter: prefetch,
      onFocus: prefetch,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        markNavigating(path)
      },
    }
  }

  return <>
    <SidebarTooltip label={collapsed ? "Tổng quan Hoàng Hải" : undefined}>
      <Link id="brand" className="rg-v2-brand" to={scopePath(`${basePath}/dashboard`)} aria-label="Hoàng Hải — Tổng quan" {...linkEvents(`${basePath}/dashboard`)}>
        <img src={brandLogoUrl} width="40" height="40" alt="" />
        <span>Hoàng Hải<small>Hệ thống bảo trì bảo hành</small></span>
      </Link>
    </SidebarTooltip>
    <nav className="rg-v2-nav" ref={navRef} id="roadguard-navigation" aria-label={`Chức năng ${roleLabel.toLocaleLowerCase("vi")}`}>
      {navGroups.map(({ id, title, directPath, items, icon: Icon }) => {
        const open = openGroup === id
        const label = id === 'cases' ? 'Phản ánh' : title
        if (collapsed && items) return (
          <div className="rg-v2-nav-group" key={id} data-active={activeGroupId === id || undefined}>
            <Dropdown.Root modal={false} open={openFlyoutId === id} onOpenChange={next => setOpenFlyoutId(next ? id : null)}>
              <SidebarTooltip label={label}>
                <Dropdown.Trigger aria-controls={openFlyoutId === id ? "flyout" : undefined} className="rg-v2-nav-parent" aria-label={label}>
                  <Icon aria-hidden="true" />
                </Dropdown.Trigger>
              </SidebarTooltip>
              <Dropdown.Portal>
                <Dropdown.Content id="flyout" className="rg-v2 rg-v2-nav-popover" side="right" align="start" sideOffset={17} collisionPadding={12} loop>
                  <Dropdown.Label className="rg-v2-nav-title">{label}</Dropdown.Label>
                  {items.map(item => (
                    <Dropdown.Item key={item.id} asChild>
                      <Link to={scopePath(item.path)} {...linkEvents(item.path)} aria-current={activeItem === item ? 'page' : undefined}>
                        {item.id === 'sup-cases' ? 'Điều phối phản ánh' : item.label}
                      </Link>
                    </Dropdown.Item>
                  ))}
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          </div>
        )
        return (
          <div className="rg-v2-nav-group" key={id} data-active={activeGroupId === id || undefined}>
            {directPath
              ? <SidebarTooltip label={collapsed ? label : undefined}>
                  <Link className="rg-v2-nav-parent" to={scopePath(directPath)} {...linkEvents(directPath)} aria-current={activeGroupId === id ? 'page' : undefined} aria-label={label}>
                    <Icon aria-hidden="true" /><span>{label}</span>
                  </Link>
                </SidebarTooltip>
              : <button type="button" className="rg-v2-nav-parent" aria-label={label}
                  aria-expanded={open} onClick={() => setOpenGroup(open ? null : id)}>
                  <Icon aria-hidden="true" /><span>{label}</span><ChevronDown className="rg-v2-nav-chevron" aria-hidden="true" />
                </button>}
            {items && open && <ul className="rg-v2-nav-links">
              {items.map(item => (
                <li key={item.id}>
                  <Link to={scopePath(item.path)} {...linkEvents(item.path)} aria-current={activeItem === item ? 'page' : undefined}>
                    {item.id === 'sup-cases' ? 'Điều phối phản ánh' : item.label}
                  </Link>
                </li>
              ))}
            </ul>}
          </div>
        )
      })}
    </nav>
    {!dispatch && (
      <footer className="rg-office-sidebar-footer">
        <SidebarTooltip label={collapsed ? `Hồ sơ cá nhân – ${displayName}` : undefined}>
          <NavLink
            to={scopePath(`${basePath}/profile`)}
            className="rg-office-identity"
            aria-label={`Hồ sơ cá nhân – ${displayName}`}
            {...linkEvents(`${basePath}/profile`)}
          >
            <span className="rg-office-avatar" aria-hidden="true">{initials}</span>
            <span className="rg-office-rail-label">{displayName}<small>{roleLabel}</small></span>
            <ChevronRight size={16} aria-hidden="true" className="rg-office-identity-chevron" />
          </NavLink>
        </SidebarTooltip>
      </footer>
    )}
  </>
}
