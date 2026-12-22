// Preserve the origin validator separately from the CDN's compressed representation.
export default async function caseReview(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end()
  }
  const { caseId } = req.query
  if (typeof caseId !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(caseId)) {
    return res.status(400).end()
  }
  const headers = { accept: 'application/json', 'accept-encoding': 'identity' }
  if (req.headers.cookie) headers.cookie = req.headers.cookie
  try {
    const upstream = await fetch(`https://roadguardsystem.tail79aea8.ts.net/api/v1/cases/${caseId}`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(15000),
    })
    const body = Buffer.from(await upstream.arrayBuffer())
    const tag = upstream.headers.get('etag')
    if (upstream.status === 200 && tag && /^"[A-Za-z0-9+/]{11}="$/.test(tag)) {
      res.setHeader('X-Case-Origin-ETag', tag)
    }
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json')
    return res.status(upstream.status).end(body)
  } catch (error) {
    return res.status(error.name === 'TimeoutError' ? 504 : 502).end()
  }
}
