import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { OfflineBanner, RouteSuspenseFallback } from '../ui/StateBlocks'
import './officeLayout.css'

const SIDEBAR_STORAGE_KEY = 'roadguard.sidebar.open'

function initialSidebarOpen() {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (stored === 'true' || stored === 'false') {
      if (window.matchMedia('(min-width: 768px)').matches) return stored === 'true'
      return false
    }
  } catch {
    // Storage can be unavailable in a restricted browser session.
  }
  return window.matchMedia('(min-width: 768px)').matches
}

export function OfficeLayout() {
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true))

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Auto-close mobile drawer when changing routes
  useEffect(() => {
    if (!window.matchMedia('(min-width: 768px)').matches) {
      setSidebarOpen(false)
    }
  }, [pathname])

  const toggleSidebar = () => {
    const nextOpen = !sidebarOpen
    setSidebarOpen(nextOpen)
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen))
    } catch {
      // Ignore restricted storage
    }
  }

  return (
    <div className="rg-office-layout min-h-screen flex flex-col relative">
      {/* Ambient Holographic Stage */}
      <div className="rg-ambient-stage" aria-hidden="true">
        <div className="rg-orb rg-orb-1" />
        <div className="rg-orb rg-orb-2" />
        <div className="rg-orb rg-orb-3" />
        <div className="rg-ambient-grid" />
      </div>

      <Header sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} />

      <div className="flex flex-1 min-w-0 relative z-10">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/45 md:hidden"
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <Sidebar open={sidebarOpen} onCloseMobile={() => {
          if (!window.matchMedia('(min-width: 768px)').matches) setSidebarOpen(false)
        }} />

        <main id="main-content" className="flex-1 min-w-0 px-4 py-4 sm:px-6 sm:py-6 xl:px-8 mx-auto w-full max-w-[1640px]">
          <div id="rg-main-stage" className="min-w-0 space-y-4">
            {!isOnline && <OfflineBanner />}
            <div id="rg-main-subview" className="min-w-0" />
            <div id="rg-main-content" key={pathname} className="min-w-0">
              <Suspense fallback={<RouteSuspenseFallback />}>
                <Outlet />
              </Suspense>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
