import { useEffect, useRef } from 'react'
import { DetectionFrame } from './DetectionFrame'
import type { DroneGps } from './droneTelemetry'
import type { AIDetectionItem } from './types'

export function DetectionFrameDialog({ item, gps, onRetry, onClose }: {
  item: AIDetectionItem
  gps: DroneGps
  onRetry: () => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])
  return <dialog ref={dialog} onClose={onClose} aria-labelledby="detection-frame-title"
    className="m-auto max-h-[90dvh] w-[min(52rem,92vw)] overflow-auto rounded-xl border border-brand-border bg-white p-4 text-brand-dark backdrop:bg-slate-950/60">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 id="detection-frame-title" className="font-semibold">{item.type} · {item.confidence}%</h3>
      <button type="button" className="rg-btn" onClick={onClose}>Đóng</button>
    </div>
    <DetectionFrame item={item} />
    <div className="mt-3 space-y-1 text-sm">
      {item.timestampMs != null && <p>Thời điểm trong video · {item.timestampMs} ms</p>}
      <p><strong>GPS drone</strong> · {gps.text}{gps.source && ` · ${gps.source}`}</p>
      {gps.retry && <button type="button" className="rg-btn" onClick={onRetry}>Tải lại GPS</button>}
      {item.positionStatus === 'UNKNOWN' && <p>Chưa xác định vị trí hư hỏng trên mặt đường</p>}
    </div>
  </dialog>
}
