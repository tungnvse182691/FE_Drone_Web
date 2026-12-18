import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import type { GeoJSONSource, LineLayerSpecification, LngLatBounds } from 'maplibre-gl'
import type { FeatureCollection, LineString } from 'geojson'
import { trackMapIdle, getMapLibreStyle, Map, Marker } from '../../utils/maplibre'
import './RoadMap.css'

const roadSource = 'road-map-roads'
const initialZoom = 16
const minZoom = 10
const maxZoom = 22
const viewportDebounceMs = 180

export type RoadMapStatus = 'loading' | 'ready' | 'error'
export type RoadMapLayer = Omit<LineLayerSpecification, 'source'>

export function RoadMap({
  label, center, showMarker, roads, layers, onStatusChange, onViewportChange, children,
}: {
  label: string
  center: readonly [number, number]
  showMarker?: boolean
  roads: FeatureCollection<LineString>
  layers: readonly RoadMapLayer[]
  onStatusChange: (status: RoadMapStatus) => void
  onViewportChange: (bounds: LngLatBounds) => void
  children?: ReactNode
}) {
  const canvas = useRef<HTMLDivElement>(null)
  const map = useRef<Map | null>(null)
  const roadData = useRef(roads)
  const [zoom, setZoom] = useState(initialZoom)
  const [expanded, setExpanded] = useState(false)
  const [longitude, latitude] = center

  useEffect(() => {
    roadData.current = roads
    map.current?.getSource<GeoJSONSource>(roadSource)?.setData(roads)
  }, [roads])

  useEffect(() => {
    if (!canvas.current) return
    const container = canvas.current
    onStatusChange('loading')
    setZoom(initialZoom)
    let instance: Map
    try {
      instance = new Map({
        container, style: getMapLibreStyle('STREETS'), center: [longitude, latitude],
        zoom: initialZoom, minZoom, maxZoom, scrollZoom: true,
        trackResize: false, attributionControl: { compact: true },
      })
    } catch {
      onStatusChange('error')
      return
    }

    map.current = instance
    const marker = showMarker ? new Marker({ color: '#c2410c', anchor: 'bottom' })
      .setLngLat([longitude, latitude]).addTo(instance) : undefined
    marker?.getElement().setAttribute('aria-hidden', 'true')

    let ready = false
    let viewportTimer: number | undefined
    function scheduleViewportChange() {
      if (!ready) return
      window.clearTimeout(viewportTimer)
      viewportTimer = window.setTimeout(() => {
        viewportTimer = undefined
        onViewportChange(instance.getBounds())
      }, viewportDebounceMs)
    }
    trackMapIdle(instance)
    instance.on('moveend', scheduleViewportChange)
    instance.on('zoom', () => setZoom(instance.getZoom()))
    instance.on('error', () => onStatusChange('error'))
    instance.on('sourcedata', event => {
      if (ready && event.sourceId === 'streets-tiles' && event.isSourceLoaded) onStatusChange('ready')
    })
    instance.on('style.load', () => {
      instance.addSource(roadSource, { type: 'geojson', data: roadData.current })
      for (const layer of layers) instance.addLayer({ ...layer, source: roadSource })
      ready = true
      onStatusChange('ready')
      window.clearTimeout(viewportTimer)
      viewportTimer = undefined
      onViewportChange(instance.getBounds())
    })

    let resizeFrame: number | undefined
    const observer = new ResizeObserver(() => {
      if (resizeFrame !== undefined) return
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = undefined
        instance.resize()
      })
    })
    observer.observe(container)

    return () => {
      observer.disconnect()
      if (resizeFrame !== undefined) cancelAnimationFrame(resizeFrame)
      instance.off('moveend', scheduleViewportChange)
      window.clearTimeout(viewportTimer)
      marker?.remove()
      instance.remove()
      map.current = null
    }
  }, [latitude, longitude, layers, onStatusChange, onViewportChange, showMarker])

  return <RoadMapSurface label={label} expanded={expanded} onCollapse={() => setExpanded(false)}>
    <div className="rg-road-map__canvas" ref={canvas} data-zoom={zoom.toFixed(3)} />
    <div className="rg-road-map__controls" role="group" aria-label="Điều khiển bản đồ">
      <button type="button" aria-label="Phóng to bản đồ" title="Phóng to" disabled={zoom >= maxZoom}
        onClick={() => map.current?.zoomIn()}>
        <Plus size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Thu nhỏ bản đồ" title="Thu nhỏ" disabled={zoom <= minZoom}
        onClick={() => map.current?.zoomOut()}>
        <Minus size={18} aria-hidden="true" />
      </button>
      <button type="button" data-map-expand="" aria-expanded={expanded}
        aria-label={expanded ? 'Thu gọn khung bản đồ' : 'Mở rộng bản đồ'}
        title={expanded ? 'Thu gọn (Esc)' : 'Mở rộng bản đồ'}
        onClick={() => setExpanded(value => !value)}>
        {expanded ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
      </button>
    </div>
    {children}
  </RoadMapSurface>
}

// Keep specialized MapLibre layers, camera and selection mounted during expansion.
export function RoadMapSurface({ label, expanded, onCollapse, className = '', children }: {
  label: string
  expanded: boolean
  onCollapse: () => void
  className?: string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const surface = dialog.current
    if (!surface || expanded === surface.matches(':modal')) return
    surface.close()
    if (expanded) surface.showModal()
    else surface.show()
    surface.querySelector<HTMLButtonElement>('[data-map-expand]')?.focus({ preventScroll: true })
  }, [expanded])

  return <dialog open ref={dialog} className={`rg-road-map ${className}`} aria-label={label}
    onCancel={event => {
      event.preventDefault()
      if (expanded) onCollapse()
    }}>
    {children}
  </dialog>
}
