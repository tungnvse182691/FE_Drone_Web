import { fastTrackCommand, fastTrackPending, fastTrackStorage } from './fastTrackJournal'
import { fastTrackService, type RepairPolicyDefinitionInput } from './fastTrackService'
import { readSet, setsPath, type Rule } from './fieldPolicyR2'
import { triageGeometryService as geometry, type TriageSegment } from './triageGeometryService'

export type Entry = {
  code: string; name: string; revision?: string; input?: RepairPolicyDefinitionInput
  draft?: { id: string; version: string }
}
export type Plan = {
  originId: string; name: string; effectiveFrom: string; effectiveTo: string
  rangeBasis?: 'offset'
  ranges: Omit<Rule, 'policyRevisionId'>[]; entries: Entry[]
}

// FieldPolicySetRevision accepts millimetres only. Neither end may extend beyond the segment.
function boundedRange(range: Plan['ranges'][number]) {
  const { fromMeters, toMeters, offsetFromMeters, offsetToMeters } = range
  if (![fromMeters,toMeters,offsetFromMeters,offsetToMeters].every(v=>Number.isFinite(v) && Math.abs(v)<=999999999.999) || fromMeters<0)
    throw new Error('Phạm vi áp dụng vượt giới hạn lý trình hoặc khoảng ngang.')
  if ([offsetFromMeters,offsetToMeters].some(v=>Number(v.toFixed(3))!==v))
    throw new Error('Khoảng ngang chỉ nhận tối đa 3 chữ số thập phân (m).')
  const start = Number(fromMeters.toFixed(3))
  const end = Number(toMeters.toFixed(3))
  const from = start < fromMeters ? Number((start + 0.001).toFixed(3)) : start
  const to = end > toMeters ? Number((end - 0.001).toFixed(3)) : end
  if (from >= to || offsetFromMeters >= offsetToMeters)
    throw new Error('Phạm vi không còn độ dài hợp lệ ở độ chính xác milimét.')
  return { ...range, fromMeters: from, toMeters: to }
}

export function buildRanges(routeVersionId: string, parts: TriageSegment[], left: string, right: string) {
  const offsetFromMeters = Number(left), offsetToMeters = Number(right)
  if (!routeVersionId || !parts.length) throw new Error('Chọn tuyến và ít nhất một phân đoạn.')
  if (![left,right].every(v => v.trim() && Number.isFinite(Number(v))) || offsetFromMeters >= offsetToMeters)
    throw new Error('Nhập khoảng ngang hợp lệ, từ nhỏ đến lớn (m).')
  const seen = new Set<string>()
  return parts.map(({ id: segmentId, fromOffsetMeters: fromMeters, toOffsetMeters: toMeters }) => {
    if (!segmentId || seen.has(segmentId) || fromMeters == null || toMeters == null ||
      !Number.isFinite(fromMeters) || !Number.isFinite(toMeters) || fromMeters >= toMeters)
      throw new Error('Phân đoạn bị trùng hoặc thiếu khoảng cách hợp lệ từ đầu tuyến.')
    seen.add(segmentId)
    return boundedRange({ routeVersionId, segmentId, fromMeters, toMeters, offsetFromMeters, offsetToMeters })
  })
}

// Older saved plans used station labels. Recover only the original segments on the same route.
async function restoreOffsets(project: string, ranges: Plan['ranges']) {
  const first = ranges[0]
  const road = (await geometry.routes(project)).find(r => r.currentVersionId === first?.routeVersionId)
  if (road && ranges.every(r => r.routeVersionId === first.routeVersionId)) {
    for (const set of await geometry.sets(project, road)) {
      const { segments } = await geometry.package(project, road, set.id)
      const parts = ranges.map(r => segments?.find(s => s.id === r.segmentId))
      if (parts.every((p): p is TriageSegment => !!p))
        return buildRanges(first.routeVersionId, parts, String(first.offsetFromMeters), String(first.offsetToMeters))
    }
  }
  throw new Error('Không tìm thấy đủ phân đoạn đã chọn trên tuyến hiện hành. Hãy thiết lập lại phạm vi.')
}

function operation(plan: Plan, entry: Entry) {
  return entry.draft ? 'policy-publish:' + entry.draft.id : 'policy-create:' + plan.originId + ':' + entry.code
}
export function unresolved(project: string, plan: Plan) {
  return !!fastTrackPending(project, 'policy-set:' + plan.originId) ||
    plan.entries.some(e => !e.revision && fastTrackPending(project, operation(plan,e)))
}

// Persist the exact plan before each write. A receipt can only be cleared after its ID is durable.
export async function publishFieldSet(project: string, plan: Plan, active: () => void, progress: (text: string) => void) {
  const key = fastTrackStorage(project, 'set-plan')
  function save(completed?: string) {
    active()
    localStorage.setItem(key, JSON.stringify(plan))
    if (completed) localStorage.removeItem(fastTrackStorage(project, completed))
  }
  const last = 'policy-set:' + plan.originId
  active()
  const pending = fastTrackPending(project, last)
  // A rejected request leaves the plan but no pending command. Never alter an ambiguous retry.
  if (!pending) {
    if (plan.entries.length * plan.ranges.length > 100)
      throw new Error('Một bộ chỉ được có tối đa 100 quy tắc. Hãy giảm số loại lỗi hoặc phân đoạn.')
    if (!plan.rangeBasis) {
      plan.ranges = await restoreOffsets(project, plan.ranges)
      plan.rangeBasis = 'offset'
    }
    plan.ranges = plan.ranges.map(boundedRange)
  }
  save()
  if (!pending) {
    for (const e of plan.entries) {
      active()
      if (e.revision) {
        progress('Kiểm tra chính sách · ' + e.name)
        const row = await fastTrackService.getPolicyRevision(project, e.revision)
        if (row.state !== 'PUBLISHED' || row.defectTypeCode !== e.code || !row.measurements.length || row.revision == null)
          throw new Error('Phiên bản không còn hợp lệ. Vui lòng chọn lại chính sách.')
      }
    }
    for (const [index,e] of plan.entries.entries()) {
      if (e.revision) continue
      active()
      const input = e.input
      if (!input || input.defectTypeCode !== e.code) throw new Error('Thiếu thông số chính sách.')
      const step = ' · ' + e.name + ' (' + (index+1) + '/' + plan.entries.length + ')'
      if (!e.draft) {
        progress('Tạo dự thảo' + step)
        const op = operation(plan,e)
        const draft = await fastTrackService.createPolicyDraft(project,input,op)
        if (draft.defectTypeCode !== e.code || !draft.id || !draft.version) throw new Error('Dự thảo chưa khớp loại lỗi.')
        e.draft = { id: draft.id, version: draft.version }
        save(op)
      }
      progress('Ban hành' + step)
      const row = await fastTrackService.publishPolicy(project,e.draft.id,input.reason,e.draft.version)
      if (!row.id || row.state !== 'PUBLISHED' || row.revision == null || row.defectTypeCode !== e.code || !row.measurements.length)
        throw new Error('Chưa xác nhận được bản đã ban hành.')
      e.revision = row.id
      save(operation(plan,e))
    }
  }
  active()
  progress('Phát hành và đối chiếu bộ chính sách')
  const { originId, name, effectiveFrom, effectiveTo, ranges, entries } = plan
  const rules = entries.flatMap(e => ranges.map(range => ({ ...range, policyRevisionId: e.revision! })))
  if (!rules.length || rules.some(r => !r.policyRevisionId)) throw new Error('Chưa đủ quy tắc để phát hành.')
  const id = await fastTrackCommand(project,last,setsPath(project),{originId,name,effectiveFrom,effectiveTo,rules},
    async () => undefined, async receipt => {
      if (!receipt?.id) throw new Error('Thiếu xác nhận phát hành bộ.')
      const { data } = await readSet(project,receipt.id)
      const signature = (r: Rule) => [r.policyRevisionId,r.routeVersionId,r.segmentId,r.fromMeters,r.toMeters,r.offsetFromMeters,r.offsetToMeters].join('|')
      if (data.name !== name || Date.parse(data.effectiveFrom) !== Date.parse(effectiveFrom) ||
        Date.parse(data.effectiveTo) !== Date.parse(effectiveTo) ||
        JSON.stringify(data.rules.map(signature).sort()) !== JSON.stringify(rules.map(signature).sort()))
        throw new Error('Bộ đã phát hành chưa khớp dữ liệu gửi đi. Hãy đối chiếu lại.')
      localStorage.removeItem(key)
      return data.id
    })
  return id
}
