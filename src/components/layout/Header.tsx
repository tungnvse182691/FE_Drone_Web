import React, { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, UserCircle } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore, type ThemeMode } from '../../store/themeStore'
import { RoleCode } from '../../types/enums'
import { useNotificationInbox } from '../../hooks/useNotificationInbox'
import { resolveRouteMeta } from '../../config/navigation'
import { Tooltip } from '../ui/Tooltip'
import { SidebarTrigger, useSidebar } from '../ui/sidebar'
import { Button } from '@/components/arc/button/button'
import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { UserMenu, type ThemePreference } from '@/components/arc/user-menu/user-menu'
import { BellIcon, MenuIcon, SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'

export interface HeaderProps {
  headerRef?: React.Ref<HTMLElement>
  sidebarOpen?: boolean
  onToggleSidebar?: () => void
  onOpenCommandPalette?: () => void
}

export const Header: React.FC<HeaderProps> = ({
  headerRef,
  onOpenCommandPalette,
}) => {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const { theme, setTheme, toggleTheme } = useThemeStore()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { open, isMobile, openMobile } = useSidebar()
  const { items } = useNotificationInbox()
  const [avatarError, setAvatarError] = useState(false)

  const unreadCount = items.filter((item) => !item.read).length
  const hasUnread = unreadCount > 0

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const roleShort = isSupervisor ? 'SUP' : 'PM'
  const roleTitle = isSupervisor ? 'Kỹ sư Giám sát (SUP)' : 'Chỉ huy trưởng (PM)'

  const displayName =
    user?.full_name ||
    (user as { displayName?: string } | null)?.displayName ||
    (user?.email ? user.email.split('@')[0] : 'Kỹ sư Hoàng Hải')

  const routeMeta = useMemo(
    () => resolveRouteMeta(pathname, user?.role),
    [pathname, user?.role],
  )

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
      className="sticky top-0 z-40 h-16 rg-topbar-holo px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3 shrink-0"
    >
      {/* Left: Sidebar trigger, compact mobile mark & Arc Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0 flex-1">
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

        <button
          type="button"
          onClick={() => navigate(`${basePath}/dashboard`)}
          className="md:hidden flex items-center gap-2 shrink-0 text-left cursor-pointer rounded-lg pr-0.5"
          aria-label="Về trang Tổng quan RoadGuard"
        >
          <img
            src="/logo.png"
            alt="Logo Hoàng Hải"
            className="w-8 h-8 rounded-full object-cover ring-2 ring-[var(--accent-border)] shrink-0"
          />
          <span className="hidden min-[400px]:inline font-extrabold text-[13px] tracking-tight text-[var(--accent-ink)] whitespace-nowrap">
            HOÀNG HẢI
          </span>
        </button>

        <div className="hidden sm:flex items-center gap-2 min-w-0">
          <div className="rg-breadcrumb-wrap min-w-0 overflow-hidden">
            <Breadcrumb
              items={routeMeta.breadcrumbs}
              ariaLabel="Vị trí điều hướng"
            />
          </div>
        </div>
      </div>

      {/* Right: Command Palette Ctrl+K, Theme Switch, Real Notifications & Arc UserMenu */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {onOpenCommandPalette && (
          <Tooltip content="Tìm nhanh màn hình & lệnh (Ctrl+K)" position="bottom">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Tìm nhanh chức năng (Ctrl+K)"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 lg:px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" aria-hidden="true" />
              <span className="hidden min-[1400px]:inline">Tìm nhanh...</span>
              <kbd className="hidden md:inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text-muted)]">
                Ctrl K
              </kbd>
            </button>
          </Tooltip>
        )}

        <div className="hidden xl:flex items-center">
          <SegmentedControl
            label="Chế độ giao diện"
            value={theme}
            onValueChange={(value) => setTheme(value as ThemeMode)}
            options={[
              {
                value: 'light',
                label: 'Sáng',
                accessory: <Sun className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />,
              },
              {
                value: 'dark',
                label: 'Tối',
                accessory: <Moon className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />,
              },
            ]}
          />
        </div>

        <div className="xl:hidden">
          <Tooltip
            content={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            position="bottom"
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="!h-9 !px-2.5"
            >
              <SunMoonIcon state={theme === 'dark'} size={16} />
            </Button>
          </Tooltip>
        </div>

        <Tooltip
          content={
            hasUnread
              ? `Thông báo điều hành (${unreadCount} chưa đọc)`
              : 'Thông báo điều hành & Bàn giao hồ sơ'
          }
          position="bottom"
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`${basePath}/notifications`)}
            aria-label={hasUnread ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
            className="relative !h-9 !px-2.5"
          >
            <BellIcon state={hasUnread} size={18} />
            {hasUnread && (
              <span
                aria-hidden="true"
                className="ml-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none font-mono"
                style={{
                  background: 'var(--cta-bg)',
                  color: 'var(--cta-fg)',
                }}
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Button>
        </Tooltip>

        <div className="pl-1.5 border-l border-[var(--border-subtle)] flex items-center">
          <UserMenu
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
                label: hasUnread ? `Thông báo (${unreadCount})` : 'Thông báo bàn giao',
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
