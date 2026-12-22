import { apiClient } from '../client'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { caseReportService, type CaseReportDetail } from './caseReportService'
import type { InternalCaseDto } from './triageService'

export interface SuggestionSide {
  caseId: string
  reportId: string
  evidenceId: string
  caseVersion: string
  reportVersion: string
}

export interface ReportSuggestion {
  suggestionId: string
  source: SuggestionSide
  candidate: SuggestionSide
  distanceMeters: number
  timeDeltaSeconds: number
  reasonCodes: string[]
}

interface SuggestionPage { items: ReportSuggestion[]; nextCursor?: string | null }
export interface ReviewedPair { pair: ReportSuggestion; files: string[] }
export class ReviewChanged extends Error {
  constructor() { super('Hồ sơ, ảnh hoặc gợi ý đã thay đổi. Vui lòng đối chiếu lại trước khi liên kết.') }
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const validSide = (side: SuggestionSide) => side && [side.caseId, side.reportId, side.evidenceId].every(id => uuid.test(id)) &&
  [side.caseVersion, side.reportVersion].every(value => typeof value === 'string' && value.length > 0)

export async function readSuggestions(projectId: string, cursor?: string, signal?: AbortSignal) {
  if (!uuid.test(projectId)) throw new Error('Vui lòng chọn một dự án.')
  const { data } = await apiClient.get<SuggestionPage>(`/projects/${projectId}/report-link-suggestions`, {
    params: { limit: 20, cursor }, signal,
  })
  if (!Array.isArray(data?.items) || data.items.some(row => !row || !uuid.test(row.suggestionId) ||
    !validSide(row.source) || !validSide(row.candidate) || row.source.caseId === row.candidate.caseId ||
    row.source.reportId === row.candidate.reportId || !Array.isArray(row.reasonCodes) ||
    ![row.distanceMeters, row.timeDeltaSeconds].every(n => Number.isFinite(n) && n >= 0)) ||
    data.nextCursor != null && (typeof data.nextCursor !== 'string' || !data.nextCursor)) {
    throw new Error('Dữ liệu gợi ý chưa đầy đủ. Vui lòng tải lại.')
  }
  return data
}

export function matchedReport(reports: CaseReportDetail[], side: SuggestionSide) {
  const report = reports.find(r => r.caseId === side.caseId && r.reportId === side.reportId)
  const evidence = report && [...report.originalEvidence, ...report.supplements.flatMap(s => s.evidence)]
    .find(e => e.evidenceId === side.evidenceId)
  if (!report || !evidence?.fileId || !evidence.fileVersion || !evidence.contentPath) throw new ReviewChanged()
  return { report, evidence, file: JSON.stringify([evidence.fileId, evidence.fileVersion, evidence.contentPath]) }
}

export const sideKey = (s: SuggestionSide) => JSON.stringify([s.caseId, s.reportId, s.evidenceId, s.caseVersion, s.reportVersion])

// A connected group is for viewing only. Only direct edges can be selected.
export function comparisonGroups(rows: ReportSuggestion[]) {
  const remaining = new Set(rows)
  const groups: SuggestionSide[][] = []
  for (const first of remaining) {
    const sides = new Map([[sideKey(first.source), first.source]])
    for (const key of sides.keys()) {
      for (const row of remaining) {
        if (sideKey(row.source) !== key && sideKey(row.candidate) !== key) continue
        remaining.delete(row)
        sides.set(sideKey(row.source), row.source)
        sides.set(sideKey(row.candidate), row.candidate)
      }
    }
    groups.push([...sides.values()])
  }
  return groups
}

// Direction and row ID may change between reads. Only the two reviewed pins identify the pair.
export function pairKey(pair: ReportSuggestion) {
  return JSON.stringify([pair.source, pair.candidate].map(sideKey).sort())
}

export async function verifySuggestions(projectId: string, reviewed: ReviewedPair[], cases: InternalCaseDto[], signal: AbortSignal) {
  const remaining = new Set(reviewed.map(row => pairKey(row.pair)))
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await readSuggestions(projectId, cursor, signal)
    for (const pair of page.items) remaining.delete(pairKey(pair))
    cursor = page.nextCursor ?? undefined
    if (cursor && seen.has(cursor)) throw new ReviewChanged()
    if (cursor) seen.add(cursor)
  } while (remaining.size && cursor)
  if (remaining.size) throw new ReviewChanged()

  const pins = reviewed.flatMap(({ pair, files }) => [pair.source, pair.candidate].map((side, i) => ({ side, file: files[i] })))
  await mapConcurrent([...new Set(pins.map(p => p.side.caseId))], 4, async id => {
    const current = cases.find(c => c.id === id)
    const reports = await caseReportService.read(id, signal)
    for (const { side, file } of pins.filter(p => p.side.caseId === id)) {
      if (current?.projectId !== projectId || current.version !== side.caseVersion || !current.reportIds?.includes(side.reportId) ||
        matchedReport(reports, side).file !== file) throw new ReviewChanged()
    }
  }, signal)
}
