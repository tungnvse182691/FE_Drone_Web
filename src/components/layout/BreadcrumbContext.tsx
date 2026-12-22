import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { DynamicBreadcrumbSlot } from '../../config/navigationCore'

export interface BreadcrumbParentOverride {
  label?: string
  href: string
  state?: unknown
}

export interface BreadcrumbTrailCrumb {
  label: string
  href?: string
  state?: unknown
  onClick?: () => void
}

export interface RouteBreadcrumbOverride {
  /** Overrides the current route's display label (e.g. project code/name, package code). */
  currentLabel?: string
  /** Overrides dynamic ancestor/current slot labels (e.g. project label on /projects/:id/alignment). */
  dynamicLabels?: Partial<Record<DynamicBreadcrumbSlot, string>>
  /** Overrides immediate parent destination (e.g. preserving list filter query or navigation origin). */
  parentOverride?: BreadcrumbParentOverride
  /** Optional extra ancestor inserted before current crumb (e.g. survey review -> defect verify). */
  extraAncestors?: BreadcrumbTrailCrumb[]
  /** Optional local/query-driven detail extension appended after the route crumb (e.g. ?caseId=, ?repairPackageId=). */
  trailExtension?: BreadcrumbTrailCrumb[]
  /** Handler invoked when clicking the route crumb while a trailExtension is active. */
  onExitTrailExtension?: () => void
}

export interface SubviewBreadcrumbEntry {
  id: symbol
  pathname: string
  label: string
  onBack: () => void
}

interface BreadcrumbStateValue {
  pathname: string
  routeOverride: (RouteBreadcrumbOverride & { pathname: string }) | null
  subviews: SubviewBreadcrumbEntry[]
}

interface BreadcrumbActionsValue {
  pathname: string
  setRouteOverride: (pathname: string, override: RouteBreadcrumbOverride | null) => void
  pushSubview: (entry: SubviewBreadcrumbEntry) => void
  removeSubview: (id: symbol) => void
}

const BreadcrumbStateContext = createContext<BreadcrumbStateValue>({
  pathname: '',
  routeOverride: null,
  subviews: [],
})

const BreadcrumbActionsContext = createContext<BreadcrumbActionsValue | null>(null)

function shallowEqualRecord(
  a?: Partial<Record<string, string>>,
  b?: Partial<Record<string, string>>,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every((k) => a[k] === b[k])
}

function sameTrail(a?: BreadcrumbTrailCrumb[], b?: BreadcrumbTrailCrumb[]): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  return a.every(
    (item, idx) =>
      item.label === b[idx].label &&
      item.href === b[idx].href &&
      item.onClick === b[idx].onClick,
  )
}

function sameRouteOverride(
  prev: (RouteBreadcrumbOverride & { pathname: string }) | null,
  nextPathname: string,
  next: RouteBreadcrumbOverride | null,
): boolean {
  if (!prev && !next) return true
  if (!prev || !next) return false
  return (
    prev.pathname === nextPathname &&
    prev.currentLabel === next.currentLabel &&
    prev.onExitTrailExtension === next.onExitTrailExtension &&
    prev.parentOverride?.href === next.parentOverride?.href &&
    prev.parentOverride?.label === next.parentOverride?.label &&
    shallowEqualRecord(prev.dynamicLabels, next.dynamicLabels) &&
    sameTrail(prev.extraAncestors, next.extraAncestors) &&
    sameTrail(prev.trailExtension, next.trailExtension)
  )
}

export const BreadcrumbProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation()
  const [routeOverride, setRouteOverrideState] = useState<
    (RouteBreadcrumbOverride & { pathname: string }) | null
  >(null)
  const [subviews, setSubviews] = useState<SubviewBreadcrumbEntry[]>([])

  // Automatically drop stale overrides and subviews whenever route pathname changes.
  useEffect(() => {
    setRouteOverrideState((prev) => (prev && prev.pathname === pathname ? prev : null))
    setSubviews((prev) => {
      const filtered = prev.filter((item) => item.pathname === pathname)
      return filtered.length === prev.length ? prev : filtered
    })
  }, [pathname])

  const setRouteOverride = useCallback(
    (targetPathname: string, override: RouteBreadcrumbOverride | null) => {
      setRouteOverrideState((prev) => {
        if (sameRouteOverride(prev, targetPathname, override)) return prev
        return override ? { ...override, pathname: targetPathname } : null
      })
    },
    [],
  )

  const pushSubview = useCallback((entry: SubviewBreadcrumbEntry) => {
    setSubviews((prev) => {
      const idx = prev.findIndex((item) => item.id === entry.id)
      if (idx >= 0) {
        const existing = prev[idx]
        if (
          existing.label === entry.label &&
          existing.pathname === entry.pathname &&
          existing.onBack === entry.onBack
        ) {
          return prev
        }
        const next = [...prev]
        next[idx] = entry
        return next
      }
      return [...prev, entry]
    })
  }, [])

  const removeSubview = useCallback((id: symbol) => {
    setSubviews((prev) => {
      if (!prev.some((item) => item.id === id)) return prev
      return prev.filter((item) => item.id !== id)
    })
  }, [])

  const actions = useMemo<BreadcrumbActionsValue>(
    () => ({ pathname, setRouteOverride, pushSubview, removeSubview }),
    [pathname, setRouteOverride, pushSubview, removeSubview],
  )

  const stateValue = useMemo<BreadcrumbStateValue>(
    () => ({
      pathname,
      routeOverride: routeOverride?.pathname === pathname ? routeOverride : null,
      subviews: subviews.filter((item) => item.pathname === pathname),
    }),
    [pathname, routeOverride, subviews],
  )

  return (
    <BreadcrumbActionsContext.Provider value={actions}>
      <BreadcrumbStateContext.Provider value={stateValue}>
        {children}
      </BreadcrumbStateContext.Provider>
    </BreadcrumbActionsContext.Provider>
  )
}

export function useBreadcrumbState(): BreadcrumbStateValue {
  return useContext(BreadcrumbStateContext)
}

/**
 * Registers dynamic breadcrumb metadata for the active route from already-fetched page data.
 * Subscribes only to stable setter actions so calling pages never re-render when Header updates.
 */
export function useRouteBreadcrumb(override: RouteBreadcrumbOverride | null): void {
  const actions = useContext(BreadcrumbActionsContext)
  const pathname = actions?.pathname ?? ''

  const currentLabel = override?.currentLabel
  const projectLabel = override?.dynamicLabels?.project
  const surveyLabel = override?.dynamicLabels?.survey
  const defectLabel = override?.dynamicLabels?.defect
  const proposalLabel = override?.dynamicLabels?.proposal
  const acceptanceLabel = override?.dynamicLabels?.acceptance
  const parentHref = override?.parentOverride?.href
  const parentLabel = override?.parentOverride?.label
  const parentState = override?.parentOverride?.state
  const extraAncestors = override?.extraAncestors
  const trailExtension = override?.trailExtension
  const onExitTrailExtension = override?.onExitTrailExtension
  const hasOverride = override !== null

  useEffect(() => {
    if (!actions) return
    if (!hasOverride) {
      actions.setRouteOverride(pathname, null)
      return
    }
    const dynamicLabels: Partial<Record<DynamicBreadcrumbSlot, string>> = {}
    if (projectLabel) dynamicLabels.project = projectLabel
    if (surveyLabel) dynamicLabels.survey = surveyLabel
    if (defectLabel) dynamicLabels.defect = defectLabel
    if (proposalLabel) dynamicLabels.proposal = proposalLabel
    if (acceptanceLabel) dynamicLabels.acceptance = acceptanceLabel

    actions.setRouteOverride(pathname, {
      currentLabel,
      dynamicLabels: Object.keys(dynamicLabels).length ? dynamicLabels : undefined,
      parentOverride: parentHref
        ? { href: parentHref, label: parentLabel, state: parentState }
        : undefined,
      extraAncestors,
      trailExtension,
      onExitTrailExtension,
    })
  }, [
    actions,
    pathname,
    hasOverride,
    currentLabel,
    projectLabel,
    surveyLabel,
    defectLabel,
    proposalLabel,
    acceptanceLabel,
    parentHref,
    parentLabel,
    parentState,
    extraAncestors,
    trailExtension,
    onExitTrailExtension,
  ])

  useEffect(() => {
    if (!actions) return
    return () => {
      actions.setRouteOverride(pathname, null)
    }
  }, [actions, pathname])
}

/**
 * Registers an active PageSubView in the Global Header Breadcrumb without rendering a duplicate in-page breadcrumb.
 */
export function useBreadcrumbSubview(label: string | null, onBack: () => void): boolean {
  const actions = useContext(BreadcrumbActionsContext)
  const pathname = actions?.pathname ?? ''
  const idRef = useRef<symbol | null>(null)
  if (!idRef.current) {
    idRef.current = Symbol('subview-breadcrumb')
  }
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack

  const stableBack = useCallback(() => {
    onBackRef.current()
  }, [])

  useEffect(() => {
    if (!actions || !label?.trim()) return
    const id = idRef.current!
    actions.pushSubview({
      id,
      pathname,
      label: label.trim(),
      onBack: stableBack,
    })
    return () => {
      actions.removeSubview(id)
    }
  }, [actions, pathname, label, stableBack])

  return !!actions && !!label?.trim()
}
