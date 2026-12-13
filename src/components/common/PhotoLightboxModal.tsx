import React, { useState, useEffect } from 'react'
import {
  CheckCircle2,
  Clock,
  Columns2,
  Compass,
  Info,
  MapPin,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { FloatingButtonGroup } from '@/components/arc/floating-button-group/floating-button-group'
import { PageModalSlot } from '../ui/PageSubView'
import { ImageComparisonSlider } from './ImageComparisonSlider'

export interface PhotoLightboxModalProps {
  isOpen: boolean
  imageOnly?: boolean
  onClose: () => void
  title: string
  subtitle?: string
  initialViewMode?: 'PRIMARY' | 'SECONDARY' | 'SPLIT'
  primaryPhotoUrl: string
  primaryPhotoLabel?: string
  secondaryPhotoUrl?: string
  secondaryPhotoLabel?: string
  measuredValue?: number
  unit?: string
  chainage?: string | number
  lane?: string
  gpsLat?: number
  gpsLng?: number
  deviceInfo?: string
  capturedAt?: string
  technicianName?: string
  notes?: string
  statusBadge?: React.ReactNode
  onVerifyAction?: () => void
  verifyButtonText?: string
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  isOpen,
  imageOnly = false,
  onClose,
  title,
  subtitle,
  initialViewMode = 'PRIMARY',
  primaryPhotoUrl,
  primaryPhotoLabel = 'Ảnh Thước Đo Đối Chứng',
  secondaryPhotoUrl,
  secondaryPhotoLabel = 'Ảnh Drone Khảo Sát Ban Đầu',
  measuredValue,
  unit = 'mm',
  chainage,
  lane,
  gpsLat,
  gpsLng,
  deviceInfo,
  capturedAt,
  technicianName,
  notes,
  statusBadge,
  onVerifyAction,
  verifyButtonText = 'Xác minh số liệu này',
}) => {
  const [viewMode, setViewMode] = useState<'PRIMARY' | 'SECONDARY' | 'SPLIT'>(
    initialViewMode || 'PRIMARY',
  )
  const [zoomLevel, setZoomLevel] = useState<number>(1)
  const [rotation, setRotation] = useState<number>(0)
  const [showMetadataPanel, setShowMetadataPanel] = useState<boolean>(true)
  const [splitDisplayType, setSplitDisplayType] = useState<'SLIDER' | 'SIDE_BY_SIDE'>('SLIDER')

  useEffect(() => {
    if (isOpen) {
      setZoomLevel(1)
      setRotation(0)
      if (initialViewMode) setViewMode(initialViewMode)
      else if (primaryPhotoUrl) setViewMode('PRIMARY')
      else if (secondaryPhotoUrl) setViewMode('SECONDARY')
    }
  }, [isOpen, initialViewMode, primaryPhotoUrl, secondaryPhotoUrl])

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.25, 3))
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.25, 0.5))
  const handleResetZoom = () => {
    setZoomLevel(1)
    setRotation(0)
  }
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360)

  const activePhoto =
    viewMode === 'SECONDARY' && secondaryPhotoUrl ? secondaryPhotoUrl : primaryPhotoUrl

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Danh sách', onClick: onClose },
        { label: title || 'Chi tiết ảnh hiện trường' },
      ]}
      title={title}
      subtitle={subtitle}
      badge={statusBadge}
      backLabel="Đóng ảnh"
      keepBackButton
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {secondaryPhotoUrl && (
            <ButtonGroup
              label="Chọn chế độ xem ảnh"
              size="sm"
              collapseLabels={false}
              items={[
                {
                  id: 'primary',
                  label: primaryPhotoLabel,
                  content: (
                    <span className={viewMode === 'PRIMARY' ? 'font-bold text-[#f97316]' : ''}>
                      {primaryPhotoLabel}
                    </span>
                  ),
                  onSelect: () => setViewMode('PRIMARY'),
                },
                {
                  id: 'secondary',
                  label: secondaryPhotoLabel,
                  content: (
                    <span className={viewMode === 'SECONDARY' ? 'font-bold text-[#f97316]' : ''}>
                      {secondaryPhotoLabel}
                    </span>
                  ),
                  onSelect: () => setViewMode('SECONDARY'),
                },
                {
                  id: 'split',
                  label: 'So sánh',
                  content: (
                    <span className={viewMode === 'SPLIT' ? 'font-bold text-[#f97316]' : ''}>
                      So sánh
                    </span>
                  ),
                  onSelect: () => setViewMode('SPLIT'),
                },
              ]}
            />
          )}

          {viewMode === 'SPLIT' && secondaryPhotoUrl && (
            <ButtonGroup
              label="Kiểu so sánh ảnh"
              size="sm"
              collapseLabels={false}
              items={[
                {
                  id: 'slider',
                  label: 'Thanh trượt',
                  icon: <SlidersHorizontal className={splitDisplayType === 'SLIDER' ? 'text-[#f97316]' : ''} />,
                  onSelect: () => setSplitDisplayType('SLIDER'),
                },
                {
                  id: 'side',
                  label: 'Song song',
                  icon: <Columns2 className={splitDisplayType === 'SIDE_BY_SIDE' ? 'text-[#f97316]' : ''} />,
                  onSelect: () => setSplitDisplayType('SIDE_BY_SIDE'),
                },
              ]}
            />
          )}

          {!imageOnly && <ArcButton
            variant={showMetadataPanel ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowMetadataPanel((prev) => !prev)}
            title="Bật/tắt thông số kỹ thuật"
          >
            <Info className="w-3.5 h-3.5" />
            <span>EXIF ({Math.round(zoomLevel * 100)}%)</span>
          </ArcButton>}
        </div>
      }
    >
      <div className={`rg-holo-card overflow-hidden grid grid-cols-1 ${!imageOnly && showMetadataPanel ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
        <div className="relative flex items-center justify-center p-4 min-h-[460px] bg-black/85 overflow-hidden">
          {viewMode === 'SPLIT' && secondaryPhotoUrl ? (
            splitDisplayType === 'SLIDER' ? (
              <div className="w-full max-w-4xl">
                <ImageComparisonSlider
                  leftImageUrl={secondaryPhotoUrl}
                  leftLabel={secondaryPhotoLabel}
                  leftSubLabel="Flycam / Drone"
                  rightImageUrl={primaryPhotoUrl}
                  rightLabel={primaryPhotoLabel}
                  rightSubLabel="Thực địa / Mobile"
                  aspectRatioClass="h-[62vh]"
                  zoomLevel={zoomLevel}
                  rotation={rotation}
                />
              </div>
            ) : (
              <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="flex flex-col items-center justify-center bg-black/50 rounded-xl p-3 border border-white/10 relative overflow-hidden">
                  <span className="mb-2 text-amber-400 text-[11px] font-semibold">
                    {secondaryPhotoLabel}
                  </span>
                  <img
                    src={secondaryPhotoUrl}
                    alt={secondaryPhotoLabel}
                    className="max-h-[56vh] max-w-full object-contain rounded-lg transition-transform"
                    style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}
                  />
                </div>
                <div className="flex flex-col items-center justify-center bg-black/50 rounded-xl p-3 border border-white/10 relative overflow-hidden">
                  <span className="mb-2 text-emerald-400 text-[11px] font-semibold">
                    {primaryPhotoLabel}
                  </span>
                  <img
                    src={primaryPhotoUrl}
                    alt={primaryPhotoLabel}
                    className="max-h-[56vh] max-w-full object-contain rounded-lg transition-transform"
                    style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}
                  />
                </div>
              </div>
            )
          ) : (
            <div className="w-full flex items-center justify-center overflow-auto">
              <img
                src={activePhoto}
                alt={viewMode === 'SECONDARY' ? secondaryPhotoLabel : primaryPhotoLabel}
                className="max-h-[70vh] max-w-full object-contain rounded-lg transition-transform duration-200"
                style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}
              />
            </div>
          )}

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
            <FloatingButtonGroup
              label="Điều khiển thu phóng ảnh"
              size="sm"
              variant="floating"
              iconOnly
              items={[
                { id: 'zoom-out', label: 'Thu nhỏ', icon: <ZoomOut />, onSelect: handleZoomOut },
                { id: 'zoom-in', label: 'Phóng to', icon: <ZoomIn />, onSelect: handleZoomIn },
                { id: 'reset', label: 'Mặc định', icon: <RotateCcw />, onSelect: handleResetZoom },
                { id: 'rotate', label: 'Xoay 90°', icon: <RotateCw />, onSelect: handleRotate },
              ]}
            />
          </div>
        </div>

        {!imageOnly && showMetadataPanel && (
          <aside
            aria-label="Thông số kỹ thuật"
            className="border-t lg:border-t-0 lg:border-l border-[var(--rg-border)] p-5 flex flex-col justify-between gap-4 text-xs"
          >
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#f97316] block mb-1">
                  Thông số kỹ thuật hiện trường
                </span>
                <h3 className="text-sm font-display font-bold text-[var(--rg-text)]">{title}</h3>
                {subtitle && (
                  <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">{subtitle}</p>
                )}
              </div>

              {measuredValue !== undefined ? (
                <div className="p-3.5 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] space-y-1">
                  <span className="text-xs text-[var(--rg-text-muted)] block">
                    Kết quả đo thực tế ({unit}):
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold font-mono text-rose-500">
                      {measuredValue}
                    </span>
                    <span className="text-sm font-semibold text-[var(--rg-text-secondary)]">
                      {unit}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-xs text-[var(--rg-text-muted)] italic">
                  Chưa có số đo nộp về từ hiện trường
                </div>
              )}

              <div className="space-y-2.5 bg-[var(--rg-surface-subtle)] p-3.5 rounded-xl border border-[var(--rg-border)]">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[var(--rg-text-muted)] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#f97316]" />
                    <span>Lý trình:</span>
                  </span>
                  <span className="font-semibold text-[var(--rg-text)] text-right">
                    {chainage !== undefined && chainage !== null && chainage !== ''
                      ? `Km ${chainage}`
                      : 'Chưa có dữ liệu'}{' '}
                    {lane ? `· ${lane}` : ''}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2" data-testid="lightbox-gps">
                  <span className="text-[var(--rg-text-muted)] flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tọa độ GPS:</span>
                  </span>
                  <span className="font-mono text-[var(--rg-text)] text-right">
                    {Number.isFinite(gpsLat) && Number.isFinite(gpsLng)
                      ? `${gpsLat!.toFixed(6)}, ${gpsLng!.toFixed(6)}`
                      : 'Chưa có dữ liệu'}
                  </span>
                </div>

                {deviceInfo && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[var(--rg-text-muted)] flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                      <span>Thiết bị:</span>
                    </span>
                    <span className="text-[var(--rg-text)] text-right font-medium">
                      {deviceInfo}
                    </span>
                  </div>
                )}

                {capturedAt && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[var(--rg-text-muted)] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#f97316]" />
                      <span>Thời điểm:</span>
                    </span>
                    <span className="font-mono text-[var(--rg-text)] text-right">{capturedAt}</span>
                  </div>
                )}

                {technicianName && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[var(--rg-text-muted)] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                      <span>Kỹ sư / Đội:</span>
                    </span>
                    <span className="text-[var(--rg-text)] text-right font-medium">
                      {technicianName}
                    </span>
                  </div>
                )}
              </div>

              {notes && (
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--rg-text-muted)]">
                    Ghi chú hiện trường:
                  </span>
                  <p className="text-xs text-[var(--rg-text-secondary)] italic bg-[var(--rg-surface-subtle)] p-2.5 rounded-xl border border-[var(--rg-border)]">
                    &ldquo;{notes}&rdquo;
                  </p>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--rg-border)] space-y-2">
              {onVerifyAction && (
                <ArcButton variant="primary" size="sm" onClick={onVerifyAction} className="w-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{verifyButtonText}</span>
                </ArcButton>
              )}
              <ArcButton variant="secondary" size="sm" onClick={onClose} className="w-full">
                Đóng xem chi tiết
              </ArcButton>
            </div>
          </aside>
        )}
      </div>
    </PageModalSlot>
  )
}
