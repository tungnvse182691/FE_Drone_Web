import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
const source = await readFile(new URL('../src/pages/(pm)/ai-review/drawerPresentation.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
const mod = { exports: {} }
new Function('module', code)(mod)
const route = (projectId, projectName, isCurrent = true) => ({ properties: { projectId, projectName, isCurrent, roadSectionName: 'Tuyến LineString #1' } })
test('intake labels use backend project names, one per project, preferring current routes', () => {
  const old = route('a', 'Dự án A', false), current = route('a', 'Dự án A'), other = route('b', 'Dự án B')
  const input = [old, other, current, route('a', 'Dự án A')]
  assert.deepEqual(mod.exports.intakeProjectLabels(input), [current, other])
  assert.equal(input[0], old)
})
test('intake labels omit missing names without substituting UUID or road name; group by projectId', () => {
  const a = route('a', 'Cùng tên'), b = route('b', 'Cùng tên')
  assert.deepEqual(mod.exports.intakeProjectLabels([route('uuid', '  '), a, b, route('missing', null)]), [a, b])
})
