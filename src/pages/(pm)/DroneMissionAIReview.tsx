import { formatKmTrunc2 } from './ai-review/drawerPresentation'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../../api/client'
import { scrollMainTo } from '../../utils/mainScroll'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, Link, useNavigate, useSearchParams, useLocation, useBlocker } from 'react-router-dom'
import { useRecordProject } from '../../components/layout/OfficeProject'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { surveyBaselineKey } from './surveys/surveyMissionQuery'
import { aiReviewMissionQuery } from './drone-review/aiReviewMissionQuery'
import { RoleCode } from '../../types/enums'
import { surveyService, type SurveyMissionItem } from '../../api/services'
import { ArrowLeft, Bot, Clock, Info, PlaneTakeoff, RefreshCw } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../components/ui/OverlayKit'
import { ErrorState } from '../../components/ui/StateBlocks'

import { useDroneMissionReview } from './drone-review/useDroneMissionReview'
import { MissionHeader } from './drone-review/MissionHeader'
import { MissionViewer } from './drone-review/MissionViewer'
import { MissionTriageList, filterDetections } from './drone-review/MissionTriageList'
import { useBackgroundFramePrefetch } from './drone-review/DetectionFrame'
import { DefectDetailVerify } from './DefectDetailVerify'
import { surveyListSearch } from './surveys/surveyListNavigation'
import './drone-review/reviewWorkspace.css'

export const DroneMissionAIReview: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  // Ngữ cảnh khi mở từ "Mở kết quả" của lần chạy AI vừa tạo: ?run=<runId>&dataset=<datasetId>.
  const [searchParams, setSearchParams] = useSearchParams()
  const runId = searchParams.get('run') || ''
  const workId = searchParams.get('work') || ''
  const jobId = searchParams.get('job') || ''
  const datasetId = searchParams.get('dataset') || ''
  const detParam = searchParams.get('det') || ''
  const user = useAuthStore(state => state.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const backSearch = surveyListSearch(new URLSearchParams(location.state?.surveyListSearch ?? ''))
  const listHref = `${basePath}/surveys${backSearch.size ? `?${backSearch}` : ''}`
  const listState = Number.isFinite(location.state?.surveyListY) ? { surveyListY: location.state.surveyListY as number } : undefined

  const setDetectionParam = useCallback((detectionId: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('det', detectionId)
      return next
    }, { replace: true, state: location.state })
  }, [setSearchParams, location.state])

  const mission = useQuery({
    ...aiReviewMissionQuery({ authEpoch, userId: user?.id, role: user?.role }, id || '', datasetId),
    enabled: !!(id && datasetId && user && !user.must_change_password),
  })
  const [legacySurvey, setCurrentSurvey] = useState<SurveyMissionItem | null>(null)
  const [legacySurveyError, setSurveyError] = useState('')
  const [legacySurveyLoading, setIsLoadingSurvey] = useState<boolean>(true)
  const currentSurvey = datasetId ? (mission.isError ? null : mission.data ?? null) : legacySurvey
  useRecordProject(currentSurvey?.project_id)
  const surveyError = datasetId ? (mission.isError ? 'Không tải được nhiệm vụ khảo sát.' : '') : legacySurveyError
  const isLoadingSurvey = datasetId
    ? (mission.isPending || (mission.isFetching && !mission.data))
    : legacySurveyLoading

  const draft = useRef(false)
  const staleNotes = useRef<{ scope: string; text: string } | null>(null)
  const decisionBusy = useRef(false)
  const [pendingDiscardAction, setPendingDiscardAction] = useState<(() => void) | null>(null)
  const selectDetectionRef = useRef<((nextId: string) => void) | null>(null)
  const onDraftChange = useCallback((dirty: boolean) => {
    draft.current = dirty
    if (!dirty) staleNotes.current = null
  }, [])
  const onBusyChange = useCallback((busy: boolean) => { decisionBusy.current = busy }, [])
  const canLeave = useCallback(() => {
    if (decisionBusy.current) return false
    if (!draft.current) return true
    setPendingDiscardAction(() => () => {
      onDraftChange(false)
      navigate(-1)
    })
    return false
  }, [navigate, onDraftChange])

  const navBlocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (useAuthStore.getState().authEpoch !== authEpoch) return false
    if (currentLocation.pathname === nextLocation.pathname) return false
    return draft.current || decisionBusy.current
  })

  useEffect(() => {
    if (navBlocker.state !== 'blocked') return
    if (decisionBusy.current) {
      navBlocker.reset()
      useToastStore.getState().show('info', 'Hồ sơ đang được cập nhật. Vui lòng đợi thao tác hoàn tất.')
    }
  }, [navBlocker])

  const surveyBreadcrumbLabel = currentSurvey
    ? currentSurvey.code && currentSurvey.title && !currentSurvey.title.toLowerCase().includes(currentSurvey.code.toLowerCase())
      ? `${currentSurvey.code} · ${currentSurvey.title}`
      : currentSurvey.code || currentSurvey.title || undefined
    : !isLoadingSurvey && surveyError
      ? 'Không tìm thấy đợt bay'
      : undefined
  useRouteBreadcrumb({
    currentLabel: surveyBreadcrumbLabel,
    parentOverride: { href: listHref, state: listState },
  })
  const canSelect = useCallback((nextId: string, currentId: string) => {
    if (nextId === currentId) return true
    if (decisionBusy.current) return false
    if (!draft.current) return true
    setPendingDiscardAction(() => () => {
      onDraftChange(false)
      selectDetectionRef.current?.(nextId)
    })
    return false
  }, [])

  useEffect(() => {
    scrollMainTo(0, 'auto')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [id, workId, jobId, datasetId])

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!draft.current && !decisionBusy.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])

  const {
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
    handleSelectDetection,
    updateDetection,
    selectedItem,
    detectionsError,
    reloadDetections,
    droneGps,
    reloadDroneGps,
    focusSelectedGps,
    detectionScope,
    selectionError,
    retryDetection,
    listComplete, isLoadingDetections, loadingNextBatch, statisticsComplete,
    candidateLoadingId, onVisibleDetection, videoSourceItem, setMediaBuffering, loadedCount,
    videoError, retryVideo
  } = useDroneMissionReview(id || '', currentSurvey, {
    runId: runId || undefined,
    workId: workId || undefined, jobId: jobId || undefined,
    datasetId: datasetId || undefined,
    detectionId: detParam || undefined,
    // Giữ detectionId (cùng run/dataset) trên URL để F5/điều hướng lại đúng phát hiện đang xem.
    onSelect: setDetectionParam, canSelect
  })

  const filtered = filterDetections(detections, statusFilter)
  const selectedIndex = filtered.findIndex(item => item.id === selectedDetectionId)
  const prevSelectedIndexRef = useRef(selectedIndex)
  const navDirectionRef = useRef<1 | -1>(1)
  if (selectedIndex >= 0 && prevSelectedIndexRef.current >= 0 && selectedIndex !== prevSelectedIndexRef.current) {
    navDirectionRef.current = selectedIndex > prevSelectedIndexRef.current ? 1 : -1
  }
  prevSelectedIndexRef.current = selectedIndex
  const navDirection = navDirectionRef.current
  const { prefetchedFrameCount, totalUniqueFrames } = useBackgroundFramePrefetch(
    filtered,
    viewerMode === 'ORTHO' && !isLoadingDetections,
    isPlaying,
  )
  selectDetectionRef.current = (nextId: string) => {
    const target = detections.find((d) => d.id === nextId)
    if (target) handleSelectDetection(target)
  }
  const projectId = currentSurvey?.project_id
  const verifyParams = new URLSearchParams(searchParams)
  verifyParams.delete('det')
  if (selectedItem?.projectId) verifyParams.set('project', selectedItem.projectId)
  const baseline = useQuery({
    queryKey: [...surveyBaselineKey(authEpoch, projectId), id, datasetId],
    enabled: !!(projectId && id && datasetId && currentSurvey?.reviewDataset?.id === datasetId),
    retry: false,
    queryFn: async ({ signal }) => {
      const dataset = currentSurvey?.reviewDataset
      if (!projectId || !dataset || dataset.id !== datasetId || dataset.projectId !== projectId || dataset.surveyTaskId !== id) throw new Error('Sai phạm vi bản nộp.')
      if (!dataset.scope?.length || dataset.scope.some(scope => !scope.routeVersionId || !scope.segmentSetId || !scope.targetBand || !scope.segmentIds?.length || scope.segmentIds.some(segment => !segment))) return null
      const sets = [...new Set(dataset.scope.map(scope => scope.segmentSetId))]
      const rows = (await Promise.all(sets.map(async segmentSetId => {
        const { data } = await apiClient.get<{ items: { routeVersionId: string; segmentSetId: string; segmentId: string; targetBand: string; datasetId: string }[]; nextCursor?: string }>(
          `/projects/${projectId}/baseline-selections`, { params: { segmentSetId }, signal })
        if (!Array.isArray(data?.items) || data.nextCursor || data.items.some(row => row.segmentSetId !== segmentSetId ||
            !row.routeVersionId || !row.segmentId || !row.targetBand || !row.datasetId)) throw new Error('Nguồn mốc tham chiếu chưa đầy đủ.')
        return data.items
      }))).flat()
      const key = (route: string, set: string, segment: string, band: string) => JSON.stringify([route, set, segment, band])
      const scopeKeys = new Set(dataset.scope.flatMap(scope => scope.segmentIds.map(segment => key(scope.routeVersionId, scope.segmentSetId, segment, scope.targetBand))))
      const chosen = new Map<string, string>()
      for (const row of rows) {
        const id = key(row.routeVersionId, row.segmentSetId, row.segmentId, row.targetBand)
        if (!scopeKeys.has(id)) continue
        if (chosen.has(id)) throw new Error('Nguồn trả nhiều mốc cho cùng phân đoạn và dải.')
        chosen.set(id, row.datasetId)
      }
      return { total: scopeKeys.size, current: [...chosen.values()].filter(dataset => dataset === datasetId).length }
    },
  })
  const reviewDataset = currentSurvey?.reviewDataset
  const baselineLabel = !reviewDataset ? undefined
    : baseline.isError ? 'Không đọc được mốc tham chiếu.'
      : baseline.isPending ? 'Đang đọc mốc tham chiếu…'
        : baseline.data ? `${baseline.data.current}/${baseline.data.total}`
          : 'Bản nộp thiếu phạm vi để đối chiếu Baseline.'

  // Đọc nhiệm vụ và bản nộp theo phạm vi của màn thẩm định.
  useEffect(() => {
    if (datasetId) return
    let isMounted = true
    const loadSurveyData = async () => {
      if (!id) {
        setCurrentSurvey(null) // đổi sang route không có :id thì bỏ đợt bay cũ, không hiển thị nhầm
        setIsLoadingSurvey(false)
        return
      }
      try {
        setIsLoadingSurvey(true); setCurrentSurvey(null); setSurveyError('')
        const survey = await surveyService.getSurveyById(id)
        if (isMounted) {
          setCurrentSurvey(survey || null)
        }
      } catch (err) {
        if (isMounted) setSurveyError('Không tải được nhiệm vụ khảo sát.')
      } finally {
        if (isMounted) {
          setIsLoadingSurvey(false)
        }
      }
    }
    loadSurveyData()
    return () => {
      isMounted = false
    }
  }, [id, datasetId, authEpoch])

  if (surveyError) {
    return (
      <div className="p-4">
        <ErrorState
          title="Không tải được nhiệm vụ khảo sát"
          message={surveyError}
          onRetry={() => {
            if (datasetId) {
              void mission.refetch()
            } else {
              setSurveyError('')
              setIsLoadingSurvey(true)
              if (id) {
                void surveyService
                  .getSurveyById(id)
                  .then((s) => setCurrentSurvey(s || null))
                  .catch(() => setSurveyError('Không tải được nhiệm vụ khảo sát.'))
                  .finally(() => setIsLoadingSurvey(false))
              }
            }
          }}
        />
      </div>
    )
  }

  // Trường hợp đang tải
  if (isLoadingSurvey) {
    return (
      <div
        data-testid="ai-review-loading"
        className="bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-12 flex flex-col items-center justify-center space-y-3 min-h-[400px]"
      >
        <RefreshCw aria-hidden="true" size={32} className="text-[var(--accent-ink)] animate-spin"/>
        <p className="text-xs text-[var(--text-muted)] font-medium">Đang tải hồ sơ đợt bay và dữ liệu thẩm định AI từ máy chủ...</p>
      </div>
    )
  }

  // Không bao giờ render trang trắng khi có :id nhưng không đọc được hồ sơ nhiệm vụ
  if (id && !currentSurvey) {
    return (
      <div className="p-4" data-testid="ai-review-missing-survey">
        <ErrorState
          title="Không đọc được hồ sơ nhiệm vụ thẩm định AI"
          message="Hồ sơ đợt bay chưa sẵn sàng hoặc phiên tải dữ liệu bị gián đoạn. Bấm thử lại để đọc lại từ máy chủ."
          onRetry={() => {
            if (datasetId) {
              void mission.refetch()
            } else {
              setSurveyError('')
              setIsLoadingSurvey(true)
              void surveyService
                .getSurveyById(id)
                .then((s) => setCurrentSurvey(s || null))
                .catch(() => setSurveyError('Không tải được nhiệm vụ khảo sát.'))
                .finally(() => setIsLoadingSurvey(false))
            }
          }}
        />
      </div>
    )
  }

  // TRƯỜNG HỢP: ĐỢT BAY ĐANG LÊN LỊCH BAY (CHƯA THỰC HIỆN BAY - CHƯA CÓ DỮ LIỆU AI)
  if (currentSurvey && currentSurvey.status === 'SCHEDULED') {
    const startKm = currentSurvey.start_km.trim() ? Number(currentSurvey.start_km) : Number.NaN
    const endKm = currentSurvey.end_km.trim() ? Number(currentSurvey.end_km) : Number.NaN
    return (
      <div className="space-y-4">
        <div className="bg-[var(--surface-raised)] rounded-xl px-5 py-3.5 shadow-2xs border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <Link
            to={listHref}
            state={listState}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:underline transition-colors"
          >
            <ArrowLeft aria-hidden="true" size={14}/>
            <span>Quay lại danh sách đợt bay</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]">
            <Clock aria-hidden="true" size={14} className="text-[var(--accent-ink)]"/>
            Trạng thái: Lên lịch bay
          </span>
        </div>

        {/* Thông báo chưa bay & Thẻ thông tin */}
        <div className="bg-[var(--surface-raised)] rounded-xl p-6 shadow-2xs border border-[var(--border)] space-y-6">
          <div className="border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-2 text-[var(--foreground)]">
              <PlaneTakeoff aria-hidden="true" size={24} className="text-[var(--accent-ink)]"/>
              <h1 className="text-lg font-bold">{currentSurvey.title}</h1>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Mã nhiệm vụ: <strong className="font-mono text-[var(--foreground)]">{currentSurvey.code}</strong> • Dự án: {currentSurvey.project_name}
            </p>
          </div>

          <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4 flex items-start gap-3">
            <Info aria-hidden="true" size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"/>
            <div className="text-xs text-[var(--foreground)] leading-relaxed">
              <p className="font-bold mb-1">Chuyến bay đang ở trạng thái Chuẩn bị / Lên lịch bay:</p>
              <p className="text-[var(--text-secondary)]">
                Máy chủ chưa có lần chạy AI nào gắn với nhiệm vụ của đợt này (nhiệm vụ chưa nộp bản dữ liệu, hoặc chưa tạo lần chạy AI). Phát hiện AI chỉ xuất hiện sau khi có bản nộp bộ dữ liệu và PM tạo lần chạy AI ở chi tiết nhiệm vụ khảo sát.
              </p>
            </div>
          </div>

          {/* Grid thông số nhiệm vụ bay */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-muted)] block text-[11px]">Đoạn lý trình:</span>
              <span className="font-bold text-[var(--foreground)] text-sm mt-0.5 block">{Number.isFinite(startKm) && Number.isFinite(endKm)
                ? <>Km {formatKmTrunc2(startKm)} → Km {formatKmTrunc2(endKm)}</>
                : 'Chưa có lý trình'}</span>
            </div>
            <div className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-muted)] block text-[11px]">Phi công chỉ định:</span>
              <span className="font-bold text-[var(--foreground)] text-sm mt-0.5 block">{currentSurvey.pilot_name}</span>
            </div>
            <div className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-muted)] block text-[11px]">Thiết bị Drone:</span>
              <span className="font-bold text-[var(--foreground)] text-sm mt-0.5 block">{currentSurvey.drone_model}</span>
            </div>
            <div className="p-3.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-muted)] block text-[11px]">Ngày bay dự kiến:</span>
              <span className="font-bold text-[var(--foreground)] text-sm mt-0.5 block">{currentSurvey.flight_date}</span>
            </div>
          </div>

          {/* Nút hành động */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => navigate(listHref, { state: listState })}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--hover-bg)] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft aria-hidden="true" size={16}/>
              <span>Quay lại danh sách khảo sát</span>
            </button>

          </div>
        </div>
      </div>
    )
  }

  const taskId = currentSurvey?.task_ids?.[0]
  if (taskId) {
    backSearch.set('surveyRecordId', taskId)
    backSearch.set('surveyRecordKind', 'TASK')
    if (datasetId) backSearch.set('datasetId', datasetId)
  }

  const decisionScope = JSON.stringify([authEpoch, projectId, id, runId, datasetId, workId, jobId, selectedItem?.id])

  // TRƯỜNG HỢP: ĐÃ BAY VÀ SẴN SÀNG THẨM ĐỊNH AI CANVAS
  return (
    <div className="ai-review space-y-3">
      {!id && <div role="alert" className="rg-alert rg-alert-warn"><p className="flex-1 min-w-0">Chưa chọn đợt khảo sát: đường dẫn thiếu mã nhiệm vụ. Mở từ danh sách khảo sát để xem phát hiện AI của đúng đợt.</p></div>}
      {(runId || workId) && (
        <div role="note" data-testid="ai-run-scope-banner" className="rg-alert bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--foreground)]">
          <Bot aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0"/>
          <p className="flex-1 min-w-0 text-xs">
            {datasetId ? 'Kết quả nhận diện từ bản nộp khảo sát' : 'Kết quả nhận diện khảo sát'}{workId ? ' · AI thực' : ''}.
          </p>
        </div>
      )}
      {detectionsError && <div role="alert" className="rg-alert rg-alert-error">
        <p className="flex-1 min-w-0">{detectionsError}</p>
        <button type="button" className="rg-btn" onClick={reloadDetections}>Thử lại trang phát hiện lỗi</button>
      </div>}
      {selectionError && <div role="alert" data-testid="ai-detection-not-found" className="rg-alert rg-alert-error"><p className="flex-1 min-w-0">{selectionError}</p></div>}
      {videoError && <div role="alert" className="rg-alert rg-alert-error"><p>{videoError}</p><button type="button" className="rg-btn" onClick={retryVideo}>Thử lại nguồn video</button></div>}
      {/* Breadcrumb, Topbar, Data Quality Assessment, AI Job Progress */}
      <MissionHeader
        basePath={basePath}
        missionTitle={currentSurvey?.title || 'Nhiệm vụ bay khảo sát trắc địa'}
        missionStatus={currentSurvey?.status}
        taskCode={currentSurvey?.code === currentSurvey?.id ? undefined : currentSurvey?.code}
        canLeave={canLeave}
        baseline={baselineLabel}
        statisticsComplete={statisticsComplete}
        pendingCount={pendingCount}
        listHref={listHref}
        listState={listState}
        detailHref={taskId ? `${basePath}/surveys?${backSearch}` : undefined}
        reviewedCount={reviewedCount}
        totalCount={totalCount}
        approvedCount={approvedCount}
        rejectedCount={rejectedCount}
        reviewProgressPercent={reviewProgressPercent}
      />

      <div className="ai-review-workspace grid gap-3">
        {/* Detection rail */}
        <MissionTriageList
          prioritySelectedItem={selectedItem}
          playbackDetectionId={isPlaying ? playbackDetectionId : null}
          listComplete={listComplete}
          isLoadingDetections={isLoadingDetections}
          loadingNextBatch={loadingNextBatch}
          statisticsComplete={statisticsComplete}
          candidateLoadingId={candidateLoadingId}
          onVisibleDetection={onVisibleDetection}
          loadedCount={loadedCount}
          prefetchedFrameCount={prefetchedFrameCount}
          totalUniqueFrames={totalUniqueFrames}
          detections={detections}
          detectionScope={detectionScope}
          selectedDetectionId={selectedDetectionId}
          onSelectDetection={handleSelectDetection}
          onRetryDetection={retryDetection}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          totalCount={totalCount}
          approvedCount={approvedCount}
          rejectedCount={rejectedCount}
          pendingCount={pendingCount}
        />

        {/* Main review canvas */}
        <MissionViewer
          previousItem={selectedIndex > 0 ? filtered[selectedIndex - 1] : undefined}
          nextItem={selectedIndex >= 0 ? filtered[selectedIndex + 1] : undefined}
          prefetchItems={selectedIndex >= 0
            ? (navDirection >= 0
                ? [
                    selectedItem ?? undefined,
                    filtered[selectedIndex + 1],
                    filtered[selectedIndex + 2],
                    filtered[selectedIndex + 3],
                    filtered[selectedIndex + 4],
                    filtered[selectedIndex + 5],
                    filtered[selectedIndex + 6],
                    selectedIndex > 0 ? filtered[selectedIndex - 1] : undefined,
                  ]
                : [
                    selectedItem ?? undefined,
                    selectedIndex > 0 ? filtered[selectedIndex - 1] : undefined,
                    selectedIndex > 1 ? filtered[selectedIndex - 2] : undefined,
                    selectedIndex > 2 ? filtered[selectedIndex - 3] : undefined,
                    selectedIndex > 3 ? filtered[selectedIndex - 4] : undefined,
                    selectedIndex > 4 ? filtered[selectedIndex - 5] : undefined,
                    filtered[selectedIndex + 1],
                  ])
            : [selectedItem ?? undefined]}
          position={selectedIndex >= 0 ? selectedIndex + 1 : undefined}
          filteredCount={filtered.length}
          listComplete={listComplete && (statusFilter === 'ALL' || statisticsComplete)}
          gps={selectedItem && droneGps ? droneGps(selectedItem) : undefined}
          onRetryGps={reloadDroneGps}
          onFocusSelectedGps={focusSelectedGps}
          isCanvasFullscreen={isCanvasFullscreen}
          setIsCanvasFullscreen={setIsCanvasFullscreen}
          viewerMode={viewerMode}
          setViewerMode={setViewerMode}
          isAiOverlayVisible={isAiOverlayVisible}
          setIsAiOverlayVisible={setIsAiOverlayVisible}
          detectionSeek={detectionSeek}
          onPlaybackDetection={setPlaybackDetectionId}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          playbackSpeed={playbackSpeed}
          setPlaybackSpeed={setPlaybackSpeed}
          selectedDetectionId={selectedDetectionId}
          onSelectDetection={handleSelectDetection}
          videoSourceItem={videoSourceItem}
          onBufferingChange={setMediaBuffering}
          statisticsComplete={statisticsComplete}
          detections={detections}
          selectedItem={selectedItem}
          corridorMapContainerRef={corridorMapContainerRef}
          showToast={showToast}
        />

        <aside className="ai-review-decision min-w-0 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 rg-holo-card"
          aria-label={isSupervisor ? 'Thẩm tra kỹ thuật khiếm khuyết' : 'Quyết định thẩm định'}>
          {selectedItem?.detailState === 'ready' && selectedItem.projectId ? (
            <DefectDetailVerify key={decisionScope}
              workspace={{ item: selectedItem, update: updateDetection, gps: droneGps?.(selectedItem), retryGps: reloadDroneGps,
                initialNotes: staleNotes.current?.scope === decisionScope ? staleNotes.current.text : '',
                preserveNotes: text => { staleNotes.current = { scope: decisionScope, text } },
                baselineLocked: isBaselineLocked || currentSurvey?.status === 'BASELINE_LOCKED', onDraftChange, onBusyChange }} />
          ) : (
            <div className="text-sm space-y-2.5" role="status" data-testid="ai-review-detail-placeholder">
              <h2 className="font-bold text-[var(--foreground)]">{isSupervisor ? 'Thẩm tra kỹ thuật khiếm khuyết' : 'Quyết định thẩm định'}</h2>
              {selectedItem?.detailState === 'error' ? (
                <>
                  <p className="text-xs text-[var(--danger)]">
                    Không tải được chi tiết phát hiện{selectedItem.stateError ? `: ${selectedItem.stateError}` : '.'}
                  </p>
                  <button
                    type="button"
                    className="text-xs font-semibold underline text-[var(--accent-ink)] cursor-pointer"
                    onClick={() => retryDetection(selectedItem)}
                  >
                    Thử lại chi tiết phát hiện
                  </button>
                </>
              ) : isLoadingDetections ? (
                <div className="space-y-2 animate-pulse">
                  <p className="text-xs text-[var(--text-secondary)]">Đang tải danh sách phát hiện AI từ máy chủ…</p>
                  <div className="h-3 w-3/4 rounded bg-[var(--surface-muted)]" />
                  <div className="h-3 w-1/2 rounded bg-[var(--surface-muted)]" />
                </div>
              ) : selectedDetectionId ? (
                <div className="space-y-2 animate-pulse">
                  <p className="text-xs text-[var(--text-secondary)]">Đang đọc chi tiết &amp; trạng thái phát hiện đang chọn…</p>
                  <div className="h-3 w-4/5 rounded bg-[var(--surface-muted)]" />
                  <div className="h-3 w-2/3 rounded bg-[var(--surface-muted)]" />
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">Chọn một phát hiện trong danh sách để xem chi tiết và thẩm định.</p>
              )}
            </div>
          )}
          {!isSupervisor && selectedItem?.detailState === 'ready' && selectedItem.projectId && (
            <Link
              to={basePath + '/defects/' + encodeURIComponent(selectedItem.id) + '/verify-a?' + verifyParams.toString()}
              state={{ from: window.location.pathname + '?' + searchParams.toString() }}
              onClick={event => {
                if (decisionBusy.current) {
                  event.preventDefault()
                  return
                }
                if (draft.current) {
                  event.preventDefault()
                  const dest = basePath + '/defects/' + encodeURIComponent(selectedItem.id) + '/verify-a?' + verifyParams.toString()
                  const from = window.location.pathname + '?' + searchParams.toString()
                  setPendingDiscardAction(() => () => {
                    onDraftChange(false)
                    navigate(dest, { state: { from } })
                  })
                }
              }}
              className="inline-block px-2 text-xs text-[var(--accent-ink)] underline"
            >
              Mở chi tiết và ảnh đa kỳ
            </Link>
          )}
        </aside>
      </div>

      <AppDialog
        open={Boolean(pendingDiscardAction) || (navBlocker.state === 'blocked' && !decisionBusy.current)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDiscardAction(null)
            if (navBlocker.state === 'blocked') navBlocker.reset()
          }
        }}
        title="Thay đổi chưa được lưu"
        size="sm"
        footer={
          <>
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setPendingDiscardAction(null)
                if (navBlocker.state === 'blocked') navBlocker.reset()
              }}
            >
              Ở lại
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              onClick={() => {
                const action = pendingDiscardAction
                setPendingDiscardAction(null)
                if (action) {
                  action()
                  return
                }
                if (navBlocker.state === 'blocked') {
                  onDraftChange(false)
                  navBlocker.proceed()
                }
              }}
            >
              Bỏ thay đổi và tiếp tục
            </ArcButton>
          </>
        }
      >
        <p className="text-sm text-[var(--rg-text-secondary)] leading-relaxed">
          Bạn có thay đổi chưa lưu. Bỏ thay đổi và tiếp tục?
        </p>
      </AppDialog>
    </div>
  )
}
