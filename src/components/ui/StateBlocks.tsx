import React, { useEffect, useState } from 'react'
import brandLogoUrl from '@/assets/brand-logo.webp'
import { useNavigate } from 'react-router-dom'
import {
  FileQuestion,
  FolderKanban,
  Inbox,
  ListChecks,
  RefreshCw,
  SearchX,
  ShieldAlert,
  UserX,
} from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import NProgress from 'nprogress'
import { Ring, Waveform } from 'ldrs/react'
import 'ldrs/react/Ring.css'
import 'ldrs/react/Waveform.css'
import { Button } from '@/components/arc/button/button'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { Progress as ArcProgress } from '@/components/arc/progress/progress'
import { TextShimmer } from '@/components/arc/text-shimmer/text-shimmer'
import { Alert as ArcAlert, type AlertTone } from '@/components/arc/alert/alert'
import { EmptyState as ArcEmptyState } from '@/components/arc/empty-state/empty-state'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

let nprogressConfigured = false
function ensureNProgress() {
  if (!nprogressConfigured && typeof window !== 'undefined') {
    NProgress.configure({ showSpinner: false, trickleSpeed: 180, minimum: 0.12 })
    nprogressConfigured = true
  }
}

export function startRouteProgress() {
  ensureNProgress()
  NProgress.start()
}

export function finishRouteProgress() {
  ensureNProgress()
  NProgress.done()
}

export function sanitizeUiMessage(raw?: string | null, fallback = 'Đã xảy ra sự cố không xác định.'): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  if (/\bat\s+[A-Za-z0-9_$.]+\s*\(|\.(tsx?|jsx?|mjs):\d+/i.test(trimmed)) return fallback
  const scrubbed = trimmed
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, '[redacted]')
    .replace(/([?&](?:token|key|secret|auth|password)=)[^&\s]+/gi, '$1[redacted]')
  return scrubbed.split(/\r?\n/)[0].slice(0, 320) || fallback
}

export interface EmptyStateProps {
  title: string
  description?: string
  icon?: React.ReactNode
  action?: React.ReactNode
  className?: string
  label?: string
  /** Omit outer card border/surface when placed inside an existing panel card */
  embedded?: boolean
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description = '',
  icon,
  action,
  className = '',
  label,
  embedded = false,
}) => {
  const resolvedIcon =
    icon === 'person_off' ? (
      <UserX className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />
    ) : !icon || typeof icon === 'string' ? (
      <Inbox className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />
    ) : (
      icon
    )

  return (
    <div
      role="status"
      data-testid="empty-state"
      className={`${embedded ? 'py-2' : 'rg-holo-card border-dashed'} ${className}`.trim()}
    >
      <ArcEmptyState
        title={title}
        description={description}
        icon={resolvedIcon}
        action={action}
        label={label ?? title}
      />
    </div>
  )
}

export interface ErrorStateProps {
  title?: string
  message: string
  hint?: string
  correlationId?: string
  tone?: AlertTone
  onRetry?: () => void
  retryLabel?: string
  className?: string
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể tải dữ liệu',
  message,
  hint,
  correlationId,
  tone = 'danger',
  onRetry,
  retryLabel = 'Thử lại',
  className = '',
}) => {
  const safeMessage = sanitizeUiMessage(message)
  return (
    <div data-testid="error-state" className={className}>
      <ArcAlert tone={tone} title={title}>
        <span className="inline-flex flex-col gap-1.5">
          <span className="font-mono break-words text-[var(--rg-text-secondary)]">{safeMessage}</span>
          {correlationId && (
            <span className="text-[11px] font-mono text-[var(--rg-text-muted)]">
              Mã đối chiếu: {correlationId}
            </span>
          )}
          {hint && <span className="text-[11px] text-[var(--rg-text-muted)]">{hint}</span>}
          {onRetry && (
            <span className="pt-1 inline-flex">
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{retryLabel}</span>
              </Button>
            </span>
          )}
        </span>
      </ArcAlert>
    </div>
  )
}

export const OfflineBanner: React.FC = () => (
  <div data-testid="offline-banner">
    <ArcAlert tone="warning" title="Mất kết nối mạng — chế độ ngoại tuyến">
      <span>
        Kết nối tới máy chủ đang gián đoạn. Các số liệu hiển thị là bản đã tải trước đó; tránh thực hiện thao tác ghi mới cho đến khi trực tuyến và đối soát lại.
      </span>
    </ArcAlert>
  </div>
)

export const NoSearchResultsState: React.FC<{
  query?: string
  filterSummary?: string
  onReset?: () => void
  resetLabel?: string
  className?: string
}> = ({ query, filterSummary, onReset, resetLabel = 'Xóa bộ lọc & hiện tất cả', className = '' }) => (
  <div data-testid="no-results-state" className={`rg-holo-card border-dashed ${className}`}>
    <ArcEmptyState
      title="Không tìm thấy kết quả phù hợp"
      description={
        query
          ? `Không có bản ghi khớp từ khóa "${query}"${filterSummary ? ` (${filterSummary})` : ''}.`
          : filterSummary || 'Hãy điều chỉnh bộ lọc hoặc từ khóa tìm kiếm để xem dữ liệu.'
      }
      icon={<SearchX className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />}
      action={
        onReset ? (
          <Button variant="secondary" size="sm" onClick={onReset}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{resetLabel}</span>
          </Button>
        ) : undefined
      }
    />
  </div>
)

export const SelectProjectState: React.FC<{
  title?: string
  description?: string
  action?: React.ReactNode
  className?: string
}> = ({
  title = 'Chưa chọn dự án làm việc',
  description = 'Vui lòng chọn một dự án trong danh sách để xem tuyến đường, đợt bay hoặc hồ sơ liên quan.',
  action,
  className = '',
}) => (
  <div data-testid="select-project-state" className={`rg-holo-card border-dashed ${className}`}>
    <ArcEmptyState
      title={title}
      description={description}
      icon={<FolderKanban className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />}
      action={action}
    />
  </div>
)

export const PrerequisiteMissingState: React.FC<{
  title: string
  description: string
  action?: React.ReactNode
  className?: string
}> = ({ title, description, action, className = '' }) => (
  <div data-testid="prerequisite-missing-state" className={`rg-holo-card border-dashed ${className}`}>
    <ArcEmptyState
      title={title}
      description={description}
      icon={<ListChecks className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />}
      action={action}
    />
  </div>
)

export const PartialFailureBanner: React.FC<{
  title?: string
  message: string
  onRetry?: () => void
  retryLabel?: string
  className?: string
}> = ({
  title = 'Một phần dữ liệu chưa tải được',
  message,
  onRetry,
  retryLabel = 'Tải lại phần thiếu',
  className = '',
}) => (
  <div data-testid="partial-failure-banner" className={className}>
    <ArcAlert tone="warning" title={title}>
      <span className="inline-flex flex-col gap-1.5">
        <span className="break-words">{sanitizeUiMessage(message)}</span>
        <span className="text-[11px] text-[var(--rg-text-muted)]">
          Các vùng dữ liệu hợp lệ khác vẫn được giữ nguyên.
        </span>
        {onRetry && (
          <span className="pt-1 inline-flex">
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{retryLabel}</span>
            </Button>
          </span>
        )}
      </span>
    </ArcAlert>
  </div>
)

export const ValidationErrorAlert: React.FC<{
  title?: string
  messages: string[]
  className?: string
}> = ({ title = 'Kiểm tra lại thông tin nhập liệu', messages, className = '' }) => {
  const clean = messages.filter(Boolean).map((m) => sanitizeUiMessage(m))
  if (clean.length === 0) return null
  return (
    <div data-testid="validation-error-alert" className={className}>
      <ArcAlert tone="danger" title={title}>
        <span className="inline-flex flex-col gap-1">
          {clean.map((msg, idx) => (
            <span key={`${idx}-${msg}`}>• {msg}</span>
          ))}
        </span>
      </ArcAlert>
    </div>
  )
}

export const ConflictRecoveryBanner: React.FC<{
  title?: string
  message: string
  etagHint?: string
  onReload?: () => void
  reloadLabel?: string
  reloading?: boolean
  secondaryAction?: React.ReactNode
  className?: string
}> = ({
  title = 'Cần đối soát phiên bản dữ liệu (409/412)',
  message,
  etagHint,
  onReload,
  reloadLabel = 'Đọc lại trạng thái mới nhất',
  reloading = false,
  secondaryAction,
  className = '',
}) => (
  <div data-testid="conflict-recovery-banner" className={className}>
    <ArcAlert tone="warning" title={title}>
      <span className="inline-flex flex-col gap-2">
        <span className="break-words">{sanitizeUiMessage(message)}</span>
        {etagHint && (
          <span className="font-mono text-[11px] text-[var(--rg-text-muted)]">{etagHint}</span>
        )}
        {(onReload || secondaryAction) && (
          <span className="pt-0.5 inline-flex flex-wrap items-center gap-2">
            {onReload && (
              <Button variant="secondary" size="sm" disabled={reloading} onClick={onReload}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{reloading ? 'Đang đối soát...' : reloadLabel}</span>
              </Button>
            )}
            {secondaryAction}
          </span>
        )}
      </span>
    </ArcAlert>
  </div>
)

export const SessionRecoveryPanel: React.FC<{
  message?: string
  onRetry: () => void
  onRelogin?: () => void
  className?: string
}> = ({ message, onRetry, onRelogin, className = '' }) => (
  <div
    role="alert"
    data-testid="session-recovery-panel"
    className={`min-h-[55vh] flex items-center justify-center px-4 py-10 ${className}`}
  >
    <div className="max-w-lg w-full">
      <ArcAlert tone="danger" title="Không thể khôi phục phiên đăng nhập">
        <span className="inline-flex flex-col gap-3">
          <span className="break-words">
            {sanitizeUiMessage(
              message,
              'Phiên làm việc hiện chưa được xác nhận từ máy chủ hoặc đã hết hạn.',
            )}
          </span>
          <span className="inline-flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={onRetry}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử khôi phục phiên</span>
            </Button>
            {onRelogin && (
              <Button variant="secondary" size="sm" onClick={onRelogin}>
                <span>Đăng nhập lại</span>
              </Button>
            )}
          </span>
        </span>
      </ArcAlert>
    </div>
  </div>
)

export const ResourceNotFoundState: React.FC<{
  title?: string
  description?: string
  onBack?: () => void
  backLabel?: string
  className?: string
}> = ({
  title = 'Không tìm thấy tài nguyên yêu cầu',
  description = 'Bản ghi có thể đã bị thu hồi hoặc bạn không nằm trong phạm vi dữ liệu được phép truy cập.',
  onBack,
  backLabel = 'Quay về trang tổng quan',
  className = '',
}) => (
  <div data-testid="resource-not-found-state" className={`rg-holo-card border-dashed ${className}`}>
    <ArcEmptyState
      title={title}
      description={description}
      icon={<FileQuestion className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />}
      action={
        onBack ? (
          <Button variant="primary" size="sm" onClick={onBack}>
            <span>{backLabel}</span>
          </Button>
        ) : undefined
      }
    />
  </div>
)

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const homePath = !isAuthenticated || !user
    ? '/login'
    : user.role === RoleCode.SUPERVISOR
      ? '/sup/dashboard'
      : '/pm/dashboard'

  return (
    <main data-testid="not-found-page" className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full">
        <ResourceNotFoundState
          title="404 — Không tìm thấy đường dẫn này"
          description="Đường dẫn bạn mở không tồn tại hoặc không thuộc tuyến điều hướng RoadGuard hiện hành."
          backLabel={isAuthenticated ? 'Về trang tổng quan vai trò' : 'Về trang đăng nhập'}
          onBack={() => navigate(homePath, { replace: true })}
        />
      </div>
    </main>
  )
}

export const PermissionDeniedState: React.FC<{
  currentRole?: RoleCode | string
  targetPath?: string
  onReturn?: () => void
  returnLabel?: string
  className?: string
}> = ({
  currentRole,
  targetPath,
  onReturn,
  returnLabel = 'Quay về không gian làm việc hợp lệ',
  className = '',
}) => (
  <main data-testid="permission-denied-state" className={`min-h-[60vh] flex items-center justify-center px-4 py-10 ${className}`}>
    <div className="max-w-xl w-full space-y-4">
      <ArcAlert tone="danger" title="403 — Khu vực không thuộc phân quyền tài khoản">
        <span>
          Tài khoản hiện tại ({currentRole || 'đã xác thực'}) không có quyền truy cập đường dẫn{' '}
          {targetPath ? <code className="font-mono">{targetPath}</code> : 'này'}. Hệ thống đã chặn trước khi nạp dữ liệu ngoài phạm vi.
        </span>
      </ArcAlert>
      <div className="rg-holo-card border-[var(--rg-border)]">
        <ArcEmptyState
          title="Truy cập bị giới hạn theo vai trò"
          description="Nhấn nút bên dưới để quay lại đúng dashboard được cấp phép cho vai trò của bạn."
          icon={<ShieldAlert className="w-5 h-5 text-[#f97316]" strokeWidth={1.75} />}
          action={
            onReturn ? (
              <Button variant="primary" size="sm" onClick={onReturn}>
                <span>{returnLabel}</span>
              </Button>
            ) : undefined
          }
        />
      </div>
    </div>
  </main>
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
              src={brandLogoUrl}
              alt="Logo Hoàng Hải"
              width={48}
              height={48}
              decoding="async"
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
    style={{ '--rg-stagger': `${Math.min(index, 6) * 18}ms` } as React.CSSProperties}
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
    const duration = 200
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
