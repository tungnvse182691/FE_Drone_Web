import { create } from 'zustand'

export type ToastType = 'success' | 'error' | 'warning' | 'info'
export type ToastPriority = 'normal' | 'critical' | 'reconcile'

export interface ToastExtraOptions {
  id?: string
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
  type: ToastType
  message: string
  appearance?: 'amber'
  title?: string
  description?: string
  priority?: ToastPriority
  duration?: number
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
}

let toastId = 0

function enqueue(
  set: (fn: (state: ToastState) => Partial<ToastState>) => void,
  type: ToastType,
  message: string,
  extra?: ToastExtraOptions & { appearance?: 'amber' },
) {
  const id = extra?.id || `toast-${++toastId}`
  const isSticky = extra?.priority === 'critical' || extra?.priority === 'reconcile'
  const duration = extra?.duration ?? (isSticky ? Infinity : undefined)

  set((state) => {
    const nextItem: Toast = {
      id,
      type,
      message,
      appearance: extra?.appearance,
      title: extra?.title,
      description: extra?.description,
      priority: extra?.priority,
      duration,
      action: extra?.action,
    }
    const existing = state.toasts.some((t) => t.id === id)
    if (existing) {
      return {
        toasts: state.toasts.map((t) => (t.id === id ? nextItem : t)),
      }
    }
    const next = [nextItem, ...state.toasts]
    const pinned = next.filter(
      (t) =>
        t.priority === 'critical' ||
        t.priority === 'reconcile' ||
        !Number.isFinite(t.duration ?? 5000) ||
        t.type === 'error',
    )
    const normal = next.filter((t) => !pinned.includes(t))
    return {
      toasts: [...pinned, ...normal.slice(0, Math.max(0, 24 - pinned.length))],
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
      duration: options?.duration ?? Infinity,
    })
  },

  reconcile: (message, options) => {
    enqueue(set, 'warning', message, {
      ...options,
      priority: 'reconcile',
      duration: options?.duration ?? Infinity,
    })
  },

  dismiss: (id) => {
    set((state) => ({
      toasts: id === undefined ? [] : state.toasts.filter((t) => t.id !== id),
    }))
  },
}))
