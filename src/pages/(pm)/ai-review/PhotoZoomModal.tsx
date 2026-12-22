import { useRef, useState, type PointerEvent } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { Icon } from '../../../components/ui/Icon'
import { CaseReportImage, useCaseReportMedia } from './useCaseReportMedia'

export function PhotoZoomModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const image = useRef<HTMLImageElement>(null)
  const drag = useRef<{ x: number; y: number; limitX: number; limitY: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const media = useCaseReportMedia()
  const url = media?.caseId === caseId ? media.url : ''

  const changeZoom = (step: number) => {
    setZoom(current => Math.min(4, Math.max(1, current + step)))
    setOffset({ x: 0, y: 0 })
  }

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    const photo = image.current
    if (zoom === 1 || !photo?.naturalWidth || !event.isPrimary || event.button !== 0) return
    const { clientWidth: width, clientHeight: height } = event.currentTarget
    const fit = Math.min(width / photo.naturalWidth, height / photo.naturalHeight)
    drag.current = {
      x: event.clientX - offset.x,
      y: event.clientY - offset.y,
      limitX: Math.max(0, (photo.naturalWidth * fit * zoom - width) / 2),
      limitY: Math.max(0, (photo.naturalHeight * fit * zoom - height) / 2),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const pan = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    setOffset({
      x: Math.max(-start.limitX, Math.min(start.limitX, event.clientX - start.x)),
      y: Math.max(-start.limitY, Math.min(start.limitY, event.clientY - start.y)),
    })
  }

  return (
    <PageModalSlot
      isOpen
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận' },
        { label: 'Ảnh gốc phản ánh' }
      ]}
      title="Ảnh gốc phản ánh"
      backLabel="Quay lại hồ sơ"
      actions={
        <div className="flex items-center gap-2">
          <ButtonGroup
            label="Thu phóng ảnh"
            variant="outline"
            size="sm"
            items={[
              {
                id: 'zoom-out',
                label: 'Thu nhỏ',
                iconOnly: true,
                icon: <Icon name="zoom_out" size={16} />,
                disabled: !url || zoom === 1,
                onSelect: () => changeZoom(-0.25),
              },
              {
                id: 'zoom-pct',
                label: `${Math.round(zoom * 100)}%`,
                disabled: true,
              },
              {
                id: 'zoom-in',
                label: 'Phóng to',
                iconOnly: true,
                icon: <Icon name="zoom_in" size={16} />,
                disabled: !url || zoom === 4,
                onSelect: () => changeZoom(0.25),
              },
            ]}
          />
          <ArcButton type="button" variant="secondary" size="sm" aria-label="Đóng ảnh" onClick={onClose}>
            Đóng ảnh
          </ArcButton>
        </div>
      }
    >
      <div className="rg-holo-card overflow-hidden">
        <div className={`h-[72dvh] min-h-[380px] touch-none overflow-hidden select-none bg-black/50 ${url && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          onPointerDown={startPan} onPointerMove={pan} onLostPointerCapture={() => { drag.current = null }}>
          {url ? (
            <img ref={image} src={url} alt="Ảnh gốc phản ánh" draggable={false} onError={media?.decodeError}
              className="size-full object-contain"
              style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} />
          ) : <CaseReportImage caseId={caseId} alt="Ảnh gốc phản ánh" className="size-full object-contain" />}
        </div>
      </div>
    </PageModalSlot>
  )
}
