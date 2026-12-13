import React from 'react'
import {
  AlertTriangle,
  Check,
  Clock,
  FileText,
  Flag,
  HelpCircle,
  Map,
  ScanSearch,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import type { TimelineStageIconKey, TimelineStatus } from './types'

interface TimelineNodeIconProps {
  icon: TimelineStageIconKey
  status: TimelineStatus
}

const DroneIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 5l14 14M19 5L5 19" />
    <circle cx="5" cy="5" r="2.7" />
    <circle cx="19" cy="5" r="2.7" />
    <circle cx="5" cy="19" r="2.7" />
    <circle cx="19" cy="19" r="2.7" />
  </svg>
)

/**
 * Center node icon only (Part D3: never place icons inside side cards).
 */
export const TimelineNodeIcon: React.FC<TimelineNodeIconProps> = ({ icon, status }) => {
  if (status === 'completed') return <Check size={17} strokeWidth={2.2} aria-hidden="true" />
  if (status === 'in_progress' || status === 'waiting') return <Clock size={17} strokeWidth={2} aria-hidden="true" />
  if (status === 'blocked' || status === 'supplement_required' || status === 'rejected') {
    return <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
  }
  if (status === 'unknown') return <HelpCircle size={16} strokeWidth={1.9} aria-hidden="true" />

  switch (icon) {
    case 'file':
      return <FileText size={16} strokeWidth={1.9} aria-hidden="true" />
    case 'map':
      return <Map size={16} strokeWidth={1.9} aria-hidden="true" />
    case 'drone':
      return <DroneIcon />
    case 'scan':
      return <ScanSearch size={16} strokeWidth={1.9} aria-hidden="true" />
    case 'tool':
      return <Wrench size={16} strokeWidth={1.9} aria-hidden="true" />
    case 'shield':
      return <ShieldCheck size={16} strokeWidth={1.9} aria-hidden="true" />
    case 'flag':
      return <Flag size={16} strokeWidth={1.9} aria-hidden="true" />
  }
}
