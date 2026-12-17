import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArcProvider, type ArcLinkProps } from '@/components/arc/lib/arc-provider'
import { useAuthStore } from '../../store/authStore'
import { scheduleAuthenticatedPreload } from '../../utils/appPreloader'
import { NavigationIntentContext } from './navigationIntent'
import * as Dialog from '@radix-ui/react-dialog'
import { useIsMobile } from '../../hooks/use-mobile'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { OfficeProjectPicker } from './OfficeProjectPicker'
import { projectNavigationPath, projectSwitchPath, readOfficeProjectIds } from './officeProjectScope'
import { catalogDay, catalogRefreshDelay, projectCatalogOptions } from '../../api/services/projectCatalog'
const CommandPaletteDialog = lazy(() =>
  import('./CommandPaletteDialog').then((m) => ({ default: m.CommandPaletteDialog })),
)
import {
  ErrorState,
  RouteSuspenseFallback,
  finishRouteProgress,
  startRouteProgress,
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
  return true
}

export function OfficeLayout() {
  const actorKey = useAuthStore((state) => JSON.stringify([state.authEpoch, state.user?.id, state.user?.role]))
  return <OfficeSession key={actorKey} />
}

function OfficeSession() {
  const { pathname, search, hash, key: locationKey } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const authStatus = useAuthStore((s) => s.status)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const userId = useAuthStore((s) => s.user?.id)
  const userRole = useAuthStore((s) => s.user?.role)
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword)
  const isMobile = useIsMobile()
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const sidebarToggle = useRef<HTMLButtonElement>(null)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandMounted, setCommandMounted] = useState(false)
  const commandOrigin = useRef<HTMLElement | null>(null)
  const [pendingPath, setPendingPath] = useState<string | null>(null)

  const catalog = useQuery({
    ...projectCatalogOptions(authEpoch, userId, userRole),
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })
  const serverTime = catalog.data?.asOf
  useEffect(() => {
    const delay = catalogRefreshDelay(serverTime)
    if (!delay || !userId || !userRole) return
    const timer = window.setTimeout(() => {
      for (const key of ['project-catalog-raw', 'project-catalog', 'pm12-project-list', 'project-overviews', 'project-list']) {
        void queryClient.invalidateQueries({ queryKey: [key, authEpoch, userId, userRole] })
      }
    }, Math.max(0, catalog.dataUpdatedAt + delay - Date.now()))
    return () => window.clearTimeout(timer)
  }, [serverTime, catalog.dataUpdatedAt, authEpoch, userId, userRole, queryClient])
  const catalogLoading = catalog.isPending || (!catalog.isFetchedAfterMount && catalog.isFetching)
  const catalogStatus = (catalog.error as { response?: { status?: number } } | null)?.response?.status
  const catalogError = catalog.isError
    ? catalogStatus === 403 ? 'Bạn không có quyền đọc danh mục dự án.' : 'Không tải được danh mục dự án. Vui lòng thử lại.'
    : undefined
  const projects = catalogLoading || catalogError ? [] : catalog.data?.items ?? []
  const projectIds = readOfficeProjectIds(pathname, search)
  const projectId = projectIds[0]
  const allowedIds = new Set(projects.map((project) => project.projectId.toLowerCase()))
  const projectDenied = projectIds.some((id) => !allowedIds.has(id.toLowerCase()))
  const selectedId = projectId && !projectDenied ? projectId : ''
  const scopePath = useCallback((target: string) => projectNavigationPath(target, selectedId), [selectedId])
  const retryCatalog = () => { void catalog.refetch() }

  const markNavigating = useCallback(
    (targetPath: string) => {
      const next = targetPath.split(/[?#]/)[0]
      if (!next || next === pathname) return
      setPendingPath(next)
      startRouteProgress()
    },
    [pathname],
  )

  const navIntentValue = useMemo(
    () => ({ pendingPath, markNavigating, scopePath }),
    [pendingPath, markNavigating, scopePath],
  )

  const handleCommandOpenChange = useCallback((nextOpen: boolean) => {
    if (nextOpen) {
      commandOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setCommandMounted(true)
    }
    setCommandOpen(nextOpen)
  }, [])

  // Controlled idle preloading of lightweight chunks & shared project catalog inside authenticated shell
  useEffect(() => {
    return scheduleAuthenticatedPreload(queryClient)
  }, [queryClient, authStatus, authEpoch, userId, userRole, mustChangePassword])

  // Settle top route progress bar & clear pending navigation state once route settles
  useEffect(() => {
    setPendingPath(null)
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((!event.metaKey && !event.ctrlKey) || event.repeat || event.isComposing) return
      const key = event.key.toLowerCase()
      if (key === 'k' && !drawerOpen) {
        event.preventDefault()
        event.stopPropagation()
        handleCommandOpenChange(!commandOpen)
      }
      if (key === 'b' && !commandOpen) {
        event.preventDefault()
        if (isMobile) setDrawerOpen((open) => !open)
        else handleSidebarOpenChange(!sidebarOpen)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [commandOpen, drawerOpen, handleCommandOpenChange, handleSidebarOpenChange, isMobile, sidebarOpen])

  useEffect(() => {
    setDrawerOpen(false)
  }, [isMobile, locationKey])

  const skeletonVariant = inferSkeletonVariant(pathname)
  const isFullBleed = isFullBleedWorkspace(pathname)

  const closeDrawer = () => setDrawerOpen(false)
  const restoreSidebarFocus = () => sidebarToggle.current?.focus({ preventScroll: true })

  return (
    <NavigationIntentContext.Provider value={navIntentValue}>
      <ArcProvider link={ArcRouterLink}>
        <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
          <div className="rg-office-layout roadguard-reference" data-rail={!sidebarOpen || undefined}>
            <a href="#main-content" className="rg-office-skip">Đến nội dung chính</a>

            <Sidebar
              collapsed={!isMobile && !sidebarOpen}
              isMobile={isMobile}
              onCloseMobile={closeDrawer}
              restoreToggleFocus={restoreSidebarFocus}
            />

            <div className="rg-office-workspace" inert={drawerOpen}>
              <Header
                isMobile={isMobile}
                sidebarOpen={sidebarOpen}
                drawerOpen={drawerOpen}
                toggleRef={sidebarToggle}
                inert={drawerOpen || commandOpen}
                onToggleSidebar={() => handleSidebarOpenChange(!sidebarOpen)}
                onOpenCommandPalette={() => handleCommandOpenChange(true)}
                projectPicker={
                  <OfficeProjectPicker
                    projects={projects}
                    selectedId={projectId}
                    effectiveDay={catalogDay(serverTime)}
                    loading={catalogLoading}
                    error={catalogError}
                    onRetry={retryCatalog}
                    onSelect={(id) => {
                      const next = projectSwitchPath(pathname, search, id)
                      navigate(pathname.endsWith('/dashboard') && hash === '#work-calendar' ? next + hash : next)
                    }}
                  />
                }
              />

              <main
                id="main-content"
                tabIndex={-1}
                className={
                  isFullBleed
                    ? 'flex-1 min-w-0 w-full px-3 py-3 sm:px-4 sm:py-4'
                    : 'rg-office-main'
                }
              >
                <div id="rg-main-stage" className="min-w-0">
                  <div id="rg-main-subview" className="min-w-0" />
                  <div id="rg-main-content" className="min-w-0">
                    <RouteErrorBoundary resetKeys={[pathname, search]}>
                      <Suspense fallback={<RouteSuspenseFallback variant={skeletonVariant} />}>
                        {projectId && catalogLoading ? (
                          <RouteSuspenseFallback variant={skeletonVariant} />
                        ) : projectId && catalogError ? (
                          <ErrorState message={catalogError} onRetry={retryCatalog} />
                        ) : projectId && projectDenied ? (
                          <ErrorState
                            title="403 — Không có quyền xem dự án"
                            message="Dự án không thuộc phạm vi tài khoản hiện tại."
                            retryLabel="Về danh sách dự án"
                            onRetry={() => navigate(`/${pathname.split('/')[1]}/projects`, { replace: true })}
                          />
                        ) : (
                          <Outlet key={JSON.stringify(projectIds)} />
                        )}
                      </Suspense>
                    </RouteErrorBoundary>
                  </div>
                </div>
              </main>
              {!isFullBleed && (
                <footer className="rg-office-footer">
                  <strong>Hoàng Hải</strong>
                  <small>Hệ thống bảo trì bảo hành</small>
                </footer>
              )}
            </div>

            {commandMounted && (
              <Suspense fallback={null}>
                <CommandPaletteDialog
                  open={commandOpen}
                  onOpenChange={handleCommandOpenChange}
                  restoreFocus={() => {
                    if (commandOrigin.current?.isConnected) commandOrigin.current.focus({ preventScroll: true })
                    commandOrigin.current = null
                  }}
                />
              </Suspense>
            )}
          </div>
        </Dialog.Root>
      </ArcProvider>
    </NavigationIntentContext.Provider>
  )
}
