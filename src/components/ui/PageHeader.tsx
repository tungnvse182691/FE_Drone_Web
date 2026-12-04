import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/arc/button/button'

export interface BreadcrumbItem {
  label: string
  to?: string
  onClick?: () => void
}

export interface PageHeaderProps {
  breadcrumbs?: BreadcrumbItem[]
  title: React.ReactNode
  subtitle?: string
  badge?: React.ReactNode
  onBack?: () => void
  backLabel?: string
  actions?: React.ReactNode
  filters?: React.ReactNode
  className?: string
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  breadcrumbs,
  title,
  subtitle,
  badge,
  onBack,
  backLabel = 'Quay lại',
  actions,
  filters,
  className = '',
}) => {
  const navigate = useNavigate()

  return (
    <header className={`rg-holo-card p-5 sm:p-6 space-y-4 ${className}`}>
      {(breadcrumbs?.length || onBack) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {breadcrumbs && breadcrumbs.length > 0 ? (
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--rg-text-muted)]">
              {breadcrumbs.map((item, idx) => {
                const isLast = idx === breadcrumbs.length - 1
                const clickable = !isLast && (item.to || item.onClick)
                return (
                  <React.Fragment key={`${item.label}-${idx}`}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />}
                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (item.onClick) item.onClick()
                          else if (item.to) navigate(item.to)
                        }}
                        className="hover:text-[#f97316] transition-colors cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ) : (
                      <span className={isLast ? 'text-[var(--rg-brand-text)] font-semibold' : ''}>
                        {item.label}
                      </span>
                    )}
                  </React.Fragment>
                )
              })}
            </nav>
          ) : (
            <span />
          )}

          {onBack && (
            <Button variant="secondary" size="sm" onClick={onBack}>
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--rg-text)] leading-tight">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-[13px] text-[var(--rg-text-secondary)] leading-relaxed max-w-3xl">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {filters && (
        <div className="pt-3 border-t border-[var(--rg-border)]">
          {filters}
        </div>
      )}
    </header>
  )
}
