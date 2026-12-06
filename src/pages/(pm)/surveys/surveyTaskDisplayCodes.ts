const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export function surveyTaskDisplayCodes(ids: readonly string[]): Map<string, string> {
  const labels = new Map<string, string>()
  const counts = new Map<string, number>()
  for (const id of new Set(ids)) {
    const label = uuid.test(id) ? id.slice(0, 8) : id
    labels.set(id, label)
    const key = label.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const [id, label] of labels) {
    if ((counts.get(label.toLowerCase()) ?? 0) > 1) labels.set(id, id)
  }
  return labels
}
