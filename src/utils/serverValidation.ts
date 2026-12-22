/**
 * Shared server-side validation error parser for ASP.NET Core ProblemDetails / HttpValidationProblemDetails.
 * Maps Backend `errors` dictionary keys onto form field keys without inventing client rules.
 */

export type FieldErrorMap<K extends string> = Partial<Record<K, string>>

function normalizeErrorKey(raw: string): string {
  return raw
    .trim()
    .replace(/^\$\./, '')
    .replace(/^(request|dto|input|command|body|handover)\./i, '')
    .replace(/\[\d+\]/g, '')
    .toLowerCase()
}

function firstErrorMessage(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed || undefined
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string' && item.trim()) return item.trim()
    }
  }
  return undefined
}

/**
 * Extracts field-level validation errors from an Axios error or plain ProblemDetails object.
 * `aliases` maps each form field key to one or more Backend DTO property names (case-insensitive).
 */
export function extractServerFieldErrors<K extends string>(
  error: unknown,
  aliases: Record<K, readonly string[]>,
): FieldErrorMap<K> {
  const result: FieldErrorMap<K> = {}
  const data = (error as { response?: { data?: unknown }; data?: unknown } | null)?.response?.data
    ?? (error as { data?: unknown } | null)?.data
  if (!data || typeof data !== 'object') return result

  const rawErrors = (data as { errors?: unknown }).errors
  if (!rawErrors || typeof rawErrors !== 'object' || Array.isArray(rawErrors)) return result

  const normalizedLookup = new Map<string, K>()
  for (const fieldKey of Object.keys(aliases) as K[]) {
    normalizedLookup.set(fieldKey.toLowerCase(), fieldKey)
    for (const alias of aliases[fieldKey]) {
      normalizedLookup.set(normalizeErrorKey(alias), fieldKey)
    }
  }

  for (const [rawKey, rawVal] of Object.entries(rawErrors as Record<string, unknown>)) {
    const msg = firstErrorMessage(rawVal)
    if (!msg) continue
    const norm = normalizeErrorKey(rawKey)
    const matched = normalizedLookup.get(norm)
    if (matched && !result[matched]) {
      result[matched] = msg
    }
  }

  return result
}

/** Formats ISO date `YYYY-MM-DD` to `dd/MM/yyyy` for Vietnamese validation hints. */
export function formatViDateShort(iso?: string | null): string {
  if (!iso) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}
