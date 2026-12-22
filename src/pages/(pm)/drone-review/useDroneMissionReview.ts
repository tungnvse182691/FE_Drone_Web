import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { detectionLocation } from './detectionLocation'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { fetchProjectGeo, geoErrorMessage, type ProjectGeo } from '../../../api/services/defectGeoService'
import { AIDetectionItem } from './types'
import { surveyService } from '../../../api/services'
import { AiDecisionSourceChanged, candidateDecisionErrorText } from '../../../api/services/surveyService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { gpsAtDetection, type DroneGps } from './droneTelemetry'
import { RoleCode } from '../../../types/enums'
import { startMissionDetectionReview, type ProgressiveReviewState } from './progressiveDetectionReview'
import { aiReviewCandidateQuery, aiReviewPageQuery, aiReviewWorkQuery } from './aiReviewMissionQuery'

import type { SurveyMissionItem } from '../../../api/services'

export function useDroneMissionReview(
  surveyId: string = '',
  currentSurvey?: SurveyMissionItem | null,
  // Ngữ cảnh từ "Mở kết quả" (lần chạy AI + bản nộp): chỉ đọc phát hiện của đúng lần chạy đó.
  runScope?: { runId?: string; workId?: string; jobId?: string; datasetId?: string; detectionId?: string; onSelect?: (detectionId: string) => void; canSelect?: (nextId: string, currentId: string) => boolean }
) {
  const scopeRunId = runScope?.runId || ''
  const scopeDatasetId = runScope?.datasetId || ''
  const epoch = useAuthStore(state => state.authEpoch)
  const actor = useAuthStore(state => state.user)
  const queryClient = useQueryClient()
  const [attemptReload, setAttemptReload] = useState(0)
  const decisionScope = `${epoch}:${currentSurvey?.project_id}:${surveyId}:${scopeRunId}:${scopeDatasetId}:${runScope?.workId}:${runScope?.jobId}:${attemptReload}`
  const latestDecisionScope = useRef(decisionScope)
  latestDecisionScope.current = decisionScope
  const [, setDecisionReload] = useState(0)
  const decisionCurrent = () => latestDecisionScope.current === decisionScope && useAuthStore.getState().authEpoch === epoch

  const [isAiOverlayVisible, setIsAiOverlayVisible] = useState<boolean>(true)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [detectionSeek, setDetectionSeek] = useState<{ id: string } | null>(null)
  const [playbackDetectionId, setPlaybackDetectionId] = useState<string | null>(null)
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0)
  const detectionGuard = useSubmitGuard()
  const reFlightGuard = useSubmitGuard()
  const baselineGuard = useSubmitGuard()

  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState<boolean>(false)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL')
  // detectionId yêu cầu từ URL (?det=): chỉ đọc lúc mở; khớp theo detectionId, không có thì báo rõ — không chọn bản ghi đầu.
  const [selectedDetectionId, setSelectedDetectionId] = useState<string>('')
  const [selectionError, setSelectionError] = useState<string>('')

  const isPersistentLocked =
    currentSurvey?.status === 'BASELINE_LOCKED'

  const [isLockedSuccess, setIsLockedSuccess] = useState<boolean>(isPersistentLocked)
  const [lockedBaselineRange, setLockedBaselineRange] = useState<string | null>(
    isPersistentLocked && currentSurvey ? (currentSurvey.start_km + ' → ' + currentSurvey.end_km) : null
  )

  useEffect(() => {
    if (isPersistentLocked) {
      setIsLockedSuccess(true)
      if (currentSurvey) {
        setLockedBaselineRange(currentSurvey.start_km + ' → ' + currentSurvey.end_km)
      }
    }
  }, [currentSurvey, isPersistentLocked])

  const notify = useToastStore(state => state.show)
  const showToast = useCallback((message: string) => notify('info', message, 'amber'), [notify])

  const [detections, setDetections] = useState<AIDetectionItem[]>([])
  const [review, setReview] = useState<ProgressiveReviewState | null>(null)
  const reviewSession = useRef<ReturnType<typeof startMissionDetectionReview> | null>(null)
  const isLoadingDetections = !review || review.initialLoading
  const detectionsError = review?.error || ''
  const listComplete = review?.listComplete ?? false
  const loadingNextBatch = review?.loadingNextBatch ?? false
  const statisticsComplete = listComplete && detections.every(item => item.detailState === 'ready' && !item.stateUnknown && !item.decisionRestricted)
  const totalCount = listComplete ? detections.length : Number.NaN
  const approvedCount = detections.filter(item => item.status === 'APPROVED' && !item.stateUnknown).length
  const rejectedCount = detections.filter(item => item.status === 'REJECTED' && !item.stateUnknown).length
  const pendingCount = detections.filter(item => item.status === 'PENDING' && !item.stateUnknown).length
  const reviewedCount = approvedCount + rejectedCount
  const reviewProgressPercent = statisticsComplete && totalCount ? Math.round(reviewedCount / totalCount * 100) : Number.NaN

  const currentSurveyRef = useRef(currentSurvey)
  currentSurveyRef.current = currentSurvey
  const surveyIdentityKey = currentSurvey
    ? `${currentSurvey.id}:${currentSurvey.project_id}:${currentSurvey.reviewDataset?.id || ''}:${currentSurvey.reviewDataset?.dataVersionId || ''}`
    : ''

  useLayoutEffect(() => {
    const controller = new AbortController()
    const activeSurvey = currentSurveyRef.current
    setDetections([]); setReview(null); setSelectedDetectionId(''); setSelectionError('')
    setDetectionSeek(runScope?.detectionId ? { id: runScope.detectionId } : null)
    setPlaybackDetectionId(null); setIsPlaying(false)
    if (!surveyId || !activeSurvey || !runScope?.workId || !runScope.jobId || !scopeDatasetId) {
      reviewSession.current = null
      return () => controller.abort()
    }
    const reviewActor = { authEpoch: epoch, userId: actor?.id, role: actor?.role }
    const session = startMissionDetectionReview(activeSurvey, {
      datasetId: scopeDatasetId, workId: runScope.workId, jobId: runScope.jobId, authEpoch: epoch,
    }, controller.signal, state => {
      if (!decisionCurrent()) return
      setReview(state); setDetections(state.items); setSelectedDetectionId(state.selectedId)
      setSelectionError(state.selectionError)
    }, runScope.detectionId, {
      concurrency: 8,
      getReviewWork: (mission, scope) => queryClient.fetchQuery(aiReviewWorkQuery(reviewActor, mission, scope)),
      getReviewDetectionPage: (mission, scope, work, offset) =>
        queryClient.fetchQuery(aiReviewPageQuery(reviewActor, mission, scope, work, offset)),
      getReviewCandidate: (mission, scope, work, detectionId) =>
        queryClient.fetchQuery(aiReviewCandidateQuery(reviewActor, mission, scope, work, detectionId)),
    })
    reviewSession.current = session
    return () => { controller.abort(); if (reviewSession.current === session) reviewSession.current = null }
  }, [decisionScope, surveyIdentityKey, actor?.id, actor?.role, queryClient])

  // URL selection can change without restarting the list, source video or completed pages.
  useEffect(() => {
    if (runScope?.detectionId && runScope.detectionId !== selectedDetectionId) reviewSession.current?.select(runScope.detectionId)
  }, [runScope?.detectionId])
  const onVisibleDetection = useCallback((id: string) => reviewSession.current?.visible(id), [])
  const setMediaBuffering = useCallback((blocked: boolean) => reviewSession.current?.setBuffering(blocked), [])
  const retryNextPage = useCallback(() => reviewSession.current?.retryPage(() => setAttemptReload(n => n + 1)), [])

  const [viewerMode, setViewerMode] = useState<'ORTHO' | 'GIS_MAP'>('ORTHO')
  const corridorMapContainerRef = useRef<HTMLDivElement>(null)
  const corridorMapInstanceRef = useRef<MapLibreMap | null>(null)
  const [mapRuntime, setMapRuntime] = useState<typeof import('../../../utils/maplibre')>()
  const [mapLoadError, setMapLoadError] = useState(false)

  useEffect(() => {
    if (viewerMode !== 'GIS_MAP' || mapRuntime) return
    let active = true
    setMapLoadError(false)
    void import('../../../utils/maplibre')
      .then(runtime => { if (active) setMapRuntime(runtime) })
      .catch(() => { if (active) setMapLoadError(true) })
    return () => { active = false }
  }, [viewerMode, mapRuntime])

const isBaselineLocked = isLockedSuccess

  const currentSelection = useRef(selectedDetectionId)
  currentSelection.current = selectedDetectionId
  const handleSelectDetection = useCallback((item: AIDetectionItem) => {
    if (runScope?.canSelect && !runScope.canSelect(item.id, currentSelection.current)) return false
    currentSelection.current = item.id
    reviewSession.current?.select(item.id)
    setSelectedDetectionId(item.id)
    setSelectionError('')
    setIsPlaying(false)
    runScope?.onSelect?.(item.id)
    setDetectionSeek({ id: item.id })
    return true
  }, [runScope?.onSelect, runScope?.canSelect])

  const updateDetection = useCallback((item: AIDetectionItem) => {
    if (latestDecisionScope.current === decisionScope && useAuthStore.getState().authEpoch === epoch) {
      reviewSession.current?.replace(item)
    }
  }, [decisionScope, epoch])

  // Hình học hành lang lấy từ BE (geometry-package theo routeVersionId/segmentSetId của phát hiện)
  const effProjectId = currentSurvey?.project_id || detections[0]?.projectId
  const geoRouteVersionId = detections.find((d) => d.routeVersionId)?.routeVersionId
  const geoSegmentSetId = detections.find((d) => d.segmentSetId)?.segmentSetId
  const [geo, setGeo] = useState<{ status: 'loading' | 'ready' | 'empty' | 'error'; data: ProjectGeo | null; error?: string }>({
    status: 'loading',
    data: null
  })

  useEffect(() => {
    if (viewerMode !== 'GIS_MAP' || isLoadingDetections) return
    let alive = true
    setGeo({ status: 'loading', data: null })
    fetchProjectGeo(effProjectId, geoRouteVersionId, geoSegmentSetId)
      .then((data) => alive && setGeo(data ? { status: 'ready', data } : { status: 'empty', data: null }))
      .catch((err) => {
        if (!alive) return
        setGeo({ status: 'error', data: null, error: geoErrorMessage(err) })
        notify('error', 'Không tải được hình học tuyến.', 'amber')
      })
    return () => {
      alive = false
    }
  }, [viewerMode, isLoadingDetections, effProjectId, geoRouteVersionId, geoSegmentSetId])

  useEffect(() => {
    const container = corridorMapContainerRef.current
    if (viewerMode !== 'GIS_MAP' || !container) return

    if (corridorMapInstanceRef.current) {
      corridorMapInstanceRef.current.remove()
      corridorMapInstanceRef.current = null
    }

    const corridorCoords = geo.data?.corridor
    if (!corridorCoords || !mapRuntime) {
      const msg = document.createElement('div')
      msg.className = 'w-full h-full flex items-center justify-center text-slate-300 text-xs px-6 text-center'
      msg.textContent =
        mapLoadError
          ? 'Không tải được bản đồ.'
          : geo.status === 'loading'
          ? 'Đang tải hình học tuyến từ máy chủ...'
          : geo.status === 'error'
          ? `Lỗi máy chủ: ${geo.error}`
          : !corridorCoords ? 'Máy chủ chưa cung cấp tọa độ' : 'Đang tải bản đồ…'
      container.appendChild(msg)
      return () => {
        msg.remove()
      }
    }

    const { Map, NavigationControl, getMapLibreStyle } = mapRuntime
    const map = new Map({
      container,
      style: getMapLibreStyle('SATELLITE'),
      center: corridorCoords[Math.floor(corridorCoords.length / 2)],
      zoom: 16,
      minZoom: 10,
      maxZoom: 22,
      pitch: 35,
      bearing: -20
    })

    map.addControl(new NavigationControl({ showCompass: true }), 'top-right')

    map.on('load', () => {
      map.addSource('corridor-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: corridorCoords },
          properties: {}
        }
      })

      map.addLayer({
        id: 'corridor-glow',
        type: 'line',
        source: 'corridor-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#000', 'line-width': 10, 'line-opacity': 0.6 }
      })

      map.addLayer({
        id: 'corridor-line',
        type: 'line',
        source: 'corridor-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#F97316', 'line-width': 5 }
      })

    })

    corridorMapInstanceRef.current = map
    const resize = new ResizeObserver(() => map.resize())
    resize.observe(container)

    return () => {
      resize.disconnect()
      map.remove()
      corridorMapInstanceRef.current = null
    }
  }, [viewerMode, geo, mapRuntime, mapLoadError])

  useEffect(() => {
    const map = corridorMapInstanceRef.current
    const container = corridorMapContainerRef.current
    if (viewerMode !== 'GIS_MAP' || !map || !container || !geo.data || !mapRuntime) return
    const { Marker, Popup } = mapRuntime

    const located = detections.filter((d) => d.segmentId && geo.data?.segments[d.segmentId])
    const note = document.createElement('div')
    note.className =
      'absolute bottom-3 left-3 z-10 bg-black/80 text-slate-200 text-[10px] px-2.5 py-1.5 rounded-lg pointer-events-none'
    if (located.length < detections.length) {
      note.textContent = `${detections.length - located.length}/${detections.length} phát hiện chưa có phân đoạn trên bản đồ`
      container.appendChild(note)
    }

    const markers = located.map(det => {
        const pt = geo.data!.segments[det.segmentId as string].mid
        const isCurrent = det.id === selectedDetectionId
        const size = isCurrent ? 24 : 18
        const dotColor = det.severityLevel?.includes('Khẩn cấp')
          ? '#DC2626'
          : det.severityLevel?.includes('Nghiêm trọng')
          ? '#D97706'
          : '#2563EB'

        const el = document.createElement('div')
        el.className = 'cursor-pointer'
        el.innerHTML = `
          <div style="position:relative; width:${size}px; height:${size}px; display:flex; align-items:center; justify-content:center;">
            <div style="position:absolute; bottom:calc(100% + 5px); left:50%; transform:translateX(-50%); background:${isCurrent ? '#F97316' : '#1E293B'}; color:#fff; font-size:10px; font-weight:bold; padding:2px 6px; border-radius:4px; box-shadow:0 2px 4px rgba(0,0,0,0.4); white-space:nowrap; border:1px solid #fff; pointer-events:none; z-index:10;">
              ${[det.code || det.type, detectionLocation(det)].filter(Boolean).join(" · ")}
            </div>
            ${isCurrent ? `<div style="position:absolute; width:${size + 14}px; height:${size + 14}px; border-radius:50%; background:rgba(249,115,22,0.24); border:1.5px solid #F97316;"></div>` : ''}
            <div style="position:relative; width:${size}px; height:${size}px; background:${dotColor}; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 8px rgba(0,0,0,0.6); z-index:2;"></div>
          </div>
        `
        el.onclick = () => {
          if (!handleSelectDetection(det)) return
          map.flyTo({ center: pt, zoom: 17.5, speed: 1.2 })
        }

        return new Marker({ element: el, anchor: 'center' })
          .setLngLat(pt)
          .setPopup(
            new Popup({ offset: 25 }).setHTML(`
              <div style="font-family:sans-serif; font-size:12px; padding:4px;">
                <strong style="color:#F97316;">${det.code || det.id} - ${det.type}</strong><br/>
                ${detectionLocation(det) ? `<span style="color:#64748B;">${detectionLocation(det)}</span><br/>` : ""}
                <span>Vị trí hiển thị ở giữa phân đoạn</span>
                ${Number.isFinite(det.confidence) ? `<br/><span style="font-weight:bold;">Độ tin cậy AI: ${det.confidence}%</span>` : ''}
              </div>
            `)
          )
          .addTo(map)
    })
    return () => {
      note.remove()
      markers.forEach(marker => marker.remove())
    }
  }, [viewerMode, selectedDetectionId, detections, geo, mapRuntime, handleSelectDetection])


  // Quyết định ứng viên AI = POST /projects/{p}/candidate-decisions (PM). BE không có thao tác "mở lại": muốn đổi thì ghi quyết định mới (supersedes) — ở màn chi tiết khiếm khuyết.
  const decide = async (detId: string, decision: 'KEEP_NEW' | 'REJECT', reason: string, typeCode?: 'POTHOLE' | 'CRACK', severityLevel?: string) => {
    const det = detections.find((d) => d.id === detId) ?? (review?.selectedItem?.id === detId ? review.selectedItem : undefined)
    const projectId = det?.projectId || currentSurvey?.project_id
    if (!det || !projectId) throw new Error('Không xác định được dự án của phát hiện AI.')
    if (surveyService.hasPendingCandidate(projectId, det.id)) throw new Error('Hãy đối soát quyết định đang chờ trong danh sách.')
    if (det.stateUnknown || det.decisionRestricted || det.detailState !== 'ready' || det.status !== 'PENDING') {
      throw new Error('Phát hiện chưa sẵn sàng để ghi quyết định mới. Hãy đối soát trạng thái thẩm định.')
    }
    const payload: Parameters<typeof surveyService.decideCandidate>[1] = {
      sourceKind: 'AI_DETECTION', sourceId: det.id, decision, reason, segmentId: det.segmentId ?? null,
      sourceVersion: det.sourceVersion, geometryVersion: det.geometryVersion
    }
    if (decision === 'KEEP_NEW') {
      const SEV: Record<string, 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'> = { 'Khẩn cấp': 'CRITICAL', 'Nghiêm trọng': 'HIGH', 'Trung bình': 'MEDIUM', 'Nhẹ': 'LOW' }
      const severity = SEV[severityLevel || '']
      if (!severity) throw new Error('Chọn mức độ nghiêm trọng hợp lệ trước khi giữ phát hiện.')
      payload.defectTypeCode = typeCode || det.rawTypeCode
      payload.severity = severity
    }
    return surveyService.decideCandidate(projectId, payload)
  }

  const showDecisionError = (error: unknown, detectionId: string) => {
    if (!decisionCurrent()) return
    console.warn('Không hoàn tất được quyết định thẩm định AI', error)
    const item = detections.find(row => row.id === detectionId) ?? review?.selectedItem
    if (error instanceof AiDecisionSourceChanged) {
      if (item?.id === detectionId) reviewSession.current?.replace({ ...item, stateUnknown: true })
    }
    const pending = !!item?.projectId && item.id === detectionId && surveyService.hasPendingCandidate(item.projectId, item.id)
    notify('error', candidateDecisionErrorText(error, pending), 'amber')
  }

  const applyVerifiedDecision = async (
    session: typeof reviewSession.current,
    item: AIDetectionItem,
    decision: Awaited<ReturnType<typeof surveyService.decideCandidate>>,
    message: string,
  ) => {
    if (!decisionCurrent() || session !== reviewSession.current) return
    const updating = surveyService.applyDetectionDecision(item, decision, updated => session?.replace(updated))
    notify('success', message, 'amber')
    try {
      await updating
      if (decisionCurrent() && session === reviewSession.current) {
        void queryClient.invalidateQueries({
          queryKey: ['ai-review-candidate', epoch, actor?.id, actor?.role, item.projectId],
          predicate: query => query.queryKey.at(-1) === item.id,
          refetchType: 'none',
        })
      }
    } catch (error) {
      console.warn('Không tải được chi tiết khiếm khuyết liên quan', error)
      if (decisionCurrent() && session === reviewSession.current) {
        notify('error', 'Không tải được chi tiết khiếm khuyết liên quan.', 'amber')
      }
    }
  }

  const saveDetectionDecision = async (
    detId: string,
    decision: 'KEEP_NEW' | 'REJECT',
    reason: string,
    customTypeCode?: 'POTHOLE' | 'CRACK',
    customSeverityLevel?: string
  ) => {
    if (!detectionGuard.acquire()) return
    const session = reviewSession.current
    try {
      const targetDet = detections.find((d) => d.id === detId) ?? (review?.selectedItem?.id === detId ? review.selectedItem : undefined)
      if (!targetDet) return
      const saved = await decide(detId, decision, reason.trim(), customTypeCode, customSeverityLevel || targetDet.severityLevel)
      await applyVerifiedDecision(session, targetDet, saved,
        decision === 'KEEP_NEW' ? 'Đã lưu quyết định giữ phát hiện.' : 'Đã lưu quyết định bác bỏ phát hiện.')
    } catch (err) {
      showDecisionError(err, detId)
    } finally { detectionGuard.release(); if (decisionCurrent()) setDecisionReload(n => n + 1) }
  }

  const handleApproveDetection = (detId: string, reason?: string, type?: 'POTHOLE' | 'CRACK', severity?: string) =>
    saveDetectionDecision(detId, 'KEEP_NEW', reason || 'PM xác nhận phát hiện AI là khiếm khuyết', type, severity)

  const handleRejectDetection = (detId: string, reason?: string) =>
    saveDetectionDecision(detId, 'REJECT', reason || 'PM từ chối phát hiện AI')

  const retryDetection = async (item: AIDetectionItem) => {
    if (item.detailState && item.detailState !== 'ready' && !surveyService.hasPendingCandidate(item.projectId || '', item.id)) {
      await reviewSession.current?.retryCandidate(item.id)
      return
    }
    if (!detectionGuard.acquire()) return
    const session = reviewSession.current
    try {
      const projectId = item.projectId || currentSurvey?.project_id
      if (projectId && surveyService.hasPendingCandidate(projectId, item.id)) {
        const decision = await surveyService.resumeCandidate(projectId, 'AI_DETECTION', item.id)
        await applyVerifiedDecision(session, item, decision, 'Đã đối chiếu trạng thái phát hiện.')
        return
      }
      if (!decisionCurrent()) return
      const fresh = await surveyService.refreshDetection(item)
      if (!decisionCurrent()) return
      reviewSession.current?.replace(fresh)
      showToast(fresh.stateUnknown ? 'Chưa đọc được trạng thái thẩm định.' : 'Đã đối chiếu trạng thái phát hiện.')
    } catch (error) {
      showDecisionError(error, item.id)
    } finally {
      detectionGuard.release()
      if (decisionCurrent()) setDecisionReload(n => n + 1)
    }
  }

  const selectedItem = review?.selectedItem ?? detections.find((d) => d.id === selectedDetectionId)
  const videoItem = review?.videoSourceItem
  const telemetryEnabled = actor?.role === RoleCode.PROJECT_MANAGER && !!currentSurvey &&
    !!videoItem?.projectId && videoItem.projectId === currentSurvey.project_id &&
    !!videoItem.workId && videoItem.workId === runScope?.workId && videoItem.jobId === runScope?.jobId &&
    !!videoItem.attemptId && !!videoItem.sourceVideoFileId
  const gps = useQuery({
    queryKey: ['mission-drone-telemetry', actor?.id, decisionScope, videoItem?.attemptId, videoItem?.sourceVideoFileId],
    enabled: telemetryEnabled,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => surveyService.getDroneTelemetry(videoItem!.projectId!, videoItem!.workId!, signal),
  })
  const droneGps = (item: AIDetectionItem): DroneGps => {
    if (!telemetryEnabled || item.projectId !== videoItem?.projectId || item.workId !== videoItem.workId ||
        item.jobId !== videoItem.jobId || item.attemptId !== videoItem.attemptId ||
        item.sourceVideoFileId !== videoItem.sourceVideoFileId) return { text: 'Chưa có dữ liệu GPS cho video này.' }
    if (gps.isFetching) return { text: 'Đang tải GPS drone…' }
    if (gps.error) {
      const response = isAxiosError(gps.error) ? gps.error.response : undefined
      if (response?.status === 401) return { text: 'Không xác thực được phiên Web để đọc GPS drone.' }
      if (response?.status === 403) return { text: 'Không có quyền xem GPS drone của dự án.' }
      if (response?.status === 409 && response.data?.code === 'telemetry_source_not_ready') {
        return { text: 'GPS drone đang được chuẩn bị.', retry: true }
      }
      if (response?.status === 409 && response.data?.code === 'telemetry_changed_retry_read') {
        return { text: 'Nguồn GPS drone vừa thay đổi.', retry: true }
      }
      return { text: 'Không tải được GPS drone.', retry: true }
    }
    return gps.data ? gpsAtDetection(gps.data, item) : { text: 'Đang tải GPS drone…' }
  }

  const selectedGps = selectedItem ? droneGps(selectedItem) : undefined
  const selectedGpsLng = selectedGps?.point?.lng
  const selectedGpsLat = selectedGps?.point?.lat

  const focusSelectedGps = useCallback(() => {
    const map = corridorMapInstanceRef.current
    if (!map || !Number.isFinite(selectedGpsLng) || !Number.isFinite(selectedGpsLat)) return
    map.flyTo({
      center: [selectedGpsLng as number, selectedGpsLat as number],
      zoom: Math.max(map.getZoom(), 18),
      speed: 1.4,
    })
  }, [selectedGpsLng, selectedGpsLat])

  useEffect(() => {
    const map = corridorMapInstanceRef.current
    if (viewerMode !== 'GIS_MAP' || !map || !mapRuntime) return
    if (!Number.isFinite(selectedGpsLng) || !Number.isFinite(selectedGpsLat)) return
    const { Marker, Popup } = mapRuntime
    const pt: [number, number] = [selectedGpsLng as number, selectedGpsLat as number]
    const labelText = [selectedItem?.code || selectedItem?.type || 'Phát hiện AI', 'GPS'].filter(Boolean).join(' · ')
    const el = document.createElement('div')
    el.setAttribute('data-testid', 'selected-detection-gps-marker')
    el.setAttribute('data-gps-lat', String(pt[1]))
    el.setAttribute('data-gps-lng', String(pt[0]))
    el.className = 'cursor-pointer'
    el.innerHTML = `
      <div style="position:relative; width:26px; height:26px; display:flex; align-items:center; justify-content:center;">
        <div style="position:absolute; bottom:calc(100% + 6px); left:50%; transform:translateX(-50%); background:#EA580C; color:#fff; font-size:10px; font-weight:700; padding:2px 7px; border-radius:5px; box-shadow:0 2px 6px rgba(0,0,0,0.45); white-space:nowrap; border:1px solid #fff; pointer-events:none; z-index:20;">
          ${labelText}
        </div>
        <div style="position:absolute; width:42px; height:42px; border-radius:50%; background:rgba(249,115,22,0.28); border:2px solid #F97316;"></div>
        <div style="position:relative; width:18px; height:18px; background:#EA580C; border:2.5px solid #FFFFFF; border-radius:50%; box-shadow:0 0 10px rgba(0,0,0,0.65); z-index:5;"></div>
      </div>
    `
    const marker = new Marker({ element: el, anchor: 'center' })
      .setLngLat(pt)
      .setPopup(
        new Popup({ offset: 25 }).setHTML(`
          <div style="font-family:sans-serif; font-size:12px; padding:4px;">
            <strong style="color:#EA580C;">${selectedItem?.code || selectedItem?.id || 'Phát hiện AI'}</strong><br/>
            <span style="font-family:monospace;">${pt[1].toFixed(6)}, ${pt[0].toFixed(6)}</span><br/>
            <span style="color:#64748B;">${selectedGps?.source || 'GPS từ telemetry drone'} · Vị trí drone lúc ghi hình</span>
          </div>
        `),
      )
      .addTo(map)
    map.easeTo({ center: pt, zoom: Math.max(map.getZoom(), 17.5), duration: 450 })
    return () => {
      marker.remove()
    }
  }, [viewerMode, mapRuntime, geo.status, selectedDetectionId, selectedGpsLng, selectedGpsLat, selectedItem?.code, selectedItem?.type, selectedItem?.id, selectedGps?.source])

  return {
    detectionsError,
    reloadDetections: retryNextPage,
    retryNextPage, listComplete, isLoadingDetections, loadingNextBatch, statisticsComplete,
    candidateLoadingId: review?.candidateLoadingId || '', onVisibleDetection, setMediaBuffering,
    videoSourceItem: videoItem ?? null, loadedCount: detections.length,
    videoError: review?.videoError || '',
    retryVideo: () => reviewSession.current?.retryVideo(),
    droneGps: actor?.role === RoleCode.PROJECT_MANAGER ? droneGps : undefined,
    reloadDroneGps: () => { if (telemetryEnabled) void gps.refetch() },
    focusSelectedGps,
    detectionScope: JSON.stringify([actor?.id, decisionScope, videoItem?.attemptId, videoItem?.sourceVideoFileId]),
    selectionError,
    retryDetection,
    isAiOverlayVisible,
    setIsAiOverlayVisible,
    isPlaying,
    setIsPlaying,
    detectionSeek, playbackDetectionId, setPlaybackDetectionId,
    playbackSpeed,
    setPlaybackSpeed,
    isCanvasFullscreen,
    setIsCanvasFullscreen,
    statusFilter,
    setStatusFilter,
    selectedDetectionId,
    showToast,
    detections,
    totalCount,
    approvedCount,
    rejectedCount,
    pendingCount,
    reviewedCount,
    reviewProgressPercent,
    viewerMode,
    setViewerMode,
    corridorMapContainerRef,
    isBaselineLocked,
    isLockedSuccess,
    lockedBaselineRange,
    handleSelectDetection,
    updateDetection,
    handleApproveDetection,
    handleRejectDetection,
    selectedItem
  }
}
