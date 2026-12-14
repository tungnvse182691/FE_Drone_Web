import React from 'react'
import type { TimelineItem } from '../../../api/services/projectReportingService'
import { FlowConnector } from './FlowConnector'
import { StatusBeacon, type BeaconTone } from './StatusBeacon'
import { auditActionLabel, auditActorLabel, formatViDateTime } from './timelineStatusAdapter'
import type { WireState } from './types'

interface TimelineEventHistoryProps {
  events: TimelineItem[]
  loading?: boolean
  error?: string
  onRetry?: () => void
  emptyText?: string
  availabilityWarning?: string
}

function eventVisual(action: string): { tone: BeaconTone; wireState: WireState } {
  const lower = action.toLowerCase()
  if (lower.includes('fail') || lower.includes('reject') || lower.includes('cancel') || lower.includes('supplement') || lower.includes('decline')) {
    return { tone: 'blocked', wireState: 'blocked' }
  }
  if (lower.includes('confirm') || lower.includes('approv') || lower.includes('finish') || lower.includes('complete') || lower.includes('ingest') || lower.includes('submit')) {
    return { tone: 'done', wireState: 'filled' }
  }
  return { tone: 'active', wireState: 'moving' }
}

export const TimelineEventHistory: React.FC<TimelineEventHistoryProps> = ({
  events,
  loading,
  error,
  onRetry,
  emptyText = 'Chưa ghi nhận sự kiện lịch sử trong nguồn báo cáo máy chủ.',
  availabilityWarning,
}) => {
  if (loading) {
    return (
      <div className="space-y-2 py-2" role="status" aria-label="Đang tải lịch sử sự kiện">
        <div className="h-4 w-48 rounded bg-[var(--surface-muted)] animate-pulse" />
        <div className="h-4 w-64 rounded bg-[var(--surface-muted)] animate-pulse" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-subtle)] px-3.5 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between gap-2" role="alert">
        <span>{error}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-lg border border-[var(--danger-border)] bg-[var(--surface-raised)] px-2.5 py-1 font-semibold text-[var(--foreground)] hover:border-[var(--accent)]"
          >
            Thử lại
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {availabilityWarning && (
        <p className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-subtle)] px-3 py-2 text-xs text-[var(--warning)]">
          {availabilityWarning}
        </p>
      )}
      {events.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)] py-1">{emptyText}</p>
      ) : (
        <div className="pt-event-list">
          {events.map((ev, index) => {
            const { tone, wireState } = eventVisual(ev.action)
            const hasNext = index < events.length - 1
            const actionText = auditActionLabel(ev.action)
            return (
              <div key={`${ev.source.type}:${ev.eventId}`} className="pt-event">
                {hasNext && <FlowConnector state={wireState} variant="event" />}
                <StatusBeacon tone={tone} label={actionText} size="sm" className="pt-event-beacon" />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[var(--foreground)] leading-snug">
                    {actionText}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--text-secondary)]">
                    <span className="font-mono tabular-nums">{formatViDateTime(ev.occurredAt)}</span>
                    <span>·</span>
                    <span>{auditActorLabel(ev)}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
