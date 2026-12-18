import React, { useRef, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Icon } from '../../../components/ui/Icon'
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
    viewerMode === 'ORTHO',
  )
  const seekFromScrubber: React.Dispatch<React.SetStateAction<number>> = value => {
    setScrubSeek({ ms: typeof value === 'function' ? value(currentFrame) : value })
  }

  return (
    <section
      className={`ai-review-media min-w-0 panel border border-[var(--line)] bg-[var(--surface)] rounded-xl overflow-hidden flex flex-col ${
        isCanvasFullscreen ? 'fixed inset-4 z-50 max-w-none h-auto' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-bold text-[var(--ink)] tabular-nums">
            {selectedItem?.code || 'Bằng chứng phát hiện'}
          </h2>
          <p className="break-words text-xs text-[var(--muted)]">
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

      <div className="flex flex-wrap items-center gap-1.5 bg-[var(--soft)] border-b border-[var(--border-subtle)] px-3 py-2">
        {/* Mode Switcher: Ortho vs Live MapLibre Map */}
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <ArcButton
            type="button"
            size="sm"
            variant={viewerMode === 'ORTHO' ? 'primary' : 'secondary'}
            onClick={() => setViewerMode('ORTHO')}
          >
            Không ảnh
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            variant={viewerMode === 'GIS_MAP' ? 'primary' : 'secondary'}
            onClick={() => setViewerMode('GIS_MAP')}
            className="gap-1"
          >
            <Icon name="map" size={14} />
            <span>Bản đồ GIS</span>
          </ArcButton>
        </div>

        {viewerMode === 'GIS_MAP' && (
          <div className="flex flex-wrap items-center gap-2 ml-auto text-xs" data-testid="gis-gps-toolbar">
            {gps?.point ? (
              <>
                <span className="tabular-nums text-[11px] text-[var(--muted)]">
                  GPS: {gps.point.lat.toFixed(6)}, {gps.point.lng.toFixed(6)}
                </span>
                <ArcButton
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => onFocusSelectedGps?.()}
                  className="gap-1"
                  data-testid="gis-locate-detection-btn"
                >
                  <Icon name="my_location" size={14} />
                  <span>Định vị lỗi trên tuyến</span>
                </ArcButton>
              </>
            ) : (
              <span className="text-[11px] text-[var(--muted)]" data-testid="gis-gps-missing-note">
                {gps?.text || 'Phát hiện đang chọn chưa có dữ liệu GPS.'}
              </span>
            )}
          </div>
        )}

        {viewerMode === 'ORTHO' && (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer select-none">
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
              <Icon name={isAiOverlayVisible ? 'visibility' : 'visibility_off'} size={14} />
              <span>Lớp AI ({isAiOverlayVisible ? 'Bật' : 'Tắt'})</span>
            </ArcButton>

            <ArcButton
              onClick={() => {
                if (!captureFrame.current?.()) showToast('Chưa thể chụp ảnh. Vui lòng đợi ảnh hoặc video tải xong.')
              }}
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Chụp ảnh khung hình"
              aria-label="Chụp ảnh khung hình"
              type="button"
            >
              <Icon name="photo_camera" size={15} />
            </ArcButton>

            <ArcButton
              onClick={() => setIsCanvasFullscreen(!isCanvasFullscreen)}
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Toàn màn hình Canvas"
              aria-label="Toàn màn hình Canvas"
              type="button"
            >
              <Icon name={isCanvasFullscreen ? 'fullscreen_exit' : 'fullscreen'} size={15} />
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
        <details className="border-t border-[var(--line)] bg-[var(--soft)] px-3 py-2 text-xs text-[var(--muted)]">
          <summary className="cursor-pointer font-semibold text-[var(--ink)]">Bằng chứng nguồn</summary>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1 break-words">
              {selectedItem.description && <p>{selectedItem.description}</p>}
              {gps && <p><strong>GPS drone</strong> · {gps.text}{gps.source && ' · ' + gps.source}</p>}
              {gps?.retry && (
                <button type="button" className="underline text-[var(--brand)]" onClick={onRetryGps}>
                  Tải lại GPS
                </button>
              )}
            </div>
            {selectedItem.frameFileId ? (
              <ArcButton type="button" variant="secondary" size="sm" onClick={() => setOpenedFrame(selectedItem.id)}>
                Phóng to ảnh AI
              </ArcButton>
            ) : (
              <p className="text-[var(--muted)]">Chưa có ảnh khung hình.</p>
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
