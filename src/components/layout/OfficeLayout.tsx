import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { ArcProvider, type ArcLinkProps } from '@/components/arc/lib/arc-provider'
import { SidebarInset, SidebarProvider } from '../ui/sidebar'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
const CommandPaletteDialog = lazy(() =>
  import('./CommandPaletteDialog').then((m) => ({ default: m.CommandPaletteDialog })),
)
import {
  RouteSuspenseFallback,
  finishRouteProgress,
  type SkeletonVariant,
} from '../ui/StateBlocks'
import { RouteErrorBoundary } from '../ui/ErrorBoundaries'
import { isFullBleedWorkspace } from '../../config/navigation'
import './officeLayout.css'

const SIDEBAR_STORAGE_KEY = 'roadguard.sidebar.open'

function ArcRouterLink({ href, ref, ...rest }: ArcLinkProps) {
  if (/^(https?:|mailto:|tel:)/i.test(href)) {
    return <a ref={ref} href={href} {...rest} />
  }
  return <Link ref={ref} to={href} {...rest} />
}

function inferSkeletonVariant(pathname: string): SkeletonVariant {
  if (/\/dashboard$/i.test(pathname)) return 'dashboard'
  if (/\/(alignment|drone-mission|ai-inbox|cases|defects|evidence-closeout|fast-track|dispatch)(\/|$)/i.test(pathname)) {
    return 'split'
  }
  if (/\/surveys\/[^/]+(\/|$)/i.test(pathname)) return 'split'
  if (/\/(projects|proposals|work-packages|approvals)\/[^/]+$/i.test(pathname) || /\/(profile|research-validation|rpt-09|risk-analytics)(\/|$)/i.test(pathname)) {
    return 'detail'
  }
  if (/\/(projects|proposals|work-packages|repair-batches|acceptance|surveys|drones|personnel|team|audit-trail|rpt-10|system-control|retention|legal-hold|reports|offline|notifications|field-tasks)(\/|$)/i.test(pathname)) {
    return 'table'
  }
  return 'dashboard'
}

function initialSidebarOpen(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (stored === 'true' || stored === 'false') {
      return stored === 'true'
    }
  } catch {
    // Storage can be unavailable in a restricted browser session.
  }
  return window.matchMedia('(min-width: 1024px)').matches
}

export function OfficeLayout() {
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandMounted, setCommandMounted] = useState(false)

  const handleCommandOpenChange = useCallback((nextOpen: boolean) => {
    if (nextOpen) setCommandMounted(true)
    setCommandOpen(nextOpen)
  }, [])

  // Preload CommandPaletteDialog chunk when idle inside authenticated Office shell
  // so Ctrl+K opens in <100ms without adding it to the public /login bundle.
  useEffect(() => {
    const preload = () => {
      void import('./CommandPaletteDialog').catch(() => {})
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preload, { timeout: 1200 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = globalThis.setTimeout(preload, 600)
    return () => globalThis.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        event.stopPropagation()
        setCommandMounted(true)
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  // Settle top route progress bar smoothly on navigation without remounting App Shell
  useEffect(() => {
    finishRouteProgress()
  }, [pathname])

  const handleSidebarOpenChange = useCallback((nextOpen: boolean) => {
    setSidebarOpen(nextOpen)
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen))
    } catch {
      // Ignore restricted storage
    }
  }, [])

  const skeletonVariant = inferSkeletonVariant(pathname)
  const isFullBleed = isFullBleedWorkspace(pathname)

  return (
    <ArcProvider link={ArcRouterLink}>
      <div className="rg-office-layout min-h-svh relative">
        {/* Ambient Holographic Stage */}
        <div className="rg-ambient-stage" aria-hidden="true">
          <div className="rg-orb rg-orb-1" />
          <div className="rg-orb rg-orb-2" />
          <div className="rg-orb rg-orb-3" />
          <div className="rg-ambient-grid" />
        </div>

        <SidebarProvider
          open={sidebarOpen}
          onOpenChange={handleSidebarOpenChange}
          className="relative z-10 min-h-svh w-full"
          style={
            {
              '--sidebar-width': '16rem',
              '--sidebar-width-icon': '4rem',
            } as React.CSSProperties
          }
        >
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:px-3 focus:py-2 focus:text-xs focus:font-semibold"
            style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            Chuyển đến nội dung chính
          </a>

          <Sidebar />

          <SidebarInset>
            <Header onOpenCommandPalette={() => handleCommandOpenChange(true)} />

            <main
              id="main-content"
              className={
                isFullBleed
                  ? 'flex-1 min-w-0 w-full px-3 py-3 sm:px-4 sm:py-4'
                  : 'flex-1 min-w-0 w-full max-w-[1640px] mx-auto px-4 py-5 sm:px-6 sm:py-6 xl:px-8'
              }
            >
              <div id="rg-main-stage" className="min-w-0 space-y-5">
                <div id="rg-main-subview" className="min-w-0" />
                <div id="rg-main-content" className="min-w-0">
                  <RouteErrorBoundary resetKeys={[pathname]}>
                    <Suspense fallback={<RouteSuspenseFallback variant={skeletonVariant} />}>
                      <Outlet />
                    </Suspense>
                  </RouteErrorBoundary>
                </div>
              </div>
            </main>
          </SidebarInset>

          {commandMounted && (
            <Suspense fallback={null}>
              <CommandPaletteDialog open={commandOpen} onOpenChange={handleCommandOpenChange} />
            </Suspense>
          )}
        </SidebarProvider>
      </div>
    </ArcProvider>
  )
}
