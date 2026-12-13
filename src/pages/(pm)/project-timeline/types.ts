export type TimelineStageId =
  | 'handover'
  | 'alignment'
  | 'drone'
  | 'analysis'
  | 'repair'
  | 'acceptance'
  | 'closure'

export type TimelineStatus =
  | 'completed'
  | 'in_progress'
  | 'waiting'
  | 'not_started'
  | 'blocked'
  | 'supplement_required'
  | 'cancelled'
  | 'rejected'
  | 'unknown'
  | 'not_applicable'

export type WireState = 'filled' | 'moving' | 'blocked' | 'idle'

export type TimelineStageIconKey =
  | 'file'
  | 'map'
  | 'drone'
  | 'scan'
  | 'tool'
  | 'shield'
  | 'flag'

export interface TimelineStageViewModel {
  id: TimelineStageId
  index: number
  numberLabel: string
  title: string
  icon: TimelineStageIconKey
  status: TimelineStatus
  summaryLine?: string
  hasError?: boolean
  errorMessage?: string
}

export type ViewerRole = 'PROJECT_MANAGER' | 'SUPERVISOR'
