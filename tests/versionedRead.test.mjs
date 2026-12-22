import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/versioned-read.js'
import { originRead, originTag } from '../src/api/originRead.js'

const id = '00000000-0000-4000-8000-000000000001'
const project = '/projects/' + id
const group = project + '/defect-groups/' + id
const lot = project + '/normal-repair-lots/' + id
const tag = '"AAAAAAAAAAE="'

test('versioned reads cover detail resources without intercepting lists, maps or commands', () => {
  for (const resource of [group, lot, project + '/road-coverage', project + '/lifecycle',
    project + '/field-repair-points/' + id, project + '/field-policy-sets/' + id,
    project + '/normal-dispatch-groups/' + id, project + '/repair-packages/' + id + '/items/' + id,
    project + '/road-geometry-drafts/' + id, '/cases/' + id, '/survey-tasks/' + id]) {
    assert.equal(originRead(resource), true, resource)
  }
  for (const path of [group + '/history', group + '/members', project + '/defect-groups',
    project + '/geometry-package', '/files/' + id + '/content', '/auth/web/csrf', '/cases/invalid',
    group + '?other=1', '/cases/' + id + '/../profile', 'https://example.org', [group]]) {
    assert.equal(originRead(path), false)
  }
  assert.equal(originRead(group, { revision: 1 }), false)
  assert.equal(originRead(lot, { revision: undefined }), true)
  for (const revision of [0, -1, '1&x', ['1', '2']]) assert.equal(originRead(lot, { revision }), false)
})

test('only a genuine matching origin validator can be used', () => {
  assert.equal(originTag(tag, 'AAAAAAAAAAE='), tag)
  assert.equal(originTag(tag, tag), tag)
  assert.equal(originTag(tag, 'AAAAAAAAAAI='), null)
  for (const invalid of [null, undefined, 'W/' + tag, '""', 'abc', tag + ', ' + tag]) {
    assert.equal(originTag(invalid, 'AAAAAAAAAAE='), null)
  }
})

async function read(query, method = 'GET') {
  const headers = {}
  const res = {
    setHeader(k, v) { headers[k] = v },
    status(status) { this.code = status; return this },
    end(body) { return { status: this.code, headers, body: body?.toString() } },
  }
  return handler({ query, method, headers: { cookie: 'test=1', 'x-rg-origin-etag': tag } }, res)
}

test('proxy rejects writes, malformed IDs, repeated resources and unknown query keys before fetch', async t => {
  const spy = t.mock.method(globalThis, 'fetch', () => { throw Error() })
  assert.equal((await read({ resource: group }, 'POST')).status, 405)
  for (const query of [{ resource: '/cases/invalid' }, { resource: [group, lot] }, { resource: lot, arbitrary: '1' }]) {
    assert.equal((await read(query)).status, 400)
  }
  assert.equal(spy.mock.callCount(), 0)
})

for (const [status, etag] of [[200, tag], [200, 'W/' + tag], [200, null], [401, tag], [403, tag], [412, tag]]) {
  test(`versioned read preserves status ${status}, validator ${etag}`, async t => {
    const spy = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status, headers: etag ? { etag } : {} }))
    const response = await read({ resource: lot, revision: '2' })
    const [url, config] = spy.mock.calls[0].arguments
    assert.equal(url.href, 'https://roadguardsystem.tail79aea8.ts.net/api/v1' + lot + '?revision=2')
    assert.equal(config.headers.cookie, 'test=1')
    assert.equal(config.headers['accept-encoding'], 'identity')
    assert.equal(config.redirect, 'error')
    assert.equal(response.status, status)
    assert.equal(spy.mock.callCount(), 1)
    assert.equal(response.body, '{}')
    assert.equal(response.headers['Cache-Control'], 'private, no-store')
    assert.equal(response.headers['X-RG-Origin-ETag'], status === 200 && etag === tag ? tag : undefined)
  })
}

test('a connection timeout gets one GET retry within the original deadline', async t => {
  const spy = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { headers: { etag: tag } }))
  spy.mock.mockImplementationOnce(async () => { throw new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }) })
  const result = await read({ resource: group })
  assert.equal(result.headers['X-RG-Origin-ETag'], tag)
  assert.equal(spy.mock.callCount(), 2)
  assert.equal(spy.mock.calls[0].arguments[1].signal, spy.mock.calls[1].arguments[1].signal)
})

test('repeated network errors stop after two attempts without inventing an ETag', async t => {
  const spy = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('reset', { cause: { code: 'ECONNRESET' } }) })
  const result = await read({ resource: group })
  assert.equal(result.status, 502)
  assert.equal(result.headers['X-RG-Origin-ETag'], undefined)
  assert.equal(spy.mock.callCount(), 2)
})
