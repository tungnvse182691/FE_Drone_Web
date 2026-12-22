import React, { useEffect, useRef } from 'react'
import {
  ToastStack,
  ToastStackProvider,
  useToastStack,
} from '@/components/arc/toast-stack/toast-stack'
import { useToastStore } from '../../store/toastStore'

function ToastStoreBridge() {
  const toasts = useToastStore((s) => s.toasts)
  const { toast, dismiss } = useToastStack()
  const syncedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const currentIds = new Set(toasts.map((t) => t.id))

    for (const item of toasts) {
      if (!syncedRef.current.has(item.id)) {
        syncedRef.current.add(item.id)
        toast({
          id: item.id,
          type: item.type,
          priority: item.priority,
          title: item.title || item.message,
          description: item.title ? item.message : item.description,
          duration: item.duration,
          action: item.action
            ? {
                label: item.action.label,
                onClick: () => {
                  item.action?.onClick()
                },
              }
            : undefined,
        })
      }
    }

    for (const existingId of Array.from(syncedRef.current)) {
      if (!currentIds.has(existingId)) {
        syncedRef.current.delete(existingId)
        dismiss(existingId)
      }
    }
  }, [toasts, toast, dismiss])

  return null
}

export const ToastSystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ToastStackProvider
    duration={5000}
    limit={12}
    onDismiss={(id) => {
      useToastStore.getState().dismiss(id)
    }}
  >
    {children}
  </ToastStackProvider>
)

export const ToastContainer: React.FC = () => (
  <>
    <ToastStoreBridge />
    <ToastStack
      className="rg-system-toasts"
      position="bottom-right"
      visibleToasts={1}
      hotkey
      label="Thông báo hệ thống RoadGuard"
    />
  </>
)
