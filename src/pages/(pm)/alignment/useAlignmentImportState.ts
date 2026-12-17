import { useState, useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import { SegmentItem } from './types'
import { GeoJsonValidationError, inspectGeoJsonCenterline, previewCenterlineCoordinates } from './alignmentImportHelpers'
import { parseRoadGuardDraftJson, RoadGuardDraftValidationError, type RoadGuardCoordinatesDraft } from './roadGuardDraftImportHelpers'

export interface UseAlignmentImportStateParams {
  onDraftInput?: () => void
  inputScope?: string
  contextReady?: boolean
  roadSectionCount?: number
  engineeringCrs?: number | null
  onRoadGuardDraft?: (draft: RoadGuardCoordinatesDraft | null, preview?: [number, number][]) => boolean | void
  stationOriginKm: number
  splitDistance: number
  roadWidthM: number
  defaultManualText: string
  showToast: (msg: string) => void
  setSegments: (segs: SegmentItem[]) => void
  setSlabs: (slabs: any[]) => void
  setSelectedSegmentId: (id: string | null) => void
  syncMap: (segs: SegmentItem[], selId: string | null, coords?: [number, number][], kmPts?: number[]) => void
  mapRef: React.RefObject<maplibregl.Map | null>
  handleFitBounds: (coords?: [number, number][]) => void
  setSplitDistance: (d: number) => void
  currentCoords: [number, number][]
  setCurrentCoords: (coords: [number, number][]) => void
  currentKmPoints: number[]
  setCurrentKmPoints: (pts: number[]) => void
  importedLengthKm: number
  setImportedLengthKm: (len: number) => void
  onAutoSave?: (coords: [number, number][], kmPoints: number[], segments: SegmentItem[]) => void
}

export function useAlignmentImportState({
  inputScope = '',
  onDraftInput,
  contextReady = false,
  roadSectionCount,
  engineeringCrs,
  onRoadGuardDraft,
  stationOriginKm,
  splitDistance,
  roadWidthM,
  defaultManualText,
  showToast,
  setSegments,
  setSlabs,
  setSelectedSegmentId,
  syncMap,
  mapRef,
  handleFitBounds,
  setSplitDistance,
  currentCoords,
  setCurrentCoords,
  currentKmPoints,
  setCurrentKmPoints,
  importedLengthKm,
  setImportedLengthKm,
  onAutoSave
}: UseAlignmentImportStateParams) {
  const [isImportModalOpen, setImportModalOpen] = useState<boolean>(false)
  const [filePreview, setFilePreview] = useState<{
    draft: RoadGuardCoordinatesDraft | null
    coordinates: [number, number][]
    text: string
    message: string
  } | null>(null)
  const [readMessage, setReadMessage] = useState('')
  const [hasUnverifiedFile, setHasUnverifiedFile] = useState(false)
  const [importTab, setImportTabValue] = useState<'FILE' | 'MANUAL'>('FILE')
  const [manualCoordsText, setManualCoordsText] = useState<string>(defaultManualText)
  const latest = useRef({ onRoadGuardDraft, onDraftInput, showToast })
  latest.current = { onRoadGuardDraft, onDraftInput, showToast }

  const scope = useRef(inputScope), mounted = useRef(true), readAttempt = useRef(0)
  if (scope.current !== inputScope) readAttempt.current++
  scope.current = inputScope
  useEffect(() => {
    mounted.current = true
    setFilePreview(null)
    setReadMessage('')
    setHasUnverifiedFile(false)
    setImportModalOpen(false)
    return () => { mounted.current = false; readAttempt.current++ }
  }, [inputScope])

  const clearStagedImport = () => {
    readAttempt.current++
    setFilePreview(null)
    setReadMessage('')
  }
  const setIsImportModalOpen = (open: boolean) => {
    clearStagedImport()
    setImportModalOpen(open)
  }
  const setImportTab = (tab: typeof importTab) => {
    clearStagedImport()
    setImportTabValue(tab)
  }
  const updateManualImportText = (text: string) => {
    clearStagedImport()
    setManualCoordsText(text)
  }
  const applyImport = (candidate: NonNullable<typeof filePreview>) => {
    const applied = latest.current.onRoadGuardDraft?.(candidate.draft, candidate.coordinates)
    setManualCoordsText(candidate.text)
    setHasUnverifiedFile(true)
    latest.current.onDraftInput?.()
    setReadMessage(candidate.message)
    latest.current.showToast(candidate.message)
    setFilePreview(null)
    if (candidate.coordinates.length >= 2 && latest.current.onRoadGuardDraft && applied !== false) setImportModalOpen(false)
  }
  const processGeoJSONFile = (file: File) => {
    const attempt = ++readAttempt.current, selectedScope = inputScope
    const current = () => mounted.current && attempt === readAttempt.current && scope.current === selectedScope
    setFilePreview(null)
    setReadMessage('Đang đọc tệp...')
    const reader = new FileReader()
    reader.onload = (e) => {
      if (!current()) return
      try {
        const text = e.target?.result
        if (typeof text !== 'string') { const message = 'Không đọc được nội dung văn bản của tệp GeoJSON.'; setReadMessage(message); showToast(message); return }
        let content: any
        try { content = JSON.parse(text) } catch { throw new RoadGuardDraftValidationError('Tệp sai cú pháp JSON.') }
        if (content && typeof content === 'object' && 'sourceKind' in content) {
          const draft = parseRoadGuardDraftJson(text)
          const preview = draft.sourceCrs === 32648 ? previewCenterlineCoordinates(draft.coordinates.map(p => [p.x, p.y]), draft.sourceCrs) : []
          let message = `Đã nạp Draft (${draft.coordinates.length} điểm), chưa lưu/chưa xác nhận.${draft.sourceCrs === 32649 ? ' Chưa hỗ trợ preview EPSG:32649; giữ nguyên bản chỉnh hợp lệ.' : ' Đã chuẩn bị preview từ CRS của tệp.'}`
          if (!contextReady) message += ' Chưa tải được context dự án; chưa đủ điều kiện lưu.'
          else if (engineeringCrs == null) message += ' Dự án chưa thiết lập engineeringUtmSrid; chỉ preview, chưa lưu.'
          else if (draft.sourceCrs !== engineeringCrs) message += ' CRS tệp không khớp CRS dự án; chỉ preview, chưa lưu.'
          if (contextReady && roadSectionCount === 0) message += ' Dự án chưa có road section/version; bản nháp sẽ lưu ở cấp project.'
          setReadMessage('Tệp đã được kiểm tra. Chọn dùng làm bản nhập để tiếp tục.')
          setFilePreview({ draft, coordinates: preview, text: draft.coordinates.map(point => `${point.x}, ${point.y}`).join('\n'), message })
          return
        }
        const inspection = inspectGeoJsonCenterline(text)
        if (inspection.metadata?.axisOrder != null && inspection.metadata.axisOrder !== 'EN' || inspection.metadata?.metresPerUnit != null && inspection.metadata.metresPerUnit !== 1) throw new GeoJsonValidationError('Khai báo trục/đơn vị của tệp chưa hỗ trợ preview; không tự đảo trục hoặc đổi đơn vị.')
        const preview = previewCenterlineCoordinates(inspection.coords, inspection.declaredSrid ?? 4326)
        const message = `Đã đọc tệp, chưa lưu (${inspection.coords.length} điểm). Preview theo ${inspection.declaredSrid ? `EPSG:${inspection.declaredSrid}` : 'GeoJSON RFC7946 [longitude, latitude]'}; chưa được xác minh để lưu hoặc xác nhận tuyến.`
        setReadMessage('GeoJSON đã được kiểm tra. Chọn dùng làm bản nhập để tiếp tục.')
        setFilePreview({ draft: null, coordinates: preview, text: inspection.coords.map(point => point.join(', ')).join('\n'), message })
      } catch (error) {
        const message = (error instanceof GeoJsonValidationError || error instanceof RoadGuardDraftValidationError) && error.message ? error.message : 'Không thể kiểm tra nội dung tệp GeoJSON hoặc RoadGuard Draft. Vui lòng kiểm tra lại tệp.'
        setReadMessage(message); showToast(message)
      }
    }
    reader.onerror = () => { if (current()) { const message = 'Không đọc được tệp GeoJSON. Vui lòng chọn lại tệp và thử lại.'; setReadMessage(message); showToast(message) } }
    reader.onabort = () => { if (current()) { const message = 'Đã hủy đọc tệp GeoJSON. Nội dung chưa được kiểm tra.'; setReadMessage(message); showToast(message) } }
    try { reader.readAsText(file) }
    catch { const message = 'Không đọc được tệp GeoJSON. Vui lòng chọn lại tệp và thử lại.'; setReadMessage(message); showToast(message) }
  }

  const processManualCoordinates = (text: string) => {
    if (text.trimStart().startsWith('{')) {
      processGeoJSONFile(new File([text], 'tim-tuyen.geojson', { type: 'application/geo+json' }))
      return
    }
    updateManualImportText(text)
    onDraftInput?.()
    showToast('Bản nhập được giữ trong form. Chưa xác định CRS/axis/unit và thông số có nguồn; chưa lưu server, chưa tạo phân đoạn hoặc xác nhận tuyến.')
  }

  const handleLoadPreset = (_name: string, _dist: number) => {
    showToast('Không nạp tuyến mẫu. Cần dữ liệu và hệ quy chiếu có nguồn của dự án.')
  }

  return {
    readMessage, hasUnverifiedFile, filePreview,
    applyFilePreview: () => { if (filePreview) applyImport(filePreview) },
    isImportModalOpen,
    setIsImportModalOpen,
    importTab,
    setImportTab,
    manualCoordsText,
    setManualCoordsText,
    updateManualImportText,
    currentCoords,
    setCurrentCoords,
    currentKmPoints,
    setCurrentKmPoints,
    importedLengthKm,
    setImportedLengthKm,
    processGeoJSONFile,
    processManualCoordinates,
    handleLoadPreset
  }
}
