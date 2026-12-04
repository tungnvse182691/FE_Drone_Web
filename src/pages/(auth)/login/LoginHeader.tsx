import React from 'react'
import { useThemeStore } from '../../../store/themeStore'
import { Button } from '@/components/arc/button/button'
import { SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'

export const AuthTopbar: React.FC = () => {
  const { theme, toggleTheme } = useThemeStore()
  return (
    <header className="w-full px-5 sm:px-10 py-3 flex items-center justify-between z-10 border-b border-[var(--rg-border)] bg-[var(--rg-surface-strong)] backdrop-blur-xl">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="/logo.png"
          alt="Logo Hoàng Hải RoadGuard"
          className="w-10 h-10 rounded-full object-cover border-2 border-[#f97316]/60 shadow-sm shrink-0"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-xs sm:text-sm font-extrabold text-[var(--rg-text)] tracking-wider uppercase truncate">
            Hoàng Hải RoadGuard
          </span>
          <span className="text-[11px] text-[var(--rg-text-secondary)] truncate">
            Hạ tầng giao thông đường bộ
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-[var(--rg-text-secondary)] px-3 py-1 rounded-full border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Trực tuyến</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối Cam'}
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
    <footer className="w-full px-5 sm:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between text-xs text-[var(--rg-text-muted)] z-10 gap-2 border-t border-[var(--rg-border)] bg-[var(--rg-surface-strong)] backdrop-blur-md">
      <span>© 2026 Hoàng Hải RoadGuard</span>
      <div className="flex items-center gap-3 font-mono">
        <span>TCVN 10380:2014</span>
        <span>·</span>
        <span>TCVN 8819:2011</span>
      </div>
    </footer>
  )
}
