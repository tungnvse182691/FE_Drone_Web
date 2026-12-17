import type { ReactNode, Ref } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore } from '../../store/themeStore'
import { RoleCode } from '../../types/enums'
import { NotificationBell } from './NotificationBell'

interface HeaderProps {
  projectPicker: ReactNode
  isMobile: boolean
  sidebarOpen: boolean
  drawerOpen: boolean
  toggleRef: Ref<HTMLButtonElement>
  onToggleSidebar: () => void
  onOpenCommandPalette: () => void
  inert: boolean
}

export function Header({
  projectPicker, isMobile, sidebarOpen, drawerOpen, toggleRef,
  onToggleSidebar, onOpenCommandPalette, inert,
}: HeaderProps) {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  const toggleLabel = isMobile ? 'Mở điều hướng'
    : sidebarOpen ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'
  const SidebarIcon = isMobile ? Menu : sidebarOpen ? PanelLeftClose : PanelLeftOpen
  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const sidebarToggle = (
    <button
      ref={toggleRef}
      type="button"
      aria-label={toggleLabel}
      aria-expanded={isMobile ? drawerOpen : sidebarOpen}
      aria-controls={!isMobile || drawerOpen ? 'roadguard-sidebar' : undefined}
      title={`${toggleLabel} – Ctrl+B`}
      className="rg-office-control rg-office-toggle"
      onClick={isMobile ? undefined : onToggleSidebar}
    >
      <SidebarIcon aria-hidden="true" />
    </button>
  )

  return (
    <header className="rg-office-header" inert={inert}>
      {isMobile ? <Dialog.Trigger asChild>{sidebarToggle}</Dialog.Trigger> : sidebarToggle}
      {projectPicker}
      <div className="rg-office-tools">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Tìm nhanh"
          title="Tìm nhanh (Ctrl+K)"
          className="rg-office-control rg-office-find"
        >
          <Search aria-hidden="true" />
          <span>Tìm nhanh</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Đổi giao diện"
          title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          className="rg-office-control"
        >
          <ThemeIcon aria-hidden="true" />
        </button>
        <NotificationBell
          key={JSON.stringify([authEpoch, user?.id, user?.role])}
          inboxPath={`${basePath}/notifications`}
        />
      </div>
    </header>
  )
}
