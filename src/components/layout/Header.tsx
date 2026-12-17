import React, { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, PanelLeftClose, PanelLeftOpen, Search, UserCircle } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore, type ThemeMode } from '../../store/themeStore'
import { RoleCode } from '../../types/enums'
import { resolveRouteMeta } from '../../config/navigation'
import { Tooltip } from '../ui/Tooltip'
import { SidebarTrigger, useSidebar } from '../ui/sidebar'
import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import { UserMenu, type ThemePreference } from '@/components/arc/user-menu/user-menu'
import { MenuIcon, SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'
import { NotificationBell } from './NotificationBell'

export interface HeaderProps {
  headerRef?: React.Ref<HTMLElement>
  projectPicker?: React.ReactNode
  sidebarOpen?: boolean
  onToggleSidebar?: () => void
  onOpenCommandPalette?: () => void
}

export const Header: React.FC<HeaderProps> = ({
  headerRef,
  projectPicker,
  onOpenCommandPalette,
}) => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const logout = useAuthStore((s) => s.logout)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { open, isMobile, openMobile } = useSidebar()
  const [avatarError, setAvatarError] = useState(false)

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
      className="rg-office-control rg-office-toggle"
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
      className="rg-office-header sticky top-0 z-40 flex shrink-0 items-center"
    >
      {/* Sidebar control, project scope and current location */}
      <div className="rg-office-header-start flex min-w-0 flex-1 items-center">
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

        {projectPicker && <div className="rg-office-project-scope">{projectPicker}</div>}
        <div className="hidden xl:flex items-center gap-2 min-w-0">
          <div className="rg-breadcrumb-wrap min-w-0 overflow-hidden">
            <Breadcrumb
              items={routeMeta.breadcrumbs}
              ariaLabel="Vị trí điều hướng"
            />
          </div>
        </div>
      </div>

      {/* Right: Command Palette Ctrl+K, Theme Switch, Real Notifications & Arc UserMenu */}
      <div className="rg-office-tools flex shrink-0 items-center">
        {onOpenCommandPalette && (
          <Tooltip content="Tìm nhanh màn hình & lệnh (Ctrl+K)" position="bottom">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Tìm nhanh chức năng (Ctrl+K)"
              className="rg-office-control rg-office-find"
            >
              <Search size={19} aria-hidden="true" />
              <span>Tìm nhanh</span>
              <kbd aria-hidden="true">Ctrl K</kbd>
            </button>
          </Tooltip>
        )}

        <div className="shrink-0">
          <Tooltip
            content={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            position="bottom"
          >
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="rg-office-control"
            >
              <SunMoonIcon state={theme === 'dark'} size={19} />
            </button>
          </Tooltip>
        </div>

        <NotificationBell
          key={JSON.stringify([authEpoch, user?.id, user?.role])}
          inboxPath={`${basePath}/notifications`}
        />

        <div className="flex items-center">
          <UserMenu
            className="rg-office-account"
            align="end"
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
                label: 'Thông báo bàn giao',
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
