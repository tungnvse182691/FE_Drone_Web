import React from 'react'
import { Ring } from 'ldrs/react'
import 'ldrs/react/Ring.css'
import { Icon } from './Icon'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'

interface PanelShellProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  icon?: string | React.ReactElement
  title: string
  subtitle?: string
  actions?: React.ReactNode
  as?: 'section' | 'div'
}

export const PanelShell: React.FC<PanelShellProps> = ({
  icon,
  title,
  subtitle,
  actions,
  as = 'section',
  className = '',
  children,
  ...rest
}) => {
  const Tag = as
  return (
    <Tag className={`rg-panel rg-holo-card ${className}`} {...rest}>
      <div className="rg-panel-head">
        {icon && (
          <span className="rg-panel-icon">{typeof icon === 'string' ? <Icon name={icon} size={18} /> : icon}</span>
        )}
        <div className="min-w-0 flex-1">
          <h4 className="rg-panel-title">{title}</h4>
          {subtitle && <p className="rg-panel-sub">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>}
      </div>
      {children}
    </Tag>
  )
}

export const SectionTitle: React.FC<{ icon?: string | React.ReactElement; children: React.ReactNode }> = ({ icon, children }) => (
  <div className="rg-section-title">
    {icon && (typeof icon === 'string' ? <Icon name={icon} size={16} className="text-[var(--accent-ink)]" /> : icon)}
    <p>{children}</p>
  </div>
)

export const Field: React.FC<{
  label: string
  hint?: string
  error?: string
  htmlFor?: string
  required?: boolean
  span?: string
  children: React.ReactNode
}> = ({
  label,
  hint,
  error,
  htmlFor,
  required = false,
  span = 'col-span-12',
  children,
}) => (
  <div className={span}>
    <label htmlFor={htmlFor} className="rg-label">
      {label}
      {required && <span aria-hidden="true" className="ml-0.5 text-[var(--danger)] font-bold">*</span>}
    </label>
    {children}
    {error ? (
      <p role="alert" className="mt-1 text-xs text-[var(--danger)]">{error}</p>
    ) : (
      hint && <p className="rg-hint">{hint}</p>
    )}
  </div>
)

export const Feedback: React.FC<{ error?: string; message?: string }> = ({ error, message }) => (
  <>
    {error && (
      <ArcAlert tone="danger" title="Thông báo lỗi">
        <span className="break-words">{error}</span>
      </ArcAlert>
    )}
    {message && (
      <ArcAlert tone="success" title="Cập nhật thành công">
        <span className="break-words">{message}</span>
      </ArcAlert>
    )}
  </>
)

export const Empty: React.FC<{ icon?: string | React.ReactElement; children: React.ReactNode }> = ({ icon = 'inbox', children }) => (
  <div role="status" className="rg-empty">
    {typeof icon === 'string' ? <Icon name={icon} size={18} className="text-[var(--accent-ink)] shrink-0" /> : icon}
    <p>{children}</p>
  </div>
)

export const Loading: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="space-y-2.5" role="status">
    <ArcSkeleton lines={2} label="Đang tải dữ liệu" />
    {children && <p className="text-xs text-[var(--rg-text-secondary)]">{children}</p>}
  </div>
)

export const Spinner: React.FC = () => (
  <span className="rg-ldrs-wrap inline-flex items-center justify-center shrink-0" aria-hidden="true">
    <Ring size={14} stroke={2.2} speed={1.8} color="currentColor" bgOpacity={0.22} />
  </span>
)

export const PanelButton: React.FC<
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragEnd' | 'onDragStart' | 'onAnimationStart'> & {
    variant?: 'secondary' | 'primary' | 'danger'
    loading?: boolean
  }
> = ({ variant = 'secondary', loading = false, className = '', children, type = 'button', ...rest }) => (
  <ArcButton
    type={type}
    variant={variant}
    size="sm"
    loading={loading}
    className={className}
    {...rest}
  >
    {children}
  </ArcButton>
)

export const KV: React.FC<{ items: { k: string; v: React.ReactNode; mono?: boolean }[]; testId?: string }> = ({
  items,
  testId,
}) => (
  <dl className="rg-kv" data-testid={testId}>
    {items.map((it) => (
      <div key={it.k} className="min-w-0">
        <dt className="rg-kv-k">{it.k}</dt>
        <dd className={`rg-kv-v ${it.mono ? 'font-mono' : ''}`}>{it.v}</dd>
      </div>
    ))}
  </dl>
)

export const Pill: React.FC<{ tone?: 'ok' | 'bad' | 'warn' | 'info' | 'neutral'; children: React.ReactNode }> = ({
  tone = 'neutral',
  children,
}) => <span className={`rg-pill rg-pill-${tone}`}>{children}</span>
