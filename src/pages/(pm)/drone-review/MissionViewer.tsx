import React, { useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Icon } from '../../../components/ui/Icon'
import { AIDetectionItem } from './types'
import { MissionViewport } from './MissionViewport'
import { MissionScrubber } from './MissionScrubber'
import { detectionLocation } from './detectionLocation'

export interface MissionViewerProps {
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
  const [currentFrame, setCurrentFrame] = useState(0)
  const [totalFrames, setTotalFrames] = useState(1)
  const [scrubSeek, setScrubSeek] = useState<{ ms: number } | null>(null)
  const [pauseAtDetection, setPauseAtDetection] = useState(false)
  const location = detectionLocation(selectedItem)
  const seekFromScrubber: React.Dispatch<React.SetStateAction<number>> = value => {
    setScrubSeek({ ms: typeof value === 'function' ? value(currentFrame) : value })
  }
  return (
    <section
      className={`lg:col-span-8 lg:order-2 rg-holo-card rounded-xl overflow-hidden flex flex-col ${
        isCanvasFullscreen ? 'fixed inset-4 z-50 max-w-none h-auto' : ''
      }`}
    >
      {/* Canvas Header */}
      <div className="p-3 bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Icon name="photo_camera" size={18} className="text-orange-400" />
          <div>
            <h3 className="font-bold text-xs text-inherit leading-tight">
              Video nguồn · {(currentFrame / 1000).toFixed(2)}s / {(totalFrames / 1000).toFixed(2)}s
            </h3>
            {location && <span className="font-mono text-[11px] text-orange-400/90">{location}</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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

          {viewerMode === 'ORTHO' && (
            <div className="flex flex-wrap items-center gap-1.5 bg-black/20 px-2.5 py-1 rounded-lg border border-white/10">
              <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={pauseAtDetection}
                  onChange={event => setPauseAtDetection(event.target.checked)}
                  className="accent-orange-500"
                />
                <span>Dừng tại phát hiện</span>
              </label>
              {/* Toggle AI Layer Button */}
              <ArcButton
                type="button"
                size="sm"
                variant={isAiOverlayVisible ? 'primary' : 'secondary'}
                onClick={() => {
                  setIsAiOverlayVisible(!isAiOverlayVisible)
                  showToast(isAiOverlayVisible ? 'Đã tắt lớp AI khung nhận diện.' : 'Đã bật lớp AI khung nhận diện.')
                }}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Icon name={isAiOverlayVisible ? 'visibility' : 'visibility_off'} size={14} />
                <span>Lớp AI ({isAiOverlayVisible ? 'Bật' : 'Tắt'})</span>
              </ArcButton>

              {/* Snapshot Button */}
              <ArcButton
                onClick={() => showToast(`Đã xuất ảnh chụp trắc địa khung hình #FR-${currentFrame}.png`)}
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                title="Chụp ảnh khung hình"
                type="button"
              >
                <Icon name="photo_camera" size={15} />
              </ArcButton>

              {/* Fullscreen Button */}
              <ArcButton
                onClick={() => setIsCanvasFullscreen(!isCanvasFullscreen)}
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                title="Toàn màn hình Canvas"
                type="button"
              >
                <Icon name={isCanvasFullscreen ? 'fullscreen_exit' : 'fullscreen'} size={15} />
              </ArcButton>
            </div>
          )}
        </div>
      </div>

      {/* Canvas Viewport: Ortho Photo vs Real MapLibre Map */}
      <MissionViewport
        sourceItem={videoSourceItem}
        onBufferingChange={onBufferingChange}
        isPlaying={isPlaying} setIsPlaying={setIsPlaying} playbackSpeed={playbackSpeed}
        pauseAtDetection={pauseAtDetection}
        detectionSeek={detectionSeek} onPlaybackDetection={onPlaybackDetection} scrubSeek={scrubSeek} onTimeChange={setCurrentFrame} onDuration={setTotalFrames}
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
    </section>
  )
}
