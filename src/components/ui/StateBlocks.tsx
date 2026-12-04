import React, { useEffect, useState } from 'react'
import { AlertCircle, Inbox, RefreshCw, UserX, WifiOff } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import NProgress from 'nprogress'
import { Ring, Waveform } from 'ldrs/react'
import 'ldrs/react/Ring.css'
import 'ldrs/react/Waveform.css'
import { Button } from '@/components/arc/button/button'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { Progress as ArcProgress } from '@/components/arc/progress/progress'
import { TextShimmer } from '@/components/arc/text-shimmer/text-shimmer'

let nprogressConfigured = false
function ensureNProgress() {
  if (!nprogressConfigured && typeof window !== 'undefined') {
    NProgress.configure({ showSpinner: false, trickleSpeed: 180, minimum: 0.12 })
    nprogressConfigured = true
  }
}

export function finishRouteProgress() {
  ensureNProgress()
  NProgress.done()
}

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
  <div role="status" aria-label="Đang tải dữ liệu" data-skeleton-variant={variant} className={`space-y-5 ${className}`}>
    <div className="rg-holo-card p-5">
      <ArcSkeleton lines={2} label="Đang tải tiêu đề khu vực" />
    </div>
    {variant === 'dashboard' && (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rg-holo-card p-5">
              <ArcSkeleton lines={3} label="Đang tải chỉ số KPI" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rg-holo-card p-5 space-y-4">
            <ArcSkeleton lines={2} />
            <SkeletonBlock className="h-36 w-full" />
          </div>
          <div className="rg-holo-card p-5 space-y-4">
            <ArcSkeleton lines={4} />
          </div>
        </div>
      </>
    )}
    {variant === 'table' && (
      <div className="rg-holo-card p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <SkeletonBlock className="h-9 w-64" />
          <SkeletonBlock className="h-9 w-28" />
          <SkeletonBlock className="h-9 w-28" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((r) => (
            <div key={r} className="rounded-xl border border-[var(--border)] p-3.5">
              <ArcSkeleton lines={2} label={`Đang tải dòng dữ liệu ${r}`} />
            </div>
          ))}
        </div>
      </div>
    )}
    {variant === 'grid' && (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((c) => (
          <div key={c} className="rg-holo-card p-5 space-y-3">
            <ArcSkeleton avatar lines={3} label={`Đang tải thẻ ${c}`} />
          </div>
        ))}
      </div>
    )}
    {(variant === 'split' || variant === 'detail') && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rg-holo-card p-5 space-y-4">
          <SkeletonBlock className="h-64 w-full" />
          <ArcSkeleton lines={3} label="Đang tải chi tiết" />
        </div>
        <div className="rg-holo-card p-5 space-y-4">
          <ArcSkeleton avatar lines={4} label="Đang tải thanh thông tin" />
        </div>
      </div>
    )}
  </div>
)

export const RouteSuspenseFallback: React.FC<{ variant?: SkeletonVariant }> = ({ variant = 'dashboard' }) => {
  useEffect(() => {
    ensureNProgress()
    NProgress.start()
    return () => {
      NProgress.done()
    }
  }, [])

  return (
    <div role="status" aria-label="Đang tải màn hình" className="min-h-[620px]">
      <SkeletonLayout variant={variant} />
    </div>
  )
}

export const SessionBootstrapSplash: React.FC<{
  label?: string
  subtitle?: string
  className?: string
}> = ({
  label = 'Đang xác thực phiên đăng nhập...',
  subtitle = 'Kiểm tra WebSession & phân quyền truy cập hệ thống Hoàng Hải',
  className = '',
}) => {
  const [logoFailed, setLogoFailed] = useState(false)
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="session-bootstrap-splash"
      className={`min-h-[55vh] flex items-center justify-center px-4 py-10 ${className}`}
    >
      <div className="rg-holo-card max-w-md w-full px-6 py-7 flex flex-col items-center text-center gap-4">
        <div className="flex items-center gap-3">
          {!logoFailed ? (
            <img
              src="/logo.png"
              alt="Logo Hoàng Hải"
              onError={() => setLogoFailed(true)}
              className="w-12 h-12 rounded-full object-cover ring-2 ring-[#f97316]/60 bg-white shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#f97316]/15 border border-[#f97316]/45 flex items-center justify-center text-[#f97316] font-extrabold text-sm">
              HH
            </div>
          )}
          <div className="text-left">
            <p className="text-sm font-extrabold tracking-wide text-[#f97316]">HOÀNG HẢI · ROADGUARD</p>
            <p className="text-xs text-[var(--rg-text-secondary)]">Hạ tầng giao thông thông minh</p>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <span className="rg-ldrs-wrap inline-flex items-center justify-center shrink-0" aria-hidden="true">
            <Ring size={26} stroke={2.8} speed={1.8} color="var(--accent, #f97316)" bgOpacity={0.2} />
          </span>
          <TextShimmer as="span" className="text-sm font-semibold text-[var(--rg-text)]">
            {label}
          </TextShimmer>
        </div>

        <p className="text-xs text-[var(--rg-text-muted)] leading-relaxed">{subtitle}</p>
      </div>
    </div>
  )
}

export const BackgroundRefreshPill: React.FC<{
  label?: string
  className?: string
}> = ({ label = 'Đang đồng bộ dữ liệu mới...', className = '' }) => (
  <span
    role="status"
    aria-live="polite"
    data-testid="background-refresh-pill"
    className={`inline-flex items-center gap-2 rounded-full border border-[var(--rg-border-strong)] bg-[var(--rg-surface-strong)] px-3 py-1 text-xs font-medium text-[var(--rg-text-secondary)] shadow-xs ${className}`}
  >
    <span className="rg-ldrs-wrap inline-flex items-center justify-center shrink-0" aria-hidden="true">
      <Ring size={14} stroke={2.2} speed={1.7} color="var(--accent, #f97316)" bgOpacity={0.22} />
    </span>
    <TextShimmer as="span" className="text-xs font-medium text-[var(--rg-text)]">
      {label}
    </TextShimmer>
  </span>
)

export const AiProcessingIndicator: React.FC<{
  title: string
  description?: string
  onCancel?: () => void
  cancelLabel?: string
  variant?: 'waveform' | 'ring'
  className?: string
}> = ({
  title,
  description,
  onCancel,
  cancelLabel = 'Hủy tiến trình',
  variant = 'waveform',
  className = '',
}) => (
  <div
    role="status"
    aria-live="polite"
    data-testid="ai-processing-indicator"
    className={`rg-holo-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
  >
    <div className="flex items-start sm:items-center gap-3 min-w-0">
      <span
        className="rg-ldrs-wrap w-9 h-9 rounded-xl bg-[var(--rg-brand-soft)] border border-[var(--rg-border-strong)] flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        {variant === 'ring' ? (
          <Ring size={20} stroke={2.5} speed={1.8} color="var(--accent, #f97316)" bgOpacity={0.22} />
        ) : (
          <Waveform size={22} stroke={2.8} speed={1.05} color="var(--accent, #f97316)" />
        )}
      </span>
      <div className="min-w-0 space-y-0.5">
        <TextShimmer as="p" className="text-xs sm:text-sm font-semibold text-[var(--rg-text)]">
          {title}
        </TextShimmer>
        {description && <p className="text-xs text-[var(--rg-text-secondary)] leading-relaxed">{description}</p>}
      </div>
    </div>
    {onCancel && (
      <Button variant="secondary" size="sm" onClick={onCancel} className="shrink-0">
        {cancelLabel}
      </Button>
    )}
  </div>
)

export const UploadProgressBar: React.FC<{
  label: string
  value?: number | null
  max?: number | null
  className?: string
}> = ({ label, value, max, className = '' }) => {
  const isDeterminate =
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    typeof max === 'number' &&
    Number.isFinite(max) &&
    max > 0

  if (isDeterminate) {
    return (
      <div data-testid="upload-progress-determinate" className={className}>
        <ArcProgress label={label} value={value} max={max} showValue />
      </div>
    )
  }

  return (
    <div role="progressbar" aria-label={label} data-testid="upload-progress-indeterminate" className={`space-y-1.5 ${className}`}>
      <TextShimmer as="p" className="text-xs font-medium text-[var(--rg-text-secondary)]">
        {label}
      </TextShimmer>
      <div className="rg-progress-indeterminate" />
    </div>
  )
}

export const MediaLoadingOverlay: React.FC<{
  label: string
  hint?: string
  onCancel?: () => void
  cancelLabel?: string
  className?: string
}> = ({ label, hint, onCancel, cancelLabel = 'Hủy tải', className = '' }) => (
  <div
    role="status"
    aria-live="polite"
    data-testid="media-loading-overlay"
    className={`rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-strong)]/92 backdrop-blur-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm ${className}`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="rg-ldrs-wrap inline-flex items-center justify-center shrink-0" aria-hidden="true">
        <Ring size={18} stroke={2.4} speed={1.75} color="var(--accent, #f97316)" bgOpacity={0.22} />
      </span>
      <div className="min-w-0">
        <TextShimmer as="p" className="text-xs font-semibold text-[var(--rg-text)]">
          {label}
        </TextShimmer>
        {hint && <p className="text-[11px] text-[var(--rg-text-muted)]">{hint}</p>}
      </div>
    </div>
    {onCancel && (
      <Button variant="secondary" size="sm" onClick={onCancel} className="shrink-0">
        {cancelLabel}
      </Button>
    )}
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
