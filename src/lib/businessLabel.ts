const uuid = /[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}/i

/** Presentation only. Keep the original ID in values, links and mutations. */
export function businessLabel(value: unknown, source?: unknown, field = ''): string {
  const row = source as Record<string, unknown> | null
  const kind = field.replace(/Id$/, '')
  const keys = [kind + 'Name', kind + 'Code']
  if (row && (row.id === value || row.objectId === value)) keys.push('name', 'displayName', 'code', 'displayCode')
  const labels = keys.map(k => row?.[k]).filter((v): v is string =>
    typeof v === 'string' && !!v.trim() && !uuid.test(v))
  if (labels.length) return [...new Set(labels)].join(' · ')
  if (typeof value === 'string' && value.trim() && !uuid.test(value)) return value
  return 'Chưa có mã'
}
