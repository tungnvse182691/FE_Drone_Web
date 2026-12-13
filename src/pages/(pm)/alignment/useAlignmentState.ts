import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import * as maplibregl from 'maplibre-gl'
import { alignmentService } from '../../../api/services/alignmentService'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { RoleCode } from '../../../types/enums'
import { SegmentItem, AssignedProjectOption } from './types'
import {
  checkAndEnrichSegmentsContinuity
} from './alignmentGeometryHelpers'
import { computeAutoSplitSegments, checkMainlineSegmentsContinuity } from './alignmentSplitHelpers'
import { branchLineRange, prepareBranchPreview } from './alignmentBranchHelpers'
import { coordinateDraftInput, useGeometryDraftWorkflow } from './useGeometryDraftWorkflow'
import { useGeometryReadModel } from './useGeometryReadModel'
import { useAlignmentMapState } from './useAlignmentMapState'
import { useAlignmentSegmentsState } from './useAlignmentSegmentsState'
import { useAlignmentImportState } from './useAlignmentImportState'
import { sameCoordinateDraftContent, restoreCoordinateDraft, type CoordinateDraftSource } from './roadGuardDraftImportHelpers'
import { previewCenterlineCoordinates } from './alignmentImportHelpers'
import { confirmedGeometryDisplay } from './confirmedGeometryDisplay'
import { fitServerCoordinates } from './alignmentSelection'
import { hasMapBaseStyle } from '../../../utils/maplibre'
import { useSegmentSetWorkflow } from './useSegmentSetWorkflow'

const EMPTY_SEGMENTS: SegmentItem[] = []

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
  const editorOwner = `${authEpoch}@${user?.id || ''}:${selectedProjectId}:`
  const scopeKey = `${editorOwner}${geometryRead.draftId}:${geometryRead.roadReference}:${geometryRead.versionReference}${geometryRead.newSectionDraft?':new:'+geometryRead.newSectionDraft:''}`
  const [editorScope, setEditorScope] = useState(scopeKey)
  const currentScope = useRef(scopeKey); currentScope.current = scopeKey
  const branchGeneration = useRef(0), branchVersion = branchGeneration.current
  const editorDraft = useRef('')
  const nativePreviewGeneration = useRef(0)
  const confirmedGeometryScope = useRef('')
  const lastFocusedRoute = useRef('')
  const [fileDraft, setFileDraft] = useState<CoordinateDraftSource | null>(null)
  const appliedFileDraft = useRef<CoordinateDraftSource | null>(null)
  const [filePreviewCoords, setFilePreviewCoords] = useState<[number, number][] | null>(null)
  useEffect(() => {
    setAssignedProjects(geometryRead.projects.map(project => ({id:project.projectId,code:project.projectCode,name:project.name,defaultCoords:[],defaultKmPoints:[],defaultSegments:[],stationOriginKm:Number.NaN,stationOriginText:'Chưa cập nhật',endKm:Number.NaN,lengthKm:Number.NaN,crs:'Chưa xác định',defaultManualText:''})))
    if (geometryRead.error) showToast(geometryRead.error)
  }, [geometryRead.projects, geometryRead.error])
  const resetEditor = (keepLine = false) => {
    if (!keepLine) {
      setCurrentCoords([]); setCurrentKmPoints([])
    }
    setImportedLengthKm(0)
    segmentsState.setSegments([]); setBranches([])
    segmentsState.setSelectedSegmentId(null); segmentsState.setSplitDistance(Number.NaN)
    segmentsState.setIsAddSegmentModalOpen(false)
    segmentsState.setNewSegForm(old => ({ ...old, code: '', startKm: Number.NaN, endKm: Number.NaN, roadWidthM: Number.NaN, laneCount: Number.NaN, surfaceMaterial: '' }))
    setSelectedTargetType('MAINLINE'); setIsAddBranchModalOpen(false)
    setAlignmentStatus('DRAFT')
    segmentsState.setSplitSortOrder('asc')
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
    if (
      draftStatus === 'SUBMITTED' ||
      geometryRead.submission?.status === 'SUBMITTED' ||
      geometryRead.draftLoading ||
      geometryRead.contextLoading ||
      geometryRead.submissionLoading
    ) return // Giữ nguyên tim tuyến/bản xem trước khi đang tải lại hoặc hồ sơ ở trạng thái SUBMITTED.
    if (!geometry) {
      if (!filePreviewCoords || filePreviewCoords.length < 2) {
        setCurrentCoords([]); setCurrentKmPoints([]); setImportedLengthKm(0)
      }
      return
    }
    setCurrentCoords([]); setCurrentKmPoints([]); setImportedLengthKm(0)
    if (geometry) {
      const restored = confirmedGeometryDisplay(geometry)
      setImportedLengthKm(restored.lengthKm); setCurrentCoords(restored.coordinates); setCurrentKmPoints(restored.kmPoints)
      const scope = `${selectedProjectId}:${geometry.roadSectionId}:${geometry.routeVersionId}:${JSON.stringify(geometry.widthProfile || [])}`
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
  }, [geometryRead.geometry, geometryRead.draft?.data.status, geometryRead.draftId, geometryRead.roadReference, geometryRead.versionReference, geometryRead.submission?.status, geometryRead.draftLoading, geometryRead.contextLoading, geometryRead.submissionLoading, selectedProjectId])

  // Hai lớp thông tin độc lập: phân đoạn quản lý và bề rộng.
  const [localDraftDirty, setLocalDraftDirty] = useState(false)
  const [localWidthsDirty, setLocalWidthsDirty] = useState(false)
  const markLocalDraft = () => {
    nativePreviewGeneration.current++
    setLocalDraftDirty(true)
  }
  const markWidthDraft = () => { markLocalDraft(); if (selectedTargetType === 'MAINLINE') setLocalWidthsDirty(true) }
  const [rightTab, setRightTab] = useState<'SEGMENTS' | 'WIDTH_PROFILE'>('SEGMENTS')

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
  const segmentsRef = useRef<SegmentItem[]>(segmentsState.segments)
  useEffect(() => {
    segmentsRef.current = segmentsState.segments
  }, [segmentsState.segments])

  const onSelectSegmentRef = useRef<((id: string, branchId?: string, feature?: any) => void) | null>(null)

  const handleSelectSegmentFromMap = (segId: string, branchId?: string, _feature?: any) => {
    const allBranches = branchEditor.current.branches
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

  const isMainline = selectedTargetType === 'MAINLINE'
  const currentBranch = useMemo(() => {
    return branches.find((b) => b.id === selectedTargetType) || null
  }, [branches, selectedTargetType])
  const activeSplitDistance = isMainline ? segmentsState.splitDistance : currentBranch?.splitDistance ?? Number.NaN
  const segmentWorkflow = useSegmentSetWorkflow(selectedProjectId, geometryRead.roadReference, geometryRead.versionReference,
    geometryRead.geometry, isMainline, activeSplitDistance, segmentsState.setSplitDistance, showToast)
  const segmentRows = isMainline ? segmentWorkflow.display : null
  const selectedSegmentId = segmentsState.selectedSegmentId
  const selectedServerRowMissing = rightTab === 'SEGMENTS' && !!segmentRows && selectedSegmentId !== 'ALL' && !segmentRows.some(segment => segment.id === selectedSegmentId)
  useEffect(() => {
    if (selectedServerRowMissing) segmentsState.setSelectedSegmentId('ALL')
  }, [selectedServerRowMissing])

  // Nguồn duy nhất để dựng vùng tô mặt đường & hai mép #5EEAD4:
  // - Khi hình học đã CONFIRMED: luôn lấy trực tiếp từ widthProfile chính thức của routeVersionId, tuyệt đối không bị SegmentSet ghi đè.
  // - Khi đang DRAFT/REJECTED/SUBMITTED: dùng segmentsState.segments (các khoảng widthProfile hiện hành).
  const widthProfileSurfaceSegments = useMemo<SegmentItem[]>(() => {
    const geom = geometryRead.geometry
    if (
      isMainline &&
      geom &&
      geom.projectId === selectedProjectId &&
      Array.isArray(geom.widthProfile) &&
      geom.widthProfile.length > 0 &&
      Number.isFinite(geom.stationOriginMeters)
    ) {
      const origin = geom.stationOriginMeters!
      return geom.widthProfile.map((w, idx) => ({
        id: `confirmed-surface-${geom.routeVersionId}-${idx}`,
        code: `Khoảng bề rộng ${idx + 1}`,
        startKm: (origin + w.fromOffsetMeters) / 1000,
        endKm: (origin + w.toOffsetMeters) / 1000,
        lengthKm: (w.toOffsetMeters - w.fromOffsetMeters) / 1000,
        fromOffsetMeters: w.fromOffsetMeters,
        toOffsetMeters: w.toOffsetMeters,
        roadWidthM: w.widthMeters,
        laneCount: Number.NaN,
        surfaceMaterial: '',
        status: 'VALID',
        statusText: 'HÌNH HỌC ĐÃ XÁC NHẬN',
        color: '#64748B',
      }))
    }
    return segmentsState.segments
  }, [isMainline, geometryRead.geometry, selectedProjectId, segmentsState.segments])
  const branchWidthLabels = useMemo(() => currentBranch?.segments?.map((segment: SegmentItem) => ({
    ...segment,
    serverCoordinates: branchLineRange(currentBranch.coords, segment.startKm, segment.endKm),
  })) ?? [], [currentBranch])

  // Hook 2: Map State & Interactions
  const showSegmentBoundaries = rightTab === 'SEGMENTS' && (!isMainline || Boolean(segmentRows?.length))
  const mapState = useAlignmentMapState({
    segments: showSegmentBoundaries && isMainline ? segmentRows ?? [] : EMPTY_SEGMENTS,
    surfaceSegments: widthProfileSurfaceSegments,
    surfaceCoords: currentCoords,
    surfaceKmPoints: currentKmPoints,
    widthLabels: rightTab === 'WIDTH_PROFILE' ? (isMainline ? segmentsState.segments : branchWidthLabels) : undefined,
    currentCoords,
    currentKmPoints,
    selectedSegmentId: selectedServerRowMissing ? 'ALL'
      : !isMainline && selectedSegmentId === 'ALL' ? selectedTargetType : selectedSegmentId,
    showSegmentBoundaries,
    setSelectedSegmentId: (id: string | null) => {
      if (id) {
        handleSelectSegmentFromMap(id)
      } else {
        segmentsState.setSelectedSegmentId(null)
      }
    },
    showToast,
    initialCoords: activeProject.defaultCoords,
    initialStationText: activeProject.stationOriginText,
    fitOnStyleLoad: !geometryRead.geometry && !filePreviewCoords,
    branches,
    onSelectSegmentRef
  })


  // Hook 3: Import State
  const importState = useAlignmentImportState({
    inputScope: `${scopeKey}:${geometryRead.draft?.data.status ?? ''}`,
    onDraftInput: markLocalDraft,
    contextReady: geometryRead.context?.projectId === selectedProjectId,
    roadSectionCount: geometryRead.context?.projectId === selectedProjectId ? geometryRead.context.roadSections.length : undefined,
    engineeringCrs: geometryRead.context?.projectId === selectedProjectId ? geometryRead.context.engineeringUtmSrid : null,
    onRoadGuardDraft: (draft, preview) => {
      // Applying a checked file is independent of project prerequisites for saving.
      if (!preview || preview.length < 2) return false
      resetEditor(true)
      setFileDraft(draft)
      setFilePreviewCoords(preview)
      draftWorkflow.setForm(old => ({ ...old, profileId: '', origin: '', reason: '', surveyWidth: '', widths: '' }))
      if (!draft) setImportedLengthKm(Number.NaN)
      return true
    },
    stationOriginKm: activeProject.stationOriginKm,
    splitDistance: segmentsState.splitDistance,
    roadWidthM,
    defaultManualText: activeProject.defaultManualText,
    showToast,
    setSegments: segmentsState.setSegments,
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
  const nativeDraftEtag = geometryRead.draft?.etag
  useEffect(() => {
    if (localDraftDirty || geometryRead.geometry || geometryRead.draftLoading ||
      savedDraft?.sourceKind !== 'NATIVE_ALIGNMENT' || savedDraft.id !== geometryRead.draftId ||
      savedDraft.projectId !== selectedProjectId || !savedDraft.version || nativeDraftEtag !== `"${savedDraft.version}"` ||
      !['DRAFT', 'REJECTED'].includes(savedDraft.status || '')) return
    const generation = ++nativePreviewGeneration.current
    const current = () => currentScope.current === scopeKey && nativePreviewGeneration.current === generation
    void alignmentService.previewGeometryDraft(selectedProjectId, savedDraft.id, nativeDraftEtag, savedDraft.roadSectionId)
      .then(preview => {
        if (!current()) return
        const line = preview.wgs84Centerline
        if (line?.type !== 'LineString' || !line.coordinates || line.coordinates.length < 2 ||
          !line.coordinates.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) ||
          !Number.isFinite(preview.lengthMeters) || preview.lengthMeters <= 0) {
          throw new Error('Bản nháp chưa có tim tuyến hợp lệ để hiển thị.')
        }
        const coordinates = previewCenterlineCoordinates(line.coordinates, 4326)
        setCurrentCoords(coordinates)
        setCurrentKmPoints([])
        setImportedLengthKm(preview.lengthMeters / 1000)
      })
      .catch(() => { if (current()) showToast('Chưa đọc được tim tuyến của bản nháp đã lưu.') })
    return () => { if (current()) nativePreviewGeneration.current++ }
  }, [scopeKey, selectedProjectId, savedDraft, nativeDraftEtag, geometryRead.draftId, geometryRead.draftLoading, geometryRead.geometry, localDraftDirty])
  if (['DRAFT','REJECTED'].includes(savedDraft?.status || '') && savedDraft?.id === geometryRead.draftId && savedDraft?.projectId === selectedProjectId && geometryRead.draft?.etag === `"${savedDraft.version}"` && editorScope === scopeKey) {
    try { draftContentSaved = sameCoordinateDraftContent(coordinateDraftInput(draftWorkflow.form, importState.manualCoordsText, geometryRead, editedFileDraft, false), savedDraft) }
    catch { /* Invalid or unverified local input is never marked saved. */ }
  }

  useEffect(() => {
    if (!draftContentSaved || draftWorkflow.busy || draftWorkflow.conflict || branches.length) return
    setLocalDraftDirty(false)
    setLocalWidthsDirty(false)
  }, [draftContentSaved, draftWorkflow.busy, draftWorkflow.conflict, branches.length])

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

  useEffect(() => {
    if (!filePreviewCoords || editorScope !== scopeKey) return
    let offset = 0
    const kmPoints = fileDraft?.coordinates.map((point, index) => {
      if (index) {
        const previous = fileDraft.coordinates[index - 1]
        offset += Math.hypot(point.x - previous.x, point.y - previous.y)
      }
      return (fileDraft.stationOriginMeters + offset) / 1000
    }) || []
    setCurrentCoords(filePreviewCoords)
    setCurrentKmPoints(filePreviewCoords.length ? kmPoints : [])
  }, [filePreviewCoords, fileDraft, scopeKey, editorScope])

  useEffect(() => {
    const map = mapState.mapRef.current
    if (!filePreviewCoords || editorScope !== scopeKey || !map) return
    const fit = () => { if (currentScope.current === scopeKey) mapState.handleFitBounds(filePreviewCoords) }
    if (hasMapBaseStyle(mapState.mapRef.current)) fit()
    else {
      map.once('style.load', fit)
      return () => { map.off('style.load', fit) }
    }
  }, [filePreviewCoords, scopeKey, editorScope])

  // Reset this hook before children can render the new draft with the previous draft's edits.
  if (editorScope !== scopeKey) {
    setEditorScope(scopeKey)
    editorDraft.current = ''
    confirmedGeometryScope.current = ''
    // Opening the draft just saved changes the URL, while the editor still owns the same input.
    const openingSavedDraft = editorScope.startsWith(editorOwner) && !!draftWorkflow.awaitingDraftId &&
      geometryRead.draftId === draftWorkflow.awaitingDraftId && !geometryRead.versionReference
    if (!openingSavedDraft) {
      resetEditor()
      setFileDraft(null)
      setFilePreviewCoords(null)
      setLocalDraftDirty(false)
      setLocalWidthsDirty(false)
      importState.setManualCoordsText('')
      setToastMessage(null)
    }
  }

  useEffect(() => {
    const context = geometryRead.context
    if (context?.projectId !== selectedProjectId) return
    const section = geometryRead.draftId ? geometryRead.draft?.data.roadSectionId : geometryRead.newSectionDraft || (context.roadSections.length === 1 ? context.roadSections[0].roadSectionId : '')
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
          segmentsState.setSegments(source.widthProfile.map((w,i)=>({
            id:`submitted-width-${draft.id}-${i}`,
            code:`Khoảng bề rộng ${i+1}`,
            startKm:(source.stationOriginMeters+w.fromOffsetMeters)/1000,
            endKm:(source.stationOriginMeters+w.toOffsetMeters)/1000,
            lengthKm:(w.toOffsetMeters-w.fromOffsetMeters)/1000,
            fromOffsetMeters: w.fromOffsetMeters,
            toOffsetMeters: w.toOffsetMeters,
            roadWidthM:w.widthMeters,
            laneCount:Number.NaN,
            surfaceMaterial:'',
            status:'VALID',
            statusText:'HỒ SƠ ĐÃ TRÌNH',
            color:'#64748B'
          })))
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
    const roundOffset = (val: number) => Math.round(val * 1000) / 1000
    draftWorkflow.setForm(old => ({
      ...old,
      widths: [...segmentsState.segments]
        .sort((a, b) => (a.fromOffsetMeters ?? a.startKm) - (b.fromOffsetMeters ?? b.startKm))
        .map(segment => {
          const from = typeof segment.fromOffsetMeters === 'number' && Number.isFinite(segment.fromOffsetMeters)
            ? segment.fromOffsetMeters
            : roundOffset(segment.startKm * 1000 - origin)
          const to = typeof segment.toOffsetMeters === 'number' && Number.isFinite(segment.toOffsetMeters)
            ? segment.toOffsetMeters
            : roundOffset(segment.endKm * 1000 - origin)
          return `${from}, ${to}, ${Number.isFinite(segment.roadWidthM) ? segment.roadWidthM : ''}`
        })
        .join('\n')
    }))
  }, [segmentsState.segments, localWidthsDirty, selectedTargetType, draftWorkflow.busy, draftWorkflow.conflict])

  // Chuyển đổi dự án PM phụ trách
  const handleSwitchProject = (prjId: string) => {
    if (!prjId) return
    geometryRead.invalidate()
    if (prjId !== urlProjectId) navigate(`${isSupervisor ? '/sup' : '/pm'}/projects/${prjId}/alignment`)
    setSelectedProjectId(prjId)
  }

  useEffect(() => {
    if (urlProjectId && urlProjectId !== selectedProjectId) {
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
    showToast('Đã xóa nhánh khỏi bản chỉnh cục bộ, chưa ghi máy chủ.')
  }



  const selectAlignmentTarget = (id: string) => {
    const branch = branchEditor.current.branches.find(item => item.id === id)
    if (id !== 'MAINLINE' && !branch) { showToast('Nhánh được chọn không còn trong bản chỉnh.'); return }
    setSelectedTargetType(id); segmentsState.setSelectedSegmentId(branch?.segments[0]?.id || null)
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
  const handleSubmitAlignment = () => draftWorkflow.save()
  const handleLockAlignment = draftWorkflow.confirm

  const basePath = isSupervisor ? '/sup' : '/pm'
  const canRestoreDraft = savedDraft?.id === geometryRead.draftId && savedDraft?.projectId === selectedProjectId &&
    (savedDraft?.sourceKind === 'COORDINATES' || savedDraft?.sourceKind === 'NATIVE_ALIGNMENT') &&
    ['DRAFT', 'REJECTED'].includes(savedDraft.status || '') &&
    !!savedDraft.version && geometryRead.draft?.etag === `"${savedDraft.version}"`
  const canDiscardImport = !isSupervisor && !geometryRead.geometry &&
    (!geometryRead.draftId || canRestoreDraft) && localDraftDirty &&
    !draftWorkflow.busy && !draftWorkflow.pending && !draftWorkflow.conflict && !geometryRead.draftLoading
  const handleDiscardImport = () => {
    if (!canDiscardImport) return false
    let restored: typeof fileDraft = null
    if (canRestoreDraft && savedDraft?.sourceKind === 'COORDINATES') {
      try { restored = restoreCoordinateDraft(savedDraft) }
      catch (error) {
        showToast(error instanceof Error ? error.message : 'Không khôi phục được bản nháp đã lưu.')
        return false
      }
    }
    branchGeneration.current++
    nativePreviewGeneration.current++
    if (mapState.isPickingOnMap) mapState.cancelPickingCoords()
    resetEditor()
    setLocalDraftDirty(false)
    setLocalWidthsDirty(false)
    importState.discardImport()
    appliedFileDraft.current = null
    if (restored && savedDraft) {
      const source = restored
      editorDraft.current = `${savedDraft.id}:${savedDraft.status}`
      setFileDraft(source)
      try { setFilePreviewCoords(previewCenterlineCoordinates(source.coordinates.map(p => [p.x, p.y]), source.sourceCrs)) }
      catch { setFilePreviewCoords([]) }
      draftWorkflow.setForm({
        sectionId: savedDraft.roadSectionId || '', profileId: '',
        origin: String(source.stationOriginMeters), surveyWidth: String(source.surveyWidthMeters),
        widths: source.widthProfile.map(w => `${w.fromOffsetMeters}, ${w.toOffsetMeters}, ${w.widthMeters}`).join('\n'),
        reason: source.changeReason || '',
      })
      showToast('Đã khôi phục bản nháp đã lưu.')
    } else if (canRestoreDraft && savedDraft) {
      // Rehydrate the saved native draft through its existing read-only display path.
      editorDraft.current = ''
      setFileDraft(null)
      setFilePreviewCoords(null)
      draftWorkflow.setForm({
        sectionId: savedDraft.roadSectionId || '', profileId: '', reason: '',
        origin: Number.isFinite(savedDraft.stationOriginMeters) ? String(savedDraft.stationOriginMeters) : '',
        surveyWidth: Number.isFinite(savedDraft.surveyWidthMeters) ? String(savedDraft.surveyWidthMeters) : '',
        widths: (savedDraft.widthProfile || []).map(w => `${w.fromOffsetMeters}, ${w.toOffsetMeters}, ${w.widthMeters}`).join('\n'),
      })
      showToast('Đã khôi phục bản nháp đã lưu.')
    } else {
      setFileDraft(null)
      setFilePreviewCoords(null)
      draftWorkflow.setForm(old => ({ ...old, profileId: '', origin: '', surveyWidth: '', widths: '', reason: '' }))
      showToast('Đã bỏ bản nhập chưa lưu.')
    }
    return true
  }

  return {
    geometryRead,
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
    discardImport: canDiscardImport ? handleDiscardImport : undefined,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    rightTab,
    setRightTab,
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
    activeSegments,
    activeLengthKm,
    activeSplitDistance,
    segmentWorkflow,
    segmentRows,
    handleSetSplitDistance,
    handleApplyAutoSplit,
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
    segmentsState: { ...segmentsState,
      splitSortOrder: isMainline ? segmentsState.splitSortOrder : currentBranch?.splitSortOrder || 'asc',
      setSplitSortOrder: (order: 'asc' | 'desc') => isMainline ? segmentsState.setSplitSortOrder(order) : commitBranches(branchEditor.current.branches.map(branch => branch.id === selectedTargetType ? { ...branch, splitSortOrder: order } : branch)),
      handleCreateNewSegment: handleCreateBranchSegment,
      handleClearAllSegments: () => isMainline ? segmentsState.handleClearAllSegments() : changeBranchSegments(() => []) },
    mapState,
    importState
  }
}

