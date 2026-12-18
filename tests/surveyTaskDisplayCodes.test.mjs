import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/surveyTaskDisplayCodes.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { surveyTaskDisplayCodes } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('task labels hide UUIDs and keep leading zeroes and original case', () => {
  const uuid = '0012abCD-0000-4000-8000-000000000001'
  const ids = [uuid, '00012', 'DRONE-20261204-00125', 'long-custom-reference', '12', '']
  const labels = surveyTaskDisplayCodes(ids)
  assert.deepEqual(ids.map(id => labels.get(id)), ['Nhiệm vụ 1', ...ids.slice(1)])
})

test('matching UUID prefixes use distinct labels without exposing IDs', () => {
  const first = '0012abcd-0000-4000-8000-000000000001'
  const second = '0012ABCD-0000-4000-8000-000000000002'
  const third = '0012abce-0000-4000-8000-000000000001'
  const labels = surveyTaskDisplayCodes([first, second, third, third, '0012abce'])
  assert.equal(labels.get(first), 'Nhiệm vụ 1')
  assert.equal(labels.get(second), 'Nhiệm vụ 2')
  assert.equal(labels.get(third), 'Nhiệm vụ 3')
  assert.equal(labels.get('0012abce'), '0012abce')
  assert.equal(surveyTaskDisplayCodes([third, third]).get(third), 'Nhiệm vụ 1')
})
