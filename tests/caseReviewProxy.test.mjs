import test from 'node:test'
import assert from 'node:assert/strict'
import caseReview from '../api/case-review.js'

const caseId = '00000000-0000-4000-8000-000000000001'
const strong = '"AAAAAAAAAAE="'

for (const [status, tag] of [[200, strong], [200, 'W/' + strong], [200, null], [403, strong]]) {
  test(`case review proxy: ${status}, ${tag}`, async t => {
    const body = status === 200 ? '{"version":"AAAAAAAAAAE="}' : '{"code":"access_forbidden"}'
    const fetch = t.mock.method(globalThis, 'fetch', async () =>
      new Response(body, { status, headers: tag ? { etag: tag } : {} }))
    const headers = {}
    const res = {
      setHeader(key, value) { headers[key] = value },
      status(code) { this.code = code; return this },
      end(value) { this.body = value },
    }
    await caseReview({ method: 'GET', query: { caseId }, headers: { cookie: 'session=test' } }, res)
    const [url, options] = fetch.mock.calls[0].arguments
    assert.equal(url, 'https://roadguardsystem.tail79aea8.ts.net/api/v1/cases/' + caseId)
    assert.equal(options.headers.cookie, 'session=test')
    assert.equal(options.headers['accept-encoding'], 'identity')
    assert.equal(headers['Cache-Control'], 'private, no-store')
    assert.equal(headers['X-Case-Origin-ETag'], status === 200 && tag === strong ? strong : undefined)
    assert.equal(res.code, status)
    assert.equal(res.body.toString(), body)
  })
}
