import React from 'react'
import { Link } from 'react-router-dom'

interface TimelineRecordLinkProps {
  to: string | null | undefined
  children: React.ReactNode
  className?: string
  title?: string
  state?: Record<string, unknown>
}

/**
 * Title-based deep link (V3: clean title is the link, no decorative navigate arrow, no Copy URL).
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
      className={`pt-nav-link ${className}`.trim()}
    >
      {children}
    </Link>
  )
}
