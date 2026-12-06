import React, { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

/**
 * System-level connectivity status indicator.
 * Renders a single non-duplicating banner when the browser loses network connectivity.
 */
export const NetworkStatusBanner: React.FC = () => {
  const [offline, setOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  )

  useEffect(() => {
    const handleOffline = () => setOffline(true)
    const handleOnline = () => setOffline(false)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  if (!offline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#1a140c]/95 px-4 py-2.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
      <span>Mất kết nối mạng. Một số thao tác sẽ tự động hoạt động lại khi có kết nối.</span>
    </div>
  )
}
