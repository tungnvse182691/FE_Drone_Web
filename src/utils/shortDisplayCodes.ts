const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const generatedTaskCode = /^(FIELD|REPAIR)-([\da-f]{32})$/i

export function shortDisplayCode<T extends string | null | undefined>(value: T, prefix?: string): string | T {
  if (!value) return value
  const taskCode = generatedTaskCode.exec(value)
  if (taskCode) return `${taskCode[1].toUpperCase()}-${taskCode[2].slice(0, 8).toUpperCase()}`
  if (prefix && uuid.test(value)) return `${prefix}-${value.slice(0, 8).toUpperCase()}`
  return value
}

export function shortDisplayCodes(values: readonly string[], prefix?: string): Map<string, string> {
  const labels = new Map<string, string>()
  const counts = new Map<string, number>()
  for (const value of new Set(values)) {
    const label = shortDisplayCode(value, prefix)
    labels.set(value, label)
    const key = label.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const [value, label] of labels) {
    if ((counts.get(label.toLowerCase()) ?? 0) > 1) labels.set(value, value)
  }
  return labels
}
