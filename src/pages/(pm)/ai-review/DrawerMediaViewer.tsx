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
  const [showInfo, setShowInfo] = useState(true)
  const [loadedUrl, setLoadedUrl] = useState('')
  const imageReady = Boolean(currentMedia?.url && currentMedia.url === loadedUrl)
  const rows = (ev ? [
    ['Nguồn GPS', drawerGpsSource(ev.locationSource)],
    ['Sai số GPS', typeof ev.location?.accuracyMeters === 'number' && Number.isFinite(ev.location.accuracyMeters) ? `${formatQuantity(ev.location.accuracyMeters)} m` : null]
  ] : []).filter((row): row is [string, string] => row[1] != null)
  return (
    <section className="min-w-0 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3">
      <h2 className="text-sm font-semibold text-[var(--foreground)]">Ảnh chụp hiện trường</h2>

      {/* Photo Viewport with Telemetry HUD */}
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
        {/* Top-left GPS ảnh/bằng chứng đang xem */}
        {gps.located && <div data-testid="evidence-gps-overlay" className="pointer-events-none absolute top-2.5 left-2.5 max-w-[calc(100%-1.25rem)] bg-slate-950/80 backdrop-blur-md px-3 py-1 rounded-full text-white font-mono text-[10px] flex items-center gap-2 shadow-md border border-white/10">
          <div className="flex items-center gap-1 font-semibold">
            <Icon name="location_on" size={12} />
            <span>GPS ảnh/bằng chứng: {gps.text}</span>
          </div>
          {selectedCase.source === 'DRONE_AI' && selectedCase.gps.altitude_m > 0 && (
            <>
              <span className="opacity-40">•</span>
              <span className="opacity-90">Alt: {selectedCase.gps.altitude_m}m</span>
            </>
          )}
          {selectedCase.source === 'DRONE_AI' && selectedCase.gps.resolution_cm_px > 0 && (
            <>
              <span className="opacity-40">•</span>
              <span className="opacity-90">Res: {selectedCase.gps.resolution_cm_px}cm/px</span>
            </>
          )}
          {selectedCase.source === 'PATROL' && (
            <>
              <span className="opacity-40">•</span>
              <span className="opacity-90 text-amber-300">Ghi nhận từ thiết bị tuần tra</span>
            </>
          )}
        </div>}

        {rows.length > 0 && <div className="pointer-events-none absolute top-11 left-2.5 max-w-[calc(100%-1.25rem)] text-white">
          <button type="button" aria-expanded={showInfo} onClick={() => setShowInfo(v => !v)} className="pointer-events-auto bg-slate-950/80 border border-white/10 rounded-full px-2.5 py-0.5 text-[10px] font-semibold cursor-pointer">{showInfo ? 'Ẩn bảng thông tin ảnh' : 'Hiện bảng thông tin ảnh'}</button>
          {showInfo && <table data-testid="evidence-info-table" className="mt-1 bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-lg text-xs"><tbody>{rows.map(([k, v]) => <tr key={k}><th className="text-left font-semibold text-slate-300 px-2 py-0.5 whitespace-nowrap">{k}</th><td className="px-2 py-0.5 break-all">{v}</td></tr>)}</tbody></table>}
        </div>}

        {/* Bottom-left Information Tag */}
        {selectedCase.source === 'DRONE_AI' && selectedCase.ai_confidence > 0 ? (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-red-600/95 text-white px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-md border border-white/20">
            <span className="w-2 h-2 rounded-full bg-white"></span>
            <span>
              Độ tin cậy AI: {selectedCase.ai_confidence}% • {selectedCase.defect_title}
            </span>
          </div>
        ) : (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 bg-slate-900/90 text-white px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shadow-md border border-white/20">
            <Icon name="engineering" size={13} className="text-amber-400" />
            <span>{sourceLabel}</span>
          </div>
        )}
      </div>
      <PhotoMapButton />
    </section>
  )
}
