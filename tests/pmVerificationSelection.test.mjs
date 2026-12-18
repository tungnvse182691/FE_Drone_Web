import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/ai-review/verificationSelection.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { activeVerificationPoint } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const current = { projectId: 'p1', caseId: 'c1', reportId: 'r1', pointId: 'a', photoEvidenceId: 'photo1' }
const select = rows => activeVerificationPoint(rows, 'p1', 'c1', 'r1', 'a')

test('PM proof and route selection matches the current project, case, report and point', () => {
  for (const field of ['projectId', 'caseId', 'reportId', 'pointId']) {
    const other = { ...current, [field]: 'other', photoEvidenceId: 'otherPhoto' }
    assert.equal(select([other]), undefined)
    assert.equal(select([other, current]), current)
  }
})

test('unresolved, historical and ambiguous points cannot supply a reporter photo or route', () => {
  assert.equal(select(undefined), undefined)
  assert.equal(select([{ ...current, isHistorical: true }]), undefined)
  assert.equal(select([current, { ...current, photoEvidenceId: 'second' }]), undefined)
})
