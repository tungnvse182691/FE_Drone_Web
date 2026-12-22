/** FIELD dates without an explicit offset are entered in Vietnam time. */
export function parseFieldDueAt(value: string): number {
  const input = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value)
  if (!input || input[1].startsWith('0000-') || input[2].startsWith('24:')) return NaN
  const day = Date.parse(input[1] + 'T00:00:00Z')
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== input[1]) return NaN
  const instant = Date.parse(input[3] ? value : value + '+07:00')
  return instant === Date.parse('0001-01-01T00:00:00Z') ? NaN : instant
}

export function formatFieldDueAt(value: string): string {
  const instant = parseFieldDueAt(value)
  if (!Number.isFinite(instant)) throw new Error('Hạn hoàn thành không hợp lệ.')
  return new Date(instant + 7 * 3600000).toISOString().replace(/Z$/, '+07:00')
}

export function fieldTimeInput(value: string): string {
  const instant = parseFieldDueAt(value)
  return Number.isFinite(instant) ? new Date(instant + 7 * 3600000).toISOString().slice(0, 16) : ''
}
