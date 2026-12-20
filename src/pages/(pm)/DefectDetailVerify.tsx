import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRecordProject } from '../../components/layout/OfficeProject'
import { extractServerFieldErrors } from '../../utils/serverValidation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { DefectRecurrenceHistory } from './defect-verify/DefectRecurrenceHistory'
import { DefectSourcesPanel } from './defect-verify/DefectSourcesPanel'
import { DefectRecurrenceForm } from './defect-verify/DefectRecurrenceForm'
import type { RecurrenceInput } from '../../api/services/defectRecurrenceService'
import { Card } from '../../components/ui/Card'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useRouteBreadcrumb, type BreadcrumbTrailCrumb } from '../../components/layout/BreadcrumbContext'
import { Button as ArcButton } from '@/components/arc/button/button'
import {
  surveyService,
  AiDecisionSourceChanged,
  candidateDecisionErrorText,
  BackendDefectDto,
  formatDefectTypeLabel
} from '../../api/services/surveyService'
import { apiClient } from '../../api/client'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { aiApiErrorText } from '../../api/services/aiRunDetailService'
import { triageService } from '../../api/services/triageService'
import { defectTypeCatalog, type DefectTypeOption } from '../../api/services/defectTypeCatalog'
import { isSeverity, severityFromLabel } from '../../utils/severity'
import { DefectStatus, Severity, DefectType, RoleCode } from '../../types/enums'
import { Defect } from '../../types/domain'
import { useAuthStore } from '../../store/authStore'
import { useToastStore } from '../../store/toastStore'
import { gpsAtDetection } from './drone-review/droneTelemetry'
import type { DroneGps } from './drone-review/droneTelemetry'
import { useDetectionFrame } from './drone-review/DetectionFrame'
import { defectGpsPoint } from './drone-review/detectionLocation'
import { AIDetectionItem } from './drone-review/types'
import { Icon } from '../../components/ui/Icon'
import { DefectVerifyHeader } from './defect-verify/DefectVerifyHeader'
import { DefectBoundingBoxViewer } from './defect-verify/DefectBoundingBoxViewer'
import { DefectTemporalComparison } from './defect-verify/DefectTemporalComparison'
const DefectGisMapViewer = React.lazy(() =>
  import('./defect-verify/DefectGisMapViewer').then((m) => ({ default: m.DefectGisMapViewer })),
)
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
  projectName: string
): Defect {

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
    current_epoch_label: 'Kỳ khảo sát hiện tại',
    bounding_box: item.rawBbox ?? { x: 0, y: 0, width: 0, height: 0 },
    created_at: '',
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
  const rawStatus = String(dto.status || '').trim().toUpperCase()
  const status =
    rawStatus === 'CLOSED'
      ? DefectStatus.CLOSED
      : rawStatus === 'RESOLVED'
      ? DefectStatus.RESOLVED
      : rawStatus === 'VERIFIED'
      ? DefectStatus.VERIFIED
      : rawStatus === 'REJECTED'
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
    confidence_score: Number.NaN,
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

interface WorkspaceDecision {
  item: AIDetectionItem
  baselineLocked: boolean
  gps?: DroneGps
  retryGps: () => void
  update: (item: AIDetectionItem) => void
  initialNotes: string
  preserveNotes: (text: string) => void
  onDraftChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
}

export const DefectDetailVerify: React.FC<{ workspace?: WorkspaceDecision }> = ({ workspace }) => {
  const { id: routeId } = useParams<{ id: string }>()
  const id = workspace?.item.id ?? routeId
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisor ? '/sup' : '/pm'
  const isStockDetail = !workspace && location.pathname.startsWith('/pm/defect-stock/')
  const isRecordedDefectRoute = isStockDetail || location.pathname.includes('/ai-inbox/defects/')
  const detailParams = new URLSearchParams(location.search)
  const defectFromPath = typeof (location.state as { from?: string } | null)?.from === 'string'
    ? (location.state as { from: string }).from
    : ''
  const fromStockList = defectFromPath === '/pm/defect-stock' || defectFromPath.startsWith('/pm/defect-stock?')
  const fromFieldObservation = !isSupervisor && detailParams.get('from') === 'field-observations' && detailParams.get('observationId')
  const detailProjectParam = detailParams.get('project') || detailParams.get('projectId') || ''
  const fallbackReturnUrl = fromFieldObservation
    ? `/pm/defect-stock?${new URLSearchParams({
        tab: 'pending',
        ...(detailProjectParam ? { projectId: detailProjectParam } : {}),
        observationId: fromFieldObservation,
      }).toString()}`
    : isStockDetail
      ? '/pm/defect-stock' + (detailProjectParam ? '?' + new URLSearchParams({ projectId: detailProjectParam }) : '')
      : isSupervisor ? '/sup/ai-inbox' : '/pm/ai-inbox'
  const detailDatasetId = detailParams.get('dataset') || ''
  const detailProjectId = isStockDetail ? detailProjectParam : detailParams.get('project') || ''
  const detailScope = JSON.stringify([authEpoch, id, detailDatasetId, detailProjectId])
  const latestDetailScope = useRef(detailScope)
  latestDetailScope.current = detailScope
  const isDetailCurrent = useCallback(
    () => latestDetailScope.current === detailScope && useAuthStore.getState().authEpoch === authEpoch,
    [detailScope, authEpoch],
  )
  const returnUrl = isStockDetail && !fromStockList ? fallbackReturnUrl : defectFromPath || fallbackReturnUrl

  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const decisionGuard = useSubmitGuard()
  const [decisionErrors, setDecisionErrors] = useState<Partial<Record<'classification' | 'severity' | 'reason' | 'target' | 'linkReason', string>>>({})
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
  const [notes, setNotes] = useState(workspace?.initialNotes ?? '')
  const [isRecurrent, setIsRecurrent] = useState(false)
  const [linkedPriorCode, setLinkedPriorCode] = useState<string | null>(null)

  const showToast = (msg: string) => {
    useToastStore.getState().success(msg)
  }

  const loadBackendData = useCallback(async (signal: AbortSignal) => {
    const current = () => !signal.aborted && isDetailCurrent()
    if (!current()) return
    setIsLoading(true)
    setApiError(null)
    setAllDetections([]); setAllDefects([])
    try {
      if (isRecordedDefectRoute && detailProjectId && id) {
        const [{ data: dto }, projects] = await Promise.all([
          apiClient.get<BackendDefectDto>(`/projects/${detailProjectId}/defects/${id}`, { signal }),
          queryClient.fetchQuery(projectCatalogQuery(authEpoch, user?.id, user?.role)).catch(() => []),
        ])
        signal.throwIfAborted()
        const projName = projects.find((p) => p.id === detailProjectId)?.name || ''
        if (current()) setAllDefects([{ dto, projectId: detailProjectId, projectName: projName }])
        return
      }
      if (detailDatasetId || detailProjectId) {
        let projectId = detailProjectId
        if (detailDatasetId) {
          const { data: dataset } = await apiClient.get<{ id: string; projectId: string }>(`/datasets/${detailDatasetId}`, { signal })
          if (dataset.id !== detailDatasetId || !dataset.projectId || (projectId && projectId !== dataset.projectId)) throw new Error('Bộ dữ liệu không khớp dự án đang chọn.')
          projectId = dataset.projectId
        }
        if (!id) throw new Error('Thiếu ID ứng viên AI cần đọc.')
        const item = await surveyService.getDetectionDetail(projectId, id)
        if (current()) setAllDetections([{ item, projectId, projectName: '' }])
        return
      }
      const projects = await queryClient.fetchQuery(projectCatalogQuery(authEpoch, user?.id, user?.role))
      signal.throwIfAborted()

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
      const rawTargetId = (id || '').toLowerCase()

      const detEntries: Array<{ item: AIDetectionItem; projectId: string; projectName: string }> = []
      const defEntries: Array<{ dto: BackendDefectDto; projectId: string; projectName: string }> = []
      let foundDirect = false

      await mapConcurrent(
        targetProjects,
        3,
        async (proj) => {
          if (!current() || foundDirect) return
          const [detsRes, defsRes] = await Promise.allSettled([
            surveyService.getAllProjectAiDetections(proj.id),
            surveyService.getProjectDefects(proj.id),
          ])
          if (!current()) return
          if (detsRes.status === 'fulfilled') {
            for (const d of detsRes.value) {
              detEntries.push({ item: d, projectId: proj.id, projectName: proj.name })
              if (
                rawTargetId &&
                (d.id.toLowerCase() === rawTargetId ||
                  ((d as any).legacyId && String((d as any).legacyId).toLowerCase() === rawTargetId) ||
                  d.code.toLowerCase() === rawTargetId)
              ) {
                foundDirect = true
              }
            }
          } else {
            console.warn(`Không thể tải AI detections của dự án ${proj.id}:`, detsRes.reason)
            if (current()) setApiError(aiApiErrorText(detsRes.reason, `Không tải được phát hiện AI của dự án ${proj.name}`))
          }
          if (defsRes.status === 'fulfilled') {
            for (const df of defsRes.value) {
              defEntries.push({ dto: df, projectId: proj.id, projectName: proj.name })
              if (rawTargetId && df.id.toLowerCase() === rawTargetId) foundDirect = true
            }
          } else {
            console.warn(`Không thể tải Defects của dự án ${proj.id}:`, defsRes.reason)
          }
        },
        signal,
      )

      const isDirectDet = detEntries.some(
        (e) =>
          e.item.id.toLowerCase() === rawTargetId ||
          ((e.item as any).legacyId && (e.item as any).legacyId.toLowerCase() === rawTargetId) ||
          e.item.code.toLowerCase() === rawTargetId
      )
      const isDirectDef = defEntries.some((e) => e.dto.id.toLowerCase() === rawTargetId)

      if (!current()) return
      if (rawTargetId && !isDirectDet && !isDirectDef) {
        let lookupErr = ''
        let foundSurveyMatch = false
        try {
          const allSurveys = await surveyService.getSurveys().catch((e) => { lookupErr = e instanceof Error ? e.message : 'Không tải được danh sách khảo sát'; return [] })
          await mapConcurrent(
            allSurveys,
            3,
            async (srv) => {
              if (!current() || foundSurveyMatch) return
              const srvDets = await surveyService.getSurveyDetections(srv.id).catch((e) => { lookupErr = lookupErr || (e instanceof Error ? e.message : 'Không tải được phát hiện AI'); return [] })
              const matched = srvDets.find(
                (sd) =>
                  sd.id.toLowerCase() === rawTargetId ||
                  ((sd as any).legacyId && (sd as any).legacyId.toLowerCase() === rawTargetId) ||
                  sd.code.toLowerCase() === rawTargetId
              )
              if (matched && !foundSurveyMatch) {
                foundSurveyMatch = true
                detEntries.push({
                  item: matched,
                  projectId: srv.project_id,
                  projectName: srv.project_name
                })
              }
            },
            signal,
          )
          if (current() && lookupErr && !detEntries.some((e) => e.item.id.toLowerCase() === rawTargetId)) setApiError(`Không tra cứu được phát hiện AI từ máy chủ: ${lookupErr}`)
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
      if (selected && !isSupervisor && current()) selected.item = await surveyService.refreshDetection(selected.item)
      if (current()) {
        setAllDetections(detEntries)
        setAllDefects(defEntries)
      }
    } catch (err: any) {
      if (current()) setApiError(aiApiErrorText(err, 'Không tải được chi tiết từ máy chủ'))
    } finally {
      if (current()) setIsLoading(false)
    }
  }, [id, isSupervisor, user, detailDatasetId, detailProjectId, isDetailCurrent, isRecordedDefectRoute])

  useEffect(() => {
    if (workspace) return
    const controller = new AbortController()
    void loadBackendData(controller.signal)
    return () => controller.abort()
  }, [loadBackendData, !!workspace])

  const targetId = (id || '').toLowerCase()

  const activeRecord = useMemo(() => {
    const matchedDet = workspace?.item.projectId
      ? { item: workspace.item, projectId: workspace.item.projectId, projectName: '' }
      : allDetections.find(
      (d) =>
        d.item.id.toLowerCase() === targetId ||
        ((d.item as any).legacyId && (d.item as any).legacyId.toLowerCase() === targetId) ||
        d.item.code.toLowerCase() === targetId
    )
    if (matchedDet) {
      return {
        kind: 'AI_DETECTION' as const,
        segmentSetId: matchedDet.item.segmentSetId,
        segmentId: matchedDet.item.segmentId,
        rawTypeCode: matchedDet.item.reviewedTypeCode || matchedDet.item.rawTypeCode,
        rawSeverity: severityFromLabel(matchedDet.item.severityLevel),
        defect: mapDetectionToDefect(
          matchedDet.item,
          matchedDet.projectId,
          matchedDet.projectName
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
  }, [allDetections, allDefects, targetId, workspace?.item])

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
  const catalogQuery = useQuery({
    queryKey: ['ai-defect-type-catalog', authEpoch, user?.id, user?.role],
    enabled: user?.role === RoleCode.PROJECT_MANAGER,
    queryFn: ({ signal }) => defectTypeCatalog.read(signal),
    retry: false,
  })
  const typeCatalog: { status: 'loading' | 'error' | 'ready'; items: DefectTypeOption[]; error: string } = {
    status: catalogQuery.isError ? 'error' : catalogQuery.isPending ? 'loading' : 'ready',
    items: catalogQuery.data ?? [],
    error: catalogQuery.isError ? 'Không tải được danh mục loại khiếm khuyết.' : '',
  }
  const typeCatalogName = effectiveTypeCode ? formatDefectTypeLabel(effectiveTypeCode) : undefined

  const [retrying, setRetrying] = useState(false)

  // Phát hiện AI đang xem: nếu không đọc được trạng thái thẩm định (khác "chưa có quyết định") thì khóa mọi thao tác ghi.
  const detectionItem = workspace?.item ?? (activeRecord?.kind === 'AI_DETECTION' && defect
    ? allDetections.find((d) => d.item.id.toLowerCase() === defect.id.toLowerCase())?.item
    : undefined)
  const droneTelemetry = useQuery({
    queryKey: ['verify-drone-telemetry', authEpoch, detectionItem?.projectId, detectionItem?.workId, detectionItem?.attemptId],
    enabled: !workspace && user?.role === RoleCode.PROJECT_MANAGER && !!detectionItem?.projectId && !!detectionItem.workId &&
      !!detectionItem.attemptId && !Number.isFinite(defect?.gps_lat),
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => surveyService.getDroneTelemetry(detectionItem!.projectId!, detectionItem!.workId!, signal),
  })
  useRecordProject(defect?.project_id)
  const droneGps = workspace?.gps ?? (detectionItem && droneTelemetry.data ? gpsAtDetection(droneTelemetry.data, detectionItem) : undefined)
  const hasPendingDecision = user?.role === RoleCode.PROJECT_MANAGER && !!detectionItem?.projectId &&
    surveyService.hasPendingCandidate(detectionItem.projectId, detectionItem.id)
  const writeLocked = defect?.source_kind === 'AI_DETECTION' &&
    (!detectionItem || !!detectionItem.stateUnknown || !!detectionItem.decisionRestricted || hasPendingDecision || !!workspace?.baselineLocked)
  useEffect(() => {
    workspace?.onBusyChange(isSubmitting || retrying)
  }, [workspace?.onBusyChange, isSubmitting, retrying])
  const replaceDetection = (updated: AIDetectionItem) => {
    if (!isDetailCurrent()) return
    if (workspace) { workspace.update(updated); return }
    setAllDetections(prev => prev.map(entry =>
      entry.projectId === updated.projectId && entry.item.id === updated.id ? { ...entry, item: updated } : entry))
  }

  const applyVerifiedDecision = async (
    item: AIDetectionItem,
    decision: Awaited<ReturnType<typeof surveyService.decideCandidate>>,
  ) => {
    if (!isDetailCurrent()) return
    try {
      workspace?.onDraftChange(false)
      await surveyService.applyDetectionDecision(item, decision, replaceDetection)
    } catch (error) {
      console.warn('Không tải được chi tiết khiếm khuyết liên quan', error)
      if (isDetailCurrent()) setApiError('Không tải được chi tiết khiếm khuyết liên quan.')
    }
  }

  const showDecisionError = (error: unknown, linking = false) => {
    if (!isDetailCurrent()) return
    const response = (error as { response?: { status?: number; data?: { code?: string } } })?.response
    if (response?.status === 400 && response.data?.code === 'validation_error') {
      const fields = extractServerFieldErrors(error, {
        classification: ['classification.defectTypeCode', 'defectTypeCode'],
        severity: ['classification.severity'],
        reason: [],
        target: ['targetDefectId', 'targetVersion'],
      })
      const errors = linking ? {
        target: fields.target && 'Đích đối chiếu không hợp lệ. Hãy kiểm tra hồ sơ được chọn.',
        linkReason: fields.reason && 'Máy chủ không chấp nhận lý do liên kết. Hãy kiểm tra nội dung.',
      } : {
        classification: fields.classification && 'Máy chủ không chấp nhận loại khiếm khuyết đã chọn.',
        severity: fields.severity && 'Máy chủ không chấp nhận mức độ đã chọn.',
        reason: fields.reason && 'Máy chủ không chấp nhận lý do thẩm định. Hãy kiểm tra nội dung.',
      }
      if (Object.values(errors).some(Boolean)) {
        setDecisionErrors(errors)
        return
      }
    }
    console.warn('Không hoàn tất được quyết định thẩm định', error)
    if (detectionItem && error instanceof AiDecisionSourceChanged) {
      workspace?.preserveNotes(notes)
      replaceDetection({ ...detectionItem, stateUnknown: true })
    }
    const pending = !!detectionItem?.projectId && surveyService.hasPendingCandidate(detectionItem.projectId, detectionItem.id)
    setApiError(candidateDecisionErrorText(error, pending))
  }

  const retryDetectionState = async () => {
    if (!detectionItem || !decisionGuard.acquire()) return
    setRetrying(true)
    setApiError(null)
    try {
      if (hasPendingDecision) {
        const decision = await surveyService.resumeCandidate(detectionItem.projectId!, 'AI_DETECTION', detectionItem.id)
        await applyVerifiedDecision(detectionItem, decision)
      } else {
        replaceDetection(await surveyService.refreshDetection(detectionItem))
      }
    } catch (err) {
      showDecisionError(err)
    } finally {
      decisionGuard.release()
      setRetrying(false)
    }
  }

  const currentFrame = useDetectionFrame({
    projectId: defect?.project_id,
    frameFileId: defect?.frame_file_id ?? undefined,
    frameFileVersion: detectionItem?.frameFileVersion,
  }, !workspace)
  const previousFrame = useDetectionFrame({
    projectId: defect?.project_id,
    frameFileId: (defect as any)?.previous_epoch_frame_id,
  }, !workspace)
  const resolvedImageUrl = currentFrame.data
  const resolvedPrevImageUrl = previousFrame.data
  const imageError = currentFrame.error && !resolvedImageUrl ? 'Không tải được ảnh khung hình từ máy chủ.' : ''

  const defectWithAuthImage = useMemo(() => {
    if (!defect) return null
    return {
      ...defect,
      image_url: resolvedImageUrl || '',
      previous_epoch_image_url: resolvedPrevImageUrl || undefined
    }
  }, [defect, resolvedImageUrl, resolvedPrevImageUrl])

  const matchScope = JSON.stringify([authEpoch, id, detailProjectId, detailDatasetId, defect?.project_id, defect?.id])

  const defectExtraAncestors = useMemo<BreadcrumbTrailCrumb[] | undefined>(() => {
    if (workspace) return undefined
    if (defectFromPath.startsWith('/pm/surveys/') || defectFromPath.startsWith('/pm/drone-mission/')) {
      return [{ label: 'Kiểm duyệt khảo sát', href: defectFromPath }]
    }
    return undefined
  }, [workspace, defectFromPath])
  const fromStock = !isSupervisor && (isStockDetail || fromStockList || !!fromFieldObservation)
  const hasSourceBreadcrumb = !workspace &&
    (fromStock || defectFromPath.startsWith('/pm/ai-inbox') || Boolean(defectExtraAncestors?.length))
  const defectBreadcrumbLabel = !workspace
    ? defect?.code || (!isLoading && !defect ? 'Không tìm thấy khiếm khuyết' : undefined)
    : undefined
  useRouteBreadcrumb(
    workspace
      ? null
      : {
          currentLabel: defectBreadcrumbLabel,
          parentOverride: fromStock
            ? { label: 'Kho lỗi', href: returnUrl }
            : defectFromPath.startsWith('/pm/ai-inbox')
              ? { label: 'Hộp thư tiếp nhận lỗi', href: defectFromPath }
              : undefined,
          extraAncestors: defectExtraAncestors,
        },
  )
  const candidates = useQuery({
    queryKey: ['ai-defect-matches', matchScope, detectionItem?.sourceVersion],
    enabled: user?.role === RoleCode.PROJECT_MANAGER && defect?.source_kind === 'AI_DETECTION' &&
      !defect.decision_kind && !writeLocked && !!defect.project_id && !workspace,
    queryFn: ({ signal }) => surveyService.listCandidateMatches(defect!.project_id, 'AI_DETECTION', defect!.id, signal),
    retry: false,
    gcTime: workspace ? 60_000 : 0,
    refetchOnWindowFocus: false,
  })

  useEffect(() => { if (!workspace) setNotes('') }, [id, detailProjectId, detailDatasetId, authEpoch, Boolean(workspace)])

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
  }, [defect?.id, defect?.decision_kind, defect?.disposition_id, defect?.linked_defect_id, activeRecord?.rawSeverity])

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
    setDecisionErrors({})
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

        const verified = await surveyService.verifyDefect(defect.project_id, defect.id, {
          decision: newStatus === DefectStatus.VERIFIED ? 'CONFIRM' : 'REJECT',
          verificationMethod: 'EXISTING_EVIDENCE',
          reason: notes.trim(),
          evidenceIds
        })
        if (!isDetailCurrent()) return
        if (verified.id !== defect.id || verified.projectId !== defect.project_id) {
          throw new Error('Hồ sơ xác minh trả về không khớp khiếm khuyết đang xem.')
        }
        setAllDefects(prev => prev.map(entry =>
          entry.projectId === verified.projectId && entry.dto.id === verified.id ? { ...entry, dto: verified } : entry))

        showToast(
          `✅ Đã lưu quyết định (${newStatus === DefectStatus.VERIFIED ? 'Chấp nhận' : 'Báo sai'}) cho ${defect.code}.`
        )
      } else if (detectionItem) {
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

        const newDefCode = decisionRes.defectId
          ? `#DEF-${decisionRes.defectId.slice(0, 8).toUpperCase()}`
          : defect.code

        const msg = recurrence ? `Đã tạo [${newDefCode}] và đối chiếu liên kết tái phát trên máy chủ.` :
          newStatus === DefectStatus.VERIFIED
            ? `✅ Đã lưu quyết định Chấp nhận! Tạo hồ sơ khiếm khuyết [${newDefCode}] từ [${defect.code}].`
            : `✅ Đã lưu quyết định Báo sai cho [${defect.code}].`
        showToast(msg)
        await applyVerifiedDecision(detectionItem, decisionRes)
      }
    } catch (err) {
      showDecisionError(err)
    } finally {
      decisionGuard.release()
      setIsSubmitting(false)
    }
  }

  const handleLinkRecurrence = async (
    targetDefectId: string,
    notesText: string
  ): Promise<boolean> => {
    if (!defect || !detectionItem || user?.role !== RoleCode.PROJECT_MANAGER || defect.decision_kind) return false
    const snapshot = candidates.isSuccess && !candidates.isFetching ? candidates.data : undefined
    const target = snapshot?.items.find(item => item.defectId === targetDefectId)
    if (!snapshot || !target?.version) return false
    if (writeLocked) { showToast('Chưa xác định được trạng thái thẩm định (không đọc được từ máy chủ). Bấm Thử lại trước khi ghi quyết định để tránh tạo trùng.'); return false }
    if (!decisionGuard.acquire()) return false
    setIsSubmitting(true)
    setDecisionErrors({})
    setApiError(null)

    try {
      const decision = await surveyService.decideCandidate(defect.project_id, {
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
      await applyVerifiedDecision(detectionItem, decision)
      return true
    } catch (err) {
      showDecisionError(err, true)
      if (isDetailCurrent() && !surveyService.hasPendingCandidate(defect.project_id, defect.id) &&
        !(err instanceof AiDecisionSourceChanged)) void candidates.refetch()
      return false
    } finally {
      decisionGuard.release()
      setIsSubmitting(false)
    }
  }

  if (isLoading && !workspace) {
    return (
      <div className="space-y-4">
        <SkeletonLayout variant="detail" />
      </div>
    )
  }

  if (!defect) {
    return (
      <div className="space-y-4">
        <ErrorState
          title={apiError ? 'Không tải được hồ sơ thẩm định' : 'Chưa có hồ sơ khiếm khuyết'}
          message={
            apiError ||
            `Không tìm thấy phát hiện AI hoặc Defect có ID "${id || ''}" trong dữ liệu đã đọc. Không hiển thị bản ghi khác thay thế.`
          }
          onRetry={() => navigate(returnUrl)}
        />
        <div className={hasSourceBreadcrumb ? 'flex justify-center md:hidden' : 'flex justify-center'}>
          <ArcButton type="button" variant="secondary" onClick={() => navigate(returnUrl)}>
            Quay lại
          </ArcButton>
        </div>
      </div>
    )
  }


  const isRecordedDefect = !workspace && defect.source_kind === 'DEFECT'
  const recordedStatusRaw = (defect.lifecycle_status || defect.verification_status || defect.status || '').toUpperCase()
  const isClosedOrRejectedDefect = ['CLOSED', 'RESOLVED', 'REJECTED'].includes(recordedStatusRaw)
  const recordedStatusLabel = (() => {
    if (recordedStatusRaw === 'OPEN') return 'Đang mở'
    if (recordedStatusRaw === 'VERIFIED') return 'Đã xác minh'
    if (recordedStatusRaw === 'RESOLVED') return 'Đã xử lý'
    if (recordedStatusRaw === 'CLOSED') return 'Đã đóng'
    if (recordedStatusRaw === 'REJECTED') return 'Đã từ chối'
    return recordedStatusRaw || 'Chưa xác định'
  })()
  const recordedSeverityLabel = (() => {
    const raw = (severity || defect.severity || '').toUpperCase()
    if (raw === 'CRITICAL') return 'Nghiêm trọng'
    if (raw === 'HIGH') return 'Cao'
    if (raw === 'MEDIUM') return 'Trung bình'
    if (raw === 'LOW') return 'Thấp'
    return 'Chưa phân loại'
  })()

  if (isRecordedDefect) {
    return (
      <div className={isStockDetail ? "mx-auto w-full max-w-6xl space-y-5" : "space-y-5"} data-testid="recorded-defect-dossier">
        {apiError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Icon name="error" size={18} className="text-[var(--danger)] shrink-0 mt-0.5" />
              <div className="mt-0.5">{apiError}</div>
            </div>
            <button type="button" onClick={() => setApiError(null)} className="text-rose-600 dark:text-rose-300 hover:opacity-80 cursor-pointer">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden flex items-center justify-between gap-4 flex-wrap">
          {!isStockDetail && <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--accent)] via-[var(--accent-strong)] to-transparent opacity-80" />}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(returnUrl)}
              className={`p-2 bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] rounded-xl text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer border border-[var(--border)] shrink-0${hasSourceBreadcrumb ? ' md:hidden' : ''}`}
              title={fromStock ? 'Quay lại Kho lỗi' : 'Quay lại hồ sơ nguồn'}
              aria-label={fromStock ? 'Quay lại Kho lỗi' : 'Quay lại hồ sơ nguồn'}
            >
              <Icon name="arrow_back" size={18} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl md:text-2xl font-bold text-[var(--foreground)] tracking-tight font-headline">
                  Hồ sơ khiếm khuyết: {defect.code}
                </h1>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                  recordedStatusRaw === 'CLOSED' || recordedStatusRaw === 'RESOLVED'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--accent-subtle)] text-[var(--accent-ink)] border-[var(--accent-border)]'
                }`}>
                  {recordedStatusLabel}
                </span>
                <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border)]">
                  Mức độ: {recordedSeverityLabel}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Dự án: <span className="font-semibold text-[var(--text-secondary)]">{defect.project_name}</span>
                {' '}• Loại hư hỏng: <span className="font-semibold text-[var(--text-secondary)]">{typeCatalogName || formatDefectTypeLabel(effectiveTypeCode || defect.defect_type)}</span>
                {Number.isFinite(defect.gps_lat) && Number.isFinite(defect.gps_lng) && (
                  <> • Tọa độ: <span className="font-mono">{defect.gps_lat.toFixed(6)}, {defect.gps_lng.toFixed(6)}</span></>
                )}
              </p>
            </div>
          </div>
          {user?.role === RoleCode.PROJECT_MANAGER && defect.project_id && !isClosedOrRejectedDefect && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link to={`/pm/field-tasks?${new URLSearchParams({ projectId: defect.project_id, defectId: defect.id })}`}>
                <ArcButton type="button" variant="secondary" size="sm">Lập phiếu hiện trường</ArcButton>
              </Link>
              <Link to={`/pm/fast-track?${new URLSearchParams({ projectId: defect.project_id, defectId: defect.id, open: 'prepare' })}`}>
                <ArcButton type="button" variant="primary" size="sm">Điều phối xử lý</ArcButton>
              </Link>
            </div>
          )}
        </div>

        <div className={isStockDetail ? "min-w-0" : "grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"}>
          <div className={isStockDetail ? "min-w-0" : "lg:col-span-2 space-y-4 min-w-0"}>
            {defect.project_id && (
              isStockDetail ? (
                <div className="rg-holo-card rounded-2xl p-3.5 sm:p-4">
                  <DefectSourcesPanel projectId={defect.project_id} defectId={defect.id} inlinePhotos stockLayout />
                </div>
              ) : (
                <Card className="p-5">
                  <DefectSourcesPanel projectId={defect.project_id} defectId={defect.id} />
                </Card>
              )
            )}
          </div>
          {!isStockDetail && defect.project_id && (
            <DefectRecurrenceHistory key={`${authEpoch}:${defect.project_id}:${defect.id}`} projectId={defect.project_id} defectId={defect.id} />
          )}
        </div>
      </div>
    )
  }

  const form = (
    <DefectVerifyForm
      key={matchScope}
      defect={defect}
      compact={!!workspace}
      currentType={effectiveTypeCode}
      onTypeChange={setCustomDefectType}
      aiTypeCode={detectionItem?.rawTypeCode}
      savedAiTypeCode={detectionItem?.decisionKind === 'KEEP_NEW' && detectionItem.disposition
        ? detectionItem.reviewedTypeCode ?? undefined : undefined}
      decisionReadUnavailable={!detectionItem || Boolean(detectionItem.stateUnknown || detectionItem.decisionRestricted)}
      droneGps={droneGps?.text}
      droneGpsError={droneTelemetry.isError ? aiApiErrorText(droneTelemetry.error, 'Không tải được GPS Drone') : undefined}
      onRetryGps={workspace?.retryGps ?? (() => void droneTelemetry.refetch())}
      typeCatalog={{ ...typeCatalog, retry: () => void catalogQuery.refetch() }}
      liveBbox={detectionItem?.rawBbox ?? (workspace ? undefined : defect.bounding_box)}
      severity={severity}
      setSeverity={setSeverity}
      notes={notes}
      setNotes={setNotes}
      decisionReason={detectionItem?.decisionReason}
      canDecideCandidate={!writeLocked}
      decisionErrors={decisionErrors}
      clearDecisionError={field => setDecisionErrors(previous => previous[field] ? { ...previous, [field]: undefined } : previous)}
      onVerify={handleVerify}
      onLinkRecurrence={workspace ? undefined : handleLinkRecurrence}
      sourcePhotoUrl={workspace ? undefined : resolvedImageUrl || undefined}
      sourcePhotoError={workspace ? undefined : imageError || undefined}
      candidateMatches={candidates.isSuccess && !candidates.isFetching ? candidates.data.items : []}
      matchesLoading={candidates.isFetching}
      matchesError={candidates.isError ? aiApiErrorText(candidates.error, 'Không tải được đề xuất') : undefined}
      onRetryMatches={() => void candidates.refetch()}
      isSubmitting={isSubmitting || writeLocked}
      isSupervisor={isSupervisor}
      recurrenceAction={!workspace && user?.role === RoleCode.PROJECT_MANAGER && defect.source_kind === 'AI_DETECTION' && defect.project_id && !defect.decision_kind && !writeLocked && (
        <DefectRecurrenceForm key={`${authEpoch}:${defect.project_id}:${defect.id}`} projectId={defect.project_id} busy={isSubmitting || writeLocked} onSubmit={input => { void handleVerify(DefectStatus.VERIFIED, input) }} />
      )}
    />
  )

  return (
    <div className={workspace ? 'min-w-0 space-y-2' : 'space-y-6'} onChangeCapture={workspace ? () => workspace.onDraftChange(true) : undefined}>
      {/* Error Banner minh bạch nếu API trả lỗi */}
      {apiError && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Icon name="error" size={18} className="text-[var(--danger)] shrink-0 mt-0.5" />
            <div>
              <div className="mt-0.5">{apiError}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="text-rose-600 dark:text-rose-300 hover:opacity-80 cursor-pointer"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {detectionItem?.decisionRestricted && (
        <div role="status" data-testid="ai-decision-restricted" className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)] text-xs">
          <div className="font-bold">Quyết định của PM: không thuộc phạm vi Giám sát được đọc</div>
          <div className="mt-0.5 text-[var(--text-secondary)]">Máy chủ cho biết ứng viên {detectionItem.code} đã có quyết định, nhưng Giám sát chỉ được xem dữ kiện ứng viên. Nội dung/lý do/kết quả quyết định của PM không hiển thị ở đây (đây không phải "chưa có dữ liệu" và Giám sát không có quyền quyết định thay).</div>
        </div>
      )}
      {detectionItem && (detectionItem.stateUnknown || hasPendingDecision) && (
        <div role="alert" data-testid="ai-detection-state-unknown" className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 flex items-start justify-between gap-3 text-xs">
          <div>
            <div className="font-bold">{hasPendingDecision ? 'Có yêu cầu thẩm định đang chờ đối soát' : `Chưa xác định được trạng thái thẩm định của ${detectionItem.code}`}</div>
            <div className="mt-0.5 break-words">{detectionItem.stateError}</div>
            <div className="mt-0.5">Các thao tác ghi quyết định đang bị khóa để tránh tạo quyết định trùng. Phát hiện khác không bị ảnh hưởng.</div>
          </div>
          <ArcButton type="button" size="sm" variant="secondary" disabled={retrying || isSubmitting} onClick={() => { void retryDetectionState() }} className="shrink-0">
            {retrying ? 'Đang đối soát…' : hasPendingDecision ? 'Đối soát' : 'Thử lại'}
          </ArcButton>
        </div>
      )}
      {imageError && (
        <div role="alert" data-testid="ai-frame-image-error" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 text-xs break-words">{imageError}</div>
      )}

      {workspace ? form : <>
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
            {viewMode === 'GIS_MAP' && (
              <React.Suspense fallback={<SkeletonLayout variant="detail" />}>
                <DefectGisMapViewer
                  defect={defect}
                  severity={severity || defect.severity}
                  segmentSetId={activeRecord?.segmentSetId}
                  droneGps={droneGps}
                  loadingGps={droneTelemetry.isFetching}
                />
              </React.Suspense>
            )}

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
          {form}
          {user?.role === RoleCode.PROJECT_MANAGER && activeRecord?.kind === 'DEFECT' && defect.id.toLowerCase() === targetId && defect.project_id && (
            <>
              <Card className="p-4"><DefectSourcesPanel projectId={defect.project_id} defectId={defect.id} /></Card>
              <DefectRecurrenceHistory key={`${authEpoch}:${defect.project_id}:${defect.id}`} projectId={defect.project_id} defectId={defect.id} />
            </>
          )}
        </div>
      </div>
      </>}
    </div>
  )
}

export default DefectDetailVerify
