import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/surveys/SurveyDatasetPanel.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'tsx', format: 'cjs' })
const panel = { exports: {} }
new Function('module', code)(panel)
const { gpsPollState } = panel.exports

test('GPS readback continues for the accepted clip if its first fresh response still has the previous error', () => {
  assert.equal(gpsPollState('SYSTEM_ERROR', 5, 5, false), 'waiting')
  assert.equal(gpsPollState('SYSTEM_ERROR', 6, 5, false), 'waiting')
  assert.equal(gpsPollState('PASSED', 7, 5, false), 'complete')
  assert.equal(gpsPollState('SUPPLEMENT_REQUIRED', 7, 5, false), 'complete')
  assert.equal(gpsPollState('SYSTEM_ERROR', 7, 5, true), 'complete')
})

test('GPS polling is bounded for a missing record, a pending clip, and an unchanged terminal error after retry', () => {
  assert.equal(gpsPollState(undefined, 1), 'waiting')
  assert.equal(gpsPollState('SYSTEM_RETRY', 3), 'waiting')
  assert.equal(gpsPollState('SYSTEM_ERROR', 3), 'complete')
  assert.equal(gpsPollState('PENDING', 32), 'limit')
  assert.equal(gpsPollState(undefined, 32), 'limit')
  assert.equal(gpsPollState('SYSTEM_ERROR', 35, 5, false), 'limit')
})

test('GPS panel uses semantic status pills, human clip labels, and non-error status notice when auto-polling pauses', () => {
  assert.match(source, /<Pill tone=\{statusTone\}>\{statusText\}<\/Pill>/)
  assert.match(source, /Video nguồn #\{index \+ 1\}/)
  assert.doesNotMatch(source, /<Feedback error="Đã dừng tự cập nhật GPS/)
  assert.match(source, /role="status" className="rg-alert rg-alert-warn/)
})
