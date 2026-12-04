import React, { useRef, useState } from 'react'
import { Icon } from '../../../components/ui/Icon'
import { AIDetectionItem } from './types'
import { MissionViewport } from './MissionViewport'
import { MissionScrubber } from './MissionScrubber'
import { detectionLocation } from './detectionLocation'
import { DetectionFrameDialog } from './DetectionFrameDialog'
import type { DroneGps } from './droneTelemetry'

export interface MissionViewerProps {
  previousItem?: AIDetectionItem
  nextItem?: AIDetectionItem
  position?: number
  filteredCount: number
  listComplete: boolean
  gps?: DroneGps
  onRetryGps: () => void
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
  previousItem, nextItem, position, filteredCount, listComplete, gps, onRetryGps,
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
  const seekFromScrubber: React.Dispatch<React.SetStateAction<number>> = value => {
    setScrubSeek({ ms: typeof value === 'function' ? value(currentFrame) : value })
  }
  return (
    <section
      className={`ai-review-media min-w-0 bg-brand-surface border border-brand-border rounded-xl overflow-hidden flex flex-col ${
        isCanvasFullscreen ? 'fixed inset-4 z-50 max-w-none h-auto' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border px-3 py-2">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-bold text-brand-dark">{selectedItem?.code || 'Bằng chứng phát hiện'}</h2>
          <p className="break-words text-xs text-slate-600">
            {[
              position !== undefined ? (listComplete ? position + ' / ' + filteredCount : 'Mục ' + position) : undefined,
              location,
              selectedItem?.timestampMs != null ? (selectedItem.timestampMs / 1000).toFixed(3) + ' giây trong video' : undefined,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex gap-1.5">
          <button type="button" className="rg-btn" disabled={!previousItem} onClick={() => previousItem && onSelectDetection(previousItem)}>Trước</button>
          <button type="button" className="rg-btn" disabled={!nextItem} onClick={() => nextItem && onSelectDetection(nextItem)}>Sau</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 bg-brand-surfaceAlt px-3 py-2">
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
            <div className="flex flex-wrap items-center gap-1.5">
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
                onClick={() => {
                  if (!captureFrame.current?.()) showToast('Chưa thể chụp ảnh. Vui lòng đợi ảnh hoặc video tải xong.')
                }}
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

      {/* Canvas Viewport: Ortho Photo vs Real MapLibre Map */}
      <MissionViewport
        captureFrameRef={captureFrame}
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

      {selectedItem?.detailState === 'ready' && (
        <details className="border-t border-brand-border px-3 py-2 text-xs text-slate-700">
          <summary className="cursor-pointer font-semibold">Bằng chứng nguồn</summary>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1 break-words">
              {selectedItem.description && <p>{selectedItem.description}</p>}
              {gps && <p><strong>GPS drone</strong> · {gps.text}{gps.source && ' · ' + gps.source}</p>}
              {gps?.retry && <button type="button" className="underline" onClick={onRetryGps}>Tải lại GPS</button>}
            </div>
            {selectedItem.frameFileId ? <button type="button" className="rg-btn" onClick={() => setOpenedFrame(selectedItem.id)}>Phóng to ảnh AI</button>
              : <p>Chưa có ảnh khung hình.</p>}
          </div>
        </details>
      )}
      {selectedItem && openedFrame === selectedItem.id && <DetectionFrameDialog item={selectedItem} gps={gps}
        onRetry={onRetryGps} onClose={() => setOpenedFrame(undefined)} />}
    </section>
  )
}
