import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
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
  SidebarSeparator,
  useSidebar,
} from '../ui/sidebar'
import {
  getNavGroups,
  isSubItemActive,
} from '../../config/navigation'

export interface SidebarProps {
  /** Kept optional for backward compatibility with legacy callers; state lives in SidebarProvider. */
  open?: boolean
  onCloseMobile?: () => void
}

export const Sidebar: React.FC<SidebarProps> = React.memo(({ onCloseMobile }) => {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { state, isMobile, setOpenMobile } = useSidebar()
  const { pendingPath, markNavigating } = useNavigationIntent()
  const effectivePath = pendingPath ?? pathname
  const handlePrefetch = useCallback((path: string) => prefetchRouteIntent(path, queryClient), [queryClient])

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const roleLabel = isSupervisor ? 'Kỹ sư Giám sát · SUP' : 'Chỉ huy trưởng · PM'
  const navGroups = useMemo(() => getNavGroups(user?.role), [user?.role])
  const isCollapsed = state === 'collapsed' && !isMobile

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    dashboard: true,
    surveys: true,
    construction: true,
    approval: true,
    reports: false,
  })
  const [openFlyoutId, setOpenFlyoutId] = useState<string | null>(null)

  useEffect(() => {
    const matchingGroup = navGroups.find((group) =>
      group.items?.some((item) => isSubItemActive(effectivePath, item)),
    )
    if (matchingGroup) {
      setOpenGroups((prev) =>
        prev[matchingGroup.id] ? prev : { ...prev, [matchingGroup.id]: true },
      )
    }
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
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  return (
    <UiSidebar
      id="roadguard-navigation"
      collapsible="icon"
      aria-label="Điều hướng chính RoadGuard"
      className="select-none border-r border-[var(--sidebar-outer-border)]"
    >
      <SidebarHeader className="h-16 flex justify-center border-b border-sidebar-border px-3 py-0 group-data-[collapsible=icon]:px-2">
        <button
          type="button"
          onPointerDown={() => handlePrefetch(`${basePath}/dashboard`)}
          onMouseEnter={() => handlePrefetch(`${basePath}/dashboard`)}
          onFocus={() => handlePrefetch(`${basePath}/dashboard`)}
          onClick={() => {
            markNavigating(`${basePath}/dashboard`)
            navigate(`${basePath}/dashboard`)
            closeMobileIfNeeded()
          }}
          className="flex w-full items-center gap-3 rounded-lg p-1 text-left transition-colors hover:bg-[var(--sidebar-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0.5 cursor-pointer"
          title="Về trang Tổng quan RoadGuard"
        >
          <img
            src={brandLogoUrl}
            alt="Logo Hoàng Hải"
            width={36}
            height={36}
            decoding="async"
            className="size-9 shrink-0 rounded-full object-cover ring-2 ring-[#f97316]/55 shadow-sm bg-white"
          />
          <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[13.5px] font-extrabold tracking-[0.04em] text-sidebar-foreground">
              HOÀNG HẢI
            </span>
            <span className="truncate text-[11px] font-medium text-sidebar-muted">
              {roleLabel}
            </span>
          </div>
        </button>
      </SidebarHeader>

      <SidebarContent className="overflow-hidden">
        <ScrollArea
          orientation="vertical"
          fade={16}
          scrollbars="auto"
          label="Danh mục chức năng"
          className="rg-rail-scroll h-full w-full"
          viewportClassName="px-2 py-2.5 group-data-[collapsible=icon]:px-1.5"
        >
          <SidebarGroup className="p-0">
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {navGroups.map((group) => {
                  const GroupIcon = group.icon

                  if (group.directPath) {
                    const directActive = isSubItemActive(effectivePath, { id: group.id, path: group.directPath })
                    return (
                      <SidebarMenuItem key={group.id}>
                        <SidebarMenuButton
                          asChild
                          isActive={directActive}
                          tooltip={openFlyoutId ? undefined : group.title}
                          className="rg-rail-button h-9 px-2.5 text-[13px] font-semibold"
                        >
                          <NavLink
                            to={group.directPath}
                            aria-label={group.title}
                            onPointerDown={() => handlePrefetch(group.directPath!)}
                            onMouseEnter={() => handlePrefetch(group.directPath!)}
                            onFocus={() => handlePrefetch(group.directPath!)}
                            onClick={() => {
                              markNavigating(group.directPath!)
                              closeMobileIfNeeded()
                            }}
                          >
                            <GroupIcon className="size-4 shrink-0" />
                            <span className="truncate group-data-[collapsible=icon]:hidden">{group.title}</span>
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  }

                  const isOpen = Boolean(openGroups[group.id])
                  const hasActiveChild = Boolean(
                    group.items?.some((item) => isSubItemActive(effectivePath, item)),
                  )
                  const flyoutOpen = isCollapsed && openFlyoutId === group.id

                  if (isCollapsed && group.items?.length) {
                    return (
                      <SidebarMenuItem key={group.id} className="mt-0.5">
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
                              className="rg-rail-button h-9 px-2.5 text-[13px] font-semibold"
                            >
                              <GroupIcon className="size-4 shrink-0" />
                            </SidebarMenuButton>
                          </DropdownPrimitive.Trigger>

                          <DropdownPrimitive.Portal>
                            <DropdownPrimitive.Content
                              side="right"
                              align="start"
                              sideOffset={18}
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
                                        navigate(subItem.path)
                                      }}
                                      className="rg-rail-flyout-item"
                                    >
                                      <SubIcon className="size-3.5" />
                                      <span className="flex-1 truncate">{subItem.label}</span>
                                      {active && (
                                        <span
                                          className="size-1.5 rounded-full bg-[var(--sidebar-primary)] shrink-0"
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
                    <SidebarMenuItem key={group.id} className="mt-0.5">
                      <SidebarMenuButton
                        type="button"
                        isActive={hasActiveChild && isCollapsed}
                        data-has-active-child={hasActiveChild ? 'true' : undefined}
                        aria-expanded={!isCollapsed ? isOpen : undefined}
                        tooltip={group.title}
                        onClick={() => toggleGroup(group.id)}
                        className="rg-rail-button h-9 px-2.5 text-[13px] font-semibold"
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
                            <SidebarMenuSub className="ml-3.5 mr-0 border-l border-sidebar-border pl-2.5 pr-0.5 py-1">
                              {group.items.map((subItem) => {
                                const SubIcon = subItem.icon
                                const active = isSubItemActive(effectivePath, subItem)
                                return (
                                  <SidebarMenuSubItem key={subItem.path}>
                                    <SidebarMenuSubButton
                                      asChild
                                      isActive={active}
                                      className="rg-rail-subbutton h-8 px-2.5 text-[12.5px]"
                                    >
                                      <NavLink
                                        to={subItem.path}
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
                                      </NavLink>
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
        <SidebarSeparator className="mx-3 opacity-35" />
        <div className="px-3.5 py-2.5 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center">
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <div className="whitespace-normal break-words text-[11px] font-semibold leading-snug text-sidebar-foreground">
              CÔNG TY TNHH XÂY DỰNG BÊ TÔNG HOÀNG HẢI
            </div>
          </div>
          <div
            className="hidden size-7 items-center justify-center rounded-md border border-sidebar-border font-mono text-[10px] font-bold text-sidebar-accent-foreground group-data-[collapsible=icon]:flex"
            title="CÔNG TY TNHH XÂY DỰNG BÊ TÔNG HOÀNG HẢI"
          >
            HH
          </div>
        </div>
      </SidebarFooter>

      <SidebarRail aria-label="Thu gọn hoặc mở rộng thanh điều hướng" title="Ctrl+B để thu gọn/mở rộng" />
    </UiSidebar>
  )
})
Sidebar.displayName = 'Sidebar'
