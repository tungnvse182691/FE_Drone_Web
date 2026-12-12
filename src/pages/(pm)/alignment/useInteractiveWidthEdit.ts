import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import {
  applyWidthRangeEdit,
  applyWidthToSelectedIntervals,
  buildWidthEditPreviewGeoJSON,
  computeEdgeHandlePosition,
  computeSymmetricWidthFromDrag,
  formatWidthProfileText,
  parseWidthProfileText,
  snapLngLatToCenterline,
  type WidthInterval,
} from './widthProfileEditorHelpers'

const PREVIEW_SOURCE_ID = 'width-edit-preview-source'
const PREVIEW_FILL_LAYER_ID = 'width-edit-preview-fill'
const PREVIEW_OUTLINE_LAYER_ID = 'width-edit-preview-outline'
const PREVIEW_LINE_LAYER_ID = 'width-edit-preview-centerline'

export type WidthEditStep = 'PICK_START' | 'PICK_END' | 'ADJUST'
export type WidthRangeUnit = 'm' | 'km'

export interface UseInteractiveWidthEditParams {
  mapRef: React.RefObject<maplibregl.Map | null>
  /** Chỉ true khi PM đang ở bản nháp DRAFT hoặc REJECTED, chưa khóa hình học, đang chọn tuyến chính. */
  canEditWidth: boolean
  coords: [number, number][]
  kmPoints: number[]
  stationOriginMeters: number
  totalLengthMeters: number
  surveyWidthMeters: number | null
  currentWidthsText: string
  onApplyWidthProfile: (intervals: WidthInterval[], formattedText: string) => void
  showToast: (msg: string) => void
}

export function useInteractiveWidthEdit({
  mapRef,
  canEditWidth,
  coords,
  kmPoints,
  stationOriginMeters,
  totalLengthMeters,
  surveyWidthMeters,
  currentWidthsText,
  onApplyWidthProfile,
  showToast,
}: UseInteractiveWidthEditParams) {
  const [active, setActive] = useState(false)
  const [step, setStep] = useState<WidthEditStep>('PICK_START')
  const [fromOffsetMeters, setFromOffsetMeters] = useState<number | null>(null)
  const [toOffsetMeters, setToOffsetMeters] = useState<number | null>(null)
  const [previewWidthMeters, setPreviewWidthMeters] = useState<number>(6)
  const [unit, setUnit] = useState<WidthRangeUnit>('m')
  const [validationError, setValidationError] = useState<string>('')
  const [selectedIntervalIndices, setSelectedIntervalIndices] = useState<number[]>([])

  const snapMarkersRef = useRef<maplibregl.Marker[]>([])
  const edgeMarkersRef = useRef<{ left: maplibregl.Marker | null; right: maplibregl.Marker | null }>({
    left: null,
    right: null,
  })
  const stateRef = useRef({
    active,
    canEditWidth,
    step,
    fromOffsetMeters,
    toOffsetMeters,
    previewWidthMeters,
    coords,
    kmPoints,
    stationOriginMeters,
    totalLengthMeters,
    surveyWidthMeters,
  })
  stateRef.current = {
    active,
    canEditWidth,
    step,
    fromOffsetMeters,
    toOffsetMeters,
    previewWidthMeters,
    coords,
    kmPoints,
    stationOriginMeters,
    totalLengthMeters,
    surveyWidthMeters,
  }

  const currentIntervals = useMemo(() => parseWidthProfileText(currentWidthsText), [currentWidthsText])

  const cleanupMapArtifacts = useCallback(() => {
    snapMarkersRef.current.forEach((m) => m.remove())
    snapMarkersRef.current = []
    edgeMarkersRef.current.left?.remove()
    edgeMarkersRef.current.right?.remove()
    edgeMarkersRef.current = { left: null, right: null }
    const map = mapRef.current
    if (!map || !hasMapBaseStyle(map)) return
    const src = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData({ type: 'FeatureCollection', features: [] })
    }
    try {
      map.getCanvas().style.cursor = ''
    } catch {
      // ignore if map disposing
    }
  }, [mapRef])

  // Hard lock: if geometry becomes SUBMITTED/CONFIRMED or user loses edit permission, immediately cancel & clean up
  useEffect(() => {
    if (!canEditWidth && active) {
      setActive(false)
      setStep('PICK_START')
      setFromOffsetMeters(null)
      setToOffsetMeters(null)
      setValidationError('')
      cleanupMapArtifacts()
    }
    if (!canEditWidth && selectedIntervalIndices.length > 0) {
      setSelectedIntervalIndices([])
    }
  }, [canEditWidth, active, selectedIntervalIndices.length, cleanupMapArtifacts])

  const startWidthEdit = useCallback(() => {
    if (!canEditWidth) return
    if (coords.length < 2 || !(totalLengthMeters > 0)) {
      showToast('Cần có tim tuyến hợp lệ trên bản đồ trước khi chỉnh bề rộng.')
      return
    }
    const defaultW = currentIntervals[0]?.widthMeters || (surveyWidthMeters ? Math.min(6, surveyWidthMeters) : 6)
    setActive(true)
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setPreviewWidthMeters(defaultW)
    setValidationError('')
  }, [canEditWidth, coords.length, totalLengthMeters, currentIntervals, surveyWidthMeters, showToast])

  const cancelWidthEdit = useCallback(() => {
    setActive(false)
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setValidationError('')
    cleanupMapArtifacts()
  }, [cleanupMapArtifacts])

  const resetRangePick = useCallback(() => {
    if (!canEditWidth || !active) return
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setValidationError('')
    cleanupMapArtifacts()
  }, [canEditWidth, active, cleanupMapArtifacts])

  const updateRangeFromInput = useCallback(
    (which: 'from' | 'to', rawValue: number) => {
      if (!canEditWidth || !active) return
      if (!Number.isFinite(rawValue)) return
      const offsetM =
        unit === 'km'
          ? rawValue * 1000 - (Number.isFinite(stationOriginMeters) ? stationOriginMeters : 0)
          : rawValue
      const clamped = Math.max(0, Math.min(totalLengthMeters, Math.round(offsetM * 1000) / 1000))
      if (which === 'from') {
        setFromOffsetMeters(clamped)
        if (toOffsetMeters !== null && clamped !== toOffsetMeters) setStep('ADJUST')
      } else {
        setToOffsetMeters(clamped)
        if (fromOffsetMeters !== null && clamped !== fromOffsetMeters) setStep('ADJUST')
      }
      setValidationError('')
    },
    [canEditWidth, active, unit, stationOriginMeters, totalLengthMeters, fromOffsetMeters, toOffsetMeters],
  )

  const updatePreviewWidth = useCallback(
    (rawWidth: number) => {
      if (!canEditWidth || !active) return
      setPreviewWidthMeters(rawWidth)
      if (!Number.isFinite(rawWidth) || rawWidth <= 0) {
        setValidationError('Bề rộng mặt đường phải lớn hơn 0 m.')
      } else if (surveyWidthMeters && rawWidth > surveyWidthMeters) {
        setValidationError(`Bề rộng không được vượt bề rộng khảo sát (${surveyWidthMeters} m).`)
      } else {
        setValidationError('')
      }
    },
    [canEditWidth, active, surveyWidthMeters],
  )

  const confirmWidthEdit = useCallback(() => {
    if (!canEditWidth || !active) return
    if (fromOffsetMeters === null || toOffsetMeters === null) {
      setValidationError('Vui lòng chọn điểm đầu và điểm cuối trên tim tuyến hoặc nhập lý trình.')
      return
    }
    const result = applyWidthRangeEdit(
      currentIntervals,
      totalLengthMeters,
      fromOffsetMeters,
      toOffsetMeters,
      previewWidthMeters,
      surveyWidthMeters,
    )
    if (!result.ok) {
      setValidationError(result.error)
      return
    }
    onApplyWidthProfile(result.intervals, formatWidthProfileText(result.intervals))
    setActive(false)
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setValidationError('')
    cleanupMapArtifacts()
    showToast('Đã cập nhật bề rộng phạm vi đã chọn vào bản nháp (chưa lưu máy chủ).')
  }, [
    canEditWidth,
    active,
    fromOffsetMeters,
    toOffsetMeters,
    currentIntervals,
    totalLengthMeters,
    previewWidthMeters,
    surveyWidthMeters,
    onApplyWidthProfile,
    cleanupMapArtifacts,
    showToast,
  ])

  const toggleIntervalSelection = useCallback(
    (index: number) => {
      if (!canEditWidth) return
      setSelectedIntervalIndices((prev) =>
        prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
      )
    },
    [canEditWidth],
  )

  const clearIntervalSelection = useCallback(() => {
    setSelectedIntervalIndices([])
  }, [])

  const applyBatchSelectedWidth = useCallback(
    (rawWidth: number): { ok: boolean; error?: string } => {
      if (!canEditWidth) return { ok: false, error: 'Hình học đã khóa, không thể chỉnh bề rộng.' }
      const result = applyWidthToSelectedIntervals(
        currentIntervals,
        selectedIntervalIndices,
        totalLengthMeters,
        rawWidth,
        surveyWidthMeters,
      )
      if (!result.ok) return { ok: false, error: result.error }
      onApplyWidthProfile(result.intervals, formatWidthProfileText(result.intervals))
      setSelectedIntervalIndices([])
      showToast(`Đã áp dụng bề rộng ${rawWidth} m cho ${selectedIntervalIndices.length} khoảng đã chọn.`)
      return { ok: true }
    },
    [
      canEditWidth,
      currentIntervals,
      selectedIntervalIndices,
      totalLengthMeters,
      surveyWidthMeters,
      onApplyWidthProfile,
      showToast,
    ],
  )

  // Map click handler for snapping start/end points onto the centerline
  useEffect(() => {
    const map = mapRef.current
    if (!map || !active || !canEditWidth) return

    try {
      map.getCanvas().style.cursor = 'crosshair'
    } catch {
      // ignore
    }

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      const cur = stateRef.current
      if (!cur.active || !cur.canEditWidth) return
      if (cur.step === 'ADJUST') return
      const snapped = snapLngLatToCenterline(
        [e.lngLat.lng, e.lngLat.lat],
        cur.coords,
        cur.kmPoints,
        cur.stationOriginMeters,
      )
      if (!snapped) return

      if (cur.step === 'PICK_START') {
        setFromOffsetMeters(snapped.offsetMeters)
        setToOffsetMeters(null)
        setStep('PICK_END')
        setValidationError('')
      } else if (cur.step === 'PICK_END') {
        const startOff = cur.fromOffsetMeters ?? 0
        if (Math.abs(snapped.offsetMeters - startOff) < 0.05) {
          setValidationError('Điểm cuối phải khác điểm đầu trên tim tuyến.')
          return
        }
        setFromOffsetMeters(Math.min(startOff, snapped.offsetMeters))
        setToOffsetMeters(Math.max(startOff, snapped.offsetMeters))
        setStep('ADJUST')
        setValidationError('')
      }
    }

    map.on('click', handleClick)
    return () => {
      map.off('click', handleClick)
      try {
        map.getCanvas().style.cursor = ''
      } catch {
        // ignore
      }
    }
  }, [mapRef, active, canEditWidth])

  // Sync real-time GeoJSON polygon preview + draggable symmetric edge handles on MapLibre
  useEffect(() => {
    const map = mapRef.current
    if (!map || !active || !canEditWidth) {
      cleanupMapArtifacts()
      return
    }
    if (!hasMapBaseStyle(map)) return

    // Ensure preview source & layers exist
    if (!map.getSource(PREVIEW_SOURCE_ID)) {
      map.addSource(PREVIEW_SOURCE_ID, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
    }
    if (!map.getLayer(PREVIEW_FILL_LAYER_ID)) {
      map.addLayer({
        id: PREVIEW_FILL_LAYER_ID,
        type: 'fill',
        source: PREVIEW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'polygon'],
        paint: {
          'fill-color': '#F97316',
          'fill-opacity': 0.32,
        },
      })
    }
    if (!map.getLayer(PREVIEW_OUTLINE_LAYER_ID)) {
      map.addLayer({
        id: PREVIEW_OUTLINE_LAYER_ID,
        type: 'line',
        source: PREVIEW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'polygon'],
        paint: {
          'line-color': '#EA580C',
          'line-width': 2.5,
          'line-dasharray': [2, 1.5],
        },
      })
    }
    if (!map.getLayer(PREVIEW_LINE_LAYER_ID)) {
      map.addLayer({
        id: PREVIEW_LINE_LAYER_ID,
        type: 'line',
        source: PREVIEW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'centerline'],
        paint: {
          'line-color': '#FACC15',
          'line-width': 4,
        },
      })
    }

    // Clear old markers
    snapMarkersRef.current.forEach((m) => m.remove())
    snapMarkersRef.current = []
    edgeMarkersRef.current.left?.remove()
    edgeMarkersRef.current.right?.remove()
    edgeMarkersRef.current = { left: null, right: null }

    const src = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined

    // Render start/end snap markers
    const addSnapPin = (offset: number, label: string, color: string) => {
      const pos = computeEdgeHandlePosition(offset, offset, 0, coords, kmPoints, stationOriginMeters, 1)
      if (!pos) return
      const el = document.createElement('div')
      el.className = 'pointer-events-none flex items-center justify-center'
      el.innerHTML = `<div style="background:${color};border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);" class="px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white whitespace-nowrap">${label}</div>`
      snapMarkersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat(pos).addTo(map))
    }

    if (fromOffsetMeters !== null) addSnapPin(fromOffsetMeters, 'Đầu', '#16A34A')
    if (toOffsetMeters !== null) addSnapPin(toOffsetMeters, 'Cuối', '#DC2626')

    if (
      fromOffsetMeters !== null &&
      toOffsetMeters !== null &&
      Math.abs(toOffsetMeters - fromOffsetMeters) > 1e-3 &&
      Number.isFinite(previewWidthMeters) &&
      previewWidthMeters > 0
    ) {
      const fc = buildWidthEditPreviewGeoJSON(
        fromOffsetMeters,
        toOffsetMeters,
        previewWidthMeters,
        coords,
        kmPoints,
        stationOriginMeters,
      )
      src?.setData(fc)

      // Draggable symmetric Left & Right edge handles
      const halfW = previewWidthMeters / 2
      const leftPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, halfW, coords, kmPoints, stationOriginMeters, 1)
      const rightPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, halfW, coords, kmPoints, stationOriginMeters, -1)

      const makeHandle = (pos: [number, number], side: 1 | -1) => {
        const el = document.createElement('div')
        el.title = 'Kéo mép đường để chỉnh bề rộng đối xứng'
        el.setAttribute('data-testid', side === 1 ? 'width-edge-handle-left' : 'width-edge-handle-right')
        el.style.cssText =
          'width:18px;height:18px;border-radius:9999px;background:#F97316;border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(234,88,12,0.85);cursor:ew-resize;'
        const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(pos).addTo(map)
        marker.on('drag', () => {
          const cur = stateRef.current
          if (!cur.canEditWidth || !cur.active || cur.fromOffsetMeters === null || cur.toOffsetMeters === null) return
          const ll = marker.getLngLat()
          const nextWidth = computeSymmetricWidthFromDrag(
            [ll.lng, ll.lat],
            cur.fromOffsetMeters,
            cur.toOffsetMeters,
            cur.coords,
            cur.kmPoints,
            cur.stationOriginMeters,
            cur.surveyWidthMeters,
          )
          if (nextWidth === null) return
          // Update opposite edge handle & preview polygon synchronously at 60fps
          const oppSide: 1 | -1 = side === 1 ? -1 : 1
          const oppMarker = oppSide === 1 ? edgeMarkersRef.current.left : edgeMarkersRef.current.right
          const oppPos = computeEdgeHandlePosition(
            cur.fromOffsetMeters,
            cur.toOffsetMeters,
            nextWidth / 2,
            cur.coords,
            cur.kmPoints,
            cur.stationOriginMeters,
            oppSide,
          )
          if (oppMarker && oppPos) oppMarker.setLngLat(oppPos)
          const liveSrc = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined
          liveSrc?.setData(
            buildWidthEditPreviewGeoJSON(
              cur.fromOffsetMeters,
              cur.toOffsetMeters,
              nextWidth,
              cur.coords,
              cur.kmPoints,
              cur.stationOriginMeters,
            ),
          )
          setPreviewWidthMeters(nextWidth)
          setValidationError('')
        })
        return marker
      }

      if (leftPos) edgeMarkersRef.current.left = makeHandle(leftPos, 1)
      if (rightPos) edgeMarkersRef.current.right = makeHandle(rightPos, -1)
    } else {
      src?.setData({ type: 'FeatureCollection', features: [] })
    }
  }, [
    mapRef,
    active,
    canEditWidth,
    fromOffsetMeters,
    toOffsetMeters,
    previewWidthMeters,
    coords,
    kmPoints,
    stationOriginMeters,
    cleanupMapArtifacts,
  ])

  useEffect(() => cleanupMapArtifacts, [cleanupMapArtifacts])

  return {
    active,
    canEditWidth,
    step,
    fromOffsetMeters,
    toOffsetMeters,
    previewWidthMeters,
    unit,
    setUnit,
    validationError,
    currentIntervals,
    selectedIntervalIndices,
    startWidthEdit,
    cancelWidthEdit,
    resetRangePick,
    updateRangeFromInput,
    updatePreviewWidth,
    confirmWidthEdit,
    toggleIntervalSelection,
    clearIntervalSelection,
    applyBatchSelectedWidth,
  }
}
