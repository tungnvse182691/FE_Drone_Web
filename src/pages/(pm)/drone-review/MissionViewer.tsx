import React, { useState } from 'react'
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
  currentFrame: number
  setCurrentFrame: React.Dispatch<React.SetStateAction<number>>
  detectionSeek: number
  setTotalFrames: React.Dispatch<React.SetStateAction<number>>
  totalFrames: number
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
  currentFrame,
  setCurrentFrame,
  detectionSeek,
  totalFrames,
  setTotalFrames,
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
  const [scrubSeek, setScrubSeek] = useState<{ ms: number } | null>(null)
  const [pauseAtDetection, setPauseAtDetection] = useState(false)
  const location = detectionLocation(selectedItem)
  const seekFromScrubber: React.Dispatch<React.SetStateAction<number>> = value => {
    setScrubSeek({ ms: typeof value === 'function' ? value(currentFrame) : value })
  }
  return (
    <section
      className={`lg:col-span-8 lg:order-2 bg-white border border-brand-border rounded-xl shadow-2xs overflow-hidden flex flex-col ${
        isCanvasFullscreen ? 'fixed inset-4 z-50 max-w-none h-auto' : ''
      }`}
    >
      {/* Canvas Header */}
      <div className="p-3 bg-[#FEFDFC] flex items-center justify-between border-b border-brand-border">
        <div className="flex items-center gap-2">
          <Icon name="photo_camera" size={18} className="text-[#C9A227]" />
          <div>
            <h3 className="font-bold text-xs text-[#1A1D20] leading-tight">
              Video nguồn · {(currentFrame / 1000).toFixed(2)}s / {(totalFrames / 1000).toFixed(2)}s
            </h3>
            {location && <span className="font-mono text-[11px] text-slate-500">{location}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mode Switcher: Ortho vs Live MapLibre Map */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg text-xs font-semibold mr-1">
            <button
              type="button"
              onClick={() => setViewerMode('ORTHO')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                viewerMode === 'ORTHO'
                  ? 'bg-white text-[#1A1D20] shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Không ảnh
            </button>
            <button
              type="button"
              onClick={() => setViewerMode('GIS_MAP')}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                viewerMode === 'GIS_MAP'
                  ? 'bg-[#C9A227] text-white shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon name="map" size={14} />
              <span>Bản đồ GIS</span>
            </button>
          </div>

          {viewerMode === 'ORTHO' && (
            <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
              <label className="flex items-center gap-1 text-xs font-medium">
                <input type="checkbox" checked={pauseAtDetection} onChange={event => setPauseAtDetection(event.target.checked)} />
                Dừng tại phát hiện
              </label>
              {/* Toggle AI Layer Button */}
              <button
                type="button"
                onClick={() => {
                  setIsAiOverlayVisible(!isAiOverlayVisible)
                  showToast(isAiOverlayVisible ? 'Đã tắt lớp AI khung nhận diện.' : 'Đã bật lớp AI khung nhận diện.')
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-full flex items-center gap-1 transition-all cursor-pointer ${
                  isAiOverlayVisible
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon name={isAiOverlayVisible ? 'visibility' : 'visibility_off'} size={14} />
                <span>Lớp AI ({isAiOverlayVisible ? 'Bật' : 'Tắt'})</span>
              </button>

              {/* Snapshot Button */}
              <button
                onClick={() => showToast(`Đã xuất ảnh chụp trắc địa khung hình #FR-${currentFrame}.png`)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                title="Chụp ảnh khung hình"
                type="button"
              >
                <Icon name="photo_camera" size={16} />
              </button>

              {/* Fullscreen Button */}
              <button
                onClick={() => setIsCanvasFullscreen(!isCanvasFullscreen)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                title="Toàn màn hình Canvas"
                type="button"
              >
                <Icon name="fullscreen_exit" size={16} />
              </button>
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
        detectionSeek={detectionSeek} scrubSeek={scrubSeek} onTimeChange={setCurrentFrame} onDuration={setTotalFrames}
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
