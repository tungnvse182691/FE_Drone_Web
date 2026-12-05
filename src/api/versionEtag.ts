export function verifiedVersionEtag(header: unknown, version: unknown): string | null {
  if (typeof version !== 'string' || !version || /[^\x21\x23-\x7e\x80-\xff]/.test(version)) return null
  const tag = `"${version}"`
  return header === tag || header === `W/${tag}` ? tag : null
}
