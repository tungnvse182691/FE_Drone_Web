import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

interface TimelineRecordLinkProps {
  to: string | null | undefined
  children: React.ReactNode
  className?: string
  title?: string
  state?: Record<string, unknown>
}

/**
 * Title-based deep link styled to match ProjectList ("Các dự án của hệ thống"):
 * Clean bold title with zero ugly underline; smoothly shifts to Solar Orange with a sliding ArrowRight on hover.
 * Falls back to non-interactive text when unauthorized or missing record ID.
 */
export const TimelineRecordLink: React.FC<TimelineRecordLinkProps> = ({
  to,
  children,
  className = '',
  title,
  state,
}) => {
  if (!to) {
    return (
      <span className={`font-semibold text-[var(--foreground)] ${className}`.trim()} title={title}>
        {children}
      </span>
    )
  }

  return (
    <Link
      to={to}
      state={state}
      title={title}
      className={`pt-nav-link group/nav ${className}`.trim()}
    >
      <span className="pt-nav-link-text">{children}</span>
      <ArrowRight
        size={14}
        strokeWidth={2.2}
        aria-hidden="true"
        className="pt-nav-link-arrow"
      />
    </Link>
  )
}
