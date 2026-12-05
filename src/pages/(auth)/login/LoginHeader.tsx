import React from 'react'
import { useThemeStore } from '../../../store/themeStore'
import { Button } from '@/components/arc/button/button'
import { SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'

export const AuthTopbar: React.FC = () => {
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  return (
    <header className="w-full h-16 px-5 sm:px-10 flex items-center justify-between z-10 rg-topbar-holo">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="/logo.png"
          alt="Logo Hoàng Hải RoadGuard"
          className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--accent-border)] shadow-sm shrink-0"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-xs sm:text-sm font-extrabold text-[var(--foreground)] tracking-wider uppercase truncate">
            Hoàng Hải RoadGuard
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] truncate">
            Hệ thống quản lý bảo hành &amp; sửa chữa hạ tầng đường bộ
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)]">
          <span className="w-2 h-2 rounded-full bg-[var(--success)]" aria-hidden="true" />
          <span>Trực tuyến</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          <SunMoonIcon state={theme === 'dark'} size={15} />
          <span className="hidden sm:inline">{theme === 'dark' ? 'Tối' : 'Sáng'}</span>
        </Button>
      </div>
    </header>
  )
}

export const LoginHeader = AuthTopbar

export const LoginFooter: React.FC = () => {
  return (
    <footer className="w-full px-5 sm:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between text-xs text-[var(--text-muted)] z-10 gap-2 border-t border-[var(--header-border)] bg-[var(--header-bg)] backdrop-blur-md">
      <span>© 2026 Hoàng Hải RoadGuard</span>
      <div className="flex items-center gap-3 font-mono">
        <span>TCVN 10380:2014</span>
        <span>·</span>
        <span>TCVN 8819:2011</span>
      </div>
    </footer>
  )
}
