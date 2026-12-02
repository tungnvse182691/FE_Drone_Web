import type { NotificationScopeDto } from '../../../api/services/notificationService'
import type { SafetyMeasureDetail } from '../../../api/services/repairSafetyService'

export interface NotificationItem {
  id: string
  title: string
  message: string
  sender: string
  priority: 'UNKNOWN' | 'HIGH' | 'NORMAL'
  read: boolean
  timeAgo: string
  scope?: NotificationScopeDto
  projectName?: string
  code?: string
  actionUrl?: string
  actionLabel?: string
  safetyMeasure?: SafetyMeasureDetail
  sourceNotes?: string[]
  version?: string
}

export type NotificationPriorityFilter = 'ALL' | 'HIGH' | 'NORMAL' | 'UNKNOWN'
