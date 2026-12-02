import { useToastStore, ToastType } from '../../store/toastStore'
import { Icon } from './Icon'

const toastStyles: Record<ToastType, string> = {
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  error: 'bg-rose-50 border-rose-200 text-rose-800',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  info: 'bg-sky-50 border-sky-200 text-sky-800',
}

const toastIcons: Record<ToastType, string> = {
  success: '✓',
  error: '✕',
  warning: '⚠',
  info: 'ℹ',
}

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore()

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-4 right-4 z-[10050] flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={toast.appearance === 'amber'
            ? 'flex w-max max-w-[calc(100vw-2rem)] self-end items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 shadow-lg motion-safe:animate-bounce'
            : `flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg ${toastStyles[toast.type]} animate-in slide-in-from-right`}
        >
          {toast.appearance === 'amber' ? <Icon name="info" size={18} className="shrink-0" /> : (
            <span className="font-bold text-lg leading-none mt-0.5">
              {toastIcons[toast.type]}
            </span>
          )}
          <p className={toast.appearance === 'amber' ? 'min-w-0 flex-1 break-words text-sm font-semibold' : 'flex-1 text-sm font-medium'}>{toast.message}</p>
          <button
            onClick={() => dismiss(toast.id)}
            className="text-current opacity-60 hover:opacity-100 transition-opacity"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
