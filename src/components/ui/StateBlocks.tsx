import React, { useEffect, useState } from 'react'
import { AlertCircle, Inbox, RefreshCw, UserX, WifiOff } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { Button } from '@/components/arc/button/button'

export interface EmptyStateProps {
  title: string
  description?: string
  icon?: React.ReactNode
  action?: React.ReactNode
  className?: string
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => (
  <div
    role="status"
    data-testid="empty-state"
    className={`rg-holo-card border-dashed px-6 py-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
  >
    <div className="w-12 h-12 rounded-2xl bg-[var(--rg-brand-soft)] border border-[var(--rg-border-strong)] text-[#f97316] flex items-center justify-center">
      {icon === 'person_off' ? (
        <UserX className="w-5 h-5" strokeWidth={1.75} />
      ) : !icon || typeof icon === 'string' ? (
        <Inbox className="w-5 h-5" strokeWidth={1.75} />
      ) : (
        icon
      )}
    </div>
    <div className="space-y-1 max-w-md">
      <p className="text-sm font-bold text-[var(--rg-text)]">{title}</p>
      {description && <p className="text-xs text-[var(--rg-text-secondary)] leading-relaxed">{description}</p>}
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
)

export interface ErrorStateProps {
  title?: string
  message: string
  hint?: string
  onRetry?: () => void
  retryLabel?: string
  className?: string
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể tải dữ liệu',
  message,
  hint,
  onRetry,
  retryLabel = 'Thử lại',
  className = '',
}) => (
  <div
    role="alert"
    className={`rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-[var(--rg-text)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
  >
    <div className="flex items-start gap-3 min-w-0">
      <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 flex items-center justify-center shrink-0">
        <AlertCircle className="w-4 h-4" strokeWidth={1.8} />
      </div>
      <div className="min-w-0 space-y-0.5">
        <h4 className="text-sm font-bold text-[var(--rg-text)]">{title}</h4>
        <p className="text-xs text-[var(--rg-text-secondary)] font-mono break-words">{message}</p>
        {hint && <p className="text-[11px] text-[var(--rg-text-muted)] pt-0.5">{hint}</p>}
      </div>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
        <RefreshCw className="w-3.5 h-3.5" />
        <span>{retryLabel}</span>
      </Button>
    )}
  </div>
)

export const OfflineBanner: React.FC = () => (
  <div
    role="status"
    className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[var(--rg-text)]"
  >
    <div className="flex items-center gap-2.5">
      <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
      <span className="font-semibold">Mất kết nối mạng — dữ liệu ngoại tuyến hoặc chưa đồng bộ mới nhất.</span>
    </div>
  </div>
)

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`rg-skeleton-shimmer ${className}`} />
)

export type SkeletonVariant = 'dashboard' | 'table' | 'grid' | 'split' | 'detail'

export const SkeletonLayout: React.FC<{ variant?: SkeletonVariant; className?: string }> = ({
  variant = 'dashboard',
  className = '',
}) => (
  <div role="status" aria-label="Đang tải dữ liệu" className={`space-y-5 ${className}`}>
    <div className="rg-holo-card p-5 space-y-3">
      <SkeletonBlock className="h-3.5 w-40" />
      <SkeletonBlock className="h-7 w-72 max-w-full" />
    </div>
    {variant === 'dashboard' && (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rg-holo-card p-5 space-y-3">
              <SkeletonBlock className="h-3.5 w-28" />
              <SkeletonBlock className="h-9 w-20" />
              <SkeletonBlock className="h-3 w-36" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rg-holo-card p-5 space-y-3">
            <SkeletonBlock className="h-5 w-48" />
            <SkeletonBlock className="h-44 w-full" />
          </div>
          <div className="rg-holo-card p-5 space-y-3">
            <SkeletonBlock className="h-5 w-48" />
            <SkeletonBlock className="h-44 w-full" />
          </div>
        </div>
      </>
    )}
    {variant === 'table' && (
      <div className="rg-holo-card p-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          <SkeletonBlock className="h-9 w-64" />
          <SkeletonBlock className="h-9 w-28" />
          <SkeletonBlock className="h-9 w-28" />
        </div>
        {[1, 2, 3, 4, 5].map((r) => (
          <SkeletonBlock key={r} className="h-14 w-full" />
        ))}
      </div>
    )}
    {variant === 'grid' && (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((c) => (
          <div key={c} className="rg-holo-card p-5 space-y-3">
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-3 w-1/2" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        ))}
      </div>
    )}
    {(variant === 'split' || variant === 'detail') && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rg-holo-card p-5 space-y-3">
          <SkeletonBlock className="h-64 w-full" />
          <SkeletonBlock className="h-24 w-full" />
        </div>
        <div className="rg-holo-card p-5 space-y-3">
          <SkeletonBlock className="h-10 w-full" />
          <SkeletonBlock className="h-36 w-full" />
        </div>
      </div>
    )}
  </div>
)

export const RouteSuspenseFallback: React.FC = () => (
  <div role="status" className="min-h-[620px]">
    <SkeletonLayout variant="dashboard" />
  </div>
)

export const StaggerReveal: React.FC<{
  index?: number
  children: React.ReactNode
  className?: string
}> = ({ index = 0, children, className = '' }) => (
  <div
    className={`rg-reveal ${className}`}
    style={{ '--rg-stagger': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
  >
    {children}
  </div>
)

export const CountUpNumber: React.FC<{
  value: number
  decimals?: number
  suffix?: string
  prefix?: string
  className?: string
}> = ({ value, decimals = 0, suffix = '', prefix = '', className = '' }) => {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState<number>(reduced ? value : 0)

  useEffect(() => {
    if (reduced || !Number.isFinite(value)) {
      setDisplay(value)
      return
    }
    const duration = 560
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(value * eased)
      if (t < 1) raf = requestAnimationFrame(step)
      else setDisplay(value)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])

  if (!Number.isFinite(value)) return <span className={className}>—</span>
  const formatted = display.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
