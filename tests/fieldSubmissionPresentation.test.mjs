import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/field-tasks/FieldSubmissionBlock.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const module = { exports: {} }
new Function('module', 'React', 'FIELD_MEASUREMENT_TYPES', code)(module, React, [])

test('field chainage keeps two decimal digits without rounding and rejects non-finite input', () => {
  const { fieldChainageKm } = module.exports
  assert.equal(fieldChainageKm(1.27999), 'Km 1.27')
  assert.equal(fieldChainageKm(1.2), 'Km 1.20')
  assert.equal(fieldChainageKm(1.13), 'Km 1.13')
  assert.equal(fieldChainageKm(0), 'Km 0.00')
  assert.equal(fieldChainageKm(null), 'Chưa có lý trình')
  assert.equal(fieldChainageKm(Infinity), 'Chưa có lý trình')
})

test('submission shows observed chainage once and preserves a valid zero measurement', () => {
  const { FieldSubmissionSummary } = module.exports
  const summary = renderToStaticMarkup(React.createElement(FieldSubmissionSummary, {
    phase: '',
    submission: {
      revision: 1,
      locationProof: { observedChainageMeters: 1279.99 },
      measurements: [{ value: 0, unit: 'mm' }, { value: NaN }, { value: Infinity }],
    },
  }))
  assert.equal(summary.match(/1279\.99 m/g)?.length, 1)
  assert.match(summary, />0<\/td>/)
  assert.doesNotMatch(summary, /\b(?:NaN|Infinity)\b/)
})
