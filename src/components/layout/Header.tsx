import React, { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, UserCircle } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore, themeOriginFromEvent, type ThemeMode } from '../../store/themeStore'
import { RoleCode } from '../../types/enums'
import type { HubProject } from '../../types/domain'
import {
  resolveRouteMeta,
  type DynamicBreadcrumbSlot,
} from '../../config/navigation'
import { Tooltip } from '../ui/Tooltip'
import { SidebarTrigger, useSidebar } from '../ui/sidebar'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { UserMenu, type ThemePreference } from '@/components/arc/user-menu/user-menu'
import { MenuIcon, SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'
import { NotificationBell } from './NotificationBell'
import { useBreadcrumbState } from './BreadcrumbContext'
import { GlobalBreadcrumb, type GlobalBreadcrumbNode } from './GlobalBreadcrumb'

export interface HeaderProps {
  headerRef?: React.Ref<HTMLElement>
  sidebarOpen?: boolean
  onToggleSidebar?: () => void
  onOpenCommandPalette?: () => void
  projectSelector?: React.ReactNode
}

function isAuthorizedRolePath(href: string | undefined, basePath: '/pm' | '/sup'): href is string {
  if (!href) return false
  const clean = href.split('?')[0].split('#')[0]
  return clean === basePath || clean.startsWith(`${basePath}/`)
}

function sanitizeBreadcrumbLabel(label?: string): string | undefined {
  const trimmed = label?.trim()
  if (!trimmed || trimmed === '—' || trimmed === '-') return undefined
  return trimmed
}

function formatProjectCacheLabel(project: HubProject, compact: boolean): string {
  const code = project.code?.trim()
  const name = project.name?.trim()
  if (compact) return code || name || ''
  if (code && name && !name.toLowerCase().includes(code.toLowerCase())) {
    return `${code} · ${name}`
  }
  return name || code || ''
}

export const Header: React.FC<HeaderProps> = ({
  headerRef,
  onOpenCommandPalette,
  projectSelector,
}) => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const logout = useAuthStore((s) => s.logout)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { open, isMobile, openMobile } = useSidebar()
  const { routeOverride, subviews } = useBreadcrumbState()
  const [avatarError, setAvatarError] = useState(false)
  const lastThemeOriginRef = React.useRef<{ x: number; y: number } | undefined>(undefined)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath: '/pm' | '/sup' = isSupervisor ? '/sup' : '/pm'
  const roleShort = isSupervisor ? 'SUP' : 'PM'
  const roleTitle = isSupervisor ? 'Kỹ sư Giám sát (SUP)' : 'Chỉ huy trưởng (PM)'

  const displayName =
    user?.full_name ||
    (user as { displayName?: string } | null)?.displayName ||
    (user?.email ? user.email.split('@')[0] : 'Kỹ sư Hoàng Hải')

  // Cache-first project label lookup (zero extra network calls; eliminates loading flicker on warm visits).
  const baseMeta = useMemo(
    () => resolveRouteMeta(pathname, user?.role),
    [pathname, user?.role],
  )

  const mergedDynamicLabels = useMemo<Partial<Record<DynamicBreadcrumbSlot, string>>>(() => {
    const merged: Partial<Record<DynamicBreadcrumbSlot, string>> = {}
    const projectParamId = baseMeta.params.id
    if (
      projectParamId &&
      (baseMeta.routeId === 'pm-project-detail' ||
        baseMeta.routeId === 'sup-project-detail' ||
        baseMeta.routeId === 'pm-project-alignment' ||
        baseMeta.routeId === 'sup-project-alignment')
    ) {
      const cachedDetail = queryClient.getQueryData<HubProject | null>([
        'project-detail',
        authEpoch,
        user?.id,
        user?.role,
        projectParamId,
      ])
      const cachedCatalog = queryClient.getQueryData<HubProject[]>([
        'project-catalog',
        authEpoch,
        user?.id,
        user?.role,
      ])
      const matchedProject =
        cachedDetail ??
        cachedCatalog?.find((p) => p.id === projectParamId || p.code === projectParamId)
      if (matchedProject) {
        const isIntermediate = baseMeta.routeId.endsWith('-alignment')
        const label = formatProjectCacheLabel(matchedProject, isIntermediate)
        if (label) merged.project = label
      }
    }
    if (routeOverride?.dynamicLabels) {
      Object.assign(merged, routeOverride.dynamicLabels)
    }
    return merged
  }, [
    baseMeta.params.id,
    baseMeta.routeId,
    queryClient,
    authEpoch,
    user?.id,
    user?.role,
    routeOverride?.dynamicLabels,
  ])

  const routeMeta = useMemo(
    () =>
      resolveRouteMeta(pathname, user?.role, {
        dynamicLabels: mergedDynamicLabels,
        currentLabel: sanitizeBreadcrumbLabel(routeOverride?.currentLabel),
      }),
    [pathname, user?.role, mergedDynamicLabels, routeOverride?.currentLabel],
  )

  const breadcrumbItems = useMemo<GlobalBreadcrumbNode[]>(() => {
    const items: GlobalBreadcrumbNode[] = routeMeta.breadcrumbs.map((crumb) => ({
      id: crumb.id,
      label: crumb.label,
      href: crumb.href,
      isHome: crumb.isHome,
      isCurrent: crumb.isCurrent,
    }))

    // Apply authorized parentOverride (e.g. preserving list filters/search or dynamic navigation origin).
    if (
      routeOverride?.parentOverride &&
      items.length >= 2 &&
      isAuthorizedRolePath(routeOverride.parentOverride.href, basePath)
    ) {
      const parentIdx = items.length - 2
      if (!items[parentIdx].isHome) {
        items[parentIdx] = {
          ...items[parentIdx],
          label: routeOverride.parentOverride.label || items[parentIdx].label,
          href: routeOverride.parentOverride.href,
          state: routeOverride.parentOverride.state,
        }
      }
    }

    // Insert optional authorized extra ancestors before current page (e.g. Survey Review -> Defect Verify).
    if (routeOverride?.extraAncestors?.length && items.length >= 2) {
      const validExtras: GlobalBreadcrumbNode[] = routeOverride.extraAncestors
        .filter((extra) => !extra.href || isAuthorizedRolePath(extra.href, basePath))
        .map((extra, idx) => ({
          id: `extra-ancestor-${idx}`,
          label: extra.label,
          href: extra.href,
          state: extra.state,
          onClick: extra.onClick,
          isCurrent: false,
        }))
      if (validExtras.length) {
        items.splice(items.length - 1, 0, ...validExtras)
      }
    }

    // Append query-param / local-state detail trail (e.g. ?caseId=, ?repairPackageId=, ?taskId=).
    if (routeOverride?.trailExtension?.length && items.length >= 1) {
      const lastRouteIdx = items.length - 1
      items[lastRouteIdx] = {
        ...items[lastRouteIdx],
        isCurrent: false,
        href: pathname,
        onClick: routeOverride.onExitTrailExtension,
      }
      routeOverride.trailExtension.forEach((ext, idx) => {
        const isLastExt = idx === routeOverride.trailExtension!.length - 1
        items.push({
          id: `trail-ext-${idx}`,
          label: ext.label,
          href: !isLastExt && isAuthorizedRolePath(ext.href, basePath) ? ext.href : undefined,
          state: ext.state,
          onClick: !isLastExt ? ext.onClick : undefined,
          isCurrent: isLastExt,
        })
      })
    }

    // Append active PageSubView stack entries so subviews update Global Header with zero duplicate breadcrumbs.
    if (subviews.length > 0 && items.length >= 1) {
      const topSubview = subviews[subviews.length - 1]
      const lastIdx = items.length - 1
      items[lastIdx] = {
        ...items[lastIdx],
        isCurrent: false,
        href: items[lastIdx].isHome ? routeMeta.dashboardPath : undefined,
        onClick: topSubview.onBack,
      }
      items.push({
        id: `subview-${subviews.length}`,
        label: topSubview.label,
        isCurrent: true,
      })
    }

    if (projectSelector && ['pm-alignment', 'sup-alignment'].includes(routeMeta.sidebarItemId ?? '')) {
      return items.filter(item => !['pm-project-detail', 'sup-project-detail'].includes(item.id))
    }
    return items
  }, [routeMeta, routeOverride, subviews, basePath, pathname, projectSelector])

  const expandedState = isMobile ? openMobile : open

  const handleUserThemeChange = (next: ThemePreference) => {
    if (next === 'system') {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
      setTheme(prefersDark ? 'dark' : 'light')
      return
    }
    setTheme(next as ThemeMode)
  }

  const sidebarTriggerButton = (
    <SidebarTrigger
      aria-label={expandedState ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
      aria-expanded={expandedState}
      aria-controls="roadguard-navigation"
      className="h-9 w-9 shrink-0 rounded-lg border border-transparent text-[var(--foreground)] hover:bg-[var(--hover-bg)] hover:border-[var(--border)] transition-colors cursor-pointer"
    >
      {isMobile ? (
        <MenuIcon state={openMobile} size={18} />
      ) : open ? (
        <PanelLeftClose className="w-[18px] h-[18px]" aria-hidden="true" />
      ) : (
        <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true" />
      )}
    </SidebarTrigger>
  )

  return (
    <header
      ref={headerRef}
      className="rg-office-header sticky top-0 z-40 h-16 rg-topbar-holo px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0"
    >
      {/* Left: Sidebar Toggle -> Home Icon -> Breadcrumb Navigation */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
        {isMobile ? (
          sidebarTriggerButton
        ) : (
          <Tooltip
            content={open ? 'Thu gọn menu điều hướng (Ctrl+B)' : 'Mở menu điều hướng (Ctrl+B)'}
            position="bottom"
          >
            {sidebarTriggerButton}
          </Tooltip>
        )}

        <div
          aria-hidden="true"
          className="rg-header-breadcrumb h-5 w-px bg-[var(--border)] shrink-0"
        />

        <div className="rg-header-breadcrumb flex min-w-0 flex-1">
          <GlobalBreadcrumb items={breadcrumbItems} dashboardPath={routeMeta.dashboardPath} />
        </div>
      </div>

      {/* Right: Header Actions (Command Palette Ctrl+K, Theme Switch, Notifications & UserMenu) */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {projectSelector}
        {onOpenCommandPalette && (
          <Tooltip content="Tìm nhanh màn hình & lệnh (Ctrl+K)" position="bottom" className="shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Tìm nhanh chức năng (Ctrl+K)"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 lg:px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" aria-hidden="true" />
              <span className="rg-header-search-label">Tìm nhanh...</span>
              <kbd className="rg-header-search-shortcut items-center rounded border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text-muted)]">
                Ctrl K
              </kbd>
            </button>
          </Tooltip>
        )}

        <div
          className="rg-header-theme-options items-center shrink-0"
          onPointerDownCapture={(e) => {
            lastThemeOriginRef.current = { x: e.clientX, y: e.clientY }
          }}
        >
          <SegmentedControl
            label="Chế độ giao diện"
            value={theme}
            onValueChange={(value) => setTheme(value as ThemeMode, lastThemeOriginRef.current)}
            options={[
              {
                value: 'light',
                label: 'Sáng',
                accessory: <Sun className="inline w-3.5 h-3.5 ml-1 transition-transform duration-200" aria-hidden="true" />,
              },
              {
                value: 'dark',
                label: 'Tối',
                accessory: <Moon className="inline w-3.5 h-3.5 ml-1 transition-transform duration-200" aria-hidden="true" />,
              },
            ]}
          />
        </div>

        <div className="rg-header-theme-toggle shrink-0">
          <Tooltip
            content={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            position="bottom"
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={(e) => toggleTheme(themeOriginFromEvent(e))}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="!h-9 !px-2.5"
            >
              <SunMoonIcon state={theme === 'dark'} size={16} />
            </Button>
          </Tooltip>
        </div>

        <NotificationBell
          key={JSON.stringify([authEpoch, user?.id, user?.role])}
          inboxPath={`${basePath}/notifications`}
        />

        <div className="pl-1 sm:pl-1.5 border-l border-[var(--border-subtle)] flex items-center shrink-0">
          <UserMenu
            className="rg-header-account-trigger"
            align="end"
            showName
            showTheme
            theme={theme}
            onThemeChange={handleUserThemeChange}
            user={{
              name: displayName,
              email: user?.email || roleTitle,
              plan: roleShort,
              avatarSrc: !avatarError ? user?.avatar_url || undefined : undefined,
            }}
            labels={{
              theme: 'Giao diện',
              light: 'Sáng',
              dark: 'Tối',
              system: 'Hệ thống',
              signOut: 'Đăng xuất',
              signingOut: 'Đang đăng xuất...',
              accountMenu: 'Tài khoản người dùng',
            }}
            items={[
              {
                label: 'Hồ sơ cá nhân',
                icon: <UserCircle className="w-4 h-4" />,
                onSelect: () => navigate(`${basePath}/profile`),
              },
              {
                label: 'Thông báo',
                icon: <Bell className="w-4 h-4" />,
                onSelect: () => navigate(`${basePath}/notifications`),
              },
              ...(onOpenCommandPalette
                ? [
                    {
                      label: 'Tìm nhanh chức năng',
                      icon: <Search className="w-4 h-4" />,
                      keys: ['Ctrl', 'K'],
                      onSelect: onOpenCommandPalette,
                    },
                  ]
                : []),
            ]}
            onSignOut={async () => {
              try {
                await logout()
              } catch {
                setAvatarError(false)
              }
              navigate('/login')
            }}
          />
        </div>
      </div>
    </header>
  )
}
