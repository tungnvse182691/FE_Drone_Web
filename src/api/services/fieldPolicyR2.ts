import { apiClient } from '../client'
import { fastTrackService } from './fastTrackService'
import type { TriageGeometryPins, TriageSegment } from './triageGeometryService'

export type Rule = {
  policyRevisionId: string; routeVersionId: string; segmentId: string
  fromMeters: number; toMeters: number; offsetFromMeters: number; offsetToMeters: number
}
export type PolicySet = {
  id: string; projectId: string; name: string; rules: Rule[]; version: string
  effectiveFrom: string; effectiveTo: string; revokedAt?: string
}
export type Mode = { measurementExecutionMode?: 'MEASURE_ONLY' | 'POLICY_CONDITIONAL_REPAIR'; policySetRevisionId?: string }
export const setsPath = (project: string) => '/projects/' + project + '/field-policy-sets'
export function setState(row: PolicySet, asOf: string) {
  if (row.revokedAt) return 'REVOKED'
  if (Date.parse(asOf) < Date.parse(row.effectiveFrom)) return 'SCHEDULED'
  return Date.parse(asOf) < Date.parse(row.effectiveTo) ? 'ACTIVE' : 'EXPIRED'
}
export async function policySets(project: string, state: string, search: string, signal: AbortSignal) {
  const seen = new Set<string>()
  const rows = new Map<string, PolicySet & { state: string }>()
  let afterId: string | undefined
  do {
    const response = await apiClient.get<{ items: PolicySet[]; asOf: string; nextAfterId?: string }>(setsPath(project), {
      signal, params: { state: state || undefined, search: search.trim() || undefined, limit: 50, afterId },
    })
    const page = response.data
    if (!Number.isFinite(Date.parse(page.asOf))) throw new Error('Thiếu mốc thời gian máy chủ.')
    for (const row of page.items) {
      if (row.projectId !== project) throw new Error('Bộ chính sách khác dự án.')
      const current = setState(row, page.asOf)
      if (!state || current === state) rows.set(row.id, { ...row, state: current })
    }
    afterId = page.nextAfterId
    if (afterId && seen.has(afterId)) throw new Error('Trang chính sách bị lặp.')
    if (afterId) seen.add(afterId)
  } while (afterId)
  return [...rows.values()]
}
export async function readSet(project: string, id: string, signal?: AbortSignal) {
  const result = await apiClient.get<PolicySet>(setsPath(project) + '/' + id, { signal })
  if (result.data.projectId !== project || result.data.id !== id) throw new Error('Sai phạm vi bộ chính sách.')
  return result
}
export async function assignmentScope(project: string, mode: Mode, signal?: AbortSignal) {
  if (mode.measurementExecutionMode !== 'POLICY_CONDITIONAL_REPAIR') {
    if (mode.policySetRevisionId) throw new Error('Chỉ đo không sử dụng bộ chính sách.')
    return () => '{}'
  }
  if (!mode.policySetRevisionId) throw new Error('Chọn bộ chính sách đang hiệu lực.')
  const [detail, active] = await Promise.all([readSet(project, mode.policySetRevisionId, signal),
    policySets(project, 'ACTIVE', '', signal ?? new AbortController().signal)])
  const { data } = detail
  if (!active.some(s => s.id === data.id && s.version === data.version)) throw new Error('Bộ chính sách đã thay đổi hoặc hết hiệu lực.')
  if (data.revokedAt) throw new Error('Bộ chính sách đã bị thu hồi.')
  const revisions = await Promise.all([...new Set(data.rules.map(r => r.policyRevisionId))].map(id =>
    fastTrackService.getPolicyRevision(project, id, signal)))
  return (physicalRoadId: string, pins: TriageGeometryPins, segments: TriageSegment[] | undefined,
    station: number | undefined, defectType?: string) => {
    const matches = data.rules.filter(r => r.routeVersionId === pins.routeVersionId &&
      station != null && station >= r.fromMeters && station <= r.toMeters &&
      segments?.some(s => s.id === r.segmentId && s.startStationMeters != null && s.endStationMeters != null &&
        station >= s.startStationMeters && station <= s.endStationMeters) &&
      revisions.some(v => v.id === r.policyRevisionId && v.state === 'PUBLISHED' && v.defectTypeCode === defectType))
    if (matches.length !== 1) throw new Error('Vị trí đo và loại lỗi phải khớp đúng một quy tắc trên đoạn tuyến. Kiểm tra lại điểm đo hoặc bộ chính sách.')
    const { routeVersionId, segmentId, fromMeters, toMeters, offsetFromMeters, offsetToMeters } = matches[0]
    return JSON.stringify({ physicalRoadId, routeVersionId, segmentSetId: pins.segmentSetId, segmentId,
      fromMeters, toMeters, offsetFromMeters, offsetToMeters })
  }
}
