import { useRef, useState, type PointerEvent } from 'react'
import { validTrainingLabelBox, type LabelBox } from '../../../api/services/trainingLabelService'

const handles = [
  { x: -1, y: -1, title: 'Góc trên trái', cursor: 'nwse-resize' },
  { x: 0, y: -1, title: 'Cạnh trên', cursor: 'ns-resize' },
  { x: 1, y: -1, title: 'Góc trên phải', cursor: 'nesw-resize' },
  { x: -1, y: 0, title: 'Cạnh trái', cursor: 'ew-resize' },
  { x: 1, y: 0, title: 'Cạnh phải', cursor: 'ew-resize' },
  { x: -1, y: 1, title: 'Góc dưới trái', cursor: 'nesw-resize' },
  { x: 0, y: 1, title: 'Cạnh dưới', cursor: 'ns-resize' },
  { x: 1, y: 1, title: 'Góc dưới phải', cursor: 'nwse-resize' },
] as const

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

type Drag = {
  pointer: number; box: LabelBox; clientX: number; clientY: number
  width: number; height: number; edgeX: number; edgeY: number
}

export function TrainingLabelFrame({ url, box, editable, onChange, onError }: {
  url: string; box: LabelBox; editable: boolean
  onChange: (box: LabelBox) => void; onError: () => void
}) {
  const image = useRef<HTMLImageElement>(null)
  const drag = useRef<Drag | null>(null)
  const [loaded, setLoaded] = useState(false)
  const valid = validTrainingLabelBox(box)

  const start = (event: PointerEvent<HTMLDivElement>, edgeX: number, edgeY: number) => {
    if (!editable || !valid || !event.isPrimary || event.button !== 0 || drag.current) return
    const rect = image.current?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId, box, clientX: event.clientX, clientY: event.clientY,
      width: rect.width, height: rect.height, edgeX, edgeY,
    }
  }

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId || !editable) return
    const rect = image.current?.getBoundingClientRect()
    if (rect?.width !== active.width || rect.height !== active.height) {
      drag.current = null
      return
    }
    const { box: original, edgeX, edgeY } = active
    const dx = (event.clientX - active.clientX) / active.width
    const dy = (event.clientY - active.clientY) / active.height
    const next = { ...original }
    if (!edgeX && !edgeY) {
      next.x = clamp(original.x + dx, 0, 1 - original.width)
      next.y = clamp(original.y + dy, 0, 1 - original.height)
    } else {
      // A resize can reach one display pixel. Existing smaller boxes stay editable.
      const minWidth = Math.min(original.width, 1 / active.width)
      const minHeight = Math.min(original.height, 1 / active.height)
      if (edgeX < 0) {
        const right = original.x + original.width
        next.x = clamp(original.x + dx, 0, right - minWidth)
        next.width = right - next.x
      } else if (edgeX > 0) {
        next.width = clamp(original.width + dx, minWidth, 1 - original.x)
      }
      if (edgeY < 0) {
        const bottom = original.y + original.height
        next.y = clamp(original.y + dy, 0, bottom - minHeight)
        next.height = bottom - next.y
      } else if (edgeY > 0) {
        next.height = clamp(original.height + dy, minHeight, 1 - original.y)
      }
    }
    if (validTrainingLabelBox(next)) onChange(next)
  }

  const stop = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null
  }

  return <div className="relative">
    <img ref={image} src={url} alt="Khung hình AI" draggable={false} className="block h-auto w-full"
      onLoad={() => setLoaded(true)} onError={onError} />
    {loaded && valid && <div className="pointer-events-none absolute border-2 border-[#F97316]"
      style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}>
      {editable && <div className="absolute inset-0"
        onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
        <div aria-label="Di chuyển khung" title="Di chuyển khung"
          className="pointer-events-auto absolute inset-0 cursor-move touch-none" onPointerDown={event => start(event, 0, 0)} />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[calc(100%+20px)] min-h-12 w-[calc(100%+20px)] min-w-12 -translate-x-1/2 -translate-y-1/2">
          {handles.map(handle => <div key={handle.title}
            aria-label={handle.title} title={handle.title}
            className="pointer-events-auto absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
            style={{
              left: `${(handle.x + 1) * 50}%`,
              top: `${(handle.y + 1) * 50}%`,
              cursor: handle.cursor,
            }}
            onPointerDown={event => start(event, handle.x, handle.y)}>
            <span className="h-2 w-2 rounded-sm border border-white bg-[#F97316] shadow-sm" />
          </div>)}
        </div>
      </div>}
    </div>}
  </div>
}
