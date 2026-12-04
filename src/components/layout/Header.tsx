import React, { useState } from 'react'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore } from '../../store/themeStore'
import { RoleCode } from '../../types/enums'
import { useNavigate } from 'react-router-dom'
import { Tooltip } from '../ui/Tooltip'
import { useNotificationInbox } from '../../hooks/useNotificationInbox'
import { Button } from '@/components/arc/button/button'
import { BellIcon, MenuIcon, SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'
import { LogOut } from 'lucide-react'

interface HeaderProps {
  headerRef?: React.Ref<HTMLElement>
  sidebarOpen?: boolean
  onToggleSidebar?: () => void
}

export const Header: React.FC<HeaderProps> = ({ headerRef, sidebarOpen = true, onToggleSidebar }) => {
  const { user, logout } = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const navigate = useNavigate()
  const { items } = useNotificationInbox()
  const hasUnread = items.some((item) => !item.read)
  const [avatarError, setAvatarError] = useState(false)

  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const roleTitle = isSupervisor ? 'Kỹ sư Giám sát (SUP)' : 'Chỉ huy trưởng (PM)'

  const displayName =
    user?.full_name ||
    (user as any)?.displayName ||
    (user?.email ? user.email.split('@')[0] : 'Kỹ sư Hoàng Hải')

  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w: string) => w[0]?.toUpperCase())
      .join('') || 'HH'

  return (
    <header
      ref={headerRef}
      className="rg-layout-header px-3 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-40 shrink-0"
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        {onToggleSidebar && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={sidebarOpen}
            aria-controls="roadguard-navigation"
            className="!px-2 shrink-0"
          >
            <MenuIcon state={sidebarOpen} size={18} />
          </Button>
        )}

        <button
          type="button"
          onClick={() => navigate(`${basePath}/dashboard`)}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer group"
        >
          <img
            src="/logo.png"
            alt="Logo Hoàng Hải"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-[#f97316]/50 shrink-0"
          />
          <div className="flex flex-col min-w-0">
            <span className="font-extrabold text-base sm:text-lg tracking-tight text-[#f97316] leading-tight truncate">
              HOÀNG HẢI
            </span>
            <span className="text-[11px] text-[var(--rg-text-secondary)] font-medium tracking-wide hidden md:inline-block truncate">
              Quản lý bảo hành &amp; sửa chữa hạ tầng đường bộ
            </span>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Đổi giao diện Sáng / Tối Hologram */}
        <Tooltip content={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối Cam'}>
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối Cam'}
            className="!px-2.5"
          >
            <SunMoonIcon state={theme === 'dark'} size={16} />
            <span className="hidden xl:inline text-xs">{theme === 'dark' ? 'Tối' : 'Sáng'}</span>
          </Button>
        </Tooltip>

        {/* Thông báo */}
        <Tooltip content="Thông báo điều hành & Bàn giao hồ sơ">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`${basePath}/notifications`)}
            aria-label="Thông báo"
            className="relative !px-2.5"
          >
            <BellIcon state={hasUnread} size={18} />
            {hasUnread && (
              <span
                aria-label="Có thông báo chưa đọc"
                className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#f97316] rounded-full ring-2 ring-[var(--rg-canvas)]"
              />
            )}
          </Button>
        </Tooltip>

        {/* Hồ sơ cá nhân cấp trang (không mở modal) */}
        <div className="flex items-center gap-2 pl-2 border-l border-[var(--rg-border)]">
          <Tooltip content="Mở hồ sơ cá nhân">
            <button
              type="button"
              onClick={() => navigate(`${basePath}/profile`)}
              className="flex items-center gap-2.5 text-left px-2 py-1 rounded-xl hover:bg-[var(--rg-surface-muted)] transition-colors cursor-pointer group"
            >
              <div className="relative shrink-0">
                {!avatarError && user?.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={displayName}
                    onError={() => setAvatarError(true)}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-[#f97316]/40 group-hover:ring-[#f97316] transition-all"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--rg-brand-soft)] border border-[var(--rg-border-strong)] text-[var(--rg-brand-text)] font-bold text-xs flex items-center justify-center font-mono">
                    {initials}
                  </div>
                )}
                <span className="absolute bottom-0 right-0 w-2 h-2 bg-emerald-500 border-2 border-[var(--rg-canvas)] rounded-full" />
              </div>
              <div className="hidden lg:block min-w-0">
                <div className="text-xs font-bold text-[var(--rg-text)] leading-tight group-hover:text-[#f97316] transition-colors truncate max-w-[140px]">
                  {displayName}
                </div>
                <div className="text-[11px] text-[var(--rg-text-muted)] font-medium truncate">{roleTitle}</div>
              </div>
            </button>
          </Tooltip>

          {/* Đăng xuất */}
          <Tooltip content="Đăng xuất khỏi hệ thống">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Đăng xuất"
              onClick={() => {
                logout()
                navigate('/login')
              }}
              className="!px-2 text-[var(--rg-text-muted)] hover:!text-rose-400"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </Tooltip>
        </div>
      </div>
    </header>
  )
}
