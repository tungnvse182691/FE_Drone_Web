import React from 'react'

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  subtitle?: string
  action?: React.ReactNode
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  action,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`rg-holo-card overflow-hidden ${className}`}
      {...props}
    >
      {(title || action) && (
        <div className="px-6 py-4 border-b border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-base font-bold text-[var(--rg-text)]">{title}</h3>}
            {subtitle && <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className="p-6">{children}</div>
    </div>
  )
}
