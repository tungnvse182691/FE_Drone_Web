import { PhotoMapButton } from './PhotoMapButton'
import React, { useState } from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { formatQuantity } from '../../../utils/formatQuantity'
import { drawerGpsSource } from './drawerPresentation'
import { CaseReportImage, evidenceGps, useCaseReportMedia } from './useCaseReportMedia'

export interface DrawerMediaViewerProps {
  sourceLabel?: string
  selectedCase: TriageCase
  onOpenPhotoZoomModal: () => void
}

export const DrawerMediaViewer: React.FC<DrawerMediaViewerProps> = ({
  selectedCase,
  sourceLabel = selectedCase.source_label,
  onOpenPhotoZoomModal,
}) => {
  const media = useCaseReportMedia()
  const currentMedia = media?.caseId === selectedCase.id ? media : null
  const ev = currentMedia?.selected?.evidence
  const gps = evidenceGps(ev)
  const [loadedUrl, setLoadedUrl] = useState('')
  const imageReady = Boolean(currentMedia?.url && currentMedia.url === loadedUrl)
  const capturedLabel = ev?.capturedAt && Number.isFinite(Date.parse(ev.capturedAt))
    ? new Date(ev.capturedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : null
  const accuracyLabel = typeof ev?.location?.accuracyMeters === 'number' && Number.isFinite(ev.location.accuracyMeters)
    ? `±${formatQuantity(ev.location.accuracyMeters)} m`
    : null
  const gpsSourceLabel = ev ? drawerGpsSource(ev.locationSource) : null

  return (
    <section className="min-w-0 space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">Ảnh chụp hiện trường</h2>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          {ev ? (ev.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc') : sourceLabel}
        </span>
      </div>

      {/* Photo Viewport — clean without GPS text blocking the image */}
      <div className="relative h-64 w-full overflow-hidden rounded-xl bg-[var(--surface-muted)] lg:h-72">
        <CaseReportImage caseId={selectedCase.id} alt={selectedCase.defect_title}
          onLoad={event => setLoadedUrl(event.currentTarget.src)}
          className="h-full w-full object-cover object-center" />
        {imageReady && (
          <button type="button" aria-label="Mở ảnh gốc" onClick={onOpenPhotoZoomModal}
            className="absolute inset-0 cursor-zoom-in rounded-xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]">
            <span aria-hidden="true" className="absolute bottom-2.5 right-2.5 flex rounded-full border border-white/20 bg-slate-950/80 p-1.5 text-white">
              <Icon name="zoom_in" size={16} />
            </span>
          </button>
        )}

        {/* Bottom-left Information Tag */}
        {selectedCase.source === 'DRONE_AI' && selectedCase.ai_confidence > 0 && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-red-600/95 text-white px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-md border border-white/20">
            <span className="w-2 h-2 rounded-full bg-white"></span>
            <span>
              Độ tin cậy AI: {selectedCase.ai_confidence}% • {selectedCase.defect_title}
            </span>
          </div>
        )}
      </div>

      {/* Single consolidated GPS & evidence metadata block */}
      <div
        data-testid="evidence-gps-summary"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Icon name="location_on" size={14} className={gps.located ? 'text-[var(--accent-ink)] shrink-0' : 'text-[var(--text-muted)] shrink-0'} />
            {gps.located ? (
              <span className="font-mono font-semibold text-[var(--foreground)] select-all">
                {gps.text}
              </span>
            ) : (
              <span className="text-[var(--text-muted)]">
                {ev ? 'Ảnh đang chọn chưa có tọa độ GPS' : 'Chưa chọn ảnh bằng chứng'}
              </span>
            )}
            {gps.located && accuracyLabel && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">({accuracyLabel})</span>
            )}
          </div>
          <PhotoMapButton />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          {gpsSourceLabel && <span>Nguồn GPS: <strong className="font-medium text-[var(--foreground)]">{gpsSourceLabel}</strong></span>}
          {capturedLabel && <span>Chụp lúc: <strong className="font-mono font-medium text-[var(--foreground)]">{capturedLabel}</strong></span>}
          {selectedCase.source === 'DRONE_AI' && selectedCase.gps.altitude_m > 0 && (
            <span className="font-mono">Độ cao: {selectedCase.gps.altitude_m}m</span>
          )}
          {selectedCase.source === 'DRONE_AI' && selectedCase.gps.resolution_cm_px > 0 && (
            <span className="font-mono">Độ phân giải: {selectedCase.gps.resolution_cm_px}cm/px</span>
          )}
          {selectedCase.source === 'PATROL' && (
            <span className="text-amber-600 dark:text-amber-400 font-medium">Ghi nhận từ thiết bị tuần tra</span>
          )}
        </div>
      </div>
    </section>
  )
}
