import type { Metric } from '../../../api/services/projectReportingService'

export function readStatusCount(rows: Metric[], status: string) {
  if (!rows.length || rows.some(row => row.availability !== 'AVAILABLE' ||
    row.value == null || !Number.isSafeInteger(row.value) || row.value < 0)) return null
  if (rows.some(row => !row.dimensions.status)) return rows.length === 1 && rows[0].value === 0 ? 0 : null
  const matches = rows.filter(row => row.dimensions.status === status)
  return matches.length > 1 ? null : matches[0]?.value ?? 0
}

export function readAcceptanceRate(row?: Metric) {
  if (!row || row.availability === 'UNAVAILABLE' || row.value == null ||
    !Number.isFinite(row.value) || row.value < 0 || row.value > 100) return null
  return row.value
}
