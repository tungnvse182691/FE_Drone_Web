import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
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
  gps: DroneGps
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <PageModalSlot
      isOpen
      onClose={onClose}
      breadcrumbs={[
        { label: 'Thẩm định AI', onClick: onClose },
        { label: `Khung hình ${item.type}` },
      ]}
      title={`${item.type} · ${item.confidence}%`}
      subtitle={item.timestampMs != null ? `Thời điểm video: ${item.timestampMs} ms` : undefined}
      backLabel="Đóng khung hình"
      actions={
        <ArcButton variant="secondary" size="sm" onClick={onClose}>
          Đóng
        </ArcButton>
      }
    >
      <div className="max-w-4xl rg-holo-card p-5 space-y-4">
        <DetectionFrame item={item} />
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--rg-text-secondary)]">
          <div>
            <strong className="text-[var(--rg-text)]">GPS drone:</strong> {gps.text}
            {gps.source && ` · ${gps.source}`}
          </div>
          {gps.retry && (
            <ArcButton type="button" variant="secondary" size="sm" onClick={onRetry}>
              Tải lại GPS
            </ArcButton>
          )}
        </div>
      </div>
    </PageModalSlot>
  )
}
