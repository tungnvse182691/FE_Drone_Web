import { useCallback, useEffect, useState } from 'react'

export interface RateLimitCooldown {
  remainingSeconds: number
  isCoolingDown: boolean
  startCooldown: (seconds: number | null) => void
  clearCooldown: () => void
}

/**
 * Bộ đếm ngược thời gian chờ khi gặp HTTP 429 cho thao tác Auth.
 * - Tự động dọn timer khi về 0 hoặc khi component unmount.
 * - Khi nhận 429 mới, cập nhật ngay thời gian chờ theo response mới nhất.
 * - Không tự động gửi lại request khi hết giờ.
 */
export function useRateLimitCooldown(): RateLimitCooldown {
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)

  const startCooldown = useCallback((seconds: number | null) => {
    if (seconds != null && Number.isFinite(seconds) && seconds > 0) {
      const ceiled = Math.ceil(seconds)
      setDeadlineMs(Date.now() + ceiled * 1000)
      setRemainingSeconds(ceiled)
    } else {
      setDeadlineMs(null)
      setRemainingSeconds(0)
    }
  }, [])

  const clearCooldown = useCallback(() => {
    setDeadlineMs(null)
    setRemainingSeconds(0)
  }, [])

  useEffect(() => {
    if (deadlineMs == null) return
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
      setRemainingSeconds(left)
      if (left <= 0) {
        setDeadlineMs(null)
      }
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [deadlineMs])

  return {
    remainingSeconds,
    isCoolingDown: remainingSeconds > 0,
    startCooldown,
    clearCooldown,
  }
}
