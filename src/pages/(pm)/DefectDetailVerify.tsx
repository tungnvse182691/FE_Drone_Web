import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { DefectRecurrenceHistory } from './defect-verify/DefectRecurrenceHistory'
import { DefectSourcesPanel } from './defect-verify/DefectSourcesPanel'
import { DefectRecurrenceForm } from './defect-verify/DefectRecurrenceForm'
import type { RecurrenceInput } from '../../api/services/defectRecurrenceService'
import { Card } from '../../components/ui/Card'
import {
  surveyService,
  BackendDefectDto,
  formatDefectTypeLabel
} from '../../api/services/surveyService'
import { apiClient } from '../../api/client'
import { projectService } from '../../api/services/projectService'
import { aiApiErrorText } from '../../api/services/aiRunDetailService'
import { triageService } from '../../api/services/triageService'
import { defectTypeCatalog, type DefectTypeOption } from '../../api/services/defectTypeCatalog'
import { isSeverity, severityFromLabel } from '../../utils/severity'
import { DefectStatus, Severity, DefectType, RoleCode } from '../../types/enums'
import { Defect } from '../../types/domain'
import { useAuthStore } from '../../store/authStore'
import { gpsAtDetection } from './drone-review/droneTelemetry'
import { defectGpsPoint } from './drone-review/detectionLocation'
import { AIDetectionItem } from './drone-review/types'
import { Icon } from '../../components/ui/Icon'
import { DefectVerifyHeader } from './defect-verify/DefectVerifyHeader'
import { DefectBoundingBoxViewer } from './defect-verify/DefectBoundingBoxViewer'
import { DefectTemporalComparison } from './defect-verify/DefectTemporalComparison'
import { DefectGisMapViewer } from './defect-verify/DefectGisMapViewer'
import { DefectVerifyForm } from './defect-verify/DefectVerifyForm'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'

const STANDARD_DEFECT_CODES = new Set<string>([
  DefectType.LONGITUDINAL_CRACK,
  DefectType.POTHOLE,
  DefectType.TRANSVERSE_CRACK,
  DefectType.ALLIGATOR_CRACK,
  DefectType.RUTTING,
  DefectType.RAVELING
])

function resolveDomainDefectType(rawCode?: string | null): DefectType {
  const upper = (rawCode || '').toUpperCase()
  if (upper === 'POTHOLE') return DefectType.POTHOLE
  if (upper === 'TRANSVERSE_CRACK') return DefectType.TRANSVERSE_CRACK
  if (upper === 'ALLIGATOR_CRACK') return DefectType.ALLIGATOR_CRACK
  if (upper === 'RUTTING') return DefectType.RUTTING
  if (upper === 'RAVELING') return DefectType.RAVELING
  return DefectType.LONGITUDINAL_CRACK
}

function mapDetectionToDefect(
  item: AIDetectionItem,
  projectId: string,
  projectName: string,
  companionRunItem?: AIDetectionItem | null
): Defect {
  const bboxX = item.rawBbox?.x ?? (parseFloat(item.bbox?.left || '20%') / 100 || 0.2)
  const bboxY = item.rawBbox?.y ?? (parseFloat(item.bbox?.top || '20%') / 100 || 0.2)
  const bboxW = item.rawBbox?.width ?? (parseFloat(item.bbox?.width || '30%') / 100 || 0.3)
  const bboxH = item.rawBbox?.height ?? (parseFloat(item.bbox?.height || '25%') / 100 || 0.25)

  let status = DefectStatus.OPEN
  if (item.status === 'APPROVED') status = DefectStatus.VERIFIED
  if (item.status === 'REJECTED') status = DefectStatus.REJECTED

  let severity = Severity.HIGH
  const sev = (item.severityLevel || '').toUpperCase()
  if (sev.includes('CRITICAL') || sev.includes('L3') || sev.includes('KHẨN CẤP')) {
    severity = Severity.CRITICAL
  } else if (sev.includes('HIGH') || sev.includes('L2') || sev.includes('CẦN XỬ LÝ') || sev.includes('NGHIÊM TRỌNG')) {
    severity = Severity.HIGH
  } else if (sev.includes('LOW') || sev.includes('L1') || sev.includes('NHẸ')) {
    severity = Severity.LOW
  } else if (sev.includes('MEDIUM') || sev.includes('TRUNG BÌNH')) {
    severity = Severity.MEDIUM
  }

  const defectType = resolveDomainDefectType(item.reviewedTypeCode || item.rawTypeCode)
  const gps = defectGpsPoint(item.defectGeometry)
  const kmVal = typeof item.kmValue === 'number' ? item.kmValue : Number.NaN

  let prevBbox = undefined
  if (companionRunItem) {
    prevBbox = companionRunItem.rawBbox || {
      x: parseFloat(companionRunItem.bbox?.left || '20%') / 100 || 0.2,
      y: parseFloat(companionRunItem.bbox?.top || '20%') / 100 || 0.2,
      width: parseFloat(companionRunItem.bbox?.width || '30%') / 100 || 0.3,
      height: parseFloat(companionRunItem.bbox?.height || '25%') / 100 || 0.25
    }
  }

  return {
    id: item.id,
    code: item.code,
    survey_id: item.runId || projectId,
    project_id: projectId,
    project_name: projectName,
    chainage_km: kmVal,
    gps_lat: gps?.lat ?? NaN,
    gps_lng: gps?.lng ?? NaN,
    defect_type: defectType,
    severity,
    confidence_score: item.confidence / 100,
    status,
    image_url: '',
    previous_epoch_image_url: undefined,
    previous_epoch_frame_id: companionRunItem?.frameFileId,
    previous_epoch_bbox: prevBbox,
    previous_epoch_label: companionRunItem
      ? `Kỳ khảo sát trước (${companionRunItem.fixtureVersion || 'Road-YOLOv9'} • ${companionRunItem.type} ${companionRunItem.confidence}%)`
      : undefined,
    current_epoch_label: `Kỳ khảo sát hiện tại (${item.fixtureVersion || 'Road-YOLOv9'} • ${item.type} ${item.confidence}%)`,
    bounding_box: {
      x: bboxX,
      y: bboxY,
      width: bboxW,
      height: bboxH
    },
    created_at: new Date().toISOString().slice(0, 10),
    source_kind: 'AI_DETECTION',
    run_id: item.runId,
    fixture_version: item.fixtureVersion,
    frame_file_id: item.frameFileId,
    timestamp_ms: item.timestampMs,
    source_version: item.sourceVersion,
    geometry_version: item.geometryVersion,
    route_version_id: item.routeVersionId,
    disposition_id: item.disposition?.decisionId || null,
    disposition_version: item.disposition?.version || null,
    decision_kind: item.decisionKind,
    linked_defect_id: item.decisionKind === 'LINK_EXISTING' ? item.defectId : null
  }
}

function mapBackendDefectDtoToDomain(
  dto: BackendDefectDto,
  projectId: string,
  projectName: string
): Defect {
  const gps = defectGpsPoint(dto.geometry)
  const sevMap: Record<string, Severity> = {
    CRITICAL: Severity.CRITICAL,
    HIGH: Severity.HIGH,
    MEDIUM: Severity.MEDIUM,
    LOW: Severity.LOW
  }
  const status =
    dto.status === 'VERIFIED'
      ? DefectStatus.VERIFIED
      : dto.status === 'REJECTED'
      ? DefectStatus.REJECTED
      : DefectStatus.OPEN

  return {
    id: dto.id,
    code: `#DEF-${dto.id.slice(0, 8).toUpperCase()}`,
    survey_id: projectId,
    project_id: projectId,
    project_name: projectName,
    // BE không trả lý trình cho khiếm khuyết (DefectViewDto không có trường này)
    chainage_km: Number.NaN,
    gps_lat: gps?.lat ?? NaN,
    gps_lng: gps?.lng ?? NaN,
    defect_type: resolveDomainDefectType(dto.defectTypeCode),
    severity: sevMap[dto.severity || 'HIGH'] || Severity.HIGH,
    confidence_score: 1.0,
    status,
    image_url: '',
    bounding_box: { x: 0, y: 0, width: 0, height: 0 },
    created_at: new Date().toISOString().slice(0, 10),
    source_kind: 'DEFECT',
    route_version_id: dto.roadSectionVersionId,
    version: dto.version,
    verification_status: dto.status,
    lifecycle_status: dto.status
  }
}

export const DefectDetailVerify: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, authEpoch } = useAuthStore()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const fallbackReturnUrl = isSupervisor ? '/sup/ai-inbox' : '/pm/ai-inbox'
  const detailParams = new URLSearchParams(location.search)
  const detailDatasetId = detailParams.get('dataset') || ''
  const detailProjectId = detailParams.get('project') || ''
  const detailScope = JSON.stringify([authEpoch, id, detailDatasetId, detailProjectId])
  const latestDetailScope = useRef(detailScope)
  latestDetailScope.current = detailScope
  const isDetailCurrent = useCallback(
    () => latestDetailScope.current === detailScope && useAuthStore.getState().authEpoch === authEpoch,
    [detailScope, authEpoch],
  )
  const returnUrl = (location.state as any)?.from || fallbackReturnUrl

  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const decisionGuard = useSubmitGuard()
  const [apiError, setApiError] = useState<string | null>(null)

  const [allDetections, setAllDetections] = useState<
    Array<{ item: AIDetectionItem; projectId: string; projectName: string }>
  >([])
  const [allDefects, setAllDefects] = useState<
    Array<{ dto: BackendDefectDto; projectId: string; projectName: string }>
  >([])

  const [customDefectType, setCustomDefectType] = useState<DefectType | string | null>(null)
  // Mức độ: không mặc định; chỉ lấy khi máy chủ có giá trị hợp lệ, còn lại PM phải tự chọn.
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [typeCatalog, setTypeCatalog] = useState<{ status: 'loading' | 'error' | 'ready'; items: DefectTypeOption[]; error: string }>({ status: 'loading', items: [], error: '' })
  const [typeCatalogReload, setTypeCatalogReload] = useState(0)
  const [notes, setNotes] = useState('')
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [isRecurrent, setIsRecurrent] = useState(false)
  const [linkedPriorCode, setLinkedPriorCode] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 4000)
  }

  const loadBackendData = useCallback(async (silent: boolean = false) => {
    if (!isDetailCurrent()) return
    if (!silent) setIsLoading(true)
    setApiError(null)
    setAllDetections([]); setAllDefects([])
    try {
      if (detailDatasetId || detailProjectId) {
        let projectId = detailProjectId
        if (detailDatasetId) {
          const { data: dataset } = await apiClient.get<{ id: string; projectId: string }>(`/datasets/${detailDatasetId}`)
          if (dataset.id !== detailDatasetId || !dataset.projectId || (projectId && projectId !== dataset.projectId)) throw new Error('Bộ dữ liệu không khớp dự án đang chọn.')
          projectId = dataset.projectId
        }
        if (!id) throw new Error('Thiếu ID ứng viên AI cần đọc.')
        const item = await surveyService.getDetectionDetail(projectId, id)
        if (isDetailCurrent()) setAllDetections([{ item, projectId, projectName: '' }])
        return
      }
      let projects = projectService.getProjects()
      if (!projects || projects.length === 0) {
        projects = await projectService.fetchProjects()
      }

      const scopedProjects = isSupervisor
        ? projects
        : projects.filter((p) => {
            if (!user) return true
            const uEmail = (user.email || '').toLowerCase()
            const pmEmail = (p.pm_email || '').toLowerCase()
            const pmName = (p.pm_name || '').toLowerCase()
            if (user.id && p.pm_user_id && user.id === p.pm_user_id) return true
            if (uEmail && pmEmail && uEmail === pmEmail) return true
            if (uEmail.includes('pm-a') && (pmEmail.includes('pm-a') || pmName.includes('pm-a'))) return true
            if (uEmail.includes('pm-b') && (pmEmail.includes('pm-b') || pmName.includes('pm-b'))) return true
            return false
          })

      const targetProjects = scopedProjects.length > 0 ? scopedProjects : projects

      const detEntries: Array<{ item: AIDetectionItem; projectId: string; projectName: string }> = []
      const defEntries: Array<{ dto: BackendDefectDto; projectId: string; projectName: string }> = []

      for (const proj of targetProjects) {
        try {
          const dets = await surveyService.getAllProjectAiDetections(proj.id)
          for (const d of dets) {
            detEntries.push({ item: d, projectId: proj.id, projectName: proj.name })
          }
        } catch (err) {
          console.warn(`Không thể tải AI detections của dự án ${proj.id}:`, err)
          setApiError(aiApiErrorText(err, `Không tải được phát hiện AI của dự án ${proj.name}`))
        }

        try {
          const defs = await surveyService.getProjectDefects(proj.id)
          for (const df of defs) {
            defEntries.push({ dto: df, projectId: proj.id, projectName: proj.name })
          }
        } catch (err) {
          console.warn(`Không thể tải Defects của dự án ${proj.id}:`, err)
        }
      }

      const rawTargetId = (id || '').toLowerCase()
      const isDirectDet = detEntries.some(
        (e) =>
          e.item.id.toLowerCase() === rawTargetId ||
          ((e.item as any).legacyId && (e.item as any).legacyId.toLowerCase() === rawTargetId) ||
          e.item.code.toLowerCase() === rawTargetId
      )
      const isDirectDef = defEntries.some((e) => e.dto.id.toLowerCase() === rawTargetId)

      if (rawTargetId && !isDirectDet && !isDirectDef) {
        let lookupErr = ''
        try {
          const allSurveys = await surveyService.getSurveys().catch((e) => { lookupErr = e instanceof Error ? e.message : 'Không tải được danh sách khảo sát'; return [] })
          for (const srv of allSurveys) {
            const srvDets = await surveyService.getSurveyDetections(srv.id).catch((e) => { lookupErr = lookupErr || (e instanceof Error ? e.message : 'Không tải được phát hiện AI'); return [] })
            const matched = srvDets.find(
              (sd) =>
                sd.id.toLowerCase() === rawTargetId ||
                ((sd as any).legacyId && (sd as any).legacyId.toLowerCase() === rawTargetId) ||
                sd.code.toLowerCase() === rawTargetId
            )
            if (matched) {
              detEntries.push({
                item: matched,
                projectId: srv.project_id,
                projectName: srv.project_name
              })
              break
            }
          }
          if (lookupErr && !detEntries.some((e) => e.item.id.toLowerCase() === rawTargetId)) setApiError(`Không tra cứu được phát hiện AI từ máy chủ: ${lookupErr}`)
        } catch {}
      }

      if (rawTargetId && !isDirectDet && !isDirectDef && /^[0-9a-f-]{36}$/i.test(rawTargetId)) {
        try {
          const caseDetail = await triageService.getCaseById(rawTargetId)
          if (caseDetail && caseDetail.project_id) {
            const pDefs = await surveyService.getProjectDefects(caseDetail.project_id)
            for (const df of pDefs) {
              if (!defEntries.some((x) => x.dto.id === df.id)) {
                defEntries.push({
                  dto: df,
                  projectId: caseDetail.project_id,
                  projectName: caseDetail.project_name
                })
              }
            }
          }
        } catch {}
      }

      const selected = detEntries.find(({ item }) => item.id.toLowerCase() === rawTargetId ||
        (item as any).legacyId?.toLowerCase() === rawTargetId || item.code.toLowerCase() === rawTargetId)
      if (selected && !isSupervisor && isDetailCurrent()) selected.item = await surveyService.refreshDetection(selected.item)
      if (isDetailCurrent()) {
        setAllDetections(detEntries)
        setAllDefects(defEntries)
      }
    } catch (err: any) {
      if (isDetailCurrent()) setApiError(aiApiErrorText(err, 'Không tải được chi tiết từ máy chủ'))
    } finally {
      if (isDetailCurrent()) setIsLoading(false)
    }
  }, [id, isSupervisor, user, detailDatasetId, detailProjectId, isDetailCurrent])

  useEffect(() => {
    loadBackendData()
  }, [loadBackendData])

  const targetId = (id || '').toLowerCase()

  const activeRecord = useMemo(() => {
    const matchedDet = allDetections.find(
      (d) =>
        d.item.id.toLowerCase() === targetId ||
        ((d.item as any).legacyId && (d.item as any).legacyId.toLowerCase() === targetId) ||
        d.item.code.toLowerCase() === targetId
    )
    if (matchedDet) {
      const companion = allDetections.find(
        (other) =>
          other.projectId === matchedDet.projectId &&
          other.item.id !== matchedDet.item.id &&
          other.item.runId !== matchedDet.item.runId
      )
      return {
        kind: 'AI_DETECTION' as const,
        segmentSetId: matchedDet.item.segmentSetId,
        segmentId: matchedDet.item.segmentId,
        rawTypeCode: matchedDet.item.reviewedTypeCode || matchedDet.item.rawTypeCode,
        rawSeverity: severityFromLabel(matchedDet.item.severityLevel),
        defect: mapDetectionToDefect(
          matchedDet.item,
          matchedDet.projectId,
          matchedDet.projectName,
          companion?.item || null
        )
      }
    }

    const matchedDef = allDefects.find((d) => d.dto.id.toLowerCase() === targetId)
    if (matchedDef) {
      return {
        kind: 'DEFECT' as const,
        segmentSetId: undefined as string | undefined,
        segmentId: matchedDef.dto.segmentId,
        rawTypeCode: matchedDef.dto.defectTypeCode,
        rawSeverity: isSeverity(matchedDef.dto.severity) ? (matchedDef.dto.severity as Severity) : null,
        defect: mapBackendDefectDtoToDomain(matchedDef.dto, matchedDef.projectId, matchedDef.projectName)
      }
    }

    // Không tìm thấy đúng ID trên URL: trả null để báo rõ, KHÔNG chọn bản ghi đầu tiên thay thế.
    return null
  }, [allDetections, allDefects, targetId])

  const defect = useMemo(() => {
    if (!activeRecord) return null
    const copy = { ...activeRecord.defect }
    if (customDefectType && STANDARD_DEFECT_CODES.has(customDefectType)) {
      copy.defect_type = customDefectType as DefectType
    }
    // Không gán URL trực tiếp để tránh trình duyệt tự gọi GET /files/{id}/content không có Bearer token
    copy.image_url = ''
    copy.previous_epoch_image_url = undefined
    return copy
  }, [activeRecord, customDefectType])

  // Mã loại hiện tại: mã PM vừa chọn từ danh mục, hoặc mã gốc của bản ghi (không tự đổi khi mã lạ).
  const effectiveTypeCode = customDefectType != null ? String(customDefectType) : (activeRecord?.rawTypeCode || '')
  useEffect(() => {
    if (user?.role !== RoleCode.PROJECT_MANAGER) { setTypeCatalog({ status: 'ready', items: [], error: '' }); return }
    const controller = new AbortController()
    setTypeCatalog({ status: 'loading', items: [], error: '' })
    defectTypeCatalog.read(controller.signal)
      .then(items => { if (!controller.signal.aborted) setTypeCatalog({ status: 'ready', items, error: '' }) })
      .catch(e => { if (!controller.signal.aborted) setTypeCatalog({ status: 'error', items: [], error: `Không tải được danh mục loại khiếm khuyết: HTTP ${e?.response?.status || ''} ${e?.response?.data?.code || e?.message || ''}`.trim() }) })
    return () => controller.abort()
  }, [user?.id, user?.role, authEpoch, typeCatalogReload])
  const typeCatalogName = effectiveTypeCode ? formatDefectTypeLabel(effectiveTypeCode) : undefined

  const [resolvedImageUrl, setResolvedImageUrl] = useState<string>('')
  const [resolvedPrevImageUrl, setResolvedPrevImageUrl] = useState<string>('')
  const [imageError, setImageError] = useState<string>('')
  const [retrying, setRetrying] = useState(false)

  // Phát hiện AI đang xem: nếu không đọc được trạng thái thẩm định (khác "chưa có quyết định") thì khóa mọi thao tác ghi.
  const detectionItem = activeRecord?.kind === 'AI_DETECTION' && defect
    ? allDetections.find((d) => d.item.id.toLowerCase() === defect.id.toLowerCase())?.item
    : undefined
  const droneTelemetry = useQuery({
    queryKey: ['verify-drone-telemetry', authEpoch, detectionItem?.projectId, detectionItem?.workId, detectionItem?.attemptId],
    enabled: user?.role === RoleCode.PROJECT_MANAGER && !!detectionItem?.projectId && !!detectionItem.workId &&
      !!detectionItem.attemptId && !Number.isFinite(defect?.gps_lat),
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => surveyService.getDroneTelemetry(detectionItem!.projectId!, detectionItem!.workId!, signal),
  })
  const droneGps = detectionItem && droneTelemetry.data ? gpsAtDetection(droneTelemetry.data, detectionItem) : undefined
  const hasPendingDecision = user?.role === RoleCode.PROJECT_MANAGER && !!detectionItem?.projectId &&
    surveyService.hasPendingCandidate(detectionItem.projectId, detectionItem.id)
  const writeLocked = defect?.source_kind === 'AI_DETECTION' &&
    (!detectionItem || !!detectionItem.stateUnknown || !!detectionItem.decisionRestricted || hasPendingDecision)
  const retryDetectionState = async () => {
    if (!detectionItem || !decisionGuard.acquire()) return
    setRetrying(true)
    setApiError(null)
    try {
      if (hasPendingDecision) await surveyService.resumeCandidate(detectionItem.projectId!, 'AI_DETECTION', detectionItem.id)
      if (!isDetailCurrent()) return
      const fresh = await surveyService.refreshDetection(detectionItem)
      if (isDetailCurrent()) setAllDetections((prev) => prev.map((e) =>
        e.projectId === fresh.projectId && e.item.id === fresh.id ? { ...e, item: fresh } : e))
    } catch (err) {
      if (isDetailCurrent()) setApiError(aiApiErrorText(err, 'Không đọc lại được trạng thái phát hiện AI'))
    } finally {
      decisionGuard.release()
      setRetrying(false)
    }
  }

  // Tải nội dung ảnh bằng phiên Web cookie (GET /files/{id}/content) rồi tạo Blob URL; lỗi hiển thị thật, không im lặng.
  useEffect(() => {
    let isMounted = true
    setImageError('')

    const currentFrameId = activeRecord?.defect?.frame_file_id
    if (currentFrameId) {
      setResolvedImageUrl('')
      surveyService.getFileContentUrl(currentFrameId).then((url) => {
        if (!isMounted) return
        if (url) setResolvedImageUrl(url)
        else setImageError(surveyService.fileContentError(currentFrameId) || 'Không tải được ảnh khung hình từ máy chủ.')
      })
    } else {
      setResolvedImageUrl('')
    }

    const prevFrameId = (activeRecord?.defect as any)?.previous_epoch_frame_id
    if (prevFrameId) {
      surveyService.getFileContentUrl(prevFrameId).then((url) => {
        if (isMounted && url) {
          setResolvedPrevImageUrl(url)
        }
      })
    } else {
      setResolvedPrevImageUrl('')
    }

    return () => {
      isMounted = false
    }
  }, [activeRecord?.defect?.frame_file_id, (activeRecord?.defect as any)?.previous_epoch_frame_id])

  const defectWithAuthImage = useMemo(() => {
    if (!defect) return null
    return {
      ...defect,
      image_url: resolvedImageUrl || '',
      previous_epoch_image_url: resolvedPrevImageUrl || undefined
    }
  }, [defect, resolvedImageUrl, resolvedPrevImageUrl])

  const matchScope = JSON.stringify([authEpoch, id, detailProjectId, detailDatasetId, defect?.project_id, defect?.id])
  const candidates = useQuery({
    queryKey: ['ai-defect-matches', matchScope, detectionItem?.sourceVersion],
    enabled: user?.role === RoleCode.PROJECT_MANAGER && defect?.source_kind === 'AI_DETECTION' &&
      !defect.decision_kind && !writeLocked && !!defect.project_id,
    queryFn: ({ signal }) => surveyService.listCandidateMatches(defect!.project_id, 'AI_DETECTION', defect!.id, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })

  useEffect(() => { setNotes('') }, [id, detailProjectId, detailDatasetId, authEpoch])

  useEffect(() => {
    if (defect) {
      setSeverity(activeRecord?.rawSeverity ?? '')

      setCustomDefectType(null)

      setIsRecurrent(defect.decision_kind === 'LINK_EXISTING')
      setLinkedPriorCode(
        defect.decision_kind === 'LINK_EXISTING' && defect.linked_defect_id
          ? `#DEF-${defect.linked_defect_id.slice(0, 8).toUpperCase()}`
          : null
      )
    }
  }, [defect?.id, defect?.decision_kind, defect?.disposition_id, defect?.linked_defect_id])

  const availableItems = useMemo(() => {
    const decisionViMap: Record<string, string> = {
      KEEP_NEW: 'Chấp nhận',
      LINK_EXISTING: 'Đã gom lỗi cũ',
      REJECT: 'Báo sai'
    }
    const statusViMap: Record<string, string> = {
      VERIFIED: 'Đã xác minh',
      REJECTED: 'Báo sai',
      OPEN: 'Chờ xử lý'
    }
    const aiOpts = allDetections.map((d) => ({
      id: d.item.id,
      label: `${d.item.code} (${d.projectName} • ${d.item.type} ${d.item.confidence}%${
        d.item.decisionKind ? ` [${decisionViMap[d.item.decisionKind] || d.item.decisionKind}]` : ' [Chờ duyệt]'
      })`
    }))
    const defOpts = allDefects.map((d) => ({
      id: d.dto.id,
      label: `#DEF-${d.dto.id.slice(0, 8).toUpperCase()} (${d.projectName} • ${formatDefectTypeLabel(d.dto.defectTypeCode)} [${statusViMap[d.dto.status || ''] || d.dto.status}])`
    }))
    return [...aiOpts, ...defOpts]
  }, [allDetections, allDefects])

  const isTemporalRoute = location.pathname.includes('/verify-b')
  const [viewMode, setViewMode] = useState<'SINGLE' | 'TEMPORAL' | 'GIS_MAP'>(
    isTemporalRoute ? 'TEMPORAL' : 'SINGLE'
  )

  useEffect(() => {
    if (location.pathname.includes('/verify-b')) {
      setViewMode('TEMPORAL')
    } else if (location.pathname.includes('/verify-a')) {
      setViewMode('SINGLE')
    }
  }, [location.pathname])

  const handleVerify = async (newStatus: DefectStatus, recurrence?: RecurrenceInput) => {
    if (!defect || user?.role !== RoleCode.PROJECT_MANAGER || (defect.source_kind === 'AI_DETECTION' && defect.decision_kind)) return
    if (writeLocked) { showToast('Chưa xác định được trạng thái thẩm định (không đọc được từ máy chủ). Bấm Thử lại trước khi ghi quyết định để tránh tạo trùng.'); return }
    if (recurrence && (user?.role !== RoleCode.PROJECT_MANAGER || defect.source_kind !== 'AI_DETECTION' || newStatus !== DefectStatus.VERIFIED)) return
    if (!notes.trim()) {
      showToast('Vui lòng nhập ý kiến / lý do thẩm định trước khi bấm Chấp nhận hoặc Báo sai!')
      return
    }

    // Loại khiếm khuyết: chỉ mã trong danh mục máy chủ (GET /catalog/defect-types); không tự chọn/đổi mã. Mức độ: PM tự chọn.
    const typeValid = typeCatalog.status === 'ready' && typeCatalog.items.some(t => t.code === effectiveTypeCode)
    const needClassification = newStatus === DefectStatus.VERIFIED || defect.source_kind === 'DEFECT'
    if (needClassification) {
      if (!typeValid) {
        showToast(typeCatalog.status === 'error' ? 'Chưa tải được danh mục loại khiếm khuyết; bấm Thử lại trước khi ghi quyết định.' : 'Hãy chọn loại khiếm khuyết hợp lệ từ danh mục trước khi ghi quyết định.')
        return
      }
      if (!isSeverity(severity)) {
        showToast('Hãy chọn mức độ nghiêm trọng trước khi ghi quyết định.')
        return
      }
    }
    const resolvedTypeCode: string | undefined = typeValid ? effectiveTypeCode : undefined
    const resolvedSeverity: Severity | undefined = isSeverity(severity) ? severity : undefined
    const resolvedCustomLabel: string | undefined = undefined

    if (!decisionGuard.acquire()) return
    setIsSubmitting(true)
    setApiError(null)

    try {
      if (defect.source_kind === 'DEFECT') {
        const evidenceIds = await surveyService.resolveDefectEvidenceIds(defect.project_id, defect.id)

        await surveyService.assessDefect(defect.project_id, defect.id, {
          defectTypeCode: resolvedTypeCode as string,
          customTypeLabel: resolvedCustomLabel,
          severity: resolvedSeverity as any,
          reason: notes.trim(),
          evidenceIds
        })

        await surveyService.verifyDefect(defect.project_id, defect.id, {
          decision: newStatus === DefectStatus.VERIFIED ? 'CONFIRM' : 'REJECT',
          verificationMethod: 'EXISTING_EVIDENCE',
          reason: notes.trim(),
          evidenceIds
        })

        showToast(
          `✅ Đã lưu quyết định (${newStatus === DefectStatus.VERIFIED ? 'Chấp nhận' : 'Báo sai'}) cho [${defect.code}] vào CSDL!`
        )
        await loadBackendData(true)
      } else {
        const decisionRes = await surveyService.decideCandidate(defect.project_id, {
          sourceKind: 'AI_DETECTION',
          sourceId: defect.id,
          runId: defect.run_id,
          segmentId: (defect as any).segment_id ?? null,
          decision: newStatus === DefectStatus.VERIFIED ? 'KEEP_NEW' : 'REJECT',
          defectTypeCode: resolvedTypeCode as string,
          customTypeLabel: resolvedCustomLabel,
          severity: resolvedSeverity as any,
          reason: notes.trim(),
          recurrence
        })
        if (!isDetailCurrent()) return

        const isVerify = newStatus === DefectStatus.VERIFIED
        const targetDecisionKind = isVerify ? 'KEEP_NEW' : 'REJECT'
        setAllDetections((prev) =>
          prev.map((entry) => {
            if (
              entry.projectId === defect.project_id && entry.item.id.toLowerCase() === defect.id.toLowerCase()
            ) {
              return {
                ...entry,
                item: {
                  ...entry.item,
                  status: isVerify ? 'APPROVED' : 'REJECTED',
                  decisionKind: targetDecisionKind,
                  defectId: decisionRes.defectId,
                  disposition: { decisionId: decisionRes.id, version: decisionRes.version },
                  decisionReason: decisionRes.reason
                }
              }
            }
            return entry
          })
        )

        const newDefCode = decisionRes.defectId
          ? `#DEF-${decisionRes.defectId.slice(0, 8).toUpperCase()}`
          : defect.code

        const msg = recurrence ? `Đã tạo [${newDefCode}] và đối chiếu liên kết tái phát trên máy chủ.` :
          newStatus === DefectStatus.VERIFIED
            ? `✅ Đã lưu quyết định Chấp nhận! Tạo hồ sơ khiếm khuyết [${newDefCode}] từ [${defect.code}].`
            : `✅ Đã lưu quyết định Báo sai cho [${defect.code}].`
        showToast(msg)
        await loadBackendData(true)
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        err?.message ||
        'Lỗi khi lưu quyết định thẩm định lên CSDL Backend.'
      setApiError(errMsg)
      showToast(`❌ Lỗi Backend: ${errMsg}`)
    } finally {
      decisionGuard.release()
      setIsSubmitting(false)
    }
  }

  const handleLinkRecurrence = async (
    targetDefectId: string,
    notesText: string
  ): Promise<boolean> => {
    if (!defect || user?.role !== RoleCode.PROJECT_MANAGER || defect.decision_kind) return false
    const snapshot = candidates.isSuccess && !candidates.isFetching ? candidates.data : undefined
    const target = snapshot?.items.find(item => item.defectId === targetDefectId)
    if (!snapshot || !target?.version) return false
    if (writeLocked) { showToast('Chưa xác định được trạng thái thẩm định (không đọc được từ máy chủ). Bấm Thử lại trước khi ghi quyết định để tránh tạo trùng.'); return false }
    if (!decisionGuard.acquire()) return false
    setIsSubmitting(true)
    setApiError(null)

    try {
      await surveyService.decideCandidate(defect.project_id, {
        sourceKind: 'AI_DETECTION',
        sourceId: defect.id,
        decision: 'LINK_EXISTING',
        targetDefectId,
        targetVersion: target.version,
        sourceVersion: snapshot.source.version,
        geometryVersion: snapshot.geometryVersion,
        reason: notesText.trim()
      })
      if (!isDetailCurrent()) return false
      showToast(`✅ Đã lưu và đọc lại quyết định gom [${defect.code}] vào [#DEF-${targetDefectId.slice(0, 8).toUpperCase()}].`)
      await loadBackendData(true)
      return true
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        err?.message ||
        'Lỗi khi gom vào khiếm khuyết hiện hữu trên CSDL Backend.'
      setApiError(errMsg)
      showToast(`❌ Lỗi Backend: ${errMsg}`)
      void candidates.refetch()
      return false
    } finally {
      decisionGuard.release()
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center space-y-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#C9A227] border-t-transparent animate-spin mx-auto" />
        <p className="text-sm font-bold text-slate-800">
          Đang tải dữ liệu ứng viên AI &amp; khiếm khuyết từ CSDL...
        </p>
      </div>
    )
  }

  if (!defect) {
    return (
      <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Icon name="error" size={24} />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900">
            {apiError ? 'Không tải được hồ sơ thẩm định' : 'Không có dữ liệu khiếm khuyết trong CSDL'}
          </h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            {apiError || `Không tìm thấy phát hiện AI hoặc Defect có ID "${id || ''}" trong dữ liệu đã đọc. Không hiển thị bản ghi khác thay thế.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(returnUrl)}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Quay lại
        </button>
      </div>
    )
  }


  return (
    <div className="space-y-6">
      {/* Error Banner minh bạch nếu API trả lỗi */}
      {apiError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Icon name="error" size={18} className="text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Thông báo lỗi từ CSDL Backend</div>
              <div className="mt-0.5 text-rose-800">{apiError}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {detectionItem?.decisionRestricted && (
        <div role="status" data-testid="ai-decision-restricted" className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs">
          <div className="font-bold">Quyết định của PM: không thuộc phạm vi Giám sát được đọc</div>
          <div className="mt-0.5">Máy chủ cho biết ứng viên {detectionItem.code} đã có quyết định, nhưng Giám sát chỉ được xem dữ kiện ứng viên. Nội dung/lý do/kết quả quyết định của PM không hiển thị ở đây (đây không phải "chưa có dữ liệu" và Giám sát không có quyền quyết định thay).</div>
        </div>
      )}
      {detectionItem && (detectionItem.stateUnknown || hasPendingDecision) && (
        <div role="alert" data-testid="ai-detection-state-unknown" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start justify-between gap-3 text-xs">
          <div>
            <div className="font-bold">{hasPendingDecision ? 'Có yêu cầu thẩm định đang chờ đối soát' : `Chưa xác định được trạng thái thẩm định của ${detectionItem.code}`}</div>
            <div className="mt-0.5 break-words">{detectionItem.stateError}</div>
            <div className="mt-0.5">Các thao tác ghi quyết định đang bị khóa để tránh tạo quyết định trùng. Phát hiện khác không bị ảnh hưởng.</div>
          </div>
          <button type="button" disabled={retrying || isSubmitting} onClick={() => { void retryDetectionState() }} className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-amber-300 font-bold cursor-pointer disabled:opacity-50">{retrying ? 'Đang đối soát…' : hasPendingDecision ? 'Đối soát' : 'Thử lại'}</button>
        </div>
      )}
      {imageError && (
        <div role="alert" data-testid="ai-frame-image-error" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs break-words">{imageError}</div>
      )}

      {/* 1. Header & Switcher */}
      <DefectVerifyHeader
        defect={defect}
        severity={severity}
        viewMode={viewMode}
        setViewMode={setViewMode}
        onBack={() => navigate(returnUrl)}
        availableItems={availableItems}
        basePath={basePath}
        isRecurrent={isRecurrent}
        linkedPriorCode={linkedPriorCode}
      />

      {/* 2. Main Grid: Left is Photo Viewer / GIS Map, Right is Verification Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            {viewMode === 'GIS_MAP' && <DefectGisMapViewer defect={defect} severity={severity || defect.severity}
              segmentSetId={activeRecord?.segmentSetId} droneGps={droneGps} loadingGps={droneTelemetry.isFetching} />}

            {viewMode === 'SINGLE' && (
              <DefectBoundingBoxViewer
                defect={defectWithAuthImage || defect}
                currentType={effectiveTypeCode || defect.defect_type}
                customTypeLabel={typeCatalogName}
              />
            )}

            {viewMode === 'TEMPORAL' && <DefectTemporalComparison defect={defectWithAuthImage || defect} />}
          </Card>
        </div>

        <div className="space-y-4">
          <DefectVerifyForm
            key={matchScope}
            defect={defect}
            currentType={effectiveTypeCode}
            onTypeChange={(newType) => setCustomDefectType(newType)}
            aiTypeCode={detectionItem?.rawTypeCode}
            droneGps={droneGps?.source ? droneGps.text : undefined}
            droneGpsError={droneTelemetry.isError ? aiApiErrorText(droneTelemetry.error, 'Không tải được GPS Drone') : undefined}
            onRetryGps={() => void droneTelemetry.refetch()}
            typeCatalog={{ ...typeCatalog, retry: () => setTypeCatalogReload(n => n + 1) }}
            liveBbox={defect.bounding_box}
            severity={severity}
            setSeverity={setSeverity}
            notes={notes}
            setNotes={setNotes}
            decisionReason={detectionItem?.decisionReason}
            canDecideCandidate={!writeLocked}
            onVerify={handleVerify}
            onLinkRecurrence={handleLinkRecurrence}
            sourcePhotoUrl={resolvedImageUrl || undefined}
            sourcePhotoError={imageError || undefined}
            candidateMatches={candidates.isSuccess && !candidates.isFetching ? candidates.data.items : []}
            matchesLoading={candidates.isFetching}
            matchesError={candidates.isError ? aiApiErrorText(candidates.error, 'Không tải được đề xuất') : undefined}
            onRetryMatches={() => void candidates.refetch()}
            isSubmitting={isSubmitting || writeLocked}
            isSupervisor={isSupervisor}
            recurrenceAction={user?.role === RoleCode.PROJECT_MANAGER && defect.source_kind === 'AI_DETECTION' && defect.project_id && !defect.decision_kind && !writeLocked && (
              <DefectRecurrenceForm key={`${authEpoch}:${defect.project_id}:${defect.id}`} projectId={defect.project_id} busy={isSubmitting || writeLocked} onSubmit={input => { void handleVerify(DefectStatus.VERIFIED, input) }} />
            )}
          />
          {user?.role === RoleCode.PROJECT_MANAGER && activeRecord?.kind === 'DEFECT' && defect.id.toLowerCase() === targetId && defect.project_id && (
            <>
              <Card className="p-4"><DefectSourcesPanel projectId={defect.project_id} defectId={defect.id} /></Card>
              <DefectRecurrenceHistory key={`${authEpoch}:${defect.project_id}:${defect.id}`} projectId={defect.project_id} defectId={defect.id} />
            </>
          )}
        </div>
      </div>

      {/* In-app Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <Icon name="check_circle" size={18} className="text-emerald-400 shrink-0" />
          <span role="status" className="text-xs font-medium">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-2"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

export default DefectDetailVerify
