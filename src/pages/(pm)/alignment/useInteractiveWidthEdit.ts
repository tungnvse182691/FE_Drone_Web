import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { formatQuantity } from '../../../utils/formatQuantity'
import { clearAlignmentFocusPin } from './alignmentMapInteractions'
import {
  applyWidthRangeEdit,
  applyWidthToSelectedIntervals,
  buildWidthEditPreviewGeoJSON,
  computeEdgeHandlePosition,
  computeSymmetricWidthFromDrag,
  formatWidthProfileText,
  parseWidthProfileText,
  snapLngLatToCenterline,
  validateWidthProfile,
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

function createEdgeHandleElement(side: 1 | -1, initialWidth: number): HTMLDivElement {
  const outer = document.createElement('div')
  outer.setAttribute('data-testid', side === 1 ? 'width-edge-handle-left' : 'width-edge-handle-right')
  outer.title = 'Giữ và kéo mép đường để điều chỉnh bề rộng đối xứng'
  outer.style.cssText = [
    'width:44px',
    'height:44px',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'cursor:ew-resize',
    'touch-action:none',
    'user-select:none',
    'position:relative',
    'z-index:30',
  ].join(';')

  const dot = document.createElement('div')
  dot.className = 'rg-width-handle-dot'
  dot.style.cssText = [
    'width:24px',
    'height:24px',
    'border-radius:9999px',
    'background:#F97316',
    'border:3px solid #FFFFFF',
    'box-shadow:0 2px 10px rgba(0,0,0,0.45)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'color:#FFFFFF',
    'font-size:12px',
    'font-weight:700',
    'line-height:1',
    'transition:transform 120ms ease, background-color 120ms ease',
    'pointer-events:none',
  ].join(';')
  dot.innerHTML = '&#8596;'

  const badge = document.createElement('div')
  badge.className = 'rg-width-handle-badge'
  badge.style.cssText = [
    'position:absolute',
    side === 1 ? 'bottom:42px' : 'top:42px',
    'left:50%',
    'transform:translateX(-50%)',
    'padding:2px 6px',
    'border-radius:6px',
    'background:rgba(15,23,42,0.92)',
    'color:#FFFFFF',
    'font-size:11px',
    'font-weight:700',
    'font-family:ui-monospace,SFMono-Regular,Menlo,monospace',
    'white-space:nowrap',
    'box-shadow:0 2px 6px rgba(0,0,0,0.35)',
    'border:1px solid rgba(249,115,22,0.75)',
    'pointer-events:none',
  ].join(';')
  badge.textContent = `${formatQuantity(initialWidth)} m`

  outer.appendChild(dot)
  outer.appendChild(badge)
  return outer
}

function updateHandleBadge(marker: maplibregl.Marker | null, widthMeters: number) {
  if (!marker) return
  const badge = marker.getElement().querySelector('.rg-width-handle-badge')
  if (badge) badge.textContent = `${formatQuantity(widthMeters)} m`
}

/**
 * Compute exact unclamped perpendicular lateral distance (meters) from the centerline midpoint.
 * Used with delta from pointerdown so starting a drag NEVER causes a jump in width.
 */
function computeRawLateralMeters(
  lngLat: [number, number],
  fromOffsetMeters: number,
  toOffsetMeters: number,
  coords: [number, number][],
  kmPoints: number[],
  stationOriginMeters: number,
): number | null {
  const center = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, 0, coords, kmPoints, stationOriginMeters, 1)
  const leftUnit = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, 1, coords, kmPoints, stationOriginMeters, 1)
  if (!center || !leftUnit) return null
  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((center[1] * Math.PI) / 180)
  const nx = (leftUnit[0] - center[0]) * metersPerDegLng
  const ny = (leftUnit[1] - center[1]) * metersPerDegLat
  const nLen = Math.hypot(nx, ny) || 1
  const dx = (lngLat[0] - center[0]) * metersPerDegLng
  const dy = (lngLat[1] - center[1]) * metersPerDegLat
  return Math.abs((dx * nx + dy * ny) / nLen)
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
  const [method, setMethod] = useState<'map' | 'manual'>('map')
  const [step, setStep] = useState<WidthEditStep>('PICK_START')
  const [fromOffsetMeters, setFromOffsetMeters] = useState<number | null>(null)
  const [toOffsetMeters, setToOffsetMeters] = useState<number | null>(null)
  const [previewWidthMeters, setPreviewWidthMeters] = useState<number>(6)
  const [unit, setUnit] = useState<WidthRangeUnit>('m')
  const [validationError, setValidationError] = useState<string>('')
  const [selectedIntervalIndices, setSelectedIntervalIndices] = useState<number[]>([])
  const [activeIntervalIndex, setActiveIntervalIndex] = useState<number | null>(null)
  const [undoStack, setUndoStack] = useState<WidthInterval[][]>([])
  const [confirmExitOpen, setConfirmExitOpen] = useState(false)

  const isDraggingRef = useRef(false)
  const snapMarkersRef = useRef<maplibregl.Marker[]>([])
  const edgeMarkersRef = useRef<{ left: maplibregl.Marker | null; right: maplibregl.Marker | null }>({
    left: null,
    right: null,
  })
  const dragCleanupRef = useRef<(() => void) | null>(null)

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
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
    isDraggingRef.current = false
    snapMarkersRef.current.forEach((m) => m.remove())
    snapMarkersRef.current = []
    edgeMarkersRef.current.left?.remove()
    edgeMarkersRef.current.right?.remove()
    edgeMarkersRef.current = { left: null, right: null }
    const map = mapRef.current
    if (!map) return
    try {
      map.dragPan.enable()
    } catch {
      // ignore
    }
    if (!hasMapBaseStyle(map)) return
    for (const layerId of [PREVIEW_LINE_LAYER_ID, PREVIEW_OUTLINE_LAYER_ID, PREVIEW_FILL_LAYER_ID]) {
      if (map.getLayer(layerId)) map.removeLayer(layerId)
    }
    if (map.getSource(PREVIEW_SOURCE_ID)) map.removeSource(PREVIEW_SOURCE_ID)
  }, [mapRef])

  // Sync widthEditActive flag onto map container so alignmentMapInteractions suppresses segment-select popups/pins during width editing
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const container = map.getContainer()
    if (active && canEditWidth) {
      container.dataset.widthEditActive = '1'
      clearAlignmentFocusPin()
    } else {
      container.dataset.widthEditActive = '0'
    }
    return () => {
      container.dataset.widthEditActive = '0'
    }
  }, [mapRef, active, canEditWidth])

  // Hard lock: exit immediately if geometry becomes locked / submitted / confirmed / SUP
  useEffect(() => {
    if (!canEditWidth && active) {
      setActive(false)
      setStep('PICK_START')
      setFromOffsetMeters(null)
      setToOffsetMeters(null)
      setActiveIntervalIndex(null)
      setConfirmExitOpen(false)
      setValidationError('')
      cleanupMapArtifacts()
    }
    if (!canEditWidth && selectedIntervalIndices.length > 0) {
      setSelectedIntervalIndices([])
    }
  }, [canEditWidth, active, selectedIntervalIndices.length, cleanupMapArtifacts])

  const pushUndoSnapshot = useCallback(
    (intervals: WidthInterval[]) => {
      if (!intervals.length) return
      setUndoStack((prev) => [...prev.slice(-19), intervals.map((w) => ({ ...w }))])
    },
    [],
  )

  const startWidthEdit = useCallback(() => {
    if (!canEditWidth) return
    if (coords.length < 2 || !(totalLengthMeters > 0)) {
      showToast('Chưa có tim tuyến hợp lệ để chỉnh bề rộng.')
      return
    }
    const defaultW = currentIntervals[0]?.widthMeters || (surveyWidthMeters ? Math.min(6, surveyWidthMeters) : 6)
    setActive(true)
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setActiveIntervalIndex(null)
    setPreviewWidthMeters(defaultW)
    setValidationError('')
  }, [canEditWidth, coords.length, totalLengthMeters, currentIntervals, surveyWidthMeters, showToast])

  const exitWidthEdit = useCallback(() => {
    setActive(false)
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setActiveIntervalIndex(null)
    setConfirmExitOpen(false)
    setValidationError('')
    cleanupMapArtifacts()
  }, [cleanupMapArtifacts])

  const resetWidthEdit = useCallback(() => {
    exitWidthEdit()
    setMethod('map')
    setUndoStack([])
    setSelectedIntervalIndices([])
  }, [exitWidthEdit])

  const hasUnappliedChanges =
    active &&
    step === 'ADJUST' &&
    fromOffsetMeters !== null &&
    toOffsetMeters !== null &&
    Math.abs(toOffsetMeters - fromOffsetMeters) > 1e-3

  /** Bấm "Xong": nếu còn khoảng đang chỉnh chưa áp dụng thì hỏi xác nhận, không âm thầm bỏ dữ liệu. */
  const requestFinishWidthEdit = useCallback(() => {
    if (hasUnappliedChanges) {
      setConfirmExitOpen(true)
      return
    }
    exitWidthEdit()
  }, [hasUnappliedChanges, exitWidthEdit])

  const dismissConfirmExit = useCallback(() => {
    setConfirmExitOpen(false)
  }, [])

  const confirmDiscardAndFinish = useCallback(() => {
    exitWidthEdit()
  }, [exitWidthEdit])

  /**
   * Hủy thao tác đang chọn hiện tại; không làm mất các khoảng đã áp dụng trước đó.
   * Nếu chưa chọn phạm vi nào thì thoát chế độ chỉnh bề rộng.
   */
  const cancelWidthEdit = useCallback(() => {
    if (fromOffsetMeters !== null || toOffsetMeters !== null) {
      setStep('PICK_START')
      setFromOffsetMeters(null)
      setToOffsetMeters(null)
      setActiveIntervalIndex(null)
      setValidationError('')
      cleanupMapArtifacts()
      return
    }
    exitWidthEdit()
  }, [fromOffsetMeters, toOffsetMeters, cleanupMapArtifacts, exitWidthEdit])

  const resetRangePick = useCallback(() => {
    if (!canEditWidth || !active) return
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setActiveIntervalIndex(null)
    setValidationError('')
    cleanupMapArtifacts()
  }, [canEditWidth, active, cleanupMapArtifacts])

  /** Chọn trực tiếp một khoảng bề rộng đã có để chỉnh lại trên bản đồ & sidebar đồng bộ. */
  const selectIntervalForEdit = useCallback(
    (index: number) => {
      if (!canEditWidth) return
      const target = currentIntervals[index]
      if (!target) return
      setActive(true)
      setActiveIntervalIndex(index)
      setFromOffsetMeters(target.fromOffsetMeters)
      setToOffsetMeters(target.toOffsetMeters)
      setPreviewWidthMeters(target.widthMeters)
      setStep('ADJUST')
      setValidationError('')
    },
    [canEditWidth, currentIntervals],
  )

  const updateRangeFromInput = useCallback(
    (which: 'from' | 'to', rawValue: number) => {
      if (!canEditWidth || !active) return
      const offsetM = unit === 'km'
        ? rawValue * 1000 - (Number.isFinite(stationOriginMeters) ? stationOriginMeters : 0)
        : rawValue
      const clamped = Number.isFinite(offsetM) ? Math.max(0, Math.min(totalLengthMeters, Math.round(offsetM * 1000) / 1000)) : null
      const from = which === 'from' ? clamped : fromOffsetMeters
      const to = which === 'to' ? clamped : toOffsetMeters
      setFromOffsetMeters(from)
      setToOffsetMeters(to)
      setStep(from === null ? 'PICK_START' : to === null ? 'PICK_END' : 'ADJUST')
      setActiveIntervalIndex(null)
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
      } else if (surveyWidthMeters && rawWidth > surveyWidthMeters + 1e-6) {
        setValidationError(
          `Bề rộng (${formatQuantity(rawWidth)} m) vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters)} m).`,
        )
      } else {
        setValidationError('')
      }
    },
    [canEditWidth, active, surveyWidthMeters],
  )

  /**
   * Áp dụng phạm vi đang chỉnh vào widthProfile, lưu snapshot Hoàn tác,
   * và GIỮ nguyên chế độ Chỉnh bề rộng để PM tiếp tục chấm khoảng tiếp theo.
   */
  const confirmWidthEdit = useCallback(() => {
    if (!canEditWidth || !active) return
    if (fromOffsetMeters === null || toOffsetMeters === null) {
      setValidationError('Chấm điểm đầu và điểm cuối trên tim tuyến hoặc nhập lý trình.')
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
    pushUndoSnapshot(currentIntervals)
    onApplyWidthProfile(result.intervals, formatWidthProfileText(result.intervals))
    // Giữ chế độ active để chỉnh liên tiếp nhiều khoảng
    setStep('PICK_START')
    setFromOffsetMeters(null)
    setToOffsetMeters(null)
    setActiveIntervalIndex(null)
    setConfirmExitOpen(false)
    setValidationError('')
    cleanupMapArtifacts()
    showToast(`Đã áp dụng bề rộng ${formatQuantity(previewWidthMeters)} m — có thể chấm tiếp khoảng kế tiếp.`)
    return true
  }, [
    canEditWidth,
    active,
    fromOffsetMeters,
    toOffsetMeters,
    currentIntervals,
    totalLengthMeters,
    previewWidthMeters,
    surveyWidthMeters,
    pushUndoSnapshot,
    onApplyWidthProfile,
    cleanupMapArtifacts,
    showToast,
  ])

  const confirmApplyAndFinish = useCallback(() => {
    const ok = confirmWidthEdit()
    if (ok) exitWidthEdit()
  }, [confirmWidthEdit, exitWidthEdit])

  const undoLastWidthChange = useCallback(() => {
    if (!canEditWidth || undoStack.length === 0) return
    const previous = undoStack[undoStack.length - 1]
    setUndoStack((prev) => prev.slice(0, -1))
    onApplyWidthProfile(previous, formatWidthProfileText(previous))
    setValidationError('')
    showToast('Đã hoàn tác thao tác chỉnh bề rộng gần nhất.')
  }, [canEditWidth, undoStack, onApplyWidthProfile, showToast])

  /** Unified validation & update for a single interval edited from Sidebar */
  const updateSingleIntervalWidth = useCallback(
    (index: number, rawWidth: number): { ok: boolean; error?: string } => {
      if (!canEditWidth) return { ok: false, error: 'Hình học đã khóa, không thể chỉnh bề rộng.' }
      const result = applyWidthToSelectedIntervals(
        currentIntervals,
        [index],
        totalLengthMeters,
        rawWidth,
        surveyWidthMeters,
      )
      if (!result.ok) return { ok: false, error: result.error }
      pushUndoSnapshot(currentIntervals)
      onApplyWidthProfile(result.intervals, formatWidthProfileText(result.intervals))
      if (active && activeIntervalIndex === index) {
        setPreviewWidthMeters(rawWidth)
        setValidationError('')
      }
      return { ok: true }
    },
    [
      canEditWidth,
      currentIntervals,
      totalLengthMeters,
      surveyWidthMeters,
      pushUndoSnapshot,
      onApplyWidthProfile,
      active,
      activeIntervalIndex,
    ],
  )

  /** Unified validation & update for all intervals (Đồng loạt toàn tuyến) */
  const updateAllIntervalsWidth = useCallback(
    (rawWidth: number): { ok: boolean; error?: string } => {
      if (!canEditWidth) return { ok: false, error: 'Hình học đã khóa, không thể chỉnh bề rộng.' }
      if (!Number.isFinite(rawWidth) || rawWidth <= 0) {
        return { ok: false, error: 'Bề rộng mặt đường phải lớn hơn 0 m.' }
      }
      if (surveyWidthMeters && rawWidth > surveyWidthMeters + 1e-6) {
        return {
          ok: false,
          error: `Bề rộng (${formatQuantity(rawWidth)} m) không được vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters)} m).`,
        }
      }
      const next: WidthInterval[] = currentIntervals.length
        ? currentIntervals.map((w) => ({ ...w, widthMeters: Math.round(rawWidth * 100) / 100 }))
        : [{ fromOffsetMeters: 0, toOffsetMeters: totalLengthMeters, widthMeters: Math.round(rawWidth * 100) / 100 }]
      const check = validateWidthProfile(next, totalLengthMeters, surveyWidthMeters)
      if (!check.valid) return { ok: false, error: check.error || 'Hồ sơ bề rộng không hợp lệ.' }
      pushUndoSnapshot(currentIntervals)
      onApplyWidthProfile(next, formatWidthProfileText(next))
      showToast(`Đã đặt bề rộng toàn tuyến là ${formatQuantity(rawWidth)} m.`)
      return { ok: true }
    },
    [canEditWidth, currentIntervals, totalLengthMeters, surveyWidthMeters, pushUndoSnapshot, onApplyWidthProfile, showToast],
  )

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
      pushUndoSnapshot(currentIntervals)
      onApplyWidthProfile(result.intervals, formatWidthProfileText(result.intervals))
      setSelectedIntervalIndices([])
      showToast(`Đã áp dụng bề rộng ${formatQuantity(rawWidth)} m cho ${selectedIntervalIndices.length} khoảng đã chọn.`)
      return { ok: true }
    },
    [
      canEditWidth,
      currentIntervals,
      selectedIntervalIndices,
      totalLengthMeters,
      surveyWidthMeters,
      pushUndoSnapshot,
      onApplyWidthProfile,
      showToast,
    ],
  )

  // Map click handler for snapping start/end points onto the centerline
  useEffect(() => {
    const map = mapRef.current
    if (!map || !active || !canEditWidth || method !== 'map') return

    try {
      map.getCanvas().style.cursor = step === 'ADJUST' ? '' : 'crosshair'
    } catch {
      // ignore
    }

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      const cur = stateRef.current
      if (!cur.active || !cur.canEditWidth || isDraggingRef.current) return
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
        setActiveIntervalIndex(null)
        setStep(cur.toOffsetMeters === null ? 'PICK_END' : 'ADJUST')
        setValidationError('')
      } else if (cur.step === 'PICK_END') {
        const startOff = cur.fromOffsetMeters ?? 0
        if (Math.abs(snapped.offsetMeters - startOff) < 0.05) {
          setValidationError('Điểm cuối phải khác điểm đầu trên tim tuyến.')
          return
        }
        const from = Math.min(startOff, snapped.offsetMeters)
        const to = Math.max(startOff, snapped.offsetMeters)
        // Default preview width from existing interval covering midpoint
        const mid = (from + to) / 2
        const covering = currentIntervals.find((w) => w.fromOffsetMeters <= mid && w.toOffsetMeters >= mid)
        if (covering && Number.isFinite(covering.widthMeters) && covering.widthMeters > 0) {
          setPreviewWidthMeters(covering.widthMeters)
        }
        setFromOffsetMeters(from)
        setToOffsetMeters(to)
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
  }, [mapRef, active, canEditWidth, method, step, currentIntervals])

  // EFFECT A: Mount stable preview layers, snap pins, and pointer-draggable symmetric edge handles.
  // CRITICAL: Does NOT depend on `previewWidthMeters` so dragging NEVER destroys/recreates handles!
  useEffect(() => {
    const map = mapRef.current
    if (!map || !active || !canEditWidth) {
      cleanupMapArtifacts()
      return
    }
    if (!hasMapBaseStyle(map)) return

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
        paint: { 'fill-color': '#F97316', 'fill-opacity': 0.34 },
      })
    }
    if (!map.getLayer(PREVIEW_OUTLINE_LAYER_ID)) {
      map.addLayer({
        id: PREVIEW_OUTLINE_LAYER_ID,
        type: 'line',
        source: PREVIEW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'polygon'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#EA580C', 'line-width': 2, 'line-dasharray': [2, 1.5] },
      })
    }
    if (!map.getLayer(PREVIEW_LINE_LAYER_ID)) {
      map.addLayer({
        id: PREVIEW_LINE_LAYER_ID,
        type: 'line',
        source: PREVIEW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'centerline'],
        paint: { 'line-color': '#FACC15', 'line-width': 4 },
      })
    }

    // Clear previous markers for the previous range
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
    snapMarkersRef.current.forEach((m) => m.remove())
    snapMarkersRef.current = []
    edgeMarkersRef.current.left?.remove()
    edgeMarkersRef.current.right?.remove()
    edgeMarkersRef.current = { left: null, right: null }

    const src = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined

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

    const validRange =
      fromOffsetMeters !== null &&
      toOffsetMeters !== null &&
      Math.abs(toOffsetMeters - fromOffsetMeters) > 1e-3

    if (!validRange) {
      src?.setData({ type: 'FeatureCollection', features: [] })
      return
    }

    const initW =
      Number.isFinite(stateRef.current.previewWidthMeters) && stateRef.current.previewWidthMeters > 0
        ? stateRef.current.previewWidthMeters
        : 6

    src?.setData(
      buildWidthEditPreviewGeoJSON(fromOffsetMeters, toOffsetMeters, initW, coords, kmPoints, stationOriginMeters),
    )

    if (method !== 'map') return

    const leftPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, initW / 2, coords, kmPoints, stationOriginMeters, 1)
    const rightPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, initW / 2, coords, kmPoints, stationOriginMeters, -1)

    const bindPointerDrag = (el: HTMLDivElement) => {
      const onPointerDown = (downEvent: PointerEvent) => {
        const cur = stateRef.current
        if (!cur.canEditWidth || !cur.active || cur.fromOffsetMeters === null || cur.toOffsetMeters === null) return
        downEvent.preventDefault()
        downEvent.stopPropagation()

        isDraggingRef.current = true
        try {
          map.dragPan.disable()
          map.getCanvas().style.cursor = 'ew-resize'
        } catch {
          // ignore
        }

        const dot = el.querySelector('.rg-width-handle-dot') as HTMLElement | null
        if (dot) {
          dot.style.transform = 'scale(1.2)'
          dot.style.backgroundColor = '#EA580C'
        }

        const startRect = map.getCanvas().getBoundingClientRect()
        const startLngLat = map.unproject([downEvent.clientX - startRect.left, downEvent.clientY - startRect.top])
        const startPointerLateral =
          computeRawLateralMeters(
            [startLngLat.lng, startLngLat.lat],
            cur.fromOffsetMeters,
            cur.toOffsetMeters,
            cur.coords,
            cur.kmPoints,
            cur.stationOriginMeters,
          ) ?? cur.previewWidthMeters / 2
        const startHalfWidth = cur.previewWidthMeters / 2

        const onPointerMove = (moveEvent: PointerEvent) => {
          const live = stateRef.current
          if (!live.canEditWidth || !live.active || live.fromOffsetMeters === null || live.toOffsetMeters === null) return
          const rect = map.getCanvas().getBoundingClientRect()
          const x = moveEvent.clientX - rect.left
          const y = moveEvent.clientY - rect.top
          const lngLat = map.unproject([x, y])
          const curPointerLateral = computeRawLateralMeters(
            [lngLat.lng, lngLat.lat],
            live.fromOffsetMeters,
            live.toOffsetMeters,
            live.coords,
            live.kmPoints,
            live.stationOriginMeters,
          )
          const fallbackWidth = computeSymmetricWidthFromDrag(
            [lngLat.lng, lngLat.lat],
            live.fromOffsetMeters,
            live.toOffsetMeters,
            live.coords,
            live.kmPoints,
            live.stationOriginMeters,
            live.surveyWidthMeters,
          )
          const maxW =
            typeof live.surveyWidthMeters === 'number' && Number.isFinite(live.surveyWidthMeters) && live.surveyWidthMeters > 0
              ? live.surveyWidthMeters
              : 60
          const nextWidth =
            curPointerLateral !== null
              ? Math.round(Math.max(0.5, Math.min(maxW, (startHalfWidth + (curPointerLateral - startPointerLateral)) * 2)) * 10) / 10
              : fallbackWidth
          if (nextWidth === null) return

          // Update BOTH symmetric edge handles directly on the road edges and polygon synchronously at 60fps
          const nextL = computeEdgeHandlePosition(
            live.fromOffsetMeters,
            live.toOffsetMeters,
            nextWidth / 2,
            live.coords,
            live.kmPoints,
            live.stationOriginMeters,
            1,
          )
          const nextR = computeEdgeHandlePosition(
            live.fromOffsetMeters,
            live.toOffsetMeters,
            nextWidth / 2,
            live.coords,
            live.kmPoints,
            live.stationOriginMeters,
            -1,
          )
          if (edgeMarkersRef.current.left && nextL) {
            edgeMarkersRef.current.left.setLngLat(nextL)
            updateHandleBadge(edgeMarkersRef.current.left, nextWidth)
          }
          if (edgeMarkersRef.current.right && nextR) {
            edgeMarkersRef.current.right.setLngLat(nextR)
            updateHandleBadge(edgeMarkersRef.current.right, nextWidth)
          }

          const liveSrc = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined
          liveSrc?.setData(
            buildWidthEditPreviewGeoJSON(
              live.fromOffsetMeters,
              live.toOffsetMeters,
              nextWidth,
              live.coords,
              live.kmPoints,
              live.stationOriginMeters,
            ),
          )
          setPreviewWidthMeters(nextWidth)
          setValidationError('')
        }

        const finishDrag = () => {
          isDraggingRef.current = false
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('pointerup', finishDrag)
          window.removeEventListener('pointercancel', finishDrag)
          dragCleanupRef.current = null
          if (dot) {
            dot.style.transform = ''
            dot.style.backgroundColor = '#F97316'
          }
          try {
            map.dragPan.enable()
            map.getCanvas().style.cursor = ''
          } catch {
            // ignore
          }
        }

        dragCleanupRef.current = finishDrag
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', finishDrag)
        window.addEventListener('pointercancel', finishDrag)
      }

      el.addEventListener('pointerdown', onPointerDown)
    }

    if (leftPos) {
      const leftEl = createEdgeHandleElement(1, initW)
      bindPointerDrag(leftEl)
      edgeMarkersRef.current.left = new maplibregl.Marker({ element: leftEl }).setLngLat(leftPos).addTo(map)
    }
    if (rightPos) {
      const rightEl = createEdgeHandleElement(-1, initW)
      bindPointerDrag(rightEl)
      edgeMarkersRef.current.right = new maplibregl.Marker({ element: rightEl }).setLngLat(rightPos).addTo(map)
    }

    // Gentle auto-zoom into active range if road edges are too narrow on screen at low zoom
    if (leftPos && rightPos) {
      try {
        const pL = map.project(leftPos)
        const pR = map.project(rightPos)
        if (Math.hypot(pL.x - pR.x, pL.y - pR.y) < 30 && map.getZoom() < 18.8) {
          const midPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, 0, coords, kmPoints, stationOriginMeters, 1)
          if (midPos) {
            map.easeTo({ center: midPos, zoom: 18.8, duration: 350 })
          }
        }
      } catch {
        // ignore
      }
    }
  }, [mapRef, active, canEditWidth, method, fromOffsetMeters, toOffsetMeters, coords, kmPoints, stationOriginMeters, cleanupMapArtifacts])

  // EFFECT B: Sync polygon & handle positions when width changes from numeric input (skipped during active drag)
  useEffect(() => {
    if (isDraggingRef.current) return
    const map = mapRef.current
    if (!map || !active || !canEditWidth || !hasMapBaseStyle(map)) return
    const src = map.getSource(PREVIEW_SOURCE_ID) as maplibregl.GeoJSONSource | undefined
    if (
      fromOffsetMeters === null ||
      toOffsetMeters === null ||
      Math.abs(toOffsetMeters - fromOffsetMeters) <= 1e-3 ||
      !Number.isFinite(previewWidthMeters) ||
      previewWidthMeters <= 0 ||
      (surveyWidthMeters !== null && previewWidthMeters > surveyWidthMeters + 1e-6)
    ) {
      src?.setData({ type: 'FeatureCollection', features: [] })
      return
    }
    src?.setData(
      buildWidthEditPreviewGeoJSON(fromOffsetMeters, toOffsetMeters, previewWidthMeters, coords, kmPoints, stationOriginMeters),
    )
    const leftPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, previewWidthMeters / 2, coords, kmPoints, stationOriginMeters, 1)
    const rightPos = computeEdgeHandlePosition(fromOffsetMeters, toOffsetMeters, previewWidthMeters / 2, coords, kmPoints, stationOriginMeters, -1)
    if (edgeMarkersRef.current.left && leftPos) {
      edgeMarkersRef.current.left.setLngLat(leftPos)
      updateHandleBadge(edgeMarkersRef.current.left, previewWidthMeters)
    }
    if (edgeMarkersRef.current.right && rightPos) {
      edgeMarkersRef.current.right.setLngLat(rightPos)
      updateHandleBadge(edgeMarkersRef.current.right, previewWidthMeters)
    }
  }, [mapRef, active, canEditWidth, fromOffsetMeters, toOffsetMeters, previewWidthMeters, coords, kmPoints, stationOriginMeters, surveyWidthMeters])

  useEffect(() => cleanupMapArtifacts, [cleanupMapArtifacts])

  return {
    active,
    method,
    setMethod,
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
    activeIntervalIndex,
    canUndo: undoStack.length > 0,
    hasUnappliedChanges,
    confirmExitOpen,
    startWidthEdit,
    exitWidthEdit,
    resetWidthEdit,
    requestFinishWidthEdit,
    confirmApplyAndFinish,
    confirmDiscardAndFinish,
    dismissConfirmExit,
    cancelWidthEdit,
    resetRangePick,
    selectIntervalForEdit,
    updateRangeFromInput,
    updatePreviewWidth,
    confirmWidthEdit,
    undoLastWidthChange,
    updateSingleIntervalWidth,
    updateAllIntervalsWidth,
    toggleIntervalSelection,
    clearIntervalSelection,
    applyBatchSelectedWidth,
  }
}
