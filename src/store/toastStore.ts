import { create } from 'zustand'

export type ToastType = 'success' | 'error' | 'warning' | 'info'
export type ToastPriority = 'normal' | 'critical' | 'reconcile'
export type ToastScope = 'global' | 'route' | 'auth' | 'network'

export interface ToastExtraOptions {
  id?: string
  dedupeKey?: string
  correlationId?: string
  scope?: ToastScope
  title?: string
  description?: string
  priority?: ToastPriority
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

export interface Toast {
  id: string
  dedupeKey: string
  correlationId?: string
  scope: ToastScope
  type: ToastType
  message: string
  appearance?: 'amber'
  title?: string
  description?: string
  priority?: ToastPriority
  duration?: number
  createdAt: number
  action?: {
    label: string
    onClick: () => void
  }
}

interface ToastState {
  toasts: Toast[]
  show: (type: ToastType, message: string, appearance?: Toast['appearance']) => void
  success: (message: string, options?: ToastExtraOptions) => void
  error: (message: string, options?: ToastExtraOptions) => void
  warning: (message: string, options?: ToastExtraOptions) => void
  info: (message: string, options?: ToastExtraOptions) => void
  critical: (message: string, options?: ToastExtraOptions) => void
  reconcile: (message: string, options?: ToastExtraOptions) => void
  dismiss: (id?: string) => void
  clearRouteScoped: () => void
  clearAll: () => void
}

let toastId = 0
const DEDUPE_WINDOW_MS = 2_500
const recentDedupeMap = new Map<string, number>()

function computeDedupeKey(type: ToastType, message: string, extra?: ToastExtraOptions): string {
  if (extra?.id) return `id:${extra.id}`
  if (extra?.dedupeKey) return `key:${extra.dedupeKey}`
  if (extra?.correlationId) return `corr:${extra.correlationId}`
  const normalizedTitle = (extra?.title || '').trim().toLowerCase()
  const normalizedMessage = message.trim().toLowerCase()
  return `msg:${type}:${normalizedTitle}:${normalizedMessage}`
}

function isStickyToast(toast: Pick<Toast, 'priority' | 'duration'>): boolean {
  return (
    toast.priority === 'critical' ||
    toast.priority === 'reconcile' ||
    (toast.duration !== undefined && !Number.isFinite(toast.duration))
  )
}

function enqueue(
  set: (fn: (state: ToastState) => Partial<ToastState>) => void,
  type: ToastType,
  message: string,
  extra?: ToastExtraOptions & { appearance?: 'amber' },
) {
  const now = Date.now()
  const dedupeKey = computeDedupeKey(type, message, extra)
  const isSticky = extra?.priority === 'critical' || extra?.priority === 'reconcile'
  const duration = extra?.duration ?? (isSticky ? Infinity : type === 'error' ? 7000 : 5000)
  const scope: ToastScope = extra?.scope ?? 'route'

  set((state) => {
    const existingByIdOrKey = state.toasts.find(
      (t) => (extra?.id && t.id === extra.id) || t.dedupeKey === dedupeKey,
    )

    // Suppress rapid duplicate bursts for identical failure/operation within dedupe window
    const lastSeen = recentDedupeMap.get(dedupeKey) ?? 0
    if (existingByIdOrKey && !extra?.id && now - lastSeen < DEDUPE_WINDOW_MS) {
      recentDedupeMap.set(dedupeKey, now)
      return state
    }
    recentDedupeMap.set(dedupeKey, now)

    const id = existingByIdOrKey?.id || extra?.id || `toast-${++toastId}`
    const nextItem: Toast = {
      id,
      dedupeKey,
      correlationId: extra?.correlationId,
      scope,
      type,
      message,
      appearance: extra?.appearance,
      title: extra?.title,
      description: extra?.description,
      priority: extra?.priority,
      duration,
      createdAt: now,
      action: extra?.action,
    }

    if (existingByIdOrKey) {
      return {
        toasts: state.toasts.map((t) => (t.id === existingByIdOrKey.id ? nextItem : t)),
      }
    }

    // Keep sticky critical/reconcile toasts; limit transient global toasts to 1 visible at a time
    const sticky = state.toasts.filter((t) => isStickyToast(t))
    if (isStickyToast(nextItem)) {
      return {
        toasts: [nextItem, ...sticky.slice(0, 7)],
      }
    }

    // Transient notification replaces previous transient notification (max 1 transient visible)
    return {
      toasts: [nextItem, ...sticky.slice(0, 7)],
    }
  })
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  show: (type, message, appearance) => {
    const effectiveType: ToastType = appearance === 'amber' && type === 'info' ? 'warning' : type
    enqueue(set, effectiveType, message, {
      appearance,
      priority: appearance === 'amber' ? 'reconcile' : undefined,
    })
  },

  success: (message, options) => {
    enqueue(set, 'success', message, options)
  },

  error: (message, options) => {
    enqueue(set, 'error', message, options)
  },

  warning: (message, options) => {
    enqueue(set, 'warning', message, options)
  },

  info: (message, options) => {
    enqueue(set, 'info', message, options)
  },

  critical: (message, options) => {
    enqueue(set, 'error', message, {
      ...options,
      priority: 'critical',
      scope: options?.scope ?? 'global',
      duration: options?.duration ?? Infinity,
    })
  },

  reconcile: (message, options) => {
    enqueue(set, 'warning', message, {
      ...options,
      priority: 'reconcile',
      scope: options?.scope ?? 'global',
      duration: options?.duration ?? Infinity,
    })
  },

  dismiss: (id) => {
    if (id === undefined) {
      recentDedupeMap.clear()
      set({ toasts: [] })
      return
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }))
  },

  clearRouteScoped: () => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.scope !== 'route' || isStickyToast(t)),
    }))
  },

  clearAll: () => {
    recentDedupeMap.clear()
    set({ toasts: [] })
  },
}))
