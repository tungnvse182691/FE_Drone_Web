import React from 'react'

export type BeaconTone = 'done' | 'active' | 'blocked' | 'idle' | 'unknown'

interface StatusBeaconProps {
  tone: BeaconTone
  label: string
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Crisp semantic status dot (no neon glow, no decorative pulse).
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
