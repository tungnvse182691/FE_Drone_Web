import { isAxiosError } from 'axios'
import { apiClient } from '../client'
import { readPm12, selectPm12Session, type Pm12Session, type ReporterRoutingPoint, type VerificationOperationsItem } from '../pm12'
import { readFlightRoute, type FlightRoute } from './pm12FlightService'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export interface RoutingCandidate {
  projectId: string
  routeId: string
  routeVersionId?: string
  roadSectionId?: string
  projectName?: string
  roadSectionCode?: string
  roadSectionName?: string | null
  centerlineDistanceM: number | null
  insideEnds: boolean
  eligible: boolean
}

interface RoutingAssessment {
  caseId: string
  caseCode?: string | null
  reportId: string
  reportCode?: string | null
  version: string
  evaluationVersion: string
  point: ReporterRoutingPoint
  photoFileIds: string[]
  candidates: RoutingCandidate[]
}

export interface VerificationPoint {
  pointId: string
  point: ReporterRoutingPoint
  taskId: string | null
  resultId: string | null
  outcome: string | null
  ready: boolean
  missingReason: string | null
  reason: string | null
  defectIds: string[]
  evidenceRefs: { fileId: string; sourceId: string; evidenceId: string }[]
}

export type ReporterVerificationTarget = { caseId: string; reportId: string; pointId: string }

export function verificationDispatchRoutes(row: VerificationOperationsItem): string[] {
  if (row.isHistorical || row.ready !== false || row.missingReason !== 'missing_result') return []
  if (row.routeId != null) return isCaseId(row.routeId) ? [row.routeId] : []
  if (!isCaseId(row.roadSectionVersionId) || !Array.isArray(row.candidateRouteIds)) return []
  return [...new Set(row.candidateRouteIds.filter(isCaseId))]
}

export function verificationRouteProblem(row: VerificationOperationsItem, route: FlightRoute) {
  if (route.sourceCurrent === false) return 'Nguồn hình học đã thay đổi. Cần cập nhật tuyến trước khi giao.'
  if (!row.routeId && !route.sections.some(section => section?.roadSectionVersionId === row.roadSectionVersionId)) {
    return 'Tuyến không chứa phiên bản đoạn đường của điểm xác minh.'
  }
}

type Outcome = 'CONFIRMED' | 'NO_DEFECT' | 'NEEDS_EVIDENCE'
interface Verification {
  caseId: string
  caseCode?: string | null
  projectId: string
  routeId: string | null
  version: string
  ready: boolean
  readyPoints: number
  totalPoints: number
  suggestedOutcome: Outcome
  defectIds: string[]
  evidenceIds: string[]
  reports: { reportId: string; reportCode?: string | null; ready: boolean; points: VerificationPoint[] }[]
}

interface CaseStatus {
  id: string
  caseCode?: string | null
  projectId: string
  status: string
  version: string
  conclusion?: { outcome: Outcome; reason: string }
}

interface RouteDefects {
  version: string
  nextCursor?: string | null
  items: { defectId: string; code: string; state: string; sourceIds: string[] }[]
}

interface Preview { contentUrl: string; expiresAt: string; mediaType: string }
type SourceDecision = { action: 'LINK'; targetDefectId: string } |
  { action: 'CREATE' | 'SPLIT'; targetDefectId: null; classification: { defectTypeCode: string; severity: string } }

export const isCaseId = (id?: string | null): id is string =>
  !!id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)

export function caseProblemCode(error: unknown) {
  return isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined
}

export function caseProblem(error: unknown): string {
  if (!isAxiosError<{ code?: string; correlationId?: string }>(error)) {
    return error instanceof Error ? error.message : 'Không thể đọc hồ sơ.'
  }
  const status = error.response?.status
  const code = error.response?.data?.code
  const correlation = error.response?.data?.correlationId
  const label = status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
    : status === 412 || status === 409 ? 'Hồ sơ hoặc nguồn đã thay đổi. Hãy đọc lại trước khi tiếp tục.'
    : status ? 'Máy chủ từ chối yêu cầu.' : 'Mất kết nối khi xử lý yêu cầu.'
  return [label, status, code, correlation].filter(Boolean).join(' · ')
}

function assertSession(session: Pm12Session, role: RoleCode) {
  const current = selectPm12Session(useAuthStore.getState())
  if (!current || current[0] !== session[0] || current[1] !== session[1] ||
      current[2] !== role || session[2] !== role) {
    throw new Error('Phiên làm việc hoặc quyền truy cập đã thay đổi.')
  }
}

function assertContract(condition: unknown): asserts condition {
  if (!condition) throw new Error('Phản hồi API không khớp hồ sơ hoặc hợp đồng.')
}

function writeEtag(header: unknown, version: string) {
  const etag = verifiedVersionEtag(header, version)
  assertContract(etag)
  return etag
}

interface Command {
  fingerprint: string
  key: string
  running: boolean
}
const commands = new Map<string, Command>()

async function post<T>(
  session: Pm12Session, role: RoleCode, resource: string, path: string, etag: string, body: object,
  validate: (data: T) => void,
) {
  assertSession(session, role)
  const slot = JSON.stringify([session, resource])
  const fingerprint = JSON.stringify([path, etag, body])
  const existing = commands.get(slot)
  if (existing?.running) throw new Error('Đang xử lý lệnh cho hồ sơ này.')
  if (existing && existing.fingerprint !== fingerprint) {
    throw new Error('Lệnh trước chưa rõ kết quả. Đọc lại để đối chiếu hoặc gửi lại đúng nội dung và phiên bản cũ.')
  }
  const command = existing ?? { fingerprint, key: crypto.randomUUID(), running: false }
  commands.set(slot, command)
  command.running = true
  try {
    const { data } = await apiClient.post<T>(path, body, {
      headers: { 'If-Match': etag, 'Idempotency-Key': command.key },
      transformRequest: [(value: unknown) => {
        assertSession(session, role)
        return JSON.stringify(value)
      }],
    })
    assertSession(session, role)
    validate(data)
    commands.delete(slot)
    return data
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) commands.delete(slot)
    throw error
  } finally {
    command.running = false
  }
}

export type ReporterPhotoScope =
  | { kind: 'routing'; caseId: string; reportId: string; fileId: string }
  | { kind: 'verification'; projectId: string; caseId: string; reportId: string; evidenceId: string }

async function readReporterImage(path: string, signal?: AbortSignal) {
  try {
    const { data } = await apiClient.get<Blob>(path, { responseType: 'blob', signal })
    assertContract(!signal?.aborted && ['image/jpeg', 'image/png', 'image/webp'].includes(data.type.split(';')[0]))
    return data
  } catch (error) {
    if (isAxiosError(error) && error.response?.data instanceof Blob && error.response.data.type.includes('json')) {
      const response = error.response
      try { response.data = JSON.parse(await response.data.text()) } catch { /* retain HTTP status */ }
    }
    throw error
  }
}

const SUP = RoleCode.SUPERVISOR
const PM = RoleCode.PROJECT_MANAGER

export const verificationCaseService = {
  async routing(session: Pm12Session, caseId: string, reportId: string, signal?: AbortSignal) {
    assertSession(session, SUP)
    assertContract(isCaseId(caseId) && isCaseId(reportId))
    const { data, headers } = await apiClient.get<RoutingAssessment>(`/cases/${caseId}/routing`, {
      params: { reportId }, signal,
    })
    assertSession(session, SUP)
    assertContract(data?.caseId === caseId && data.reportId === reportId && data.point &&
      data.evaluationVersion && data.photoFileIds?.every(isCaseId) &&
      data.candidates?.every(candidate => isCaseId(candidate.projectId) && isCaseId(candidate.routeId)))
    return { data, etag: writeEtag(headers.etag, data.version) }
  },
  async route(session: Pm12Session, assessment: { data: RoutingAssessment; etag: string }, selected: RoutingCandidate) {
    const { data, etag } = assessment
    const allowed = data.candidates.find(route => route.projectId === selected.projectId && route.routeId === selected.routeId)
    assertContract(allowed?.eligible)
    return post<{ caseId: string; state: string; version: string }>(
      session, SUP, data.caseId, `/cases/${data.caseId}/route`, writeEtag(etag, data.version),
      { reportId: data.reportId, projectId: allowed.projectId, routeId: allowed.routeId, evaluationVersion: data.evaluationVersion },
      receipt => assertContract(receipt?.caseId === data.caseId && receipt.state === 'ROUTED' && receipt.version && receipt.version !== data.version),
    )
  },
  async supplement(session: Pm12Session, assessment: { data: RoutingAssessment; etag: string }, message: string) {
    const { data, etag } = assessment
    assertContract(message.trim() && message.trim().length <= 1000)
    return post<{ requestId: string; reportId: string; state: string; version: string }>(
      session, SUP, data.caseId, `/cases/${data.caseId}/supplement-requests`, writeEtag(etag, data.version),
      { reportId: data.reportId, reasonCode: 'NEEDS_LOCATION_EVIDENCE', message: message.trim() },
      receipt => assertContract(receipt?.reportId === data.reportId && isCaseId(receipt.requestId) && receipt.state === 'WAITING_REPORTER' &&
        receipt.version && receipt.version !== data.version),
    )
  },
  async verification(session: Pm12Session, projectId: string, caseId: string, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(projectId) && isCaseId(caseId))
    const { data, headers } = await apiClient.get<Verification>(`/cases/${caseId}/verification`, { signal })
    assertSession(session, PM)
    assertContract(data?.caseId === caseId && data.projectId === projectId && Array.isArray(data.reports) &&
      Array.isArray(data.defectIds) && Array.isArray(data.evidenceIds) &&
      data.reports.every(report => isCaseId(report.reportId) && Array.isArray(report.points) &&
        report.points.every(point => isCaseId(point.pointId) && Array.isArray(point.evidenceRefs) && Array.isArray(point.defectIds))))
    return { data, etag: writeEtag(headers.etag, data.version) }
  },
  async activePoints(session: Pm12Session, projectId: string, caseId: string, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(projectId) && isCaseId(caseId))
    const points = []
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const page = await readPm12('searchProjectVerificationInbox', {
        projectId, search: caseId, history: 'ACTIVE', limit: 100, cursor,
      }, signal)
      assertSession(session, PM)
      for (const row of page.items ?? []) {
        assertContract(row.caseId === caseId && row.projectId === projectId && !row.isHistorical &&
          isCaseId(row.reportId) && isCaseId(row.pointId))
        points.push(row)
      }
      cursor = page.nextCursor ?? undefined
      assertContract(!cursor || !seen.has(cursor))
      if (cursor) seen.add(cursor)
    } while (cursor)
    return points
  },
  async dispatchPoint(session: Pm12Session, projectId: string, target: ReporterVerificationTarget, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(projectId) && isCaseId(target.caseId) && isCaseId(target.reportId) && isCaseId(target.pointId))
    const seen = new Set<string>()
    let cursor: string | undefined
    do {
      const { data } = await apiClient.get<{ items: VerificationOperationsItem[]; nextCursor: string | null }>(
        `/projects/${projectId}/verification-inbox`, { params: { limit: 100, cursor }, signal },
      )
      assertSession(session, PM)
      assertContract(Array.isArray(data?.items) && data.items.every(row => row.projectId === projectId))
      const matches = data.items.filter(row => row.caseId === target.caseId &&
        row.reportId === target.reportId && row.pointId === target.pointId)
      assertContract(matches.length <= 1)
      if (matches[0]) return matches[0]
      cursor = data.nextCursor ?? undefined
      assertContract(!cursor || !seen.has(cursor))
      if (cursor) seen.add(cursor)
    } while (cursor)
    throw new Error('Điểm không còn trong hàng chờ xác minh của dự án.')
  },
  async dispatchRoute(session: Pm12Session, projectId: string, target: ReporterVerificationTarget,
    selectedRouteId: string, signal?: AbortSignal) {
    const [row, { data: verification }, status] = await Promise.all([
      verificationCaseService.dispatchPoint(session, projectId, target, signal),
      verificationCaseService.verification(session, projectId, target.caseId, signal),
      verificationCaseService.caseStatus(session, projectId, target.caseId, signal),
    ])
    const point = verification.reports.find(report => report.reportId === target.reportId)?.points
      .find(item => item.pointId === target.pointId)
    const routeId = selectedRouteId || row.routeId
    if (status.status !== 'OPEN' || !point || point.ready !== false || point.missingReason !== 'missing_result' || point.taskId || point.resultId ||
        !routeId || !verificationDispatchRoutes(row).includes(routeId)) {
      throw new Error('Điểm hoặc tuyến đã chọn không còn đủ điều kiện giao xác minh.')
    }
    const route = await readFlightRoute(projectId, routeId, signal)
    assertSession(session, PM)
    const problem = verificationRouteProblem(row, route)
    if (problem) throw new Error(problem)
    return route
  },
  async caseStatus(session: Pm12Session, projectId: string, caseId: string, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(projectId) && isCaseId(caseId))
    const { data } = await apiClient.get<CaseStatus>(`/cases/${caseId}`, { signal })
    assertSession(session, PM)
    assertContract(data?.id === caseId && data.projectId === projectId && data.status)
    return data
  },
  async conclude(session: Pm12Session, verification: { data: Verification; etag: string }, current: CaseStatus, reason: string) {
    const { data, etag } = verification
    assertContract(current.id === data.caseId && current.projectId === data.projectId &&
      current.status === 'OPEN' && reason.trim())
    const outcome = data.suggestedOutcome
    assertContract(outcome === 'NEEDS_EVIDENCE' || (data.ready && data.evidenceIds.length &&
      (outcome === 'NO_DEFECT' || (outcome === 'CONFIRMED' && data.defectIds.length))))
    return post<CaseStatus>(session, PM, data.caseId, `/cases/${data.caseId}/conclusions`, writeEtag(etag, data.version), {
      outcome, defectIds: outcome === 'CONFIRMED' ? data.defectIds : [],
      evidenceIds: data.evidenceIds, reason: reason.trim(),
    }, receipt => assertContract(receipt?.id === data.caseId && receipt.projectId === data.projectId &&
      receipt.conclusion?.outcome === outcome && receipt.version && receipt.version !== current.version))
  },
  async worklist(session: Pm12Session, projectId: string, routeId: string, cursor?: string, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(projectId) && isCaseId(routeId))
    const { data, headers } = await apiClient.get<RouteDefects>(`/projects/${projectId}/defects/worklist`, {
      params: { routeId, limit: 50, cursor }, signal,
    })
    assertSession(session, PM)
    assertContract(Array.isArray(data?.items))
    return { data, etag: writeEtag(headers.etag, data.version) }
  },
  async decideSource(
    session: Pm12Session, verification: Verification, pointId: string,
    worklist: { data: RouteDefects; etag: string }, decision: SourceDecision, reason: string,
  ) {
    const { projectId, routeId, caseId } = verification
    const point = verification.reports.flatMap(report => report.points).find(item => item.pointId === pointId)
    assertContract(isCaseId(routeId) && point?.resultId && point.outcome === 'CONFIRMED' &&
      (!point.missingReason || point.missingReason === 'needs_link') && point.evidenceRefs.length &&
      point.evidenceRefs.every(ref => isCaseId(ref.fileId)) && reason.trim())
    if (decision.action === 'LINK') {
      assertContract(!point.defectIds.length && worklist.data.items.some(defect => defect.defectId === decision.targetDefectId))
    } else {
      assertContract(decision.action === 'SPLIT' ? point.defectIds.length > 0 : point.defectIds.length === 0)
    }
    return post<{ defectId: string; affectedReportIds: string[] }>(
      session, PM, caseId, `/projects/${projectId}/routes/${routeId}/source-decisions`, writeEtag(worklist.etag, worklist.data.version),
      { ...decision, sourceIds: [point.pointId], reason: reason.trim(), evidenceFileIds: [...new Set(point.evidenceRefs.map(ref => ref.fileId))] },
      receipt => assertContract(isCaseId(receipt?.defectId) && Array.isArray(receipt.affectedReportIds)),
    )
  },
  async reporterPhoto(session: Pm12Session, scope: ReporterPhotoScope, original: boolean, signal?: AbortSignal) {
    const role = scope.kind === 'routing' ? SUP : PM
    assertSession(session, role)
    const { caseId, reportId } = scope
    assertContract(isCaseId(caseId) && isCaseId(reportId))
    const reportPath = `/cases/${caseId}/reports/${reportId}`
    if (scope.kind === 'verification') {
      assertContract(isCaseId(scope.projectId) && isCaseId(scope.evidenceId))
      const image = await readReporterImage(`${reportPath}/evidence/${scope.evidenceId}/content`, signal)
      assertSession(session, role)
      return { image }
    }

    assertContract(isCaseId(scope.fileId))
    const path = `${reportPath}/files/${scope.fileId}`
    const { data } = await apiClient.get<Preview>(path, { signal })
    assertSession(session, role)
    const expiresAt = Date.parse(data?.expiresAt)
    const origin = new URL(apiClient.defaults.baseURL || '/api/v1', window.location.origin).origin
    assertContract(data?.contentUrl?.startsWith('/api/') && data.mediaType?.startsWith('image/') && expiresAt > Date.now())
    const url = new URL(data.contentUrl, origin)
    assertContract(url.origin === origin && url.pathname === '/api/v1' + path + '/content' &&
      !!url.searchParams.get('proof') && !url.searchParams.has('thumbnail') && !url.hash)
    assertContract(!signal?.aborted)
    const image = await readReporterImage(original ? url.href : url.href + '&thumbnail=true', signal)
    assertSession(session, role)
    assertContract(expiresAt > Date.now())
    return { image, expiresAt }
  },
  async preview(session: Pm12Session, scope: { projectId: string; sourceId: string },
    fileId: string, signal?: AbortSignal) {
    assertSession(session, PM)
    assertContract(isCaseId(fileId) && Object.values(scope).every(isCaseId))
    const path = `/projects/${scope.projectId}/evidence/${fileId}`
    const { data } = await apiClient.get<Preview>(path, { params: { sourceId: scope.sourceId }, signal })
    assertSession(session, PM)
    assertContract(data?.contentUrl?.startsWith('/api/') && data.mediaType?.startsWith('image/') && Date.parse(data.expiresAt) > Date.now())
    const origin = new URL(apiClient.defaults.baseURL || '/api/v1', window.location.origin).origin
    const url = new URL(data.contentUrl, origin)
    assertContract(url.origin === origin && url.pathname.endsWith(path + '/content'))
    const file = await apiClient.get<Blob>(url.href, { responseType: 'blob', signal })
    assertSession(session, PM)
    assertContract(file.data.type.startsWith('image/'))
    return file.data
  },
}
