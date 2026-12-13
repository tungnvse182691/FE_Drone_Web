import React from 'react'

export type BeaconTone = 'done' | 'active' | 'blocked' | 'idle' | 'unknown'

interface StatusBeaconProps {
  tone: BeaconTone
  label: string
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Luminous neon status indicator dot (replaces bulky text status pills inside popups & cards).
 * Always carries tooltip `title` and `aria-label` so status remains 100% accessible without visual clutter.
 */
export const StatusBeacon: React.FC<StatusBeaconProps> = ({
  tone,
  label,
  size = 'md',
  className = '',
}) => {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-beacon-tone={tone}
      className={`pt-beacon pt-beacon-${tone} pt-beacon-${size} ${className}`.trim()}
    />
  )
}
