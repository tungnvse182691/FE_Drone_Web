import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../../api/client'
import React, { useState, useEffect } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { surveyService, type SurveyMissionItem } from '../../api/services'
import { Icon } from '../../components/ui/Icon'

import { useDroneMissionReview } from './drone-review/useDroneMissionReview'
import { MissionHeader } from './drone-review/MissionHeader'
import { MissionViewer } from './drone-review/MissionViewer'
import { MissionTriageList } from './drone-review/MissionTriageList'

export const DroneMissionAIReview: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  // Ngữ cảnh khi mở từ "Mở kết quả" của lần chạy AI vừa tạo: ?run=<runId>&dataset=<datasetId>.
  const [searchParams, setSearchParams] = useSearchParams()
  const runId = searchParams.get('run') || ''
  const workId = searchParams.get('work') || ''
  const jobId = searchParams.get('job') || ''
  const datasetId = searchParams.get('dataset') || ''
  const detParam = searchParams.get('det') || ''
  const { user } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'

  const [currentSurvey, setCurrentSurvey] = useState<SurveyMissionItem | null>(null)
  const [surveyError, setSurveyError] = useState('')
  const [isLoadingSurvey, setIsLoadingSurvey] = useState<boolean>(true)

  const {
    isAiOverlayVisible,
    setIsAiOverlayVisible,
    isPlaying,
    setIsPlaying,
    currentFrame,
    setCurrentFrame,
    detectionSeek,
    playbackSpeed,
    setPlaybackSpeed,
    totalFrames,
    setTotalFrames,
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
    handleApproveDetection,
    handleRejectDetection,
    selectedItem,
    detectionsError,
    reloadDetections,
    droneGps,
    reloadDroneGps,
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
    onSelect: (detectionId) => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set('det', detectionId); return n }, { replace: true })
  })

  const projectId = currentSurvey?.project_id
  const authEpoch = useAuthStore(state => state.authEpoch)
  const baseline = useQuery({
    queryKey: ['ai-review-baseline', authEpoch, projectId, id, datasetId],
    enabled: !!(projectId && id && datasetId && workId && jobId),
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
      return { total: scopeKeys.size, current: [...chosen.values()].filter(dataset => dataset === datasetId).length, selected: chosen.size }
    },
  })
  const baselineLabel = !(projectId && id && datasetId && workId && jobId) ? undefined
    : baseline.isError ? 'Không đọc được mốc tham chiếu.'
      : baseline.isPending ? 'Đang đọc mốc tham chiếu…'
        : !baseline.data ? 'Bản nộp chưa có thông tin phạm vi để đối chiếu mốc.'
          : baseline.data.current > 0 ? baseline.data.current + '/' + baseline.data.total + ' phân đoạn và dải dùng bản nộp này làm mốc.'
            : baseline.data.selected ? 'Mốc hiện có thuộc bản nộp khác.' : 'Chưa có mốc cho phạm vi bản nộp.'

  // Tải dữ liệu đợt bay từ Mock API Service
  useEffect(() => {
    let isMounted = true
    const controller = new AbortController()
    const loadSurveyData = async () => {
      if (!id) {
        setCurrentSurvey(null) // đổi sang route không có :id thì bỏ đợt bay cũ, không hiển thị nhầm
        setIsLoadingSurvey(false)
        return
      }
      try {
        setIsLoadingSurvey(true); setCurrentSurvey(null); setSurveyError('')
        const survey = datasetId ? await surveyService.getRealSurvey(id, datasetId, controller.signal) : await surveyService.getSurveyById(id)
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
      controller.abort()
    }
  }, [id, datasetId, authEpoch])

  if (surveyError) return <div role="alert" className="rg-alert rg-alert-error">{surveyError}</div>

  // Trường hợp đang tải
  if (isLoadingSurvey) {
    return (
      <div className="bg-white border border-[#E2E5E9] rounded-xl p-12 flex flex-col items-center justify-center space-y-3 min-h-[400px]">
        <Icon name="sync" size={32} className="text-[#C9A227] animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải hồ sơ đợt bay từ máy chủ...</p>
      </div>
    )
  }

  // TRƯỜNG HỢP: ĐỢT BAY ĐANG LÊN LỊCH BAY (CHƯA THỰC HIỆN BAY - CHƯA CÓ DỮ LIỆU AI)
  if (currentSurvey && currentSurvey.status === 'SCHEDULED') {
    return (
      <div className="space-y-4">
        {/* Breadcrumb */}
        <div className="bg-white rounded-xl px-5 py-3.5 shadow-2xs border border-[#E2E5E9] flex items-center justify-between">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Link to={`${basePath}/dashboard`} className="hover:text-[#C9A227] transition-colors flex items-center gap-1">
              <Icon name="home" size={14} />
              <span>Trang chủ</span>
            </Link>
            <Icon name="chevron_right" size={14} className="text-slate-400" />
            <Link to={`${basePath}/surveys`} className="hover:text-[#C9A227] transition-colors">
              Khảo sát & Đợt bay Drone
            </Link>
            <Icon name="chevron_right" size={14} className="text-slate-400" />
            <span className="text-slate-800 font-semibold truncate">{currentSurvey.code}</span>
          </nav>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <Icon name="schedule" size={14} className="text-amber-600" />
            Trạng thái: Lên lịch bay
          </span>
        </div>

        {/* Thông báo chưa bay & Thẻ thông tin */}
        <div className="bg-white rounded-xl p-6 shadow-2xs border border-[#E2E5E9] space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-slate-900">
              <Icon name="flight_takeoff" size={24} className="text-[#C9A227]" />
              <h1 className="text-lg font-bold">{currentSurvey.title}</h1>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Mã nhiệm vụ: <strong className="font-mono text-slate-800">{currentSurvey.code}</strong> • Dự án: {currentSurvey.project_name}
            </p>
          </div>

          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4 flex items-start gap-3">
            <Icon name="info" size={20} className="text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-bold mb-1">Chuyến bay đang ở trạng thái Chuẩn bị / Lên lịch bay:</p>
              <p>
                Máy chủ chưa có lần chạy AI nào gắn với nhiệm vụ của đợt này (nhiệm vụ chưa nộp bản dữ liệu, hoặc chưa tạo lần chạy AI). Phát hiện AI chỉ xuất hiện sau khi có bản nộp bộ dữ liệu và PM tạo lần chạy AI ở chi tiết nhiệm vụ khảo sát.
              </p>
            </div>
          </div>

          {/* Grid thông số nhiệm vụ bay */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Đoạn lý trình:</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{currentSurvey.start_km} → {currentSurvey.end_km}</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Phi công chỉ định:</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{currentSurvey.pilot_name}</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Thiết bị Drone:</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{currentSurvey.drone_model}</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block text-[11px]">Ngày bay dự kiến:</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{currentSurvey.flight_date}</span>
            </div>
          </div>

          {/* Nút hành động */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => navigate(`${basePath}/surveys`)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Icon name="arrow_back" size={16} />
              <span>Quay lại danh sách khảo sát</span>
            </button>

          </div>
        </div>
      </div>
    )
  }

  // TRƯỜNG HỢP: ĐÃ BAY VÀ SẴN SÀNG THẨM ĐỊNH AI CANVAS
  return (
    <div className="space-y-4">
      {!id && <div role="alert" className="rg-alert rg-alert-warn"><p className="flex-1 min-w-0">Chưa chọn đợt khảo sát: đường dẫn thiếu mã nhiệm vụ. Mở từ danh sách khảo sát để xem phát hiện AI của đúng đợt.</p></div>}
      {(runId || workId) && (
        <div role="note" data-testid="ai-run-scope-banner" className="rg-alert bg-brand-surfaceAlt border-brand-border text-slate-700">
          <Icon name="smart_toy" size={16} className="text-brand-navy shrink-0" />
          <p className="flex-1 min-w-0 text-xs">
            {datasetId ? 'Kết quả nhận diện từ bản nộp khảo sát' : 'Kết quả nhận diện khảo sát'}{workId ? ' · AI thực' : ''}.
          </p>
          <button type="button" onClick={() => setSearchParams({}, { replace: true })} className="text-xs font-semibold underline cursor-pointer whitespace-nowrap">Xem tất cả lần chạy của nhiệm vụ</button>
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
        setCurrentFrame={setCurrentFrame}
        showToast={showToast}
        baseline={baselineLabel}
        statisticsComplete={statisticsComplete}
        pendingCount={pendingCount}
        detailHref={currentSurvey?.task_ids?.[0] ? `${basePath}/surveys?surveyRecordId=${currentSurvey.task_ids[0]}&surveyRecordKind=TASK` : undefined}
        droneModel={currentSurvey?.drone_model}
        totalPhotos={currentSurvey?.total_photos}
        aiDetectionsCount={detections.length}
        reviewedCount={reviewedCount}
        totalCount={totalCount}
        approvedCount={approvedCount}
        rejectedCount={rejectedCount}
        reviewProgressPercent={reviewProgressPercent}
      />

      <section className="grid grid-cols-1 md:grid-cols-3 gap-3" aria-label="Phạm vi thẩm định AI">
        <div className="rounded-xl border border-brand-border bg-white p-3 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#756A62]">Bản nộp đang xem</p>
          <p className="mt-1 truncate text-sm font-semibold text-[#241D19]">{datasetId ? 'Bản nộp khảo sát đang xem' : 'Chưa chọn bản nộp'}</p>
        </div>
        <div className="rounded-xl border border-brand-border bg-white p-3 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#756A62]">Lần chạy AI</p>
          <p className="mt-1 truncate text-sm font-semibold text-[#241D19]">{workId ? 'AI thực · Đang đối chiếu theo lần chạy' : 'Chưa chọn lần chạy'}</p>
        </div>
        <div className="rounded-xl border border-brand-border bg-white p-3 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#756A62]">Nguồn vị trí</p>
          <p className="mt-1 text-sm font-semibold text-[#241D19]">GPS drone tách khỏi vị trí hư hỏng</p>
        </div>
      </section>

      {/* Interactive AI Review Workspace (60/40 Split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Main review canvas */}
        <MissionViewer
          isCanvasFullscreen={isCanvasFullscreen}
          setIsCanvasFullscreen={setIsCanvasFullscreen}
          viewerMode={viewerMode}
          setViewerMode={setViewerMode}
          isAiOverlayVisible={isAiOverlayVisible}
          setIsAiOverlayVisible={setIsAiOverlayVisible}
          currentFrame={currentFrame}
          setCurrentFrame={setCurrentFrame}
          detectionSeek={detectionSeek}
          totalFrames={totalFrames}
          setTotalFrames={setTotalFrames}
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

        {/* Detection rail */}
        <MissionTriageList
          prioritySelectedItem={selectedItem}
          listComplete={listComplete}
          isLoadingDetections={isLoadingDetections}
          loadingNextBatch={loadingNextBatch}
          statisticsComplete={statisticsComplete}
          candidateLoadingId={candidateLoadingId}
          onVisibleDetection={onVisibleDetection}
          loadedCount={loadedCount}
          detections={detections}
          droneGps={droneGps}
          onRetryGps={reloadDroneGps}
          detectionScope={detectionScope}
          selectedDetectionId={selectedDetectionId}
          onSelectDetection={handleSelectDetection}
          onRetryDetection={retryDetection}
          onApproveDetection={handleApproveDetection}
          onRejectDetection={handleRejectDetection}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          totalCount={totalCount}
          approvedCount={approvedCount}
          rejectedCount={rejectedCount}
          pendingCount={pendingCount}
          reviewedCount={reviewedCount}
          reviewProgressPercent={reviewProgressPercent}
          showToast={showToast}
          surveyRange={currentSurvey ? `${currentSurvey.start_km} → ${currentSurvey.end_km}` : undefined}
          isBaselineLocked={isBaselineLocked || currentSurvey?.status === 'BASELINE_LOCKED'}
        />
      </div>
    </div>
  )
}
