import React from 'react'
import type { WireState } from './types'

interface FlowConnectorProps {
  state: WireState
  variant?: 'main' | 'event'
  className?: string
}

/**
 * Reusable 2px FlowConnector wire (Part E).
 * - filled: green flowing highlight
 * - moving: yellow flowing highlight
 * - blocked: static semantic danger wire (no misleading progress flow)
 * - idle: neutral visible wire (never disappears in Light or Dark mode)
 */
export const FlowConnector: React.FC<FlowConnectorProps> = ({
  state,
  variant = 'main',
  className = '',
}) => {
  const variantClass = variant === 'event' ? 'pt-event-wire' : ''
  return (
    <span
      aria-hidden="true"
      data-wire-state={state}
      className={`pt-wire pt-wire-${state} ${variantClass} ${className}`.trim()}
    />
  )
}

interface WorkflowBranchProps {
  state: WireState
  children: React.ReactNode
  className?: string
}

/**
 * Reusable 2px vertical + horizontal elbow branch wrapper for nested plans, tasks, supplements, and repair items.
 */
export const WorkflowBranch: React.FC<WorkflowBranchProps> = ({
  state,
  children,
  className = '',
}) => {
  return (
    <div className={`pt-branch-item pt-branch-${state} ${className}`.trim()}>
      <span aria-hidden="true" className="pt-branch-wire" />
      <span aria-hidden="true" className="pt-branch-elbow" />
      {children}
    </div>
  )
}
