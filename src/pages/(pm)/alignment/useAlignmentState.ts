import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import * as maplibregl from 'maplibre-gl'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { RoleCode } from '../../../types/enums'
import { SegmentItem, AssignedProjectOption } from './types'
import {
  checkAndEnrichSegmentsContinuity
} from './alignmentGeometryHelpers'
import { computeSplitSegmentPair, computeAutoSplitSegments, checkMainlineSegmentsContinuity } from './alignmentSplitHelpers'
import { prepareBranchPreview } from './alignmentBranchHelpers'
import { coordinateDraftInput, useGeometryDraftWorkflow } from './useGeometryDraftWorkflow'
import { useGeometryReadModel } from './useGeometryReadModel'
import { useAlignmentMapState } from './useAlignmentMapState'
import { useAlignmentSegmentsState } from './useAlignmentSegmentsState'
import { useAlignmentImportState } from './useAlignmentImportState'
import { sameCoordinateDraftContent, restoreCoordinateDraft, type CoordinateDraftSource } from './roadGuardDraftImportHelpers'
import { previewCenterlineCoordinates } from './alignmentImportHelpers'
import { initialPavementStripWidth, planMainlinePavement } from './alignmentPavementHelpers'
import { confirmedGeometryDisplay } from './confirmedGeometryDisplay'
import { fitServerCoordinates } from './alignmentSelection'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { usePavementWorkflow } from './usePavementWorkflow'
import { useAsBuiltMapEditing } from './useAsBuiltMapEditing'
import { useSegmentSetWorkflow } from './useSegmentSetWorkflow'

export function useAlignmentState() {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const navigate = useNavigate()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR

  const [assignedProjects, setAssignedProjects] = useState<AssignedProjectOption[]>([])

  // Lấy dự án từ URL (nếu có: /pm/projects/:id/alignment hoặc /sup/projects/:id/alignment)
  const { id: urlProjectId } = useParams<{ id?: string }>()
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    return urlProjectId || ''
  })

  const activeProject = useMemo(() => {
    return (
      assignedProjects.find((p) => p.id === selectedProjectId || p.code === selectedProjectId) ||
      {
        id: selectedProjectId || '',
        code: '',
        name: 'Chưa có dự án',
        stationOriginText: 'Chưa xác định',
        stationOriginKm: Number.NaN,
        endKm: Number.NaN,
        crs: 'Chưa xác định',
        lengthKm: 0.0,
        defaultCoords: [],
        defaultKmPoints: [],
        defaultSegments: [],
        defaultManualText: '',
        defaultBranches: []
      }
    )
  }, [assignedProjects, selectedProjectId])

  // Trạng thái tim tuyến: 'DRAFT' | 'PENDING_APPROVAL' | 'CONFIRMED'
  const [alignmentStatus, setAlignmentStatus] = useState<'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'>('DRAFT')

  // Hàm nạp gói tim tuyến chính thức trực tiếp từ CSDL Backend Candidate3 (API-104)
  const geometryRead = useGeometryReadModel(selectedProjectId)
  const scopeKey = `${authEpoch}@${user?.id || ''}:${selectedProjectId}:${geometryRead.draftId}:${geometryRead.roadReference}:${geometryRead.versionReference}${geometryRead.newSectionDraft?':new:'+geometryRead.newSectionDraft:''}`
  const [editorScope, setEditorScope] = useState(scopeKey)
  const currentScope = useRef(scopeKey); currentScope.current = scopeKey
  const branchGeneration = useRef(0), branchVersion = branchGeneration.current
  const editorDraft = useRef('')
  const confirmedGeometryScope = useRef('')
  const lastFocusedRoute = useRef('')
  const pendingConfirmedPavement = useRef<{ key: string; value: { stripWidthMeters: number | string; slabLengthM: number | string; slabThicknessCm: number | string; contractionSpacingM: number | string; expansionSpacingM: number | string; expansionGapMm: number | string; syncJointWithSlab: boolean } } | null>(null)
  const [fileDraft, setFileDraft] = useState<CoordinateDraftSource | null>(null)
  const appliedFileDraft = useRef<CoordinateDraftSource | null>(null)
  const [filePreviewCoords, setFilePreviewCoords] = useState<[number, number][] | null>(null)
  useEffect(() => {
    setAssignedProjects(geometryRead.projects.map(project => ({id:project.projectId,code:project.projectCode,name:project.name,defaultCoords:[],defaultKmPoints:[],defaultSegments:[],stationOriginKm:Number.NaN,stationOriginText:'Chưa cập nhật',endKm:Number.NaN,lengthKm:Number.NaN,crs:'Chưa xác định',defaultManualText:''})))
    if (geometryRead.error) showToast(geometryRead.error)
  }, [geometryRead.projects, geometryRead.error])
  const resetEditor = (preservePavement = false) => {
    const pavement = preservePavement ? { stripWidthMeters, slabLengthM, slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm, syncJointWithSlab } : null
    setCurrentCoords([]); setCurrentKmPoints([]); setImportedLengthKm(0)
    segmentsState.setSegments([]); segmentsState.setSlabs([]); setBranches([])
    segmentsState.setEditingSegment(null); segmentsState.setSplitModalSegment(null); segmentsState.setIsAddSegmentModalOpen(false)
    segmentsState.setSelectedSegmentId(null); segmentsState.setSplitDistance(Number.NaN)
    segmentsState.setNewSegForm(old => ({ ...old, code: '', startKm: Number.NaN, endKm: Number.NaN, roadWidthM: Number.NaN, laneCount: Number.NaN, surfaceMaterial: '' }))
    setSelectedTargetType('MAINLINE'); setIsAddBranchModalOpen(false)
    setAlignmentStatus('DRAFT')
    setStripWidthMeters(Number.NaN); setSlabLengthM(Number.NaN); setSlabThicknessCm(Number.NaN); setContractionSpacingM(Number.NaN); setExpansionSpacingM(Number.NaN); setExpansionGapMm(Number.NaN)
    segmentsState.setCustomSplitKm(Number.NaN); segmentsState.setSplitSortOrder('asc')
    setSyncJointWithSlab(true)
    if (pavement) {
      setStripWidthMeters(pavement.stripWidthMeters); setSlabLengthM(pavement.slabLengthM); setSlabThicknessCm(pavement.slabThicknessCm)
      setContractionSpacingM(pavement.contractionSpacingM); setExpansionSpacingM(pavement.expansionSpacingM); setExpansionGapMm(pavement.expansionGapMm); setSyncJointWithSlab(pavement.syncJointWithSlab)
    }
    setLocalDraftDirty(false); setLocalWidthsDirty(false)
    setFileDraft(null)
    setFilePreviewCoords(null)
    branchDistances.current.clear()
    branchGeneration.current++
  }

  useEffect(() => {
    const draft = geometryRead.draft?.data
    const draftStatus = draft?.id === geometryRead.draftId && draft.projectId === selectedProjectId ? draft.status : undefined
    const geometry = geometryRead.geometry?.projectId === selectedProjectId &&
      (!geometryRead.draftId || geometryRead.geometry.sourceDraftId === geometryRead.draftId) &&
      (!geometryRead.versionReference || geometryRead.geometry.routeVersionId === geometryRead.versionReference) &&
      (!geometryRead.roadReference || geometryRead.geometry.roadSectionId === geometryRead.roadReference) ? geometryRead.geometry : null
    if (localDraftDirty && draftStatus !== 'CONFIRMED' && draftStatus !== 'SUBMITTED') return
    setAlignmentStatus(draftStatus === 'REJECTED' ? 'REJECTED' : draftStatus === 'SUBMITTED' ? 'SUBMITTED' : draftStatus === 'CONFIRMED' || !['DRAFT','REJECTED'].includes(draftStatus || '') && geometry?.sourceDraftId && geometry.approvedAt && geometry.approvedBy && geometry.metadataStatus === 'COMPLETE' ? 'CONFIRMED' : 'DRAFT')
    if (draftStatus === 'SUBMITTED') return // The draft preview owns the map until confirmed geometry exists.
    setCurrentCoords([]); setCurrentKmPoints([]); setImportedLengthKm(0)
    if (geometry) {
      const restored = confirmedGeometryDisplay(geometry)
      setImportedLengthKm(restored.lengthKm); setCurrentCoords(restored.coordinates); setCurrentKmPoints(restored.kmPoints)
      const scope = `${selectedProjectId}:${geometry.roadSectionId}:${geometry.routeVersionId}:${JSON.stringify(geometry.widthProfile || [])}`
      const pendingKey = `${authEpoch}@${user?.id || ''}:${selectedProjectId}:${geometry.sourceDraftId || ''}:${geometry.roadSectionId}:${geometry.routeVersionId}`
      const pendingPavement = pendingConfirmedPavement.current?.key === pendingKey ? pendingConfirmedPavement.current.value : null
      if (pendingPavement && geometryRead.draft?.data.status === 'CONFIRMED' && geometryRead.draft.data.id === geometryRead.draftId && geometryRead.draft.data.projectId === selectedProjectId && geometryRead.draft.data.roadSectionId === geometry.roadSectionId && geometry.sourceDraftId === geometryRead.draftId && geometry.roadSectionId === geometryRead.roadReference && geometry.routeVersionId === geometryRead.versionReference) {
        setStripWidthMeters(pendingPavement.stripWidthMeters); setSlabLengthM(pendingPavement.slabLengthM); setSlabThicknessCm(pendingPavement.slabThicknessCm)
        setContractionSpacingM(pendingPavement.contractionSpacingM); setExpansionSpacingM(pendingPavement.expansionSpacingM); setExpansionGapMm(pendingPavement.expansionGapMm); setSyncJointWithSlab(pendingPavement.syncJointWithSlab)
        pendingConfirmedPavement.current = null
      }
      if (!localDraftDirty && confirmedGeometryScope.current !== scope && Array.isArray(geometry.widthProfile) && Number.isFinite(geometry.stationOriginMeters)) {
        confirmedGeometryScope.current = scope
        segmentsState.setSegments(geometry.widthProfile.map((width, index) => ({
          id: `confirmed-width-${scope}-${index}`, code: `Khoảng bề rộng ${index + 1}`,
          startKm: (geometry.stationOriginMeters! + width.fromOffsetMeters) / 1000,
          endKm: (geometry.stationOriginMeters! + width.toOffsetMeters) / 1000,
          lengthKm: (width.toOffsetMeters - width.fromOffsetMeters) / 1000, roadWidthM: width.widthMeters,
          laneCount: Number.NaN, surfaceMaterial: '', status: 'VALID', statusText: geometry.approvedAt && geometry.approvedBy ? 'HÌNH HỌC ĐÃ XÁC NHẬN' : 'HÌNH HỌC SERVER — CHƯA ĐỦ XÁC NHẬN', color: '#F97316'
        })))
      }
      if (restored.warnings.length) showToast(restored.warnings.join(' '))
      const routeKey = `${authEpoch}:${selectedProjectId}:${geometry.roadSectionId}:${geometry.routeVersionId}`
      const map = mapState.mapRef.current
      if (!localDraftDirty && map && restored.coordinates.length >= 2 && lastFocusedRoute.current !== routeKey) {
        const focusRoute = () => {
          if (fitServerCoordinates(map, restored.coordinates)) lastFocusedRoute.current = routeKey
        }
        if (hasMapBaseStyle(mapState.mapRef.current)) focusRoute()
        else {
          map.once('style.load', focusRoute)
          return () => { map.off('style.load', focusRoute) }
        }
      }
    } else if (!geometryRead.roadReference || !geometryRead.versionReference) {
      confirmedGeometryScope.current = ''
      lastFocusedRoute.current = ''
    }
  }, [geometryRead.geometry, geometryRead.draft?.data.status, geometryRead.draftId, geometryRead.roadReference, geometryRead.versionReference, selectedProjectId])

  // Trạng thái các Tab quản lý bên phải: 'SEGMENTS' | 'WIDTH_PROFILE' | 'SLABS'
  const [pavementWidthRevision, setPavementWidthRevision] = useState(0)
  const [pavementEditRevision, setPavementEditRevision] = useState(0)
  const [localDraftDirty, setLocalDraftDirty] = useState(false)
  const [localWidthsDirty, setLocalWidthsDirty] = useState(false)
  const markLocalDraft = () => setLocalDraftDirty(true)
  const markWidthDraft = () => { setPavementWidthRevision(n => n + 1); setPavementEditRevision(n => n + 1); setLocalDraftDirty(true); if (selectedTargetType === 'MAINLINE') setLocalWidthsDirty(true) }
  const [rightTab, setRightTab] = useState<'SEGMENTS' | 'WIDTH_PROFILE' | 'SLABS'>('SEGMENTS')

  // Cấu hình Kích thước tấm BTXM & Khe co giãn / Khe giãn nở
  const [stripWidthMeters, setStripWidthMeters] = useState<number | string>(Number.NaN)
  const [slabLengthM, setSlabLengthM] = useState<number | string>(Number.NaN)
  const [slabThicknessCm, setSlabThicknessCm] = useState<number | string>(Number.NaN)
  const [contractionSpacingM, setContractionSpacingM] = useState<number | string>(Number.NaN)
  const [expansionSpacingM, setExpansionSpacingM] = useState<number | string>(Number.NaN)
  const [expansionGapMm, setExpansionGapMm] = useState<number | string>(Number.NaN)
  const [syncJointWithSlab, setSyncJointWithSlab] = useState<boolean>(true)

  // Quản lý Tuyến nhánh (Branch Alignment)
  // Nếu là Giám sát (Supervisor) mà trạng thái dự án là DRAFT (PM chưa trình duyệt), Giám sát xem như chưa có tuyến
  const [branches, setBranches] = useState<any[]>([])
  const [selectedTargetType, setSelectedTargetType] = useState<'MAINLINE' | string>('MAINLINE')
  const [isAddBranchModalOpen, setIsAddBranchModalOpen] = useState<boolean>(false)
  const branchDistances = useRef(new Map<string, number>())
  const branchEditor = useRef({ branches, selectedTargetType })
  branchEditor.current = { branches, selectedTargetType }

  const roadWidthM = Number.NaN

  // Toast feedback
  const showToast = useCallback((msg: string) => {
    useToastStore.getState().info(msg)
  }, [])
  const setToastMessage = useCallback((msg: string | null) => {
    if (msg) useToastStore.getState().info(msg)
    else useToastStore.getState().dismiss()
  }, [])

  // State tọa độ tim tuyến và mốc lý trình đồng bộ toàn cục
  const [currentCoords, setCurrentCoords] = useState<[number, number][]>([])
  const [currentKmPoints, setCurrentKmPoints] = useState<number[]>([])
  const [importedLengthKm, setImportedLengthKm] = useState<number>(0)

  // Tính tổng quãng đường: Trục chính + Các tuyến nhánh phụ
  const branchesTotalLengthKm = useMemo(() => {
    return branches.reduce((sum, branch) => sum + (Number.isFinite(branch.lengthKm) ? branch.lengthKm : 0), 0)
  }, [branches])

  const totalProjectLengthKm = useMemo(() => {
    return importedLengthKm + branchesTotalLengthKm
  }, [importedLengthKm, branchesTotalLengthKm])

  const commitBranches = (updated: any[], selection: string | null = segmentsState.selectedSegmentId) => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion) return
    branchEditor.current.branches = updated; setBranches(updated); markLocalDraft()
    mapState.syncMap(segmentsState.segments, selectedTargetType !== 'MAINLINE' && selection === 'ALL' ? selectedTargetType : selection, currentCoords, currentKmPoints, updated)
  }
  const handleAddBranch = (input: any) => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion) return
    try {
      if (branchEditor.current.branches.some(branch => branch.id === input.id)) throw new Error('ID nhánh cục bộ đã tồn tại.')
      const branch = prepareBranchPreview(input, currentCoords, currentKmPoints)
      commitBranches([...branchEditor.current.branches, branch], branch.segments[0].id)
      selectAlignmentTarget(branch.id)
      showToast('Đã thêm nhánh từ hình học nguồn; lý trình nối chỉ là tham chiếu, chưa lưu/xác nhận.')
    } catch (error) { showToast(error instanceof Error ? error.message : 'Dữ liệu nhánh không hợp lệ.') }
  }

  // Hook 1: Segments & Slabs State
  const initialSegments: SegmentItem[] = []

  const segmentsState = useAlignmentSegmentsState({
    initialSegments,
    stationOriginKm: fileDraft ? fileDraft.stationOriginMeters / 1000 : geometryRead.draft?.data.stationOriginMeters !== undefined ? geometryRead.draft.data.stationOriginMeters / 1000 : Number.NaN,
    currentKmPoints,
    currentCoords,
    importedLengthKm,
    roadWidthM,
    showToast: message => showToast(`${message} — bản chỉnh cục bộ, chưa lưu máy chủ.`),
    syncMap: (...args) => mapState.syncMap(...args),
    mapRef: { get current() { return mapState.mapRef.current } },
    popupRef: { get current() { return mapState.popupRef.current } },
    handleFitBounds: () => mapState.handleFitBounds()
  })
  // Tự động tính toán lại danh sách tấm Slab khi thay đổi chiều dài L, chiều dày hoặc phân đoạn mặt đường
  useEffect(() => {
    const plan = planMainlinePavement(segmentsState.segments, { stripWidthMeters, slabLenM: slabLengthM, thicknessCm: slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm })
    segmentsState.setSlabs(plan.slabs)
  }, [stripWidthMeters, slabLengthM, slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm, segmentsState.segments, rightTab, currentCoords, currentKmPoints])

  // Refs theo dõi danh sách tuyến nhánh và phân đoạn mới nhất để tránh stale closure khi click trên map
  const branchesRef = useRef<any[]>(branches)
  useEffect(() => {
    branchesRef.current = branches
  }, [branches])

  const segmentsRef = useRef<SegmentItem[]>(segmentsState.segments)
  useEffect(() => {
    segmentsRef.current = segmentsState.segments
  }, [segmentsState.segments])

  const onSelectSegmentRef = useRef<((id: string, branchId?: string, feature?: any) => void) | null>(null)

  const handleSelectSegmentFromMap = (segId: string, branchId?: string, _feature?: any) => {
    pavementWorkflow.asBuilt.selectFeature(_feature)
    const allBranches = branchesRef.current || []
    const allSegs = segmentsRef.current || []

    // 1. Kiểm tra xem có thuộc Tuyến Nhánh nào không
    let matchedBranch = null
    if (branchId) {
      matchedBranch = allBranches.find((b) => b.id === branchId)
    }
    if (!matchedBranch && segId) {
      matchedBranch = allBranches.find(
        (b) => b.id === segId || (b.segments && b.segments.some((s: any) => s.id === segId))
      )
    }

    if (matchedBranch) {
      // Tự động chuyển đổi tượng Tuyến sang Tuyến Nhánh này
      setSelectedTargetType(matchedBranch.id)

      // Tìm phân đoạn con trong tuyến nhánh
      const branchSegs = matchedBranch.segments || []
      const matchedBranchSeg = branchSegs.find((s: any) => s.id === segId)
      if (matchedBranchSeg) {
        segmentsState.setSelectedSegmentId(matchedBranchSeg.id)
      } else if (branchSegs.length > 0) {
        segmentsState.setSelectedSegmentId(branchSegs[0].id)
      } else {
        segmentsState.setSelectedSegmentId(matchedBranch.id)
      }
      return
    }

    // 2. Nếu thuộc Trục Chính
    setSelectedTargetType('MAINLINE')
    const matchedMainlineSeg = allSegs.find((s) => s.id === segId)
    if (matchedMainlineSeg) {
      segmentsState.setSelectedSegmentId(matchedMainlineSeg.id)
    } else {
      // Tìm tương đối theo prefix (ví dụ seg-1, seg-2)
      const looseMatch = allSegs.find((s) => segId.startsWith(s.id) || s.id.startsWith(segId))
      if (looseMatch) {
        segmentsState.setSelectedSegmentId(looseMatch.id)
      } else {
        segmentsState.setSelectedSegmentId(segId)
      }
    }
  }

  useEffect(() => {
    onSelectSegmentRef.current = handleSelectSegmentFromMap
  })

  const pavementGeometry = geometryRead.geometry?.projectId === selectedProjectId &&
    geometryRead.geometry.roadSectionId === geometryRead.roadReference && geometryRead.geometry.routeVersionId === geometryRead.versionReference &&
    (!geometryRead.draftId || geometryRead.geometry.sourceDraftId === geometryRead.draftId) ? geometryRead.geometry : null
  const pavementOrigin = pavementGeometry ? pavementGeometry.stationOriginMeters : fileDraft?.stationOriginMeters ?? geometryRead.draft?.data.stationOriginMeters
  const pavementWorkflow = usePavementWorkflow(selectedProjectId, geometryRead.roadReference || geometryRead.draft?.data.roadSectionId || '',
    { stripWidthMeters, slabLengthM, slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm },
    !localWidthsDirty && pavementGeometry && Number.isFinite(pavementOrigin) ? pavementGeometry.widthProfile || [] : !pavementGeometry && fileDraft && !localWidthsDirty ? fileDraft.widthProfile : [...segmentsState.segments].sort((a, b) => a.startKm - b.startKm).map(segment => ({
      fromOffsetMeters: Number.isFinite(pavementOrigin) ? segment.startKm * 1000 - pavementOrigin! : Number.NaN,
      toOffsetMeters: Number.isFinite(pavementOrigin) ? segment.endKm * 1000 - pavementOrigin! : Number.NaN, widthMeters: segment.roadWidthM
    })), localWidthsDirty, selectedTargetType === 'MAINLINE',
    (layout, keepSlabEdits) => {
      if (!keepSlabEdits) {
        pendingConfirmedPavement.current = null
        setStripWidthMeters(layout?.stripWidthMeters ?? Number.NaN)
        setSlabLengthM(layout?.slabLengthMeters ?? Number.NaN)
        setSlabThicknessCm(layout?.slabThicknessCentimeters ?? Number.NaN)
      }
      setContractionSpacingM(layout?.contractionJointSpacingMeters ?? Number.NaN)
      setExpansionSpacingM(layout?.expansionJointSpacingMeters ?? Number.NaN)
      setExpansionGapMm(layout?.expansionJointGapMillimeters ?? Number.NaN)
    }, showToast, pavementEditRevision, pavementWidthRevision)
  const initialStripWidth = !isSupervisor && selectedTargetType === 'MAINLINE' && !localWidthsDirty &&
    pavementWorkflow.newLayoutReady && pavementGeometry?.metadataStatus === 'COMPLETE' &&
    !!pavementGeometry.approvedBy && Number.isFinite(Date.parse(pavementGeometry.approvedAt || ''))
    ? initialPavementStripWidth(pavementGeometry.widthProfile ?? [], pavementGeometry.lengthMeters) : null
  useEffect(() => {
    if (typeof initialStripWidth === 'number') {
      setStripWidthMeters(current => Number.isNaN(current) ? initialStripWidth : current)
    }
  }, [initialStripWidth])

  const isMainline = selectedTargetType === 'MAINLINE'
  const currentBranch = useMemo(() => {
    return branches.find((b) => b.id === selectedTargetType) || null
  }, [branches, selectedTargetType])
  const activeSplitDistance = isMainline ? segmentsState.splitDistance : currentBranch?.splitDistance ?? Number.NaN
  const segmentWorkflow = useSegmentSetWorkflow(selectedProjectId, geometryRead.roadReference, geometryRead.versionReference,
    geometryRead.geometry, isMainline, activeSplitDistance, segmentsState.setSplitDistance, showToast, pavementWorkflow.refreshPublication)
  const segmentRows = isMainline && rightTab === 'SEGMENTS' ? segmentWorkflow.display : null
  const selectedSegmentId = segmentsState.selectedSegmentId
  const selectedServerRowMissing = !!segmentRows && selectedSegmentId !== 'ALL' && !segmentRows.some(segment => segment.id === selectedSegmentId)
  useEffect(() => {
    if (selectedServerRowMissing) segmentsState.setSelectedSegmentId('ALL')
  }, [selectedServerRowMissing])

  const mapSegments = useMemo(() => {
    const rows = segmentRows || pavementWorkflow.previewBase?.segments || segmentsState.segments
    const geometry = geometryRead.geometry
    if (!isMainline || !rows.length || !geometry?.widthProfile?.length || geometry.roadSectionId !== geometryRead.roadReference ||
      geometry.routeVersionId !== geometryRead.versionReference || geometry.projectId !== selectedProjectId) return rows
    const renderWidths = geometry.widthProfile.map(width => ({
      fromM: width.fromOffsetMeters, toM: width.toOffsetMeters, widthM: width.widthMeters,
    }))
    return [{ ...rows[0], renderWidths }, ...rows.slice(1)]
  }, [segmentRows, pavementWorkflow.previewBase, segmentsState.segments, geometryRead.geometry,
    geometryRead.roadReference, geometryRead.versionReference, selectedProjectId, isMainline])

  // Hook 2: Map State & Interactions
  const mapState = useAlignmentMapState({
    segments: mapSegments,
    savedPavement: pavementWorkflow.display?.preview,
    currentCoords: !segmentRows && pavementWorkflow.previewBase ? pavementWorkflow.display ? pavementWorkflow.previewBase.coordinates : pavementWorkflow.previewBase.previewCoordinates : currentCoords,
    currentKmPoints: !segmentRows && pavementWorkflow.previewBase ? pavementWorkflow.previewBase.kmPoints : currentKmPoints,
    selectedSegmentId: selectedServerRowMissing ? 'ALL'
      : !segmentRows && pavementWorkflow.previewBase && !pavementWorkflow.previewBase.segments.some(segment => segment.id === selectedSegmentId) ? 'ALL'
      : !isMainline && selectedSegmentId === 'ALL' ? selectedTargetType : selectedSegmentId,
    setSelectedSegmentId: (id: string | null) => {
      if (id) {
        handleSelectSegmentFromMap(id)
      } else {
        segmentsState.setSelectedSegmentId(null)
      }
    },
    showToast,
    stripWidthMeters,
    slabLengthM,
    slabThicknessCm,
    contractionSpacingM,
    expansionSpacingM,
    expansionGapMm,
    initialCoords: activeProject.defaultCoords,
    initialStationText: activeProject.stationOriginText,
    fitOnStyleLoad: !geometryRead.geometry,
    branches,
    onSelectSegmentRef
  })

  useAsBuiltMapEditing(mapState.mapRef, pavementWorkflow.asBuilt)

  // Hook 3: Import State
  const importState = useAlignmentImportState({
    inputScope: `${authEpoch}@${user?.id || ''}:${selectedProjectId}:${geometryRead.draftId}`,
    onDraftInput: markLocalDraft,
    contextReady: geometryRead.context?.projectId === selectedProjectId,
    roadSectionCount: geometryRead.context?.projectId === selectedProjectId ? geometryRead.context.roadSections.length : undefined,
    engineeringCrs: geometryRead.context?.projectId === selectedProjectId ? geometryRead.context.engineeringUtmSrid : null,
    onRoadGuardDraft: (draft, preview) => {
      // Applying a checked file is independent of project prerequisites for saving.
      resetEditor()
      setFileDraft(draft)
      setFilePreviewCoords(preview || [])
      draftWorkflow.setForm(old => ({ ...old, profileId: '', origin: '', reason: '', surveyWidth: '', widths: '' }))
      if (draft) setRightTab('WIDTH_PROFILE')
      else setImportedLengthKm(Number.NaN)
      return !!preview && preview.length >= 2
    },
    stationOriginKm: activeProject.stationOriginKm,
    splitDistance: segmentsState.splitDistance,
    roadWidthM,
    defaultManualText: activeProject.defaultManualText,
    showToast,
    setSegments: segmentsState.setSegments,
    setSlabs: segmentsState.setSlabs,
    setSelectedSegmentId: segmentsState.setSelectedSegmentId,
    syncMap: (segs, selId, coords, kmPts) => mapState.syncMap(segs, selId, coords, kmPts, branches),
    mapRef: mapState.mapRef,
    handleFitBounds: (c) => mapState.handleFitBounds(c),
    setSplitDistance: segmentsState.setSplitDistance,
    currentCoords,
    setCurrentCoords,
    currentKmPoints,
    setCurrentKmPoints,
    importedLengthKm,
    setImportedLengthKm,

  })

  // Sidebar values are authoritative; preserve exact source offsets when only width changed.
  const editedFileDraft = fileDraft ? { ...fileDraft, widthProfile: [...segmentsState.segments].sort((a, b) => a.startKm - b.startKm).map(segment => {
    const origin = fileDraft.stationOriginMeters
    const originalFrom = fileDraft.widthProfile.find(width => segment.startKm === (origin + width.fromOffsetMeters) / 1000)
    const originalTo = fileDraft.widthProfile.find(width => segment.endKm === (origin + width.toOffsetMeters) / 1000)
    return {
      fromOffsetMeters: originalFrom ? originalFrom.fromOffsetMeters : segment.startKm * 1000 - origin,
      toOffsetMeters: originalTo ? originalTo.toOffsetMeters : segment.endKm * 1000 - origin,
      widthMeters: segment.roadWidthM
    }
  }) } : null
  const draftWorkflow = useGeometryDraftWorkflow(selectedProjectId, geometryRead, importState.manualCoordsText, importState.setManualCoordsText, showToast, importState.hasUnverifiedFile, editorScope === scopeKey ? editedFileDraft : null)

  let draftContentSaved = false
  const savedDraft = geometryRead.draft?.data
  if (['DRAFT','REJECTED'].includes(savedDraft?.status || '') && savedDraft?.id === geometryRead.draftId && savedDraft?.projectId === selectedProjectId && geometryRead.draft?.etag === `"${savedDraft.version}"` && editorScope === scopeKey) {
    try { draftContentSaved = sameCoordinateDraftContent(coordinateDraftInput(draftWorkflow.form, importState.manualCoordsText, geometryRead, editedFileDraft, false), savedDraft) }
    catch { /* Invalid or unverified local input is never marked saved. */ }
  }

  useEffect(() => {
    if (!fileDraft || editorScope !== scopeKey) return
    if (appliedFileDraft.current === fileDraft && localDraftDirty && !['CONFIRMED','SUBMITTED'].includes(geometryRead.draft?.data.status || '')) return
    appliedFileDraft.current = fileDraft
    const confirmedDraft = geometryRead.draft?.data
    const confirmedGeometry = geometryRead.geometry
    if (confirmedDraft?.projectId === selectedProjectId && confirmedDraft.status === 'SUBMITTED') return
    if (confirmedDraft?.projectId === selectedProjectId && confirmedDraft.status === 'CONFIRMED' &&
      confirmedDraft.id === geometryRead.draftId && confirmedGeometry?.projectId === selectedProjectId &&
      confirmedGeometry.sourceDraftId === confirmedDraft.id &&
      (!geometryRead.roadReference || confirmedGeometry.roadSectionId === geometryRead.roadReference) &&
      (!geometryRead.versionReference || confirmedGeometry.routeVersionId === geometryRead.versionReference)) return
    const origin = fileDraft.stationOriginMeters
    draftWorkflow.setForm(old => ({ ...old, origin: String(origin), reason: fileDraft.changeReason ?? old.reason,
      surveyWidth: String(fileDraft.surveyWidthMeters),
      widths: localWidthsDirty ? old.widths : fileDraft.widthProfile.map(width => `${width.fromOffsetMeters}, ${width.toOffsetMeters}, ${width.widthMeters}`).join('\n') }))
    importState.setManualCoordsText(fileDraft.coordinates.map(point => `${point.x}, ${point.y}`).join('\n'))
    setAlignmentStatus(confirmedDraft?.status === 'REJECTED' ? 'REJECTED' : 'DRAFT')
    let length = 0
    for (let i = 1; i < fileDraft.coordinates.length; i++) {
      const a = fileDraft.coordinates[i - 1], b = fileDraft.coordinates[i]
      length += Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
    }
    setImportedLengthKm(length / 1000)
    if (!localWidthsDirty) segmentsState.setSegments(fileDraft.widthProfile.map((width, index) => ({
      id: `file-width-${index}`, code: `Khoảng bề rộng ${index + 1}`,
      startKm: (origin + width.fromOffsetMeters) / 1000, endKm: (origin + width.toOffsetMeters) / 1000,
      lengthKm: (width.toOffsetMeters - width.fromOffsetMeters) / 1000, roadWidthM: width.widthMeters,
      laneCount: Number.NaN, surfaceMaterial: '', status: 'VALID', statusText: 'BẢN CHỈNH CHƯA LƯU', color: '#F97316'
    })))
  }, [fileDraft, geometryRead.draft, geometryRead.geometry])

  // Display coordinates only; engineering coordinates/length/profile remain authoritative.
  useEffect(() => {
    if (!filePreviewCoords || editorScope !== scopeKey) return
    let offset = 0
    const kmPoints = fileDraft?.coordinates.map((point, index) => {
      if (index) { const previous = fileDraft.coordinates[index - 1]; offset += Math.sqrt((point.x - previous.x) ** 2 + (point.y - previous.y) ** 2) }
      return (fileDraft.stationOriginMeters + offset) / 1000
    }) || []
    setCurrentCoords(filePreviewCoords); setCurrentKmPoints(filePreviewCoords.length ? kmPoints : [])
    if (!segmentsState.selectedSegmentId || segmentsState.selectedSegmentId === 'ALL') {
      mapState.handleFitBounds(filePreviewCoords)
    }
  }, [filePreviewCoords, fileDraft, scopeKey])

  // Reset this hook before children can render the new draft with the previous draft's edits.
  if (editorScope !== scopeKey) {
    const draftScope = `${authEpoch}@${user?.id || ''}:${selectedProjectId}:${geometryRead.draftId}::`
    const targetPendingKey = `${authEpoch}@${user?.id || ''}:${selectedProjectId}:${geometryRead.draftId || ''}:${geometryRead.roadReference}:${geometryRead.versionReference}`
    if (pendingConfirmedPavement.current && pendingConfirmedPavement.current.key !== targetPendingKey) pendingConfirmedPavement.current = null
    // Source identity must already belong to this draft. An unbound editor has no
    // receipt identity here, so opening a newly discovered draft cannot borrow it.
    if (geometryRead.draftId && editorScope === draftScope && geometryRead.roadReference && geometryRead.versionReference) {
      pendingConfirmedPavement.current = { key: targetPendingKey, value: { stripWidthMeters, slabLengthM, slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm, syncJointWithSlab } }
    }
    setEditorScope(scopeKey)
    editorDraft.current = ''
    confirmedGeometryScope.current = ''
    resetEditor(false)
    importState.setManualCoordsText('')
    setToastMessage(null)
  }

  useEffect(() => {
    const context = geometryRead.context
    if (context?.projectId !== selectedProjectId) return
    const section = geometryRead.draftId ? geometryRead.draft?.data.roadSectionId : geometryRead.newSectionDraft
    if (section) draftWorkflow.setForm(old => old.sectionId ? old : { ...old, sectionId: section })
  }, [geometryRead.context, geometryRead.draft?.data.roadSectionId, geometryRead.newSectionDraft, selectedProjectId])
  useEffect(() => {
    const draft = geometryRead.draft?.data
    if (!draft || draft.id !== geometryRead.draftId || draft.projectId !== selectedProjectId || editorDraft.current === `${draft.id}:${draft.status}` || localDraftDirty && draft.status !== 'SUBMITTED' || draftWorkflow.busy || draftWorkflow.conflict) return
    if (draft.status === 'CONFIRMED') return
    if (['DRAFT','REJECTED','SUBMITTED'].includes(draft.status || '') && draft.sourceKind === 'COORDINATES') {
      if (geometryRead.context?.projectId !== selectedProjectId) return
      try {
        if (!geometryRead.draft?.etag || !draft.version || geometryRead.draft.etag !== `"${draft.version}"`) throw new Error('version: bản nháp chưa có ETag khớp phiên bản máy chủ.')
        if (draft.roadSectionId && !geometryRead.context.roadSections.some(road => road.roadSectionId === draft.roadSectionId)) throw new Error('roadSectionId: tuyến của bản nháp không thuộc context dự án.')
        if (draft.sourceCrs !== geometryRead.context.engineeringUtmSrid) throw new Error('sourceCrs: không khớp engineeringUtmSrid dự án.')
        const source = restoreCoordinateDraft(draft)
        editorDraft.current = `${draft.id}:${draft.status}`
        setFileDraft(source)
        if (draft.status === 'SUBMITTED') {
          setLocalDraftDirty(false);setLocalWidthsDirty(false)
          segmentsState.setSegments(source.widthProfile.map((w,i)=>({id:`submitted-width-${draft.id}-${i}`,code:`Khoảng bề rộng ${i+1}`,startKm:(source.stationOriginMeters+w.fromOffsetMeters)/1000,endKm:(source.stationOriginMeters+w.toOffsetMeters)/1000,lengthKm:(w.toOffsetMeters-w.fromOffsetMeters)/1000,roadWidthM:w.widthMeters,laneCount:Number.NaN,surfaceMaterial:'',status:'VALID',statusText:'HỒ SƠ ĐÃ TRÌNH',color:'#F97316'})))
          setImportedLengthKm((source.widthProfile.at(-1)?.toOffsetMeters || 0)/1000)
        }
        try { setFilePreviewCoords(previewCenterlineCoordinates(source.coordinates.map(point => [point.x, point.y]), source.sourceCrs)) }
        catch (error) { showToast(error instanceof Error ? error.message : 'sourceCrs: chưa hỗ trợ preview bản nháp.'); setFilePreviewCoords([]) }
      } catch (error) { showToast(error instanceof Error ? error.message : 'Không khôi phục được metadata bản nháp.') }
      return
    }
    editorDraft.current = `${draft.id}:${draft.status}`
    if (!Number.isFinite(draft.stationOriginMeters)) return
    const origin = draft.stationOriginMeters
    segmentsState.setSegments((draft.widthProfile || []).map((width, index) => ({
      id: `draft-width-${draft.id}-${index}`, code: `Khoảng bề rộng ${index + 1}`,
      startKm: (origin + width.fromOffsetMeters) / 1000, endKm: (origin + width.toOffsetMeters) / 1000,
      lengthKm: (width.toOffsetMeters - width.fromOffsetMeters) / 1000, roadWidthM: width.widthMeters,
      laneCount: Number.NaN, surfaceMaterial: '', status: 'VALID', statusText: draft.status === 'SUBMITTED' ? 'HỒ SƠ ĐÃ TRÌNH' : 'BẢN NHÁP ĐÃ ĐỌC', color: '#F97316'
    })))
  }, [geometryRead.draft, geometryRead.draftId, geometryRead.context, selectedProjectId, localDraftDirty, draftWorkflow.busy, draftWorkflow.conflict])
  useEffect(() => {
    if (draftWorkflow.conflict || draftWorkflow.busy || !localWidthsDirty || selectedTargetType !== 'MAINLINE') return
    const origin = Number(draftWorkflow.form.origin)
    if (!draftWorkflow.form.origin.trim() || !Number.isFinite(origin)) return
    draftWorkflow.setForm(old => ({ ...old, widths: [...segmentsState.segments].sort((a, b) => a.startKm - b.startKm).map(segment => `${segment.startKm * 1000 - origin}, ${segment.endKm * 1000 - origin}, ${Number.isFinite(segment.roadWidthM) ? segment.roadWidthM : ''}`).join('\n') }))
  }, [segmentsState.segments, localWidthsDirty, selectedTargetType, draftWorkflow.busy, draftWorkflow.conflict])

  // Chuyển đổi dự án PM phụ trách
  const handleSwitchProject = (prjId: string) => {
    if (!prjId) return
    geometryRead.invalidate()
    if (prjId !== urlProjectId) navigate(`${isSupervisor ? '/sup' : '/pm'}/projects/${prjId}/alignment`)
    setSelectedProjectId(prjId)
  }

  useEffect(() => {
    if (!urlProjectId) setSelectedProjectId('')
    else if (urlProjectId !== selectedProjectId) {
      handleSwitchProject(urlProjectId)
    }
  }, [urlProjectId])

  // Danh sách phân đoạn đang kích hoạt (Tuyến chính hoặc Tuyến nhánh được chọn)
  const activeSegments = useMemo(() => {
    if (isMainline) return [...segmentsState.segments].sort((a, b) => segmentsState.splitSortOrder === 'desc' ? b.startKm - a.startKm : a.startKm - b.startKm)
    return [...(currentBranch?.segments || [])].sort((a, b) => currentBranch?.splitSortOrder === 'desc' ? b.startKm - a.startKm : a.startKm - b.startKm)
  }, [isMainline, segmentsState.segments, segmentsState.splitSortOrder, currentBranch])

  // Chiều dài đang kích hoạt
  const activeLengthKm = useMemo(() => {
    if (isMainline) return importedLengthKm
    return currentBranch?.lengthKm ?? Number.NaN
  }, [isMainline, importedLengthKm, currentBranch])

  // Cập nhật cự ly chia đoạn
  const handleSetSplitDistance = (dist: number) => {
    if (isMainline) {
      segmentsState.setSplitDistance(dist)
    } else if (currentBranch) {
      branchDistances.current.set(currentBranch.id, dist)
      commitBranches(branchEditor.current.branches.map(branch => branch.id === currentBranch.id ? { ...branch, splitDistance: dist } : branch))
    }
  }

  // Áp dụng chia đoạn tự động cho Tuyến chính hoặc Tuyến nhánh
  const handleApplyAutoSplit = () => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion || branchEditor.current.selectedTargetType !== selectedTargetType) return
    if (isMainline) {
      segmentsState.handleApplyAutoSplit()
    } else if (currentBranch) {
      if (currentScope.current !== scopeKey || branchEditor.current.selectedTargetType !== selectedTargetType) return
      const branch = branchEditor.current.branches.find(item => item.id === selectedTargetType)
      if (!branch) return
      const dist = branchDistances.current.get(branch.id) ?? branch.splitDistance
      const source = branch.segments.length ? branch.segments : [{ id: branch.id + '-whole', code: branch.code, startKm: 0, endKm: branch.lengthKm, lengthKm: branch.lengthKm, roadWidthM: branch.roadWidthM, laneCount: branch.laneCount, surfaceMaterial: branch.surfaceMaterial, color: branch.color, status: 'VALID' as const, statusText: 'BẢN CHỈNH CHƯA LƯU' }]
      const divided = computeAutoSplitSegments(branch.lengthKm, 0, dist, branch.roadWidthM, 'asc', source).map((segment, index) => ({ ...segment, id: branch.id + '-segment-' + index, code: branch.code + ' - Đoạn ' + (index + 1) }))
      if (!divided.length) { showToast('Cự ly hoặc phạm vi nhánh chưa hợp lệ/liên tục; giữ nguyên bản chỉnh.'); return }
      commitBranches(branchEditor.current.branches.map(item => item.id === branch.id ? { ...item, segments: divided } : item), divided[0].id)
      segmentsState.setSelectedSegmentId(divided[0].id); mapState.handleFitBounds(branch.coords)
      showToast('Đã chia lại nhánh đang chọn; giữ thông số và phần dư, chưa lưu máy chủ.')
    }
  }

  // Tách 1 phân đoạn (Cho cả Tuyến chính lẫn Tuyến nhánh)
  const handleSplitSegmentSubmit = (e: React.FormEvent) => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion || branchEditor.current.selectedTargetType !== selectedTargetType) return
    if (isMainline) {
      segmentsState.handleSplitSegmentSubmit(e)
    } else if (currentBranch && segmentsState.splitModalSegment) {
      e.preventDefault()
      const segToSplit = segmentsState.splitModalSegment
      const splitKm = Number(segmentsState.customSplitKm)
      if (!Number.isFinite(splitKm) || splitKm <= segToSplit.startKm || splitKm >= segToSplit.endKm) {
        showToast(`Điểm tách phải nằm giữa Km ${segToSplit.startKm.toFixed(3)} và Km ${segToSplit.endKm.toFixed(3)}!`)
        return
      }
      const segs = [...(currentBranch.segments || [])]
      const segIndex = segs.findIndex((s: any) => s.id === segToSplit.id)
      if (segIndex === -1) return

      const { segA, segB } = computeSplitSegmentPair(segToSplit, splitKm, segIndex, true)
      segA.id = currentBranch.id + '-segment-' + crypto.randomUUID()
      segB.id = currentBranch.id + '-segment-' + crypto.randomUUID()
      const updatedList = [
        ...segs.slice(0, segIndex),
        segA,
        segB,
        ...segs.slice(segIndex + 1)
      ]
      const updatedBranches = branches.map((b) => (b.id === currentBranch.id ? { ...b, segments: updatedList } : b))
      commitBranches(updatedBranches, segA.id)
      segmentsState.setSelectedSegmentId(segA.id)
      segmentsState.setSplitModalSegment(null)
      mapState.syncMap(segmentsState.segments, segA.id, currentCoords, currentKmPoints, updatedBranches)
      showToast(`Đã tách ${segToSplit.code} thành 2 đoạn tại Km ${splitKm.toFixed(3)}!`)
    }
  }

  const changeBranchSegments = (update: (segments: SegmentItem[]) => SegmentItem[]) => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion || branchEditor.current.selectedTargetType !== selectedTargetType) return
    const branch = branchEditor.current.branches.find(item => item.id === selectedTargetType)
    if (!branch) return
    commitBranches(branchEditor.current.branches.map(item => item.id === branch.id ? { ...item, segments: checkMainlineSegmentsContinuity(update(branch.segments)) } : item))
  }
  const handleUpdateSegmentWidth = (segId: string, width: number) => {
    if (selectedTargetType === 'MAINLINE') { segmentsState.handleUpdateSegmentWidth(segId, width); return }
    if (!Number.isFinite(width) || width <= 0) { showToast('Bề rộng nhánh phải là số hữu hạn lớn hơn 0.'); return }
    changeBranchSegments(segments => segments.map(segment => segment.id === segId ? { ...segment, roadWidthM: width } : segment))
  }
  const handleUpdateAllWidths = (width: number) => {
    if (selectedTargetType === 'MAINLINE') {
      const updated = segmentsState.segments.map(segment => ({ ...segment, roadWidthM: width }))
      segmentsState.setSegments(updated); mapState.syncMap(updated, segmentsState.selectedSegmentId)
      showToast(`Đã cập nhật tất cả phân đoạn trục chính bề rộng ${width}m!`); return
    }
    if (!Number.isFinite(width) || width <= 0) { showToast('Bề rộng nhánh phải là số hữu hạn lớn hơn 0.'); return }
    if (branchEditor.current.selectedTargetType !== selectedTargetType) return
    commitBranches(branchEditor.current.branches.map(branch => branch.id === selectedTargetType ? { ...branch, roadWidthM: width, segments: branch.segments.map((segment: SegmentItem) => ({ ...segment, roadWidthM: width })) } : branch))
  }
  const handleSnapSegment = (id: string) => {
    if (selectedTargetType === 'MAINLINE') { segmentsState.handleSnapSegment(id); return }
    changeBranchSegments(segments => {
      const ordered = [...segments].sort((a, b) => a.startKm - b.startKm), index = ordered.findIndex(segment => segment.id === id)
      if (index <= 0 || ordered[index].endKm <= ordered[index - 1].endKm) return segments
      return segments.map(segment => segment.id === id ? { ...segment, startKm: ordered[index - 1].endKm, lengthKm: segment.endKm - ordered[index - 1].endKm } : segment)
    })
  }
  const handleSaveEditedSegment = (event: React.FormEvent) => {
    if (selectedTargetType === 'MAINLINE') { markWidthDraft(); segmentsState.handleSaveEditedSegment(event); return }
    event.preventDefault()
    const edited = segmentsState.editingSegment
    if (!edited || !currentBranch?.segments.some((segment: SegmentItem) => segment.id === edited.id)) { showToast('Đoạn sửa không thuộc nhánh đang chọn.'); return }
    if (![edited.startKm, edited.endKm, edited.roadWidthM].every(Number.isFinite) || edited.startKm < 0 || edited.endKm > currentBranch.lengthKm || edited.startKm >= edited.endKm || edited.roadWidthM <= 0 || !Number.isInteger(edited.laneCount) || edited.laneCount <= 0 || !edited.surfaceMaterial.trim()) { showToast('Lý trình hoặc thông số đoạn nhánh chưa hợp lệ.'); return }
    changeBranchSegments(segments => segments.map(segment => segment.id === edited.id ? { ...edited, lengthKm: edited.endKm - edited.startKm } : segment))
    segmentsState.setEditingSegment(null)
  }
  const handleDeleteSegment = (id: string) => {
    if (selectedTargetType === 'MAINLINE') segmentsState.handleDeleteSegment(id)
    else changeBranchSegments(segments => segments.filter(segment => segment.id !== id))
  }
  const handleDeleteBranch = (id: string) => {
    if (currentScope.current !== scopeKey || branchGeneration.current !== branchVersion) return
    commitBranches(branchEditor.current.branches.filter(branch => branch.id !== id), selectedTargetType === id ? null : segmentsState.selectedSegmentId)
    branchDistances.current.delete(id)
    if (selectedTargetType === id) { setSelectedTargetType('MAINLINE'); segmentsState.setSelectedSegmentId(null); segmentsState.setEditingSegment(null); segmentsState.setSplitModalSegment(null) }
    showToast('Đã xóa nhánh khỏi bản chỉnh cục bộ, chưa ghi máy chủ.')
  }



  const selectAlignmentTarget = (id: string) => {
    const branch = branchEditor.current.branches.find(item => item.id === id)
    if (id !== 'MAINLINE' && !branch) { showToast('Nhánh được chọn không còn trong bản chỉnh.'); return }
    setSelectedTargetType(id); segmentsState.setSelectedSegmentId(branch?.segments[0]?.id || null)
    segmentsState.setEditingSegment(null); segmentsState.setSplitModalSegment(null); segmentsState.setIsAddSegmentModalOpen(false)
    segmentsState.setCustomSplitKm(Number.NaN)
    segmentsState.setNewSegForm(old => ({ ...old, code: '', startKm: Number.NaN, endKm: Number.NaN, roadWidthM: Number.NaN, laneCount: Number.NaN, surfaceMaterial: '' }))
    const coordinates = branch?.coords || currentCoords
    if (!fitServerCoordinates(mapState.mapRef.current, coordinates)) mapState.handleFitBounds(coordinates)
  }
  const handleCreateBranchSegment = (event: React.FormEvent) => {
    if (isMainline) { segmentsState.handleCreateNewSegment(event); return }
    event.preventDefault()
    const form = segmentsState.newSegForm
    if (!currentBranch || ![form.startKm, form.endKm, form.roadWidthM].every(Number.isFinite) || form.startKm < 0 || form.endKm > currentBranch.lengthKm || form.endKm <= form.startKm || form.roadWidthM <= 0 || !Number.isInteger(form.laneCount) || form.laneCount <= 0 || !form.surfaceMaterial.trim()) { showToast('Thiếu hoặc sai thông số đoạn nhánh mới.'); return }
    const segment: SegmentItem = { ...form, id: currentBranch.id + '-segment-' + crypto.randomUUID(), lengthKm: form.endKm - form.startKm, status: 'VALID', statusText: 'BẢN CHỈNH CHƯA LƯU' }
    changeBranchSegments(segments => [...segments, segment]); segmentsState.setIsAddSegmentModalOpen(false)
  }
  const setPavementConfig = (setter: (value: any) => void, value: any) => {
    pendingConfirmedPavement.current = null
    if (!isMainline) { showToast('Chưa biên tập pavement tuyến nhánh; cấu hình tuyến chính được giữ nguyên.'); return }
    setPavementEditRevision(n => n + 1); setter(value)
  }

  const handleSubmitAlignment = () => draftWorkflow.save()
  const handleLockAlignment = draftWorkflow.confirm

  const basePath = isSupervisor ? '/sup' : '/pm'
  const handleClearMainline = () => showToast('Chưa có lệnh xóa tuyến chính thức từ màn hình này. Dữ liệu máy chủ được giữ nguyên.')

  return {
    geometryRead,
    pavementWorkflow,
    stripWidthHint: initialStripWidth === 'VARIED' && Number.isNaN(stripWidthMeters)
      ? 'Phạm vi có nhiều bề rộng đường. Cấu hình dùng một bề rộng tấm chung nên cần PM nhập giá trị phù hợp cho toàn phạm vi.' : '',
    fileDraft,
    draftContentSaved,
    localDraftDirty, markLocalDraft, markWidthDraft,
    draftWorkflow,
    isSupervisor,
    basePath,
    urlProjectId,
    selectedProjectId,
    assignedProjects,
    activeProject,
    alignmentStatus,
    handleSwitchProject,
    handleSubmitAlignment,
    handleLockAlignment,
    handleClearMainline,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    rightTab,
    setRightTab,
    stripWidthMeters,
    slabLengthM,
    setStripWidthMeters: (value: number | string) => setPavementConfig(setStripWidthMeters, value),
    setSlabLengthM: (value: number | string) => setPavementConfig(setSlabLengthM, value),
    slabThicknessCm,
    setSlabThicknessCm: (value: number | string) => setPavementConfig(setSlabThicknessCm, value),
    // Branch Alignment
    branches,
    branchesTotalLengthKm,
    totalProjectLengthKm,
    branchesCount: branches.length,
    selectedTargetType,
    setSelectedTargetType: selectAlignmentTarget,
    isAddBranchModalOpen,
    setIsAddBranchModalOpen,
    handleAddBranch,
    isMainline,
    currentBranch,
    activeSegments: rightTab === 'SLABS' && pavementWorkflow.previewBase ? pavementWorkflow.previewBase.segments : activeSegments,
    activeLengthKm,
    activeSplitDistance,
    segmentWorkflow,
    segmentRows,
    handleSetSplitDistance,
    handleApplyAutoSplit,
    handleSplitSegmentSubmit,
    handleUpdateSegmentWidth,
    handleUpdateAllWidths,
    handleSnapSegment,
    handleSaveEditedSegment,
    handleDeleteSegment,
    handleDeleteBranch,
    currentCoords,
    setCurrentCoords,
    currentKmPoints,
    setCurrentKmPoints,
    importedLengthKm,
    setImportedLengthKm,
    segmentsState: { ...segmentsState, selectedSegmentId: rightTab === 'SLABS' && pavementWorkflow.previewBase && !pavementWorkflow.previewBase.segments.some(segment => segment.id === segmentsState.selectedSegmentId) ? 'ALL' : segmentsState.selectedSegmentId, slabs: isMainline ? pavementWorkflow.display?.slabs || (pavementWorkflow.previewBase ? planMainlinePavement(pavementWorkflow.previewBase.segments, { stripWidthMeters, slabLenM: slabLengthM, thicknessCm: slabThicknessCm, contractionSpacingM, expansionSpacingM, expansionGapMm }).slabs : segmentsState.slabs) : [],
      splitSortOrder: isMainline ? segmentsState.splitSortOrder : currentBranch?.splitSortOrder || 'asc',
      setSplitSortOrder: (order: 'asc' | 'desc') => isMainline ? segmentsState.setSplitSortOrder(order) : commitBranches(branchEditor.current.branches.map(branch => branch.id === selectedTargetType ? { ...branch, splitSortOrder: order } : branch)),
      handleCreateNewSegment: handleCreateBranchSegment,
      handleClearAllSegments: () => isMainline ? segmentsState.handleClearAllSegments() : changeBranchSegments(() => []) },
    mapState,
    importState
  }
}

