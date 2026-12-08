import { detectionLocation } from './detectionLocation'
import React from 'react'
import { Link } from 'react-router-dom'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { AIDetectionItem } from './types'

export interface MissionScrubberProps {
  onSelectGisMap?: () => void;
  currentFrame: number
  setCurrentFrame: React.Dispatch<React.SetStateAction<number>>
  totalFrames: number
  isPlaying: boolean
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>
  playbackSpeed: number
  setPlaybackSpeed: React.Dispatch<React.SetStateAction<number>>
  selectedItem?: AIDetectionItem | null
  statisticsComplete?: boolean
  detections: AIDetectionItem[]
  onSelectDetection: (item: AIDetectionItem) => void
}

export const MissionScrubber: React.FC<MissionScrubberProps> = ({
  onSelectGisMap,
  currentFrame,
  setCurrentFrame,
  totalFrames,
  isPlaying,
  setIsPlaying,
  playbackSpeed,
  setPlaybackSpeed,
  selectedItem,
  detections,
  statisticsComplete = true,
  onSelectDetection
}) => {
  const markers = React.useMemo(() => detections.filter(d => Number.isFinite(d.timestampMs) && d.timestampMs! >= 0 && totalFrames > 0).map((d) => {
    const percent = Math.max(0, Math.min(100, d.timestampMs! / totalFrames * 100))
    const dotColor = d.status === 'APPROVED' ? 'bg-emerald-500'
      : d.status === 'REJECTED' ? 'bg-slate-400'
      : d.confidence >= 90 ? 'bg-red-500' : 'bg-amber-500'

    return (
      <div
        key={d.id}
        onClick={(e) => {
          e.stopPropagation()
          onSelectDetection(d)
        }}
        style={{ left: `${percent}%` }}
        className={`absolute top-0 bottom-0 w-2 ${dotColor} rounded-full transition-transform hover:scale-150`}
        title={[`${d.code}: ${d.type}`, detectionLocation(d)].filter(Boolean).join(" · ")}
      ></div>
    )
  }), [detections, totalFrames, onSelectDetection])

  const PlaybackIcon = isPlaying ? Pause : Play

  return (
    <div className="p-3 bg-[var(--surface-raised)] flex flex-col gap-2 border-t border-[var(--border)]">
      <div className="flex items-center justify-between font-mono text-xs text-[var(--text-secondary)]">
        <span className="text-xs">
          Đang xem: <strong className="text-[var(--foreground)]">{selectedItem ? [`Mục ${selectedItem.code}`, detectionLocation(selectedItem)].filter(Boolean).join(" · ") : 'Toàn tuyến'}</strong>
        </span>
        <span className="text-[var(--text-muted)] text-[11px]">
          {selectedItem?.type || 'Trắc địa Drone'}
        </span>
      </div>

      {!statisticsComplete && <p role="status" className="text-[11px] text-amber-600 dark:text-amber-400">Timeline và dừng tại phát hiện chưa đầy đủ: chỉ dùng thời điểm đã xác minh.</p>}
      {/* Scrubber track */}
      <div
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
          setCurrentFrame(Math.floor(ratio * totalFrames))
        }}
        className="w-full bg-[var(--surface-muted)] h-2 rounded-full relative cursor-pointer group"
      >
        <div
          className="bg-[var(--accent)] h-full rounded-full transition-all"
          style={{ width: `${(totalFrames > 0 ? currentFrame / totalFrames : 0) * 100}%` }}
        ></div>

        {/* Defect marker dots along timeline */}
        {markers}

        {/* Scrubber thumb */}
        <div
          style={{ left: `${(totalFrames > 0 ? currentFrame / totalFrames : 0) * 100}%` }}
          className="absolute top-1/2 -translate-y-1/2 -ml-2 w-4 h-4 bg-[var(--accent)] rounded-full shadow border-2 border-[var(--surface-raised)] pointer-events-none"
        ></div>
      </div>

      {/* Player buttons */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setCurrentFrame((prev) => Math.max(1, prev - 5000))}
            className="p-1 rounded-lg hover:bg-[var(--hover-bg)] text-[var(--foreground)] cursor-pointer"
            title="Lùi 5 giây"
            type="button"
          >
            <SkipBack aria-hidden="true" size={16}/>
          </button>

          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="w-8 h-8 rounded-full [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] shadow-sm ring-1 ring-[var(--accent-border)] flex items-center justify-center cursor-pointer transition-all active:scale-95"
            title={isPlaying ? 'Tạm dừng' : 'Phát'}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            type="button"
          >
            <PlaybackIcon aria-hidden="true" size={18}/>
          </button>

          <button
            onClick={() => setCurrentFrame((prev) => Math.min(totalFrames, prev + 5000))}
            className="p-1 rounded-lg hover:bg-[var(--hover-bg)] text-[var(--foreground)] cursor-pointer"
            title="Tiến 5 giây"
            type="button"
          >
            <SkipForward aria-hidden="true" size={16}/>
          </button>

          {/* Speed toggle */}
          <button
            onClick={() => setPlaybackSpeed((s) => (s === 1.0 ? 2.0 : s === 2.0 ? 0.5 : 1.0))}
            className="font-mono text-[11px] font-semibold text-[var(--foreground)] hover:text-[var(--accent-ink)] ml-2 px-2.5 py-1 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] cursor-pointer transition-colors"
            type="button"
          >
            Tốc độ {String(playbackSpeed).replace('.', ',')}×
          </button>
        </div>

        </div>
    </div>
  )
}
