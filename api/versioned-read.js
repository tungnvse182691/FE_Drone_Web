import { originRead, originTag } from '../src/api/originRead.js'

export default async function versionedRead(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).end()
  }
  const { resource, ...params } = req.query
  if (!originRead(resource, params)) return res.status(400).end()
  const url = new URL('https://roadguardsystem.tail79aea8.ts.net/api/v1' + resource)
  if (params.revision) url.searchParams.set('revision', params.revision)
  const headers = { accept: 'application/json', 'accept-encoding': 'identity' }
  if (req.headers.cookie) headers.cookie = req.headers.cookie
  try {
    const upstream = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(14000) })
    const body = Buffer.from(await upstream.arrayBuffer())
    const tag = originTag(upstream.headers.get('etag'))
    if (upstream.status === 200 && tag) res.setHeader('X-RG-Origin-ETag', tag)
    const correlation = upstream.headers.get('x-correlation-id')
    if (correlation) res.setHeader('X-Correlation-Id', correlation)
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json')
    return res.status(upstream.status).end(body)
  } catch (error) {
    return res.status(error.name === 'TimeoutError' ? 504 : 502).end()
  }
}
