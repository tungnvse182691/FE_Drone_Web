import { apiClient } from '../client'
import { readPm12, selectPm12Session, type AiCandidateItemDto, type AiCandidateOperationsItemDto } from '../pm12'
import { verifiedVersionEtag } from '../versionEtag'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { parseFieldDueAt } from '../../utils/fieldDueAt'

export const flightPositions = {
  LEFT_EDGE: 'Mép trái', LEFT_LANE: 'Làn trái', CENTER: 'Giữa đường',
  RIGHT_LANE: 'Làn phải', RIGHT_EDGE: 'Mép phải',
}
export type FlightPosition = keyof typeof flightPositions
export interface FlightRange { fromM: number; toM: number }
export interface FlightLeg extends FlightRange { legId: string; stripId: string; parentLegId?: string }
export interface FlightClip { clipId: string; legId: string; videoFileId: string; state: string; gpsState: string; qualityState: string; reason?: string }
export interface FlightReview extends FlightRange { reviewId: string; clipId: string; legId: string; stripId: string }
export interface FlightRouteRow { routeId: string; geometryVersion: string }
export interface FlightRoute extends FlightRouteRow {
  centerline: [number, number][]
  sections: (FlightRange & { sectionId: string; widthM: number; roadSectionVersionId?: string })[]
  sourceCurrent?: boolean
}
export interface FlightMissionTiming {
  assignedAt?: string | null
  dueAt?: string | null
  acceptedAt?: string | null
  firstSubmittedAt?: string | null
  droneId?: string | null
  droneName?: string | null
  isLate?: boolean | null
}
export interface FlightMission extends FlightMissionTiming {
  missionId: string
  missionCode?: string | null
  routeId: string
  route?: FlightRoute | null
  operatorId: string
  state: string
  version: string
  planMode?: string
  legs: FlightLeg[]
  clips: FlightClip[]
  pendingStripReviews: FlightReview[]
  missingLegIds: string[]
  missingIntervals: (FlightRange & { stripId: string })[]
  coverage: { sectionId: string; stripId: string; coveredM: number; requiredM: number }[]
  aiState: string
  complete?: boolean
  roadCoveredM?: number
  roadWidthCoveredM?: number
}
export interface FlightOffer {
  dueAt: string
  routeId: string
  operatorId: string
  geometryVersion: string
  planMode: 'MISSION_POSITIONS'
  legs: FlightLeg[]
  verificationTargets: { caseId: string; reportId: string; pointId: string }[]
}
export type FlightDecision =
  | { decision: 'CONFIRM'; targetDefectId: null; reason: string; classification: { defectTypeCode: string; severity: string } }
  | { decision: 'LINK'; targetDefectId: string; reason: string }
  | { decision: 'DISMISS'; targetDefectId: null; reason: string }

const noFlightData = 'Chưa có dữ liệu'
const missionTimeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })

function parseFlightTime(value?: string | null) {
  return value && /(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.test(value)
    ? parseFieldDueAt(value)
    : NaN
}

export function flightDueAtFromInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined
  const dueAt = value + ':00+07:00'
  const time = parseFlightTime(dueAt)
  if (time > Date.parse('0001-01-01T00:00:00Z')) return dueAt
}

export function flightTimeLabel(value?: string | null) {
  const time = parseFlightTime(value)
  return Number.isFinite(time) ? missionTimeFormat.format(time) : noFlightData
}

export function flightLateLabel(mission: FlightMissionTiming) {
  if (mission.isLate === true) return 'Trễ hạn'
  if (mission.isLate === false) return mission.firstSubmittedAt ? 'Đúng hạn' : 'Chưa quá hạn'
  return noFlightData
}

const flightAiLabels: Record<string, string> = {
  NOT_CONNECTED: 'Chưa kết nối dữ liệu AI',
  WAITING_FOR_CLIPS: 'Chờ đủ đoạn quay hợp lệ',
  PROCESSING: 'Đang phân tích',
  RETRYING: 'Chờ thử lại',
  FAILED: 'Phân tích thất bại, cần kiểm tra',
  COMPLETED: 'Đã phân tích xong',
}

export function flightAiLabel(state?: string | null) {
  return state && Object.prototype.hasOwnProperty.call(flightAiLabels, state) ? flightAiLabels[state] : noFlightData
}

export function flightMissionLabel(code?: string | null) {
  return code ? 'Chuyến bay ' + code : 'Chuyến bay'
}

export function pinnedFlightRoute(mission: FlightMission) {
  const route = mission.route
  return route?.routeId === mission.routeId && route.geometryVersion &&
    Array.isArray(route.sections) && route.sections.length > 0 &&
    Array.isArray(route.centerline) && route.centerline.length > 1 ? route : undefined
}

export function flightDroneLabel(mission: FlightMissionTiming) {
  return mission.droneName || mission.droneId || noFlightData
}

export function flightDeadlineRefreshInterval(
  missions: readonly FlightMissionTiming[],
  lastReadAt: number,
  now = Date.now(),
): number | false {
  let nextRefresh = Infinity
  for (const mission of missions) {
    if (mission.isLate !== false || mission.firstSubmittedAt) continue
    // Equality is on time. Read just after the deadline and use the returned status.
    const refreshAt = parseFlightTime(mission.dueAt) + 1000
    if (refreshAt > lastReadAt) nextRefresh = Math.min(nextRefresh, refreshAt)
  }
  return Number.isFinite(nextRefresh) ? Math.min(2 ** 31 - 1, Math.max(1, nextRefresh - now)) : false
}

export function isFlightDueAtError(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { errors?: Record<string, unknown> } } } | null)?.response
  return flightErrorCode(error) === 'invalid_due_at' ||
    (response?.status === 400 &&
      Object.keys(response.data?.errors ?? {}).some(field => /(?:^|\.)dueAt$/i.test(field)))
}

export const flightId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
export const flightProjectPath = (projectId: string) => {
  if (!flightId(projectId)) throw new Error('Mã dự án không hợp lệ.')
  return '/projects/' + projectId
}
const missionPath = (projectId: string, missionId: string) => {
  if (!flightId(missionId)) throw new Error('Mã chuyến bay không hợp lệ.')
  return flightProjectPath(projectId) + '/drone-missions/' + missionId
}
export const flightSession = (state: ReturnType<typeof useAuthStore.getState>) => {
  const session = selectPm12Session(state)
  return session?.[2] === RoleCode.PROJECT_MANAGER ? session : null
}

function guardFlightSession() {
  const session = flightSession(useAuthStore.getState())
  const check = () => {
    const current = flightSession(useAuthStore.getState())
    if (!session || !current || session[0] !== current[0] || session[1] !== current[1]) {
      throw new Error('Phiên PM đã thay đổi.')
    }
  }
  check()
  return check
}

export function flightRanges(sections: FlightRoute['sections']): FlightRange[] {
  let end = 0
  for (const { fromM, toM, widthM } of sections) {
    if (fromM !== end || !Number.isFinite(toM) || toM <= fromM || !Number.isFinite(widthM) || widthM <= 0) return []
    end = toM
  }
  if (end > 3000 * 200) return []
  return Array.from({ length: Math.ceil(end / 3000) }, (_, index) => ({
    fromM: index * 3000, toM: Math.min(end, (index + 1) * 3000),
  }))
}

export function groupFlightLegs(legs: FlightLeg[]) {
  const order = Object.keys(flightPositions)
  const groups = new Map<string, FlightLeg[]>()
  for (const leg of [...legs].sort((a, b) => a.fromM - b.fromM || a.toM - b.toM
    || order.indexOf(a.stripId) - order.indexOf(b.stripId) || a.legId.localeCompare(b.legId))) {
    const key = leg.fromM + ':' + leg.toM
    const group = groups.get(key) ?? []
    group.push(leg)
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function currentCandidateClip(row: AiCandidateOperationsItemDto, mission: FlightMission) {
  const trace = row.trace
  const route = pinnedFlightRoute(mission)
  if (row.missionId !== mission.missionId || row.sourceStatus !== 'READY' || trace?.sourceStatus !== 'READY'
    || !flightId(trace.frameFileId) || !trace.frameFileVersion || !flightId(trace.sourceVideoFileId)
    || !trace.sourceVideoFileVersion || !route || trace.missionGeometryVersion !== route.geometryVersion
    || !Number.isInteger(trace.clipGeneration) || trace.clipGeneration! < 1
    || typeof trace.timestampMs !== 'number' || !Number.isFinite(trace.timestampMs) || trace.timestampMs < 0
    || !flightId(trace.routeVersionId) || !trace.geometryVersion
    || !route.sections.some(section => section.roadSectionVersionId === trace.routeVersionId)
    || !mission.legs.some(leg => leg.legId === trace.legId)) return undefined
  return mission.clips.find(clip => clip.clipId === trace.clipId && clip.legId === trace.legId
    && clip.videoFileId === trace.sourceVideoFileId && clip.state === 'PASSED' && clip.gpsState === 'PASSED')
}

export function matchesCandidateSource(row: AiCandidateOperationsItemDto, source: AiCandidateItemDto | null | undefined, mission: FlightMission) {
  if (!currentCandidateClip(row, mission) || !source
    || !flightId(row.candidateId) || !flightId(row.sourceId) || source.candidateId !== row.candidateId
    || source.sourceId !== row.sourceId || source.version !== row.version || source.trace?.sourceStatus !== 'READY'
    || source.frameFileId !== row.trace?.frameFileId || source.code !== row.code) return false
  const keys = ['frameFileId', 'frameFileVersion', 'clipId', 'legId', 'clipGeneration', 'timestampMs',
    'sourceVideoFileId', 'sourceVideoFileVersion', 'missionGeometryVersion', 'routeVersionId', 'geometryVersion'] as const
  return keys.every(key => source.trace?.[key] === row.trace?.[key])
}

export function candidateDecisionTag(row: AiCandidateOperationsItemDto, source: AiCandidateItemDto | null | undefined, mission: FlightMission) {
  if (!row.canDecide || row.decision !== 'UNDECIDED' || !matchesCandidateSource(row, source, mission)
    || typeof row.version !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(row.version)) return null
  return verifiedVersionEtag('"' + row.version + '"', row.version)
}

export async function readFlightCandidateRow(projectId: string, missionId: string, candidateId: string, signal: AbortSignal) {
  const check = guardFlightSession()
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await readPm12('searchProjectAiCandidates', { projectId, missionId, search: candidateId, limit: 100, cursor }, signal)
    check()
    const row = page.items?.find(item => item.candidateId === candidateId && item.missionId === missionId)
    if (row) return row
    cursor = page.nextCursor ?? undefined
    if (cursor) {
      if (cursors.has(cursor)) throw new Error('Trang ứng viên bị lặp.')
      cursors.add(cursor)
    }
  } while (cursor)
  return null
}

export function clipReviewIds(mission: FlightMission, clip: FlightClip) {
  if (mission.state !== 'ACCEPTED' || clip.state !== 'PASSED' || !mission.clips.some(current =>
    current.clipId === clip.clipId && current.legId === clip.legId && current.videoFileId === clip.videoFileId && current.state === 'PASSED')) return []
  return mission.pendingStripReviews.filter(review => review.clipId === clip.clipId && review.legId === clip.legId)
    .map(review => review.reviewId)
}

export function supplementableFlightLegs(mission: FlightMission) {
  if (mission.state !== 'ACCEPTED') return []
  return mission.legs.filter(leg => {
    if (!mission.missingLegIds.includes(leg.legId)) return false
    const clip = mission.clips.find(item => item.legId === leg.legId)
    return !clip || !['VALIDATING', 'SYSTEM_RETRY', 'SYSTEM_ERROR'].includes(clip.state)
  })
}

export async function listFlightRoutes(projectId: string, signal: AbortSignal) {
  const check = guardFlightSession()
  const items: FlightRouteRow[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const response = await apiClient.get<{ items: FlightRouteRow[]; nextCursor?: string }>(flightProjectPath(projectId) + '/routes', {
      signal, params: { cursor, limit: 100 },
    })
    check()
    if (!Array.isArray(response.data?.items) || response.data.items.some(row => !flightId(row.routeId))) {
      throw new Error('Danh sách tuyến không hợp lệ.')
    }
    items.push(...response.data.items)
    cursor = response.data.nextCursor
    if (cursor) {
      if (seen.has(cursor)) throw new Error('Trang tuyến bị lặp.')
      seen.add(cursor)
    }
  } while (cursor)
  return items
}

export async function readFlightRoute(projectId: string, routeId: string, signal?: AbortSignal) {
  const check = guardFlightSession()
  if (!flightId(routeId)) throw new Error('Mã tuyến không hợp lệ.')
  const { data } = await apiClient.get<FlightRoute>(flightProjectPath(projectId) + '/routes/' + routeId, { signal })
  check()
  if (data?.routeId !== routeId || !data.geometryVersion || !Array.isArray(data.sections) || !Array.isArray(data.centerline)) {
    throw new Error('Không xác minh được hình học của tuyến đã chọn.')
  }
  return data
}

export async function readFlightMission(projectId: string, missionId: string, signal?: AbortSignal) {
  const check = guardFlightSession()
  const { data, headers } = await apiClient.get<FlightMission>(missionPath(projectId, missionId), { signal })
  check()
  const etag = verifiedVersionEtag(headers.etag, data?.version)
  if (data?.missionId !== missionId || !flightId(data.routeId) || !etag || !Array.isArray(data.legs)
    || !Array.isArray(data.clips) || !Array.isArray(data.pendingStripReviews) || !Array.isArray(data.coverage)
    || !Array.isArray(data.missingLegIds) || !Array.isArray(data.missingIntervals)) {
    throw new Error('Không xác minh được chuyến bay hoặc phiên bản W33.')
  }
  return { mission: data, etag }
}

export async function readMissionCandidate(projectId: string, missionId: string, candidateId: string, signal: AbortSignal) {
  const check = guardFlightSession()
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await readPm12('W12', { projectId, missionId, cursor, limit: 100 }, signal)
    check()
    const candidate = page.items?.find(item => item.candidateId === candidateId)
    if (candidate) return candidate
    cursor = page.nextCursor ?? undefined
    if (cursor) {
      if (seen.has(cursor)) throw new Error('Trang ứng viên W12 bị lặp.')
      seen.add(cursor)
    }
  } while (cursor)
  return null
}

async function postFlight<T>(path: string, body: object, key: string, etag?: string, signal?: AbortSignal) {
  const check = guardFlightSession()
  if (!flightId(key)) throw new Error('Khóa lệnh không hợp lệ.')
  const response = await apiClient.post<T>(path, body, {
    headers: { 'Idempotency-Key': key, ...(etag ? { 'If-Match': etag } : {}) },
    transformRequest: [(value: unknown) => {
      signal?.throwIfAborted()
      check()
      return JSON.stringify(value)
    }],
  })
  check()
  return response
}

export async function offerFlight(projectId: string, offer: FlightOffer, key: string) {
  const dueAt = parseFlightTime(offer.dueAt)
  if (!(dueAt > Date.parse('0001-01-01T00:00:00Z')) || dueAt > Date.parse('9999-12-31T23:59:59.999Z')) {
    throw new Error('Hạn nộp chuyến bay không hợp lệ.')
  }
  const { data } = await postFlight<{ missionId: string; routeId: string }>(flightProjectPath(projectId) + '/drone-missions', offer, key)
  if (!flightId(data?.missionId) || data.routeId !== offer.routeId) throw new Error('Phản hồi giao bay không khớp tuyến.')
  const readback = await readFlightMission(projectId, data.missionId)
  if (pinnedFlightRoute(readback.mission)?.geometryVersion !== offer.geometryVersion ||
    readback.mission.routeId !== offer.routeId || readback.mission.operatorId !== offer.operatorId ||
    parseFlightTime(readback.mission.dueAt) !== dueAt ||
    !offer.legs.every(leg => readback.mission.legs.some(saved =>
      saved.legId === leg.legId && saved.fromM === leg.fromM && saved.toM === leg.toM && saved.stripId === leg.stripId))) {
    throw new Error('Chuyến bay đọc lại không khớp cấu hình đã gửi.')
  }
  return readback
}

export async function changeFlight(projectId: string, inspected: FlightMission, etag: string, key: string,
  command: { legIds: string[]; reason: string } | { reviewIds: string[] }, signal?: AbortSignal) {
  const check = guardFlightSession()
  const { missionId } = inspected
  if (!/^"[A-Za-z0-9+/]{11}="$/.test(etag)) throw new Error('Thiếu phiên bản W33 đã xác minh.')
  const current = await readFlightMission(projectId, missionId, signal)
  check()
  signal?.throwIfAborted()

  const requested = 'reviewIds' in command ? command.reviewIds : command.legIds
  const segment = 'reviewIds' in command ? 'strip-confirmations' : 'supplements'
  const legIds = 'reviewIds' in command ? inspected.pendingStripReviews
    .filter(review => requested.includes(review.reviewId)).map(review => review.legId) : requested
  const eligible = 'reviewIds' in command
    ? current.mission.clips.flatMap(clip => clipReviewIds(current.mission, clip))
    : supplementableFlightLegs(current.mission).map(leg => leg.legId)
  const currentSource = (mission: FlightMission, legId: string) => {
    const clip = mission.clips.find(item => item.legId === legId)
    return clip ? JSON.stringify([clip.clipId, clip.videoFileId, clip.state, clip.gpsState, clip.qualityState]) : null
  }
  if (current.etag !== etag || !requested.length || !requested.every(id => eligible.includes(id)) ||
      !legIds.every(id => currentSource(inspected, id) === currentSource(current.mission, id))) {
    throw new Error('Chuyến bay hoặc đoạn quay vừa thay đổi. Hãy kiểm tra lại trước khi gửi.')
  }

  const { data, headers } = await postFlight<{ missionId: string; version: string; confirmedReviewIds?: string[]; requestedLegIds?: string[] }>(
    missionPath(projectId, missionId) + '/' + segment, command, key, current.etag, signal)
  check()
  const accepted = 'reviewIds' in command ? data?.confirmedReviewIds : data?.requestedLegIds
  if (data?.missionId !== missionId || !verifiedVersionEtag(headers.etag, data.version) ||
      !Array.isArray(accepted) || requested.length !== accepted.length || !requested.every(id => accepted.includes(id))) {
    throw new Error('Phản hồi không khớp chuyến bay hoặc các mục đã gửi.')
  }
  return readFlightMission(projectId, missionId)
}

export async function decideFlightCandidate(projectId: string, row: AiCandidateOperationsItemDto, body: FlightDecision, tag: string, key: string, signal?: AbortSignal) {
  if (!flightId(row.candidateId) || !flightId(row.sourceId) || !row.canDecide || row.decision !== 'UNDECIDED' ||
      row.sourceStatus !== 'READY' || !/^"[A-Za-z0-9+/]{43}="$/.test(tag) || verifiedVersionEtag(tag, row.version) !== tag ||
      (body.decision === 'CONFIRM' && (row.code === 'REPAIR_PATCH' || body.classification.defectTypeCode === 'REPAIR_PATCH'))) {
    throw new Error('Mã, nguồn hoặc phiên bản ứng viên không cho phép quyết định.')
  }
  const { data, headers } = await postFlight<{ candidateId: string; sourceId: string; defectId: string | null; version: string }>(
    flightProjectPath(projectId) + '/ai-candidates/' + row.candidateId + '/decision', body, key, tag, signal)
  if (data?.candidateId !== row.candidateId || data.sourceId !== row.sourceId || !verifiedVersionEtag(headers.etag, data.version) ||
      (body.decision === 'LINK' ? data.defectId !== body.targetDefectId
        : body.decision === 'CONFIRM' ? !flightId(data.defectId) : data.defectId !== null)) {
    throw new Error('Phản hồi không khớp nguồn hoặc quyết định của ứng viên.')
  }
  return data
}

export function isFlightSourceNotReady(error: unknown) {
  const response = (error as { response?: { status?: number } } | null)?.response
  return response?.status === 409 && flightErrorCode(error) === 'source_not_ready'
}

export function flightError(error: unknown) {
  const details = (error as { response?: { status?: number; data?: { code?: string; detail?: string } } } | null)?.response
  if (isFlightSourceNotReady(error)) {
    return 'Dữ liệu nguồn chưa sẵn sàng. Vui lòng thử lại sau. (409 · source_not_ready)'
  }
  return [details?.status, details?.data?.code, details?.data?.detail].filter(Boolean).join(' · ')
    || (error instanceof Error ? error.message : 'Không kết nối được máy chủ.')
}

export const flightErrorCode = (error: unknown) =>
  (error as { response?: { data?: { code?: string } } } | null)?.response?.data?.code
