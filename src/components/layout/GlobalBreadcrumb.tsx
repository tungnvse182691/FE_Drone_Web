import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import { ChevronRight, Home, MoreHorizontal } from 'lucide-react'
import { prefetchRouteIntent } from '../../utils/routePrefetch'
import { useNavigationIntent } from './navigationIntent'

export interface GlobalBreadcrumbNode {
  id: string
  label: string
  href?: string
  state?: unknown
  onClick?: () => void
  isHome?: boolean
  isCurrent?: boolean
}

export interface GlobalBreadcrumbProps {
  items: GlobalBreadcrumbNode[]
  dashboardPath: '/pm/dashboard' | '/sup/dashboard'
}

type ViewportTier = 'compact' | 'laptop' | 'desktop'

function readViewportTier(): ViewportTier {
  if (typeof window === 'undefined') return 'desktop'
  if (window.innerWidth < 1024) return 'compact'
  if (window.innerWidth < 1280) return 'laptop'
  return 'desktop'
}

function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(readViewportTier)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const lgMq = window.matchMedia('(min-width: 1024px)')
    const xlMq = window.matchMedia('(min-width: 1280px)')
    const update = () => {
      setTier(xlMq.matches ? 'desktop' : lgMq.matches ? 'laptop' : 'compact')
    }
    update()
    lgMq.addEventListener('change', update)
    xlMq.addEventListener('change', update)
    return () => {
      lgMq.removeEventListener('change', update)
      xlMq.removeEventListener('change', update)
    }
  }, [])
  return tier
}

function isPlainPrimaryClick(event: React.MouseEvent<HTMLElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  )
}

export const GlobalBreadcrumb: React.FC<GlobalBreadcrumbProps> = React.memo(({
  items,
  dashboardPath,
}) => {
  const queryClient = useQueryClient()
  const { markNavigating } = useNavigationIntent()
  const tier = useViewportTier()

  const handlePrefetch = useCallback((href?: string) => {
    if (!href) return
    prefetchRouteIntent(href, queryClient)
  }, [queryClient])

  const handleLinkClick = useCallback((
    event: React.MouseEvent<HTMLAnchorElement>,
    item: GlobalBreadcrumbNode,
  ) => {
    if (!isPlainPrimaryClick(event)) return
    if (item.onClick) {
      event.preventDefault()
      item.onClick()
      return
    }
    if (item.href) {
      markNavigating(item.href)
    }
  }, [markNavigating])

  const { homeItem, isDashboardOnly, collapsedItems, visibleTail } = useMemo(() => {
    const resolvedHome = items.find((item) => item.isHome) ?? {
      id: 'home',
      label: 'Tổng quan',
      href: items.length > 1 ? dashboardPath : undefined,
      isHome: true,
      isCurrent: items.length <= 1,
    }
    const tail = items.filter((item) => !item.isHome)
    const dashboardOnly = tail.length === 0
    let collapsed: GlobalBreadcrumbNode[] = []
    let visible: GlobalBreadcrumbNode[] = tail

    if (!dashboardOnly) {
      if (tier === 'compact' && tail.length >= 2) {
        collapsed = tail.slice(0, -1)
        visible = tail.slice(-1)
      } else if (tier === 'laptop' && tail.length >= 3) {
        collapsed = tail.slice(0, -2)
        visible = tail.slice(-2)
      } else if (tier === 'desktop' && tail.length >= 4) {
        collapsed = tail.slice(0, -3)
        visible = tail.slice(-3)
      }
    }
    return {
      homeItem: resolvedHome,
      isDashboardOnly: dashboardOnly,
      collapsedItems: collapsed,
      visibleTail: visible,
    }
  }, [items, dashboardPath, tier])

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-raised)]'

  return (
    <nav
      aria-label="Vị trí điều hướng"
      data-testid="global-breadcrumb"
      className="min-w-0 flex-1 overflow-hidden"
    >
      <ol className="flex items-center gap-1 sm:gap-1.5 min-w-0 m-0 p-0 list-none text-[13px] leading-snug">
        {/* 1. Home Icon (Dashboard Anchor) */}
        <li className="inline-flex items-center shrink-0">
          {isDashboardOnly ? (
            <span
              aria-current="page"
              data-testid="breadcrumb-home-current"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-[var(--accent-ink)] bg-[var(--accent-subtle)] border border-[var(--accent-border)]/60 select-none"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{homeItem.label}</span>
            </span>
          ) : (
            <Link
              to={homeItem.href || dashboardPath}
              state={homeItem.state}
              aria-label={`Trang chủ · ${homeItem.label}`}
              title={`Về ${homeItem.label}`}
              data-testid="breadcrumb-home-link"
              onPointerDown={() => handlePrefetch(homeItem.href || dashboardPath)}
              onMouseEnter={() => handlePrefetch(homeItem.href || dashboardPath)}
              onFocus={() => handlePrefetch(homeItem.href || dashboardPath)}
              onClick={(e) => handleLinkClick(e, { ...homeItem, href: homeItem.href || dashboardPath })}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-ink)] hover:bg-[var(--hover-bg)] transition-colors duration-150 ${focusRing}`}
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">{homeItem.label}</span>
            </Link>
          )}
        </li>

        {/* 2. Overflow Dropdown for Collapsed Ancestors on Narrow Viewports / Deep Paths */}
        {collapsedItems.length > 0 && (
          <li className="inline-flex items-center gap-1 sm:gap-1.5 shrink-0">
            <ChevronRight
              className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)] opacity-70"
              aria-hidden="true"
            />
            <DropdownPrimitive.Root>
              <DropdownPrimitive.Trigger asChild>
                <button
                  type="button"
                  data-testid="breadcrumb-overflow-trigger"
                  aria-label={`Hiển thị ${collapsedItems.length} cấp điều hướng trước đó`}
                  title="Các cấp điều hướng trước đó"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--accent-ink)] hover:bg-[var(--hover-bg)] transition-colors duration-150 cursor-pointer ${focusRing}`}
                >
                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </DropdownPrimitive.Trigger>
              <DropdownPrimitive.Portal>
                <DropdownPrimitive.Content
                  align="start"
                  sideOffset={6}
                  collisionPadding={12}
                  className="z-[70] min-w-[13rem] max-w-[min(20rem,calc(100vw-2rem))] rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 text-[var(--foreground)] shadow-lg outline-none"
                >
                  {collapsedItems.map((item) =>
                    item.href ? (
                      <DropdownPrimitive.Item key={item.id} asChild>
                        <Link
                          to={item.href}
                          state={item.state}
                          onPointerDown={() => handlePrefetch(item.href)}
                          onMouseEnter={() => handlePrefetch(item.href)}
                          onFocus={() => handlePrefetch(item.href)}
                          onClick={(e) => handleLinkClick(e, item)}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--hover-bg)] hover:text-[var(--accent-ink)] focus:bg-[var(--hover-bg)] focus:text-[var(--accent-ink)]"
                        >
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </DropdownPrimitive.Item>
                    ) : (
                      <DropdownPrimitive.Item
                        key={item.id}
                        onSelect={() => item.onClick?.()}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] outline-none cursor-pointer transition-colors hover:bg-[var(--hover-bg)] hover:text-[var(--accent-ink)] focus:bg-[var(--hover-bg)] focus:text-[var(--accent-ink)]"
                      >
                        <span className="truncate">{item.label}</span>
                      </DropdownPrimitive.Item>
                    ),
                  )}
                </DropdownPrimitive.Content>
              </DropdownPrimitive.Portal>
            </DropdownPrimitive.Root>
          </li>
        )}

        {/* 3. Visible Ancestor Links & Current Page */}
        {visibleTail.map((item, idx) => {
          const isLast = idx === visibleTail.length - 1
          return (
            <li
              key={item.id}
              className={
                isLast
                  ? 'inline-flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1'
                  : 'inline-flex items-center gap-1 sm:gap-1.5 shrink min-w-0'
              }
            >
              <ChevronRight
                className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)] opacity-70"
                aria-hidden="true"
              />
              {isLast ? (
                <span
                  aria-current="page"
                  title={item.label}
                  data-testid="breadcrumb-current"
                  className="min-w-0 truncate rounded-md px-1.5 py-1 font-semibold text-[var(--accent-ink)]"
                >
                  {item.label}
                </span>
              ) : item.href ? (
                <Link
                  to={item.href}
                  state={item.state}
                  title={item.label}
                  data-testid={`breadcrumb-link-${item.id}`}
                  onPointerDown={() => handlePrefetch(item.href)}
                  onMouseEnter={() => handlePrefetch(item.href)}
                  onFocus={() => handlePrefetch(item.href)}
                  onClick={(e) => handleLinkClick(e, item)}
                  className={`inline-flex min-w-0 items-center max-w-[140px] sm:max-w-[180px] xl:max-w-[230px] rounded-md px-1.5 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-ink)] hover:bg-[var(--hover-bg)] hover:underline underline-offset-4 decoration-[var(--accent)]/45 transition-colors duration-150 ${focusRing}`}
                >
                  <span className="truncate">{item.label}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  title={item.label}
                  data-testid={`breadcrumb-btn-${item.id}`}
                  onClick={() => item.onClick?.()}
                  className={`inline-flex min-w-0 items-center max-w-[140px] sm:max-w-[180px] xl:max-w-[230px] rounded-md px-1.5 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-ink)] hover:bg-[var(--hover-bg)] hover:underline underline-offset-4 decoration-[var(--accent)]/45 transition-colors duration-150 cursor-pointer ${focusRing}`}
                >
                  <span className="truncate">{item.label}</span>
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
})
GlobalBreadcrumb.displayName = 'GlobalBreadcrumb'
