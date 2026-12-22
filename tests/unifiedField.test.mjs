import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

async function loadFieldService(apiClient) {
  const source = await readFile(new URL('../src/api/services/unifiedFieldService.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function('exports', 'require', outputText)(exports, name => {
    if (name === '../client') return { apiClient }
    if (name === 'axios') return { isAxiosError: error => Boolean(error?.isAxiosError) }
    throw new Error(`Unexpected import: ${name}`)
  })
  return exports
}

test('guarded commands reject weak, missing and unquoted response validators', async () => {
  const { prepareUnifiedCommand } = await loadFieldService({})
  for (const value of [null, 'W/"revision"', 'revision', '"bad value"']) {
    assert.throws(() => prepareUnifiedCommand({}, value), /Strong ETag/)
  }
  assert.equal(prepareUnifiedCommand({}, '"opaque+token="').etag, '"opaque+token="')
  assert.equal(prepareUnifiedCommand({}).etag, undefined)
})

test('a retry sends the preserved body, origin, assertion and idempotency key', async () => {
  const sent = []
  const { prepareUnifiedCommand, runUnifiedCommand } = await loadFieldService({
    post: (...request) => { sent.push(request) },
  })
  const path = '/projects/p/field-repair-points/b/final-confirmation'
  const pending = prepareUnifiedCommand({ originId: 'source-origin', reviewId: 'review-r' }, '"point-v"')
  runUnifiedCommand(path, pending)
  runUnifiedCommand(path, JSON.parse(JSON.stringify(pending)))
  assert.deepEqual(sent[0].slice(0, 2), sent[1].slice(0, 2))
  assert.deepEqual(sent[0][2].headers, sent[1][2].headers)
  assert.deepEqual(sent[0][2].headers, { 'Idempotency-Key': pending.key, 'If-Match': '"point-v"' })
})

test('point conflicts explain source review and preserve every offline reason and correlation id', async () => {
  const { unifiedError } = await loadFieldService({})
  const message = data => unifiedError({ isAxiosError: true, response: { status: 409, data } })
  assert.match(message({ code: 'point_source_decision_required' }), /Xác minh nguồn Crew/)
  const reasons = ['FIELD_SCOPE_CONFLICT', 'FIELD_COVERAGE_UNVERIFIED']
  const text = message({ code: 'point_admission_denied', reasonCodes: reasons, correlationId: 'qa-id' })
  for (const value of [...reasons, 'qa-id', 'phần việc']) assert.ok(text.includes(value))
})

test('resource GETs keep each pagination protocol independent', async () => {
  const requests = []
  const { unifiedField } = await loadFieldService({
    get: (path, options) => {
      requests.push([path, options.params])
      return Promise.resolve({ data: {} })
    },
  })
  await unifiedField.points('p', { parentTaskId: 'task', cursor: 'point-cursor' })
  await unifiedField.history('p', 'b', 'history-entry')
  await unifiedField.candidates('p', 'source', 'candidate-cursor')
  await unifiedField.groups('p', 'prior-group')
  assert.deepEqual(requests, [
    ['/projects/p/field-repair-points', { limit: 30, parentTaskId: 'task', cursor: 'point-cursor' }],
    ['/projects/p/field-repair-points/b/history', { afterEntryId: 'history-entry' }],
    ['/projects/p/candidates', { sourceKind: 'FIELD_OBSERVATION', sourceId: 'source', expand: true, pageSize: 30, cursor: 'candidate-cursor' }],
    ['/projects/p/normal-dispatch-groups', { limit: 20, afterGroupId: 'prior-group' }],
  ])
})



test('request serialization rechecks the active screen after asynchronous CSRF preparation', async () => {
  let options
  const { runUnifiedCommand } = await loadFieldService({
    post: (_path, _body, config) => { options = config },
  })
  let active = true
  const command = { body: { reason: 'Review' }, key: 'original-intent', etag: '"point-version"' }
  runUnifiedCommand('/point/reviews', command, () => {
    if (!active) throw new Error('Screen has closed')
  })
  const [serialize] = options.transformRequest
  assert.equal(serialize(command.body), '{"reason":"Review"}')
  active = false
  assert.throws(() => serialize(command.body), /Screen has closed/)
})
