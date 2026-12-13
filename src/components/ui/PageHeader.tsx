import React from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/arc/button/button'

export interface BreadcrumbItem {
  label: string
  to?: string
  onClick?: () => void
}

export interface PageHeaderProps {
  /**
   * @deprecated Breadcrumb navigation is rendered exclusively in the Global Header.
   * Retained optionally for backward type compatibility; not rendered inside page content.
   */
  breadcrumbs?: BreadcrumbItem[]
  title: React.ReactNode
  subtitle?: string
  badge?: React.ReactNode
  onBack?: () => void
  backLabel?: string
  backInBreadcrumb?: boolean
  actions?: React.ReactNode
  filters?: React.ReactNode
  className?: string
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  badge,
  onBack,
  backLabel = 'Quay lại',
  backInBreadcrumb = false,
  actions,
  filters,
  className = '',
}) => {
  return (
    <header className={`relative pb-4 sm:pb-5 border-b border-[var(--border)] space-y-3.5 ${className}`}>
      {onBack && (
        <div className={backInBreadcrumb ? 'md:hidden' : undefined}>
          <Button variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </Button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[var(--foreground)] leading-[1.18]">
              {title}
            </h1>
            {badge}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
