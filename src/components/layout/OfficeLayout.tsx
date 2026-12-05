import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { officeRouteChanged, prioritizeOfficeMenu, startOfficeWarmup } from '../../api/officeWarmup'
import './officeLayout.css'

const SIDEBAR_STORAGE_KEY = 'roadguard.sidebar.open'
const HEADER_SCROLL_THRESHOLD = 16

function initialSidebarOpen() {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (stored === 'true' || stored === 'false') return stored === 'true'
  } catch {
    // Storage can be unavailable in a restricted browser session.
  }
  return window.matchMedia('(min-width: 768px)').matches
}

export function OfficeLayout() {
  const { pathname } = useLocation()
  const rootRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)

  useEffect(() => {
    officeRouteChanged(pathname)
    if (pathname !== '/sup/dashboard') startOfficeWarmup()
  }, [pathname])

  const warmLink = (target: EventTarget, previous: EventTarget | null) => {
    const link = target instanceof Element ? target.closest('a[href], [data-warm-route]') : null
    if (previous instanceof Node && link?.contains(previous)) return
    const route = link?.getAttribute('data-warm-route') ?? link?.getAttribute('href')
    if (route?.startsWith('/')) prioritizeOfficeMenu(route.split(/[?#]/, 1)[0])
  }

  useEffect(() => {
    const root = rootRef.current
    const header = headerRef.current
    if (!root || !header) return

    const headerHeight = header.offsetHeight
    let previousY = Math.max(0, window.scrollY)
    let distance = 0
    let frame: number | null = null
    let hidden = false

    const updateHeader = (nextHidden: boolean) => {
      if (hidden === nextHidden) return
      hidden = nextHidden
      root.toggleAttribute('data-header-hidden', hidden)
      header.inert = hidden
    }

    const onScroll = () => {
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => {
        frame = null
        const y = Math.max(0, window.scrollY)
        const delta = y - previousY
        previousY = y

        // Keep the header in flow so hiding it cannot shift the document scroll position.
        if (y < headerHeight) {
          distance = 0
          updateHeader(false)
        } else if (delta !== 0) {
          distance = Math.sign(distance) === Math.sign(delta) ? distance + delta : delta
          if (distance >= HEADER_SCROLL_THRESHOLD) updateHeader(true)
          else if (distance <= -HEADER_SCROLL_THRESHOLD) updateHeader(false)
        }
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [])

  const toggleSidebar = () => {
    const nextOpen = !sidebarOpen
    setSidebarOpen(nextOpen)
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen))
    } catch {
      // The menu still works for the current session.
    }
  }

  const sidebarLabel = sidebarOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'

  return (
    <div ref={rootRef} className="rg-office-layout min-h-screen bg-brand-surfaceAlt flex flex-col"
      onPointerOver={event => warmLink(event.target, event.relatedTarget)} onFocus={event => warmLink(event.target, event.relatedTarget)}>
      <Header headerRef={headerRef} />
      <button type="button" aria-label={sidebarLabel} title={sidebarLabel}
        aria-expanded={sidebarOpen} aria-controls="roadguard-navigation" onClick={toggleSidebar}
        className="rg-layout-menu-toggle fixed left-0 z-30 flex h-9 w-6 items-center justify-center rounded-r-lg border border-l-0 border-brand-border bg-white text-slate-600 shadow-sm hover:text-slate-900 cursor-pointer">
        {sidebarOpen ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
      </button>
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <Sidebar open={sidebarOpen} />
        <main className="flex-1 min-w-0 px-6 py-4 sm:p-6 xl:p-8 mx-auto w-full">
          <div key={pathname} className="rg-page-enter">
            <Suspense fallback={<p role="status" className="p-4 text-xs text-slate-600">Đang tải trang…</p>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
