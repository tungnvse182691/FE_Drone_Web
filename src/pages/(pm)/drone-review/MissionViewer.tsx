import React, { useRef, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Camera, Eye, EyeOff, LocateFixed, Map, Maximize, Minimize } from 'lucide-react'
import { AIDetectionItem } from './types'
import { MissionViewport } from './MissionViewport'
import { MissionScrubber } from './MissionScrubber'
import { detectionLocation } from './detectionLocation'
import { DetectionFrameDialog } from './DetectionFrameDialog'
import { usePrefetchNeighborFrames } from './DetectionFrame'
import type { DroneGps } from './droneTelemetry'

export interface MissionViewerProps {
  previousItem?: AIDetectionItem
  nextItem?: AIDetectionItem
  prefetchItems?: Array<AIDetectionItem | undefined>
  position?: number
  filteredCount: number
  listComplete: boolean
  gps?: DroneGps
  onRetryGps: () => void
  onFocusSelectedGps?: () => void
  isCanvasFullscreen: boolean
  setIsCanvasFullscreen: React.Dispatch<React.SetStateAction<boolean>>
  viewerMode: 'ORTHO' | 'GIS_MAP'
  setViewerMode: (mode: 'ORTHO' | 'GIS_MAP') => void
  isAiOverlayVisible: boolean
  setIsAiOverlayVisible: React.Dispatch<React.SetStateAction<boolean>>
  detectionSeek: { id: string } | null
  onPlaybackDetection: (id: string | null) => void
  isPlaying: boolean
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>
  playbackSpeed: number
  setPlaybackSpeed: React.Dispatch<React.SetStateAction<number>>
  selectedDetectionId: string
  onSelectDetection: (item: AIDetectionItem) => void
  videoSourceItem?: AIDetectionItem | null
  onBufferingChange?: (blocked: boolean) => void
  statisticsComplete?: boolean
  detections: AIDetectionItem[]
  selectedItem?: AIDetectionItem | null
  corridorMapContainerRef: React.RefObject<HTMLDivElement | null>
  showToast: (msg: string) => void
}

export const MissionViewer: React.FC<MissionViewerProps> = ({
  previousItem, nextItem, prefetchItems, position, filteredCount, listComplete, gps, onRetryGps, onFocusSelectedGps,
  isCanvasFullscreen,
  setIsCanvasFullscreen,
  viewerMode,
  setViewerMode,
  isAiOverlayVisible,
  setIsAiOverlayVisible,
  detectionSeek,
  onPlaybackDetection,
  isPlaying,
  setIsPlaying,
  playbackSpeed,
  setPlaybackSpeed,
  selectedDetectionId,
  onSelectDetection,
  detections,
  videoSourceItem,
  onBufferingChange,
  statisticsComplete = true,
  selectedItem,
  corridorMapContainerRef,
  showToast
}) => {
  const captureFrame = useRef<() => boolean>(null)
  const [openedFrame, setOpenedFrame] = useState<string>()
  const [currentFrame, setCurrentFrame] = useState(0)
  const [totalFrames, setTotalFrames] = useState(1)
  const [scrubSeek, setScrubSeek] = useState<{ ms: number } | null>(null)
  const [pauseAtDetection, setPauseAtDetection] = useState(false)
  const location = detectionLocation(selectedItem)
  usePrefetchNeighborFrames(
    prefetchItems ?? [selectedItem ?? undefined, nextItem, previousItem],
    selectedItem?.frameFileId,
    viewerMode === 'ORTHO' && !isPlaying,
  )
  const seekFromScrubber: React.Dispatch<React.SetStateAction<number>> = value => {
    setScrubSeek({ ms: typeof value === 'function' ? value(currentFrame) : value })
  }

  const OverlayIcon = isAiOverlayVisible ? Eye : EyeOff
  const FullscreenIcon = isCanvasFullscreen ? Minimize : Maximize

  return (
    <section
      className={`ai-review-media min-w-0 rg-holo-card border border-[var(--border)] bg-[var(--surface-raised)] rounded-xl overflow-hidden flex flex-col ${
        isCanvasFullscreen ? 'fixed inset-4 z-50 max-w-none h-auto overflow-y-auto' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-bold text-[var(--foreground)] font-mono">
            {selectedItem?.code || 'Bằng chứng phát hiện'}
          </h2>
          <p className="break-words text-xs text-[var(--text-secondary)]">
            {[
              position !== undefined ? (listComplete ? `${position} / ${filteredCount}` : `Mục ${position}`) : undefined,
              location,
              selectedItem?.timestampMs != null ? `${(selectedItem.timestampMs / 1000).toFixed(3)} giây trong video` : undefined,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex gap-1.5">
          <ArcButton type="button" variant="secondary" size="sm" disabled={!previousItem} onClick={() => previousItem && onSelectDetection(previousItem)}>
            Trước
          </ArcButton>
          <ArcButton type="button" variant="secondary" size="sm" disabled={!nextItem} onClick={() => nextItem && onSelectDetection(nextItem)}>
            Sau
          </ArcButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] px-3 py-2">
        {/* Mode Switcher: Ortho vs Live MapLibre Map */}
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <ArcButton
            type="button"
            size="sm"
            variant={viewerMode === 'ORTHO' ? 'primary' : 'secondary'}
            aria-pressed={viewerMode === 'ORTHO'}
            onClick={() => setViewerMode('ORTHO')}
          >
            Ảnh và video
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            variant={viewerMode === 'GIS_MAP' ? 'primary' : 'secondary'}
            aria-pressed={viewerMode === 'GIS_MAP'}
            onClick={() => setViewerMode('GIS_MAP')}
            className="gap-1"
          >
            <Map aria-hidden="true" size={14}/>
            <span>Bản đồ GIS</span>
          </ArcButton>
        </div>

        {viewerMode === 'GIS_MAP' && (
          <div className="flex flex-wrap items-center gap-2 ml-auto text-xs" data-testid="gis-gps-toolbar">
            {gps?.point ? (
              <>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  Vị trí drone lúc ghi hình · {gps.point.lat.toFixed(6)}, {gps.point.lng.toFixed(6)}
                </span>
                <ArcButton
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => onFocusSelectedGps?.()}
                  className="gap-1"
                  data-testid="gis-locate-detection-btn"
                >
                  <LocateFixed aria-hidden="true" size={14}/>
                  <span>Định vị lỗi trên tuyến</span>
                </ArcButton>
              </>
            ) : (
              <span className="text-[11px] text-[var(--text-muted)]" data-testid="gis-gps-missing-note">
                {gps?.text || 'Chưa có GPS'}
              </span>
            )}
          </div>
        )}

        {viewerMode === 'ORTHO' && (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--foreground)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pauseAtDetection}
                onChange={event => setPauseAtDetection(event.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Dừng tại phát hiện</span>
            </label>
            <ArcButton
              type="button"
              size="sm"
              variant={isAiOverlayVisible ? 'primary' : 'secondary'}
              onClick={() => {
                setIsAiOverlayVisible(!isAiOverlayVisible)
                showToast(isAiOverlayVisible ? 'Đã tắt lớp AI khung nhận diện.' : 'Đã bật lớp AI khung nhận diện.')
              }}
              className="gap-1"
            >
              <OverlayIcon aria-hidden="true" size={14}/>
              <span>Lớp AI ({isAiOverlayVisible ? 'Bật' : 'Tắt'})</span>
            </ArcButton>

            <ArcButton
              onClick={() => {
                if (!captureFrame.current?.()) showToast('Chưa thể chụp ảnh. Vui lòng đợi ảnh hoặc video tải xong.')
              }}
              variant="ghost"
              size="sm"
              className="!h-8 !w-8 !p-0"
              title="Chụp ảnh khung hình"
              aria-label="Chụp ảnh khung hình"
              type="button"
            >
              <Camera aria-hidden="true" size={15}/>
            </ArcButton>

            <ArcButton
              onClick={() => setIsCanvasFullscreen(!isCanvasFullscreen)}
              variant="ghost"
              size="sm"
              className="!h-8 !w-8 !p-0"
              title="Toàn màn hình Canvas"
              aria-label="Toàn màn hình Canvas"
              type="button"
            >
              <FullscreenIcon aria-hidden="true" size={15}/>
            </ArcButton>
          </div>
        )}
      </div>

      {/* Canvas Viewport: Ortho Photo vs Real MapLibre Map */}
      <MissionViewport
        captureFrameRef={captureFrame}
        sourceItem={videoSourceItem}
        onBufferingChange={onBufferingChange}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        playbackSpeed={playbackSpeed}
        pauseAtDetection={pauseAtDetection}
        detectionSeek={detectionSeek}
        onPlaybackDetection={onPlaybackDetection}
        scrubSeek={scrubSeek}
        onTimeChange={setCurrentFrame}
        onDuration={setTotalFrames}
        viewerMode={viewerMode}
        corridorMapContainerRef={corridorMapContainerRef}
        isAiOverlayVisible={isAiOverlayVisible}
        detections={detections}
        selectedDetectionId={selectedDetectionId}
        onSelectDetection={onSelectDetection}
        selectedItem={selectedItem}
      />

      {/* Video Timeline Scrubber & Player Controls */}
      <MissionScrubber
        onSelectGisMap={() => setViewerMode('GIS_MAP')}
        currentFrame={currentFrame}
        setCurrentFrame={seekFromScrubber}
        totalFrames={totalFrames}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        playbackSpeed={playbackSpeed}
        setPlaybackSpeed={setPlaybackSpeed}
        selectedItem={selectedItem}
        detections={detections}
        statisticsComplete={statisticsComplete}
        onSelectDetection={onSelectDetection}
      />

      {selectedItem?.detailState === 'ready' && (
        <details className="border-t border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <summary className="cursor-pointer font-semibold text-[var(--foreground)]">Bằng chứng nguồn</summary>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1 break-words">
              {selectedItem.description && <p>{selectedItem.description}</p>}
              {gps && <p>{gps.point && <strong>Vị trí drone lúc ghi hình · </strong>}{gps.text}{gps.source && ' · ' + gps.source}</p>}
              {gps?.retry && (
                <button type="button" className="underline text-[var(--accent-ink)]" onClick={onRetryGps}>
                  Tải lại GPS
                </button>
              )}
            </div>
            {selectedItem.frameFileId ? (
              <ArcButton type="button" variant="secondary" size="sm" onClick={() => setOpenedFrame(selectedItem.id)}>
                Phóng to ảnh AI
              </ArcButton>
            ) : (
              <p className="text-[var(--text-muted)]">Chưa có ảnh khung hình.</p>
            )}
          </div>
        </details>
      )}
      {selectedItem && openedFrame === selectedItem.id && (
        <DetectionFrameDialog
          item={selectedItem}
          gps={gps}
          onRetry={onRetryGps}
          onClose={() => setOpenedFrame(undefined)}
        />
      )}
    </section>
  )
}
