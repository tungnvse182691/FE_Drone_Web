import * as maplibregl from 'maplibre-gl'
import { SegmentItem } from './types'
import { interpolateCoordAtKm } from './alignmentGeometryHelpers'
import { getBranchLineCoords, segmentLine } from './data'

export interface SegmentMarkerOptions {
  showSegmentBoundaries: boolean
  selectedSegmentId: string | null
  isPickingRef?: React.RefObject<boolean>
}

function formatStation(km: number) {
  const meters = Math.round(km * 1000)
  const wholeKm = Math.floor(meters / 1000)
  const remainder = meters - wholeKm * 1000
  return `Km ${wholeKm}+${String(remainder).padStart(3, '0')}`
}

export function syncBoundaryLabelVisibility(map: maplibregl.Map, markers: maplibregl.Marker[]) {
  const labels = markers.flatMap(marker => {
    const label = marker.getElement().querySelector<HTMLElement>('[data-boundary-label]')
    if (!label) return []
    const point = map.project(marker.getLngLat())
    point.y += label.dataset.above === '1' ? -18 : 18
    return [{ label, point, priority: Number(label.dataset.boundaryLabel) }]
  }).sort((a, b) => b.priority - a.priority)
  const visible: typeof labels = []
  for (const item of labels) {
    const show = (item.priority > 0 || map.getZoom() >= 16) && !visible.some(other =>
      Math.abs(other.point.x - item.point.x) < ((other.label.textContent?.length ?? 0) + (item.label.textContent?.length ?? 0)) * 3 + 10
      && Math.abs(other.point.y - item.point.y) < 20)
    item.label.hidden = !show
    if (show) visible.push(item)
  }
}

function getSegmentBoundaries(
  segments: SegmentItem[],
  getLine: (segment: SegmentItem) => [number, number][]
) {
  type Side = { id: string; code: string }
  type Boundary = { km: number; coord: [number, number]; start?: Side; end?: Side }
  const boundaries = new Map<number, Boundary>()
  for (const segment of segments) {
    const line = getLine(segment)
    if (line.length < 2) continue
    const endpoints = [
      { km: segment.startKm, coord: line[0], side: 'start' },
      { km: segment.endKm, coord: line[line.length - 1], side: 'end' }
    ] as const
    for (const { km, coord, side } of endpoints) {
      if (!Number.isFinite(km)) continue
      const boundary = boundaries.get(km) ?? { km, coord }
      boundary[side] = { id: segment.id, code: segment.code }
      // At a shared boundary, clicking selects the segment starting there.
      if (side === 'start') boundary.coord = coord
      boundaries.set(km, boundary)
    }
  }
  return [...boundaries.values()].sort((a, b) => a.km - b.km)
}

// Render các Marker lý trình các phân đoạn (Cả trục chính lẫn các tuyến nhánh)
export function renderAlignmentMarkers(
  map: maplibregl.Map,
  segList: SegmentItem[],
  coords: [number, number][],
  kmPts: number[],
  markersRef: React.RefObject<maplibregl.Marker[]>,
  onSelectSegmentId: (id: string, branchId?: string) => void,
  showToast: (msg: string) => void,
  branches: any[] = [],
  options?: SegmentMarkerOptions
) {
  if (markersRef.current) {
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []
  }

  const addBoundaries = (
    boundaries: ReturnType<typeof getSegmentBoundaries>,
    branch?: { id: string; code: string }
  ) => {
    boundaries.forEach(({ km, coord, start, end }, index) => {
      const target = start ?? end
      if (!target) return
      const selectedSide = start?.id === options?.selectedSegmentId ? 'Đầu đoạn'
        : end?.id === options?.selectedSegmentId ? 'Cuối đoạn' : ''
      const isEndpoint = index === 0 || index === boundaries.length - 1
      const station = branch ? `[${branch.code}] ${formatStation(km)}` : formatStation(km)
      const markerElement = document.createElement('div')
      markerElement.className = 'group h-3.5 w-3.5'
      const dot = document.createElement('button')
      dot.type = 'button'
      dot.className = `block h-full w-full cursor-pointer rounded-full border-2 border-white shadow-[0_0_0_1px_#0f172a,0_2px_6px_#0f172a] group-hover:scale-125 ${selectedSide ? 'bg-amber-300 ring-2 ring-amber-300/70' : isEndpoint ? 'bg-[#F97316]' : 'bg-slate-800'}`
      const segments = [end && `Cuối ${end.code}`, start && `Đầu ${start.code}`].filter(Boolean).join(' · ')
      dot.title = `${station} · ${segments} · Chọn ${target.code}`
      dot.setAttribute('aria-label', dot.title)
      dot.addEventListener('click', event => {
        if (options?.isPickingRef?.current || map.getContainer().dataset.widthEditActive === '1') return
        event.stopPropagation()
        onSelectSegmentId(target.id, branch?.id)
      })
      const label = document.createElement('span')
      const above = selectedSide === 'Cuối đoạn'
      label.className = `pointer-events-none absolute left-1/2 ${above ? 'bottom-full mb-1' : 'top-full mt-1'} -translate-x-1/2 whitespace-nowrap rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow-sm ${selectedSide ? 'text-amber-200' : 'text-slate-100'}`
      label.hidden = !isEndpoint && !selectedSide
      label.dataset.boundaryLabel = selectedSide ? '2' : isEndpoint ? '1' : '0'
      if (above) label.dataset.above = '1'
      label.textContent = selectedSide ? `${selectedSide} · ${station}` : station
      markerElement.append(dot, label)
      markersRef.current?.push(new maplibregl.Marker({ element: markerElement }).setLngLat(coord).addTo(map))
    })
  }

  const mainlineBoundaries = options?.showSegmentBoundaries
    ? getSegmentBoundaries(segList, segment => segmentLine(segment, coords, kmPts))
    : []
  if (mainlineBoundaries.length) {
    addBoundaries(mainlineBoundaries)
  } else if (coords && coords.length >= 2 && kmPts && kmPts.length >= 2) {
    const addEndpointMarker = (coord: [number, number], label: string) => {
      const el = document.createElement('div')
      el.className = 'flex flex-col items-center pointer-events-none'
      el.innerHTML = `
        <div class="w-2.5 h-2.5 rounded-full bg-[#F97316] border border-white shadow-sm"></div>
        <div class="mt-1 px-1.5 py-0.5 rounded bg-slate-900/85 text-slate-100 text-[10px] font-mono font-semibold shadow-sm whitespace-nowrap">
          ${label}
        </div>
      `
      const marker = new maplibregl.Marker({ element: el }).setLngLat(coord).addTo(map)
      markersRef.current?.push(marker)
    }

    const startKm = segList[0]?.startKm ?? kmPts[0] ?? 0
    const endKm = segList[segList.length - 1]?.endKm ?? kmPts[kmPts.length - 1] ?? 0
    addEndpointMarker(interpolateCoordAtKm(startKm, coords, kmPts), formatStation(startKm))
    addEndpointMarker(coords[coords.length - 1], formatStation(endKm))
  }

  // 2. Marker các điểm chia phân đoạn Tuyến Nhánh (Chấm chia segment cho nhánh phụ)
  branches.forEach((br) => {
    let branchCoords: [number, number][] = br.coords
    if (!branchCoords || branchCoords.length < 2) return

    const totalBranchKm = br.lengthKm
    if (!Number.isFinite(totalBranchKm) || totalBranchKm <= 0) return

    const brSegs: any[] = (br.segments && br.segments.length > 0)
      ? br.segments
      : [{
          id: br.id,
          code: `${br.code} - Toàn tuyến`,
          startKm: 0.0,
          endKm: totalBranchKm,
          color: br.color || '#D97706'
        }]

    if (options?.showSegmentBoundaries) {
      addBoundaries(getSegmentBoundaries(brSegs, seg =>
        getBranchLineCoords(seg.startKm, seg.endKm, branchCoords, totalBranchKm)
      ), br)
      return
    }

    brSegs.forEach((seg: any) => {
      const segCoords = getBranchLineCoords(seg.startKm, seg.endKm, branchCoords, totalBranchKm)
      if (!segCoords || segCoords.length === 0) return
      const coord = segCoords[0]

      const floorKm = Math.floor(seg.startKm)
      const remainderMeters = Math.round((seg.startKm - floorKm) * 1000)
      const stationText = remainderMeters > 0 ? `Km ${floorKm}+${String(remainderMeters).padStart(3, '0')}` : `Km ${floorKm}`

      const el = document.createElement('div')
      el.className = 'flex flex-col items-center cursor-pointer group'
      el.innerHTML = `
        <div style="background-color: ${seg.color || '#D97706'}; border: 2px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.4);" 
             class="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[7px] text-white font-bold transition-transform group-hover:scale-125">
        </div>
        <div class="mt-1 px-1.5 py-0.5 rounded bg-slate-900/90 text-amber-300 text-[10px] font-mono font-bold shadow-md whitespace-nowrap border border-amber-500/40">
          [${br.code}] ${stationText}
        </div>
      `
      el.addEventListener('click', (ev) => {
        ev.stopPropagation()
        onSelectSegmentId(seg.id, br.id)
        showToast(`Đã chọn phân đoạn [${br.code}] ${seg.code} (${stationText})`)
      })

      const marker = new maplibregl.Marker({ element: el }).setLngLat(coord).addTo(map)
      markersRef.current?.push(marker)
    })

    // Điểm cuối tuyến nhánh
    const endCoord = branchCoords[branchCoords.length - 1]
    const endFloorKm = Math.floor(totalBranchKm)
    const endRemainderMeters = Math.round((totalBranchKm - endFloorKm) * 1000)
    const endStationText = endRemainderMeters > 0 ? `Km ${endFloorKm}+${String(endRemainderMeters).padStart(3, '0')}` : `Km ${endFloorKm}`

    const endEl = document.createElement('div')
    endEl.className = 'flex flex-col items-center'
    endEl.innerHTML = `
      <div style="background-color: #D97706; border: 2px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.4);" 
           class="w-3.5 h-3.5 rounded-full"></div>
      <div class="mt-1 px-1.5 py-0.5 rounded bg-slate-900/90 text-amber-300 text-[10px] font-mono font-bold shadow-md whitespace-nowrap border border-amber-500/40">
        [${br.code}] ${endStationText} (Cuối)
      </div>
    `
    const endMarker = new maplibregl.Marker({ element: endEl }).setLngLat(endCoord).addTo(map)
    markersRef.current?.push(endMarker)
  })
  syncBoundaryLabelVisibility(map, markersRef.current)
}
