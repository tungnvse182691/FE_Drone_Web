const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export function surveyTaskDisplayCodes(ids: readonly string[]): Map<string, string> {
  const labels = new Map<string, string>()
  for (const id of new Set(ids)) {
    labels.set(id, uuid.test(id) ? 'Nhiệm vụ ' + (labels.size + 1) : id)
  }
  return labels
}
