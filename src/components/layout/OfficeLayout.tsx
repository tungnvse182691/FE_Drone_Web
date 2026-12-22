import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArcProvider, type ArcLinkProps } from '@/components/arc/lib/arc-provider'
import { useAuthStore } from '../../store/authStore'
import { scheduleAuthenticatedPreload } from '../../utils/appPreloader'
import { NavigationIntentContext } from './navigationIntent'
import { BreadcrumbProvider } from './BreadcrumbContext'
import { SidebarInset, SidebarProvider } from '../ui/sidebar'
import { Header } from './Header'
import { OfficeProjectOutlet, OfficeProjectSelect, useOfficeProject } from './OfficeProject'
import { Sidebar } from './Sidebar'
const CommandPaletteDialog = lazy(() =>
  import('./CommandPaletteDialog').then((m) => ({ default: m.CommandPaletteDialog })),
)
import {
  RouteSuspenseFallback,
  finishRouteProgress,
  startRouteProgress,
  type SkeletonVariant,
} from '../ui/StateBlocks'
import { RouteErrorBoundary } from '../ui/ErrorBoundaries'
import { isFullBleedWorkspace } from '../../config/navigation'
import { scrollMainTo } from '../../utils/mainScroll'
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
  const { pathname, search } = useLocation()
  const workspace = useOfficeProject()
  const queryClient = useQueryClient()
  const authStatus = useAuthStore((s) => s.status)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const userId = useAuthStore((s) => s.user?.id)
  const userRole = useAuthStore((s) => s.user?.role)
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword)
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandMounted, setCommandMounted] = useState(false)
  const [pendingPath, setPendingPath] = useState<string | null>(null)

  const markNavigating = useCallback(
    (targetPath: string) => {
      const next = targetPath.split('?')[0]
      if (!next || next === pathname) return
      setPendingPath(next)
      startRouteProgress()
    },
    [pathname],
  )

  const navIntentValue = useMemo(
    () => ({ pendingPath, markNavigating }),
    [pendingPath, markNavigating],
  )

  const handleCommandOpenChange = useCallback((nextOpen: boolean) => {
    if (nextOpen) setCommandMounted(true)
    setCommandOpen(nextOpen)
  }, [])

  // Controlled idle preloading of lightweight chunks & shared project catalog inside authenticated shell
  useEffect(() => {
    return scheduleAuthenticatedPreload(queryClient)
  }, [queryClient, authStatus, authEpoch, userId, userRole, mustChangePassword])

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

  // Settle top route progress bar, clear pending navigation state, and reset scroll on route change
  useEffect(() => {
    setPendingPath(null)
    finishRouteProgress()
    scrollMainTo(0, 'auto')
  }, [pathname])

  const handleSidebarOpenChange = useCallback((nextOpen: boolean) => {
    setSidebarOpen(nextOpen)
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen))
    } catch {
      // Ignore restricted storage
    }
  }, [])

  const handleOpenCommandPalette = useCallback(() => {
    handleCommandOpenChange(true)
  }, [handleCommandOpenChange])

  const skeletonVariant = inferSkeletonVariant(pathname)
  const isFullBleed = isFullBleedWorkspace(pathname)

  return (
    <NavigationIntentContext.Provider value={navIntentValue}>
      <BreadcrumbProvider>
      <ArcProvider link={ArcRouterLink}>
      <div className="rg-office-layout min-h-dvh md:h-dvh md:overflow-hidden relative">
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
          className="relative z-10 min-h-dvh md:h-full md:min-h-0 md:overflow-hidden w-full"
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

          <SidebarInset className="md:h-full md:min-h-0 md:overflow-hidden">
            <Header onOpenCommandPalette={handleOpenCommandPalette}
              projectSelector={<OfficeProjectSelect workspace={workspace} />} />

            <main
              id="main-content"
              className="flex-1 min-h-0 min-w-0 w-full md:overflow-y-auto md:overscroll-contain"
            >
              <div
                id="rg-main-stage"
                className={
                  isFullBleed
                    ? 'min-w-0 w-full space-y-5 px-3 py-3 sm:px-4 sm:py-4'
                    : 'min-w-0 w-full max-w-[1640px] mx-auto space-y-5 px-4 py-5 sm:px-6 sm:py-6 xl:px-8'
                }
              >
                <div id="rg-main-subview" className="min-w-0" />
                <div id="rg-main-content" className="min-w-0">
                  <RouteErrorBoundary resetKeys={[pathname, search]}>
                    <Suspense fallback={<RouteSuspenseFallback variant={skeletonVariant} />}>
                      <OfficeProjectOutlet workspace={workspace} />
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
      </BreadcrumbProvider>
    </NavigationIntentContext.Provider>
  )
}
