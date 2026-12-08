import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { DetectionFrame } from './DetectionFrame'
import type { DroneGps } from './droneTelemetry'
import type { AIDetectionItem } from './types'

export function DetectionFrameDialog({
  item,
  gps,
  onRetry,
  onClose,
}: {
  item: AIDetectionItem
  gps?: DroneGps
  onRetry: () => void
  onClose: () => void
}) {
  const confidenceText = Number.isFinite(item.confidence) ? ` · ${item.confidence}%` : ''
  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={`${item.type}${confidenceText}`}
      description={item.timestampMs != null ? `Thời điểm trong video · ${item.timestampMs} ms` : undefined}
      size="lg"
      footer={
        <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
          Đóng
        </ArcButton>
      }
    >
      <div className="space-y-4">
        <DetectionFrame item={item} />
        {gps && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            <div>
              {gps.point && <strong className="text-[var(--foreground)]">Vị trí drone lúc ghi hình · </strong>}{gps.text}
              {gps.source && ` · ${gps.source}`}
            </div>
            {gps.retry && (
              <ArcButton type="button" variant="secondary" size="sm" onClick={onRetry}>
                Tải lại GPS
              </ArcButton>
            )}
          </div>
        )}
      </div>
    </AppDialog>
  )
}
