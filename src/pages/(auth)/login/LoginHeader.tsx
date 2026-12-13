import React from 'react'
import { useThemeStore, themeOriginFromEvent } from '../../../store/themeStore'
import { Button } from '@/components/arc/button/button'
import { SunMoonIcon } from '@/components/arc/icon-morph/icon-morph'
import brandLogoUrl from '@/assets/brand-logo.webp'

export const AuthTopbar: React.FC<{ loginPage?: boolean }> = ({ loginPage = false }) => {
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)
  return (
    <header className={`w-full h-16 px-5 sm:px-10 flex items-center justify-between z-20 shrink-0 text-slate-100 ${loginPage ? 'border-b border-white/10 bg-black/15' : 'border-b border-white/10 bg-[#0b0e14]/75 backdrop-blur-md'}`}>
      <div className="flex items-center gap-3 min-w-0">
        <img
          src={brandLogoUrl}
          alt="Logo Hoàng Hải Warranty System"
          width={36}
          height={36}
          decoding="async"
          className="w-9 h-9 rounded-full object-cover ring-2 ring-[#f97316]/60 shadow-sm shrink-0 bg-white"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase truncate">
            HOÀNG HẢI WARRANTY SYSTEM
          </span>
          {!loginPage && <span className="text-[11px] text-slate-300 truncate">
            Hệ thống quản lý bảo hành &amp; sửa chữa hạ tầng đường bộ
          </span>}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {!loginPage && <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-200 px-3 py-1 rounded-full border border-white/15 bg-white/5">
          <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>Trực tuyến</span>
        </div>}
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => toggleTheme(themeOriginFromEvent(e))}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          <SunMoonIcon state={theme === 'dark'} size={15} />
          <span className="hidden sm:inline">{theme === 'dark' ? 'Tối' : 'Sáng'}</span>
        </Button>
      </div>
    </header>
  )
}

export const LoginHeader: React.FC<{ loginPage?: boolean }> = ({ loginPage = false }) => <AuthTopbar loginPage={loginPage} />

export const LoginFooter: React.FC = () => {
  return (
    <footer className="w-full px-5 sm:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-300/80 z-20 gap-2 border-t border-white/10 bg-[#0b0e14]/75 backdrop-blur-md">
      <span>© 2026 Hoàng Hải Warranty System</span>
      <div className="flex items-center gap-3 font-mono">
        <span>TCVN 10380:2014</span>
        <span>·</span>
        <span>TCVN 8819:2011</span>
      </div>
    </footer>
  )
}
