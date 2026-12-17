import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import * as Dialog from '@radix-ui/react-dialog'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { prefetchRouteIntent } from '../../utils/routePrefetch'
import { useNavigationIntent } from './navigationIntent'
import brandLogoUrl from '@/assets/brand-logo.webp'
import { getNavGroups, isDirectPathActive, isSubItemActive } from '../../config/navigation'

export interface SidebarProps {
  collapsed: boolean
  isMobile: boolean
  onCloseMobile: () => void
  restoreToggleFocus: () => void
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

export function Sidebar({ collapsed, isMobile, onCloseMobile, restoreToggleFocus }: SidebarProps) {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { pathname, search, hash, key: locationKey } = useLocation()
  const { markNavigating, scopePath } = useNavigationIntent()
  const brandRef = useRef<HTMLAnchorElement>(null)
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
    const prefetch = () => prefetchRouteIntent(path, queryClient)
    return {
      onPointerDown: prefetch,
      onMouseEnter: prefetch,
      onFocus: prefetch,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        markNavigating(path)
        if (isMobile) onCloseMobile()
      },
    }
  }

  const sidebar = (
    <aside
      id="roadguard-sidebar"
      className="rg-office-sidebar"
      aria-label={`Điều hướng ${roleLabel}`}
      data-collapsed={collapsed || undefined}
      data-drawer={isMobile || undefined}
    >
      {isMobile && <Dialog.Title className="sr-only">Điều hướng {roleLabel}</Dialog.Title>}
      <Link
        ref={brandRef}
        to={scopePath(`${basePath}/dashboard`)}
        {...linkEvents(`${basePath}/dashboard`)}
        className="rg-office-brand"
        aria-label={`Về Tổng quan Hoàng Hải – ${roleLabel}`}
      >
        <img src={brandLogoUrl} alt="" width={40} height={40} decoding="async" />
        <span className="rg-office-rail-label">Hoàng Hải<small>Hệ thống bảo trì bảo hành</small></span>
      </Link>

      <nav ref={navRef} id="roadguard-navigation" aria-label="Chức năng" className="rg-office-navigation">
        {navGroups.map((group) => {
          const GroupIcon = group.icon
          const directPath = group.directPath
          if (directPath) {
            return (
              <Link
                key={group.id}
                className="rg-office-nav-link rg-office-direct-item"
                to={scopePath(directPath)}
                aria-current={activeGroup === group ? 'page' : undefined}
                aria-label={group.title}
                title={collapsed ? group.title : undefined}
                {...linkEvents(directPath)}
              >
                <GroupIcon />
                <span>{group.title}</span>
              </Link>
            )
          }

          const groupOpen = openGroup === group.id
          const flyoutOpen = openFlyoutId === group.id
          const groupActive = activeGroup === group && !!activeItem
          const childrenId = `roadguard-nav-${group.id}`
          const groupButton = (
            <button
              type="button"
              className="rg-office-group-toggle"
              data-selected={groupActive || undefined}
              aria-label={group.title}
              title={group.title}
              aria-expanded={collapsed ? flyoutOpen : groupOpen}
              aria-controls={collapsed ? undefined : childrenId}
              onClick={collapsed ? undefined : () => setOpenGroup(groupOpen ? null : group.id)}
            >
              <GroupIcon />
              <span>{group.title}</span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          )

          if (collapsed) {
            return (
              <Dropdown.Root
                key={group.id}
                open={flyoutOpen}
                onOpenChange={(next) => setOpenFlyoutId(next ? group.id : null)}
                modal={false}
              >
                <Dropdown.Trigger asChild>{groupButton}</Dropdown.Trigger>
                <Dropdown.Portal>
                  <Dropdown.Content side="right" align="start" sideOffset={16} collisionPadding={12} loop className="rg-rail-flyout">
                    <Dropdown.Label className="rg-rail-flyout-title">{group.title}</Dropdown.Label>
                    {group.items?.map((item) => {
                      const Icon = item.icon
                      return (
                        <Dropdown.Item key={item.id} asChild>
                          <Link
                            className="rg-office-nav-link"
                            to={scopePath(item.path)}
                            aria-current={activeItem === item ? 'page' : undefined}
                            {...linkEvents(item.path)}
                          >
                            <Icon /><span>{item.label}</span>
                          </Link>
                        </Dropdown.Item>
                      )
                    })}
                  </Dropdown.Content>
                </Dropdown.Portal>
              </Dropdown.Root>
            )
          }

          return (
            <Fragment key={group.id}>
              {groupButton}
              <div className="rg-office-subnav" id={childrenId} hidden={!groupOpen}>
                {group.items?.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.id}
                      className="rg-office-nav-link"
                      to={scopePath(item.path)}
                      aria-current={activeItem === item ? 'page' : undefined}
                      {...linkEvents(item.path)}
                    >
                      <Icon /><span>{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </Fragment>
          )
        })}
      </nav>

      <footer className="rg-office-sidebar-footer">
        <NavLink
          to={scopePath(`${basePath}/profile`)}
          className="rg-office-identity"
          aria-label={`Hồ sơ cá nhân – ${displayName}`}
          title={collapsed ? `Hồ sơ cá nhân – ${displayName}` : undefined}
          {...linkEvents(`${basePath}/profile`)}
        >
          <span className="rg-office-avatar" aria-hidden="true">{initials}</span>
          <span className="rg-office-rail-label">{displayName}<small>{roleLabel}</small></span>
          <ChevronRight size={16} aria-hidden="true" className="rg-office-identity-chevron" />
        </NavLink>
      </footer>
    </aside>
  )

  if (!isMobile) return sidebar

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="rg-office-scrim" />
      <Dialog.Content
        asChild
        id="roadguard-sidebar"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          brandRef.current?.focus({ preventScroll: true })
          scrollToActive()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreToggleFocus()
        }}
      >
        {sidebar}
      </Dialog.Content>
    </Dialog.Portal>
  )
}
