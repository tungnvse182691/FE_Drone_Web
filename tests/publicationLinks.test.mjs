import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'

function load(path, dependencies = {}) {
  const source = readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
  const module = { exports: {} }
  new Function('module', 'require', transformSync(source, { loader: 'ts', format: 'cjs' }).code)(module, name => dependencies[name])
  return module.exports
}
const concurrent = load('utils/mapConcurrent.ts')
function service(getCurrentCandidateDecision) {
  return load('api/services/publicationLinks.ts', {
    '../../utils/mapConcurrent': concurrent,
    './surveyService': { surveyService: { getCurrentCandidateDecision } },
  })
}

test('publication uses current REPORT decisions when case defectIds is empty', async () => {
  const { readPublicationLinks, commonPublicationDefect } = service(async (project, kind, id) => {
    assert.equal(project, 'project')
    assert.equal(kind, 'REPORT')
    return { decision: id === 'a' ? 'KEEP_NEW' : 'LINK_EXISTING', defectId: 'closed' }
  })
  const links = await readPublicationLinks('project', ['a', 'b'])
  assert.equal(commonPublicationDefect(links, ['a']), 'closed')
  assert.equal(commonPublicationDefect(links, ['a', 'b']), 'closed')
})

test('publication never shares unrelated, rejected, missing or undecided defects', async () => {
  const { readPublicationLinks, commonPublicationDefect } = service(async (_, __, id) =>
    id === 'c' ? null : id === 'd' ? { decision: 'REJECT', defectId: null } : { defectId: id })
  const links = await readPublicationLinks('project', ['a', 'b', 'c', 'd'])
  for (const ids of [[], ['a','b'], ['a','c'], ['d'], ['a','missing']])
    assert.equal(commonPublicationDefect(links, ids), undefined)
  assert.equal(commonPublicationDefect(links, ['b']), 'b')
})

test('publication re-reads changes and propagates failures or cancellation', async () => {
  let calls = 0
  const { readPublicationLinks } = service(async () => {
    if (++calls > 2) throw new Error('failed')
    return { defectId: String(calls) }
  })
  const read = signal => readPublicationLinks('project', ['a'], signal)
  assert.equal((await read()).get('a'), '1')
  assert.equal((await read()).get('a'), '2')
  await assert.rejects(read(), /failed/)
  await assert.rejects(read(AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(calls, 3)
})
