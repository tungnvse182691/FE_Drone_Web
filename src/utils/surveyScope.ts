interface LengthScope { routeVersionId: string; segmentSetId: string; segmentIds: string[] }
interface LengthSet { id: string; routeVersionId: string; segments: { id: string | null; fromOffsetMeters: number; toOffsetMeters: number }[] }
export function surveyScopeLength(scopes: LengthScope[], sets: LengthSet[]): number {
  if (!scopes.length) throw new Error('Chọn các phân đoạn cần khảo sát.')
  const selected = new Map<string, { pin: string; from: number; to: number }>()
  for (const scope of scopes) {
    const set = sets.find(s => s.id === scope.segmentSetId && s.routeVersionId === scope.routeVersionId)
    if (!set || !scope.segmentIds.length) throw new Error('Chưa đọc được chiều dài phân đoạn chính thức.')
    for (const id of scope.segmentIds) {
      const segments = set.segments.filter(s => s.id === id)
      const segment = segments[0]
      if (segments.length !== 1 || ![segment.fromOffsetMeters, segment.toOffsetMeters].every(Number.isFinite) ||
          segment.fromOffsetMeters < 0 || segment.toOffsetMeters <= segment.fromOffsetMeters) throw new Error('Chiều dài phân đoạn thiếu hoặc không hợp lệ.')
      const value = { pin: scope.routeVersionId + ':' + scope.segmentSetId, from: segment.fromOffsetMeters, to: segment.toOffsetMeters }
      const previous = selected.get(id)
      if (previous && (previous.pin !== value.pin || previous.from !== value.from || previous.to !== value.to)) throw new Error('Dữ liệu phân đoạn không khớp phạm vi đã chọn.')
      selected.set(id, value)
    }
  }
  return [...selected.values()].reduce((total, s) => total + (s.to - s.from), 0)
}
export function surveyScopeLengthError(length: number): string {
  if (!Number.isFinite(length) || length <= 0) return 'Chưa xác định được chiều dài khảo sát hợp lệ.'
  return length > 3000 ? 'Phạm vi khảo sát vượt 3.000 m. Hãy giảm số phân đoạn đã chọn.' : ''
}
export interface SurveyScopeIssue { message: string; links: { id: string; kind: 'PLAN' | 'TASK' }[] }
export function surveyScopeProblem(error: unknown): SurveyScopeIssue | null {
  const data = (error as { response?: { data?: Record<string, any> } })?.response?.data
  if (!data) return null
  const format = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
  let message: string
  switch (data.code) {
    case 'survey_scope_overlap': {
      const ranges = Array.isArray(data.conflicts) ? data.conflicts.flatMap((c: Record<string, unknown>) => {
        if (typeof c.startStationMeters === 'number' && typeof c.endStationMeters === 'number' && [c.startStationMeters,c.endStationMeters].every(Number.isFinite)) return ['Lý trình ' + format(c.startStationMeters) + ' – ' + format(c.endStationMeters) + ' m']
        if (typeof c.fromOffsetMeters === 'number' && typeof c.toOffsetMeters === 'number' && [c.fromOffsetMeters,c.toOffsetMeters].every(Number.isFinite)) return ['Khoảng dọc hình học ' + format(c.fromOffsetMeters) + ' – ' + format(c.toOffsetMeters) + ' m']
        return []
      }) : []
      message = 'Phạm vi chồng lấn với đợt đang mở.' + (ranges.length ? ' ' + ranges.join('; ') + '.' : '')
      break
    }
    case 'survey_scope_comparison_required': message = 'Không đối chiếu được phạm vi của đợt đang mở. Hãy kiểm tra hồ sơ nguồn.'; break
    case 'survey_scope_length_exceeded': message = typeof data.selectedLengthMeters === 'number' && Number.isFinite(data.selectedLengthMeters) && typeof data.maxLengthMeters === 'number' && Number.isFinite(data.maxLengthMeters)
      ? 'Đã chọn ' + format(data.selectedLengthMeters) + ' m, tối đa ' + format(data.maxLengthMeters) + ' m. Hãy kiểm tra phạm vi nguồn.' : 'Phạm vi khảo sát vượt chiều dài cho phép. Hãy kiểm tra hồ sơ nguồn.'; break
    case 'survey_source_scope_invalid': message = 'Phạm vi nguồn không hợp lệ. Hãy mở hồ sơ để kiểm tra.'; break
    case 'survey_scope_busy': message = 'Phạm vi đang được xử lý. Thử lại đúng yêu cầu đã lưu.'; break
    default: return null
  }
  const links: SurveyScopeIssue['links'] = []
  for (const [field, kind] of [['existingPlanId','PLAN'],['existingTaskId','TASK'],['planId','PLAN'],['taskId','TASK']] as const) {
    const id = data[field]
    if (typeof id === 'string' && id && !links.some(l => l.id === id && l.kind === kind)) links.push({id,kind})
  }
  return { message, links }
}
