import type { CreateCrewTask, CrewTaskDetail } from '../../../api/services/crewTaskService'

type FieldDraft = Pick<CreateCrewTask, 'routeId' | 'endsAt'> & { verificationTargets?: unknown }

const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  ? value.toLowerCase() : null

export function fieldTargets(value: unknown) {
  const identities = new Map<string, string>()
  const rows: string[] = []
  const issues: string[] = []
  const points = new Set<string>()
  const sources = new Set<string>()
  if (!Array.isArray(value) || !value.length) {
    issues.push('Chi tiết công việc thiếu danh sách điểm.')
    return { identities, rows, issues }
  }
  value.forEach((entry, index) => {
    const { caseId, reportId, sourceResultId, pointId } = entry && typeof entry === 'object' ? entry : {}
    const point = uuid(pointId)
    const report = uuid(reportId)
    const caseKey = uuid(caseId)
    const result = uuid(sourceResultId)
    const keys = Object.keys(entry && typeof entry === 'object' ? entry : {})
    const label = [
      typeof pointId === 'string' && 'Điểm ' + pointId,
      typeof caseId === 'string' && 'Hồ sơ ' + caseId,
      typeof reportId === 'string' && 'Báo cáo ' + reportId,
      typeof sourceResultId === 'string' && 'Kết quả nguồn ' + sourceResultId,
    ].filter(Boolean).join(' · ') || 'Điểm số ' + (index + 1)
    rows.push(label)
    const reporter = caseKey && report && keys.length === 3
    const followUp = result && keys.length === 2
    if (!point || (!reporter && !followUp)) {
      issues.push('Sai định danh hoặc nguồn: ' + label)
      return
    }
    if (points.has(point)) issues.push('Trùng điểm: ' + label)
    points.add(point)
    const source = reporter ? 'reporter' : 'followUp'
    sources.add(source)
    if (sources.size > 1) issues.push('Khác loại nguồn: ' + label)
    identities.set(JSON.stringify(reporter ? [source, caseKey, report, point] : [source, result, point]), label)
  })
  return { identities, rows, issues }
}

export function fieldDraftIssue(expected: FieldDraft | null | undefined, task: CrewTaskDetail): string | null {
  if (expected === null) return 'Không đọc được phạm vi W19 đã lưu trong phiên này.'
  if (task.kind !== 'FIELD' || task.state !== 'DRAFT' || !task.actions.includes('ASSIGN')
    || !(Date.parse(task.endsAt) > Date.now())
    || (expected && (task.routeId !== expected.routeId || Date.parse(task.endsAt) !== Date.parse(expected.endsAt)))) {
    return 'Phạm vi, hạn hoặc quyền giao bản nháp FIELD đã thay đổi.'
  }
  const saved = fieldTargets(task.verificationTargets)
  if (saved.issues.length) return saved.issues.join(' ')
  if (!expected) return null
  const requested = fieldTargets(expected.verificationTargets)
  if (requested.issues.length) return 'Phạm vi W19 đã lưu không hợp lệ. ' + requested.issues.join(' ')
  const missing = [...requested.identities].filter(([key]) => !saved.identities.has(key)).map(([, label]) => label)
  const extra = [...saved.identities].filter(([key]) => !requested.identities.has(key)).map(([, label]) => label)
  return missing.length || extra.length
    ? ['Điểm đã lưu khác phạm vi bản nháp.', missing.length && 'Thiếu ' + missing.join(', '), extra.length && 'Thừa ' + extra.join(', ')].filter(Boolean).join(' ')
    : null
}

const draftKey = (scope: string, projectId: string, taskId: string) =>
  'roadguard:crew:field-draft:' + JSON.stringify([scope, projectId, taskId])

export function saveFieldDraft(scope: string, projectId: string, taskId: string, body: CreateCrewTask) {
  const { routeId, endsAt, verificationTargets } = body
  try {
    sessionStorage.setItem(draftKey(scope, projectId, taskId), JSON.stringify({ routeId, endsAt, verificationTargets }))
  } catch {
    // W19 already succeeded. Keep the in-memory draft even when storage is unavailable.
  }
}

export function readFieldDraft(scope: string, projectId: string, taskId: string): FieldDraft | null | undefined {
  try {
    const stored = sessionStorage.getItem(draftKey(scope, projectId, taskId))
    if (stored === null) return undefined
    const draft = JSON.parse(stored)
    return draft && typeof draft.routeId === 'string' && typeof draft.endsAt === 'string' ? draft : null
  } catch {
    return null
  }
}

export function clearFieldDraft(scope: string, projectId: string, taskId: string) {
  try { sessionStorage.removeItem(draftKey(scope, projectId, taskId)) } catch { /* assignment already confirmed */ }
}
