export function verifiedVersionEtag(header: unknown, version: unknown): string | null {
  if (typeof version !== 'string' || !version) return null
  const tag = `"${version}"`
  return header === tag || header === `W/${tag}` ? tag : null
}
