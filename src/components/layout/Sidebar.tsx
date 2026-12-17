import React, { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { prefetchRouteIntent } from '../../utils/routePrefetch'
import { useNavigationIntent } from './navigationIntent'
import brandLogoUrl from '@/assets/brand-logo.webp'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { ChevronIcon } from '@/components/arc/icon-morph/icon-morph'
import {
  Sidebar as UiSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '../ui/sidebar'
import {
  getNavGroups,
  isDirectPathActive,
  isSubItemActive,
} from '../../config/navigation'

export interface SidebarProps {
  /** Kept optional for backward compatibility with legacy callers; state lives in SidebarProvider. */
  open?: boolean
  onCloseMobile?: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile }) => {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const { state, isMobile, setOpenMobile } = useSidebar()
  const { pendingPath, markNavigating, scopePath } = useNavigationIntent()
  const effectivePath = pendingPath ?? (
    pathname === '/pm/ai-inbox' && new URLSearchParams(search).get('tab') === 'ai-candidates' ? pathname + '?tab=ai-candidates' :
    pathname === '/pm/dashboard' && hash === '#work-calendar' ? pathname + hash :
    pathname === '/pm/field-tasks' && new URLSearchParams(search).get('view') === 'policy'
      ? pathname + '?view=policy' : pathname
  )
  const handlePrefetch = (path: string) => prefetchRouteIntent(path, queryClient)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const roleLabel = isSupervisor ? 'Giám sát' : 'Chỉ huy trưởng'
  const displayName = user?.full_name || user?.email?.split('@')[0] || roleLabel
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase('vi')).join('')
  const navGroups = getNavGroups(user?.role)
  const isCollapsed = state === 'collapsed' && !isMobile

  const [openGroup, setOpenGroup] = useState<string | null>('projects')
  const [openFlyoutId, setOpenFlyoutId] = useState<string | null>(null)

  useEffect(() => {
    const matchingGroup = navGroups.find((group) =>
      group.items?.some((item) => isSubItemActive(effectivePath, item)),
    )
    if (matchingGroup) setOpenGroup(matchingGroup.id)
    setOpenFlyoutId(null)
  }, [effectivePath, pathname, user?.role])

  useEffect(() => {
    if (!isCollapsed) setOpenFlyoutId(null)
  }, [isCollapsed])

  const closeMobileIfNeeded = () => {
    if (isMobile) setOpenMobile(false)
    onCloseMobile?.()
  }

  const toggleGroup = (groupId: string) => {
    setOpenGroup(current => current === groupId ? null : groupId)
  }

  return (
    <UiSidebar
      collapsible="icon"
      aria-label="Điều hướng chính Hoàng Hải"
      className="rg-office-sidebar-frame select-none"
    >
      <SidebarHeader className="p-0">
        <button
          type="button"
          onPointerDown={() => handlePrefetch(`${basePath}/dashboard`)}
          onMouseEnter={() => handlePrefetch(`${basePath}/dashboard`)}
          onFocus={() => handlePrefetch(`${basePath}/dashboard`)}
          onClick={() => {
            markNavigating(`${basePath}/dashboard`)
            navigate(scopePath(`${basePath}/dashboard`))
            closeMobileIfNeeded()
          }}
          className="rg-office-brand cursor-pointer"
          title={`Về Tổng quan Hoàng Hải – ${roleLabel}`}
        >
          <img
            src={brandLogoUrl}
            alt=""
            width={40}
            height={40}
            decoding="async"
            className="shrink-0 rounded-[10px] object-contain"
          />
          <span className="rg-office-rail-label">
            Hoàng Hải
            <small>Hệ thống bảo trì bảo hành</small>
          </span>
        </button>
      </SidebarHeader>

      <SidebarContent id="roadguard-navigation" role="navigation" aria-label="Điều hướng chính Hoàng Hải" className="rg-office-navigation overflow-hidden">
        <ScrollArea
          orientation="vertical"
          scrollbars="auto"
          label="Danh mục chức năng"
          className="rg-rail-scroll h-full w-full"
          viewportClassName="rg-office-nav-viewport"
        >
          <SidebarGroup className="p-0">
            <SidebarGroupContent>
              <SidebarMenu className="gap-0">
                {navGroups.map((group) => {
                  const GroupIcon = group.icon

                  if (group.directPath) {
                    const directActive = isDirectPathActive(effectivePath, group.directPath)
                    return (
                      <SidebarMenuItem key={group.id} className="rg-office-direct-item">
                        <SidebarMenuButton
                          asChild
                          isActive={directActive}
                          tooltip={openFlyoutId ? undefined : group.title}
                          className="rg-rail-button"
                        >
                          <Link
                            aria-current={directActive ? 'page' : undefined} to={scopePath(group.directPath)}
                            onPointerDown={() => handlePrefetch(group.directPath!)}
                            onMouseEnter={() => handlePrefetch(group.directPath!)}
                            onFocus={() => handlePrefetch(group.directPath!)}
                            onClick={() => {
                              markNavigating(group.directPath!)
                              closeMobileIfNeeded()
                            }}
                          >
                            <GroupIcon className="size-4 shrink-0" />
                            <span>{group.title}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  }

                  const isOpen = openGroup === group.id
                  const hasActiveChild = Boolean(
                    group.items?.some((item) => isSubItemActive(effectivePath, item)),
                  )
                  const flyoutOpen = isCollapsed && openFlyoutId === group.id

                  if (isCollapsed && group.items?.length) {
                    return (
                      <SidebarMenuItem key={group.id} className="rg-office-group-item">
                        <DropdownPrimitive.Root
                          open={flyoutOpen}
                          onOpenChange={(nextOpen) => setOpenFlyoutId(nextOpen ? group.id : null)}
                          modal={false}
                        >
                          <DropdownPrimitive.Trigger asChild>
                            <SidebarMenuButton
                              type="button"
                              isActive={hasActiveChild}
                              data-has-active-child={hasActiveChild ? 'true' : undefined}
                              aria-label={group.title}
                              aria-haspopup="menu"
                              aria-expanded={flyoutOpen}
                              tooltip={openFlyoutId ? undefined : group.title}
                              className="rg-rail-button"
                            >
                              <GroupIcon className="size-4 shrink-0" />
                            </SidebarMenuButton>
                          </DropdownPrimitive.Trigger>

                          <DropdownPrimitive.Portal>
                            <DropdownPrimitive.Content
                              side="right"
                              align="start"
                              sideOffset={17}
                              collisionPadding={12}
                              loop
                              className="rg-rail-flyout z-[70]"
                            >
                              <DropdownPrimitive.Label className="rg-rail-flyout-title">
                                {group.title}
                              </DropdownPrimitive.Label>
                              <DropdownPrimitive.Separator className="rg-rail-flyout-sep" />
                              <div className="space-y-0.5">
                                {group.items.map((subItem) => {
                                  const SubIcon = subItem.icon
                                  const active = isSubItemActive(effectivePath, subItem)
                                  return (
                                    <DropdownPrimitive.Item
                                      key={subItem.path}
                                      data-active={active ? 'true' : undefined}
                                      onPointerDown={() => handlePrefetch(subItem.path)}
                                      onMouseEnter={() => handlePrefetch(subItem.path)}
                                      onFocus={() => handlePrefetch(subItem.path)}
                                      onSelect={() => {
                                        setOpenFlyoutId(null)
                                        markNavigating(subItem.path)
                                        navigate(scopePath(subItem.path))
                                      }}
                                      className="rg-rail-flyout-item"
                                    >
                                      <SubIcon className="size-3.5" />
                                      <span className="flex-1 truncate">{subItem.label}</span>
                                      {active && (
                                        <span
                                          className="size-1.5 rounded-full bg-current shrink-0"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </DropdownPrimitive.Item>
                                  )
                                })}
                              </div>
                            </DropdownPrimitive.Content>
                          </DropdownPrimitive.Portal>
                        </DropdownPrimitive.Root>
                      </SidebarMenuItem>
                    )
                  }

                  return (
                    <SidebarMenuItem key={group.id} className="rg-office-group-item">
                      <SidebarMenuButton
                        type="button"
                        isActive={hasActiveChild && isCollapsed}
                        data-has-active-child={hasActiveChild ? 'true' : undefined}
                        aria-expanded={!isCollapsed ? isOpen : undefined}
                        tooltip={group.title}
                        onClick={() => toggleGroup(group.id)}
                        className="rg-rail-button"
                      >
                        <GroupIcon className="size-4 shrink-0" />
                        <span className="flex-1 truncate text-left group-data-[collapsible=icon]:hidden">
                          {group.title}
                        </span>
                        <ChevronIcon
                          state={isOpen}
                          size={14}
                          className="ml-auto shrink-0 opacity-75 group-data-[collapsible=icon]:hidden"
                        />
                      </SidebarMenuButton>

                      {group.items && (
                        <div
                          className="rg-accordion-panel group-data-[collapsible=icon]:hidden"
                          data-open={isOpen && !isCollapsed ? 'true' : 'false'}
                          aria-hidden={!isOpen || isCollapsed}
                        >
                          <div className="rg-accordion-inner">
                            <SidebarMenuSub className="rg-office-subnav">
                              {group.items.map((subItem) => {
                                const SubIcon = subItem.icon
                                const active = isSubItemActive(effectivePath, subItem)
                                return (
                                  <SidebarMenuSubItem key={subItem.path}>
                                    <SidebarMenuSubButton
                                      asChild
                                      isActive={active}
                                      className="rg-rail-subbutton"
                                    >
                                      <Link
                                        aria-current={active ? 'page' : undefined} to={scopePath(subItem.path)}
                                        tabIndex={isOpen && !isCollapsed ? undefined : -1}
                                        onPointerDown={() => handlePrefetch(subItem.path)}
                                        onMouseEnter={() => handlePrefetch(subItem.path)}
                                        onFocus={() => handlePrefetch(subItem.path)}
                                        onClick={() => {
                                          markNavigating(subItem.path)
                                          closeMobileIfNeeded()
                                        }}
                                      >
                                        <SubIcon className="size-3.5 shrink-0" />
                                        <span>{subItem.label}</span>
                                      </Link>
                                    </SidebarMenuSubButton>
                                  </SidebarMenuSubItem>
                                )
                              })}
                            </SidebarMenuSub>
                          </div>
                        </div>
                      )}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </ScrollArea>
      </SidebarContent>

      <SidebarFooter className="p-0">
        <NavLink
          to={scopePath(`${basePath}/profile`)}
          className="rg-office-identity"
          aria-label={`Hồ sơ cá nhân – ${displayName}`}
          onClick={() => {
            markNavigating(`${basePath}/profile`)
            closeMobileIfNeeded()
          }}
        >
          <span className="rg-office-avatar" aria-hidden="true">{initials}</span>
          <span className="rg-office-rail-label">
            {displayName}
            <small>{roleLabel}</small>
          </span>
          <ChevronRight size={16} aria-hidden="true" className="rg-office-identity-chevron" />
        </NavLink>
      </SidebarFooter>

      <SidebarRail aria-label="Thu gọn hoặc mở rộng thanh điều hướng" title="Ctrl+B để thu gọn/mở rộng" />
    </UiSidebar>
  )
}
