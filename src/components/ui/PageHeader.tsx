import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Breadcrumb, type BreadcrumbItem as ArcBreadcrumbItem } from '@/components/arc/breadcrumb/breadcrumb'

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

  const arcBreadcrumbs: ArcBreadcrumbItem[] | undefined = breadcrumbs?.map((item, idx) => {
    const isLast = idx === breadcrumbs.length - 1
    if (isLast) {
      return { label: item.label }
    }
    return {
      label: item.label,
      href: item.to,
      onClick: (event) => {
        if (item.onClick) {
          event.preventDefault()
          item.onClick()
        } else if (item.to) {
          event.preventDefault()
          navigate(item.to)
        }
      },
    }
  })

  const showHeaderBreadcrumbs = Boolean(
    onBack || (arcBreadcrumbs && arcBreadcrumbs.length >= 3),
  )

  return (
    <header className={`relative pb-4 sm:pb-5 border-b border-[var(--border)] space-y-3.5 ${className}`}>
      {((showHeaderBreadcrumbs && arcBreadcrumbs?.length) || onBack) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {showHeaderBreadcrumbs && arcBreadcrumbs && arcBreadcrumbs.length > 0 ? (
            <div className="rg-breadcrumb-wrap min-w-0">
              <Breadcrumb items={arcBreadcrumbs} />
            </div>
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

      <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[var(--foreground)] leading-[1.18]">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
            {actions}
          </div>
        )}
      </div>

      {filters && (
        <div className="rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 sm:p-3.5">
          {filters}
        </div>
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[1.5px] left-0 h-[3px] w-14 rounded-full bg-[var(--accent)]"
      />
    </header>
  )
}
