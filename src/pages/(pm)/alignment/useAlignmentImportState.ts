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
  const [readMessage, setReadMessage] = useState('')
  const [readingFile, setReadingFile] = useState(false)
  const pendingFile = useRef<File | null>(null)
  const [hasUnverifiedFile, setHasUnverifiedFile] = useState(false)
  const [importTab, updateImportTab] = useState<'FILE' | 'MANUAL'>('FILE')
  const [manualCoordsText, setManualCoordsText] = useState<string>(defaultManualText)
  const latest = useRef({ onRoadGuardDraft, onDraftInput, showToast })
  latest.current = { onRoadGuardDraft, onDraftInput, showToast }

  const scope = useRef(inputScope), mounted = useRef(true), readAttempt = useRef(0)
  if (scope.current !== inputScope) readAttempt.current++
  scope.current = inputScope
  useEffect(() => { mounted.current = true; setReadMessage(''); setHasUnverifiedFile(false); setReadingFile(false); pendingFile.current = null; return () => { mounted.current = false; readAttempt.current++ } }, [inputScope])
  const setIsImportModalOpen = (open: boolean) => {
    readAttempt.current++ // Closing/cancelling or reopening starts a new modal session.
    pendingFile.current = null
    setReadingFile(false)
    setReadMessage('')
    setImportModalOpen(open)
  }
  const discardImport = () => {
    setIsImportModalOpen(false)
    setManualCoordsText('')
    setReadMessage('')
    setHasUnverifiedFile(false)
  }
  const processGeoJSONFile = (file: File | null) => {
    if (!file) { readAttempt.current++; pendingFile.current = null; setReadingFile(false); setReadMessage(''); return }
    if (pendingFile.current === file) return
    pendingFile.current = file
    const attempt = ++readAttempt.current, selectedScope = inputScope
    const current = () => mounted.current && attempt === readAttempt.current && scope.current === selectedScope
    setReadMessage('')
    setReadingFile(true)
    const finish = (message = '') => {
      if (!current()) return
      pendingFile.current = null
      setReadingFile(false)
      setReadMessage(message)
    }
    const apply = (draft: RoadGuardCoordinatesDraft | null, preview: [number, number][], coordinatesText: string) => {
      if (preview.length < 2 || latest.current.onRoadGuardDraft?.(draft, preview) !== true) {
        throw new GeoJsonValidationError('Không thể hiển thị tim tuyến từ tệp này.')
      }
      setManualCoordsText(coordinatesText)
      setHasUnverifiedFile(true)
      latest.current.onDraftInput?.()
      finish()
      setImportModalOpen(false)
      latest.current.showToast('Đã nhập tim tuyến')
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      if (!current()) return
      try {
        const text = e.target?.result
        if (typeof text !== 'string') throw new GeoJsonValidationError('Không đọc được nội dung văn bản của tệp.')
        let content: any
        try { content = JSON.parse(text) } catch { throw new RoadGuardDraftValidationError('Tệp sai cú pháp JSON.') }
        if (content && typeof content === 'object' && 'sourceKind' in content) {
          const draft = parseRoadGuardDraftJson(text)
          const preview = previewCenterlineCoordinates(draft.coordinates.map(p => [p.x, p.y]), draft.sourceCrs)
          apply(draft, preview, draft.coordinates.map(point => `${point.x}, ${point.y}`).join('\n'))
          return
        }
        const inspection = inspectGeoJsonCenterline(text)
        if (inspection.metadata?.axisOrder != null && inspection.metadata.axisOrder !== 'EN' || inspection.metadata?.metresPerUnit != null && inspection.metadata.metresPerUnit !== 1) throw new GeoJsonValidationError('Khai báo trục/đơn vị của tệp chưa hỗ trợ preview; không tự đảo trục hoặc đổi đơn vị.')
        const preview = previewCenterlineCoordinates(inspection.coords, inspection.declaredSrid ?? 4326)
        apply(null, preview, inspection.coords.map(point => point.join(', ')).join('\n'))
      } catch (error) {
        const message = (error instanceof GeoJsonValidationError || error instanceof RoadGuardDraftValidationError) && error.message ? error.message : 'Không thể kiểm tra nội dung tệp GeoJSON hoặc RoadGuard Draft. Vui lòng kiểm tra lại tệp.'
        finish(message)
      }
    }
    reader.onerror = () => finish('Không đọc được tệp. Vui lòng chọn lại.')
    reader.onabort = () => finish('Đã hủy đọc tệp.')
    try { reader.readAsText(file) }
    catch { finish('Không đọc được tệp. Vui lòng chọn lại.') }
  }

  const processManualCoordinates = (text: string) => {
    setManualCoordsText(text); onDraftInput?.()
    showToast('Bản nhập được giữ trong form. Chưa xác định CRS/axis/unit và thông số có nguồn; chưa lưu server, chưa tạo phân đoạn hoặc xác nhận tuyến.')
  }

  const handleLoadPreset = (_name: string, _dist: number) => {
    showToast('Không nạp tuyến mẫu. Cần dữ liệu và hệ quy chiếu có nguồn của dự án.')
  }

  return {
    readMessage, readingFile, hasUnverifiedFile, discardImport,
    isImportModalOpen,
    setIsImportModalOpen,
    importTab,
    setImportTab: (tab: 'FILE' | 'MANUAL') => {
      if (tab === importTab) return
      processGeoJSONFile(null)
      updateImportTab(tab)
    },
    manualCoordsText,
    setManualCoordsText,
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
