export interface ProposedLocation { kind: 'measure'; stationMeters: number; geometricOffsetMeters: number; segmentSequence: number | null }
export interface AssignedLocation { kind: 'repair'; itemId: string; routeVersionId: string; segmentSetId: string | null; frame: 'STATION' | 'OFFSET' | 'UNKNOWN'; fromMeters: number; toMeters: number; fromOffset: number | null; toOffset: number | null; offsetFromMeters: number; offsetToMeters: number }
export type TaskLocation = ProposedLocation | AssignedLocation
const measureHeader = '[Vị trí PM đề xuất v1]', repairHeader = '[Phạm vi sửa chữa PM giao v1]'
const measureLabels = ['Lý trình (m)', 'Khoảng cách từ đầu tuyến (m)', 'Phân đoạn tham khảo']
const repairLabels = ['Hạng mục', 'Phiên bản tuyến', 'Bộ phân đoạn', 'Hệ tham chiếu dọc', 'Phạm vi dọc từ (m)', 'Phạm vi dọc đến (m)', 'Khoảng cách dọc từ đầu tuyến từ (m)', 'Khoảng cách dọc từ đầu tuyến đến (m)', 'Độ lệch ngang từ (m)', 'Độ lệch ngang đến (m)']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const decimal = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
/** Expand the shortest JS representation without rounding source precision. */
export function instructionDecimal(value: number): string {
  if (!Number.isFinite(value)) throw new Error('Vị trí phải là số hữu hạn.')
  const text = String(value)
  if (!/[eE]/.test(text)) return text
  const [mantissa, exponent] = text.split('e'), negative = mantissa.startsWith('-')
  const digits = mantissa.replace('-', '').replace('.', ''), position = mantissa.replace('-', '').split('.')[0].length + Number(exponent)
  return (negative ? '-' : '') + (position <= 0 ? '0.' + '0'.repeat(-position) + digits : position >= digits.length ? digits + '0'.repeat(position-digits.length) : digits.slice(0,position) + '.' + digits.slice(position))
}
function valid(location: TaskLocation) {
  if (location.kind === 'measure') return Number.isFinite(location.stationMeters) && Number.isFinite(location.geometricOffsetMeters) && location.geometricOffsetMeters >= 0 && (location.segmentSequence === null || Number.isSafeInteger(location.segmentSequence) && location.segmentSequence > 0)
  const r = location
  return uuid.test(r.itemId) && uuid.test(r.routeVersionId) && (r.segmentSetId === null || uuid.test(r.segmentSetId)) && ['STATION','OFFSET','UNKNOWN'].includes(r.frame) &&
    [r.fromMeters,r.toMeters,r.offsetFromMeters,r.offsetToMeters].every(Number.isFinite) && r.toMeters > r.fromMeters && r.offsetToMeters > r.offsetFromMeters &&
    ((r.fromOffset === null && r.toOffset === null && r.frame !== 'OFFSET') || (typeof r.fromOffset === 'number' && typeof r.toOffset === 'number' && Number.isFinite(r.fromOffset) && Number.isFinite(r.toOffset) && r.fromOffset >= 0 && r.toOffset > r.fromOffset && r.frame !== 'UNKNOWN' && (r.frame !== 'OFFSET' || r.fromOffset === r.fromMeters && r.toOffset === r.toMeters)))
}
export function serializeTaskLocation(location: TaskLocation | null, human: string): string {
  if (human.includes(measureHeader) || human.includes(repairHeader)) throw new Error('Chỉ dẫn đã chứa khối vị trí; không chèn hai lần.')
  let result = human
  if (location) {
    if (!valid(location)) throw new Error('Chưa đủ căn cứ vị trí hợp lệ để ghi chỉ dẫn.')
    const optional = (v: number | null) => v === null ? '-' : instructionDecimal(v)
    const values = location.kind === 'measure' ? [instructionDecimal(location.stationMeters), instructionDecimal(location.geometricOffsetMeters), optional(location.segmentSequence)] :
      [location.itemId, location.routeVersionId, location.segmentSetId ?? '-', location.frame, instructionDecimal(location.fromMeters), instructionDecimal(location.toMeters), optional(location.fromOffset), optional(location.toOffset), instructionDecimal(location.offsetFromMeters), instructionDecimal(location.offsetToMeters)]
    result = [location.kind === 'measure' ? measureHeader : repairHeader, ...(location.kind === 'measure' ? measureLabels : repairLabels).map((label,i) => `${label}: ${values[i]}`), '---', human].join('\n')
  }
  if (result.length > 1000) throw new Error(`Chỉ dẫn gồm vị trí vượt 1000 ký tự (${result.length}). Hãy rút gọn nội dung.`)
  return result
}
export function parseTaskLocation(raw: string, mode?: string | null): { location: TaskLocation | null; human: string } {
  const fallback = {location: null, human: raw}
  if (raw.length > 1000) return fallback
  const lines = raw.replace(/\r\n/g,'\n').split('\n'), measure = lines[0] === measureHeader
  if (measure ? mode !== 'MEASURE_ONLY' : lines[0] !== repairHeader || !['Normal','NORMAL','FastTrack','CONDITIONAL_FT'].includes(mode ?? '')) return fallback
  const labels = measure ? measureLabels : repairLabels
  if (lines[labels.length+1] !== '---') return fallback
  const values: string[] = []
  for (let i=0;i<labels.length;i++) { const prefix = labels[i]+': '; if (!lines[i+1]?.startsWith(prefix)) return fallback; values.push(lines[i+1].slice(prefix.length)) }
  const number = (s: string) => decimal.test(s) && Number.isFinite(Number(s)) ? Number(s) : NaN
  const optional = (s: string) => s === '-' ? null : number(s)
  const location: TaskLocation = measure ? {kind:'measure',stationMeters:number(values[0]),geometricOffsetMeters:number(values[1]),segmentSequence:optional(values[2])} :
    {kind:'repair',itemId:values[0],routeVersionId:values[1],segmentSetId:values[2] === '-' ? null : values[2],frame:values[3] as AssignedLocation['frame'],fromMeters:number(values[4]),toMeters:number(values[5]),fromOffset:optional(values[6]),toOffset:optional(values[7]),offsetFromMeters:number(values[8]),offsetToMeters:number(values[9])}
  const human = lines.slice(labels.length+2).join('\n')
  return valid(location) && !human.includes(measureHeader) && !human.includes(repairHeader) ? {location,human} : fallback
}
export function locationDifference(location: TaskLocation, observed: number | null | undefined): number | null {
  if (!valid(location) || typeof observed !== 'number' || !Number.isFinite(observed) || observed < 0) return null
  if (location.kind === 'measure') return Math.abs(observed - location.geometricOffsetMeters)
  return location.fromOffset === null || location.toOffset === null ? null : Math.max(location.fromOffset-observed,observed-location.toOffset,0)
}
