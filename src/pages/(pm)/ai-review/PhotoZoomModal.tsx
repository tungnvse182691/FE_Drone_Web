import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Icon } from '../../../components/ui/Icon'
import { CaseReportImage, useCaseReportMedia } from './useCaseReportMedia'

const buttonClass = 'flex size-9 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800 disabled:opacity-35 enabled:cursor-pointer'

export function PhotoZoomModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const drag = useRef<{ x: number; y: number; limitX: number; limitY: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const media = useCaseReportMedia()
  const url = media?.caseId === caseId ? media.url : ''

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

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
    <dialog ref={dialog} aria-label="Ảnh gốc phản ánh"
      onCancel={event => { event.preventDefault(); onClose() }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-slate-950 p-0 text-white">
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3 py-1">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" className={buttonClass} disabled={!url || zoom === 1} onClick={() => changeZoom(-0.25)}>
              <Icon name="zoom_out" size={18} />
            </button>
            <span className="w-12 text-center font-mono text-xs">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Phóng to" title="Phóng to" className={buttonClass} disabled={!url || zoom === 4} onClick={() => changeZoom(0.25)}>
              <Icon name="zoom_in" size={18} />
            </button>
          </div>
          <button type="button" autoFocus aria-label="Đóng ảnh" title="Đóng ảnh (Esc)" className={buttonClass} onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className={`min-h-0 flex-1 touch-none overflow-hidden select-none ${url && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          onPointerDown={startPan} onPointerMove={pan} onLostPointerCapture={() => { drag.current = null }}>
          {url ? (
            <img ref={image} src={url} alt="Ảnh gốc phản ánh" draggable={false} onError={media?.decodeError}
              className="size-full object-contain"
              style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} />
          ) : <CaseReportImage caseId={caseId} alt="Ảnh gốc phản ánh" className="size-full object-contain" />}
        </div>
      </div>
    </dialog>
  )
}
