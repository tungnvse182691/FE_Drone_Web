import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const file = new URL('../src/pages/(pm)/field-tasks/normalLotChoices.ts', import.meta.url)
const exports = {}
new Function('exports', ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText)(exports)
const { normalLotChoices } = exports
const option = {
  roadPart: 'CARRIAGEWAY', roadPartLabel: 'Phần xe chạy', methodCode: 'RESURFACE', methodLabel: 'Tái tạo lớp mặt',
  checklistVersion: 'v1', version: 'normal-default-v1', effectiveFrom: '2020-01-01T00:00:00Z',
  effectiveTo: '2099-01-01T00:00:00Z', defectTypeCode: 'POTHOLE',
}

test('NORMAL: one shared plan for six types, independent of response order', () => {
  const types = ['POTHOLE','TRANSVERSE_CRACK','REPAIR_PATCH','OBLIQUE_CRACK','LONGITUDINAL_CRACK','ALLIGATOR_CRACK']
  const rows = types.map(defectTypeCode => ({ ...option, defectTypeCode }))
  const choices = normalLotChoices(rows)
  assert.equal(choices.length, 1)
  assert.deepEqual(choices[0].types, types)
  assert.equal(choices[0].value, normalLotChoices(rows.reverse())[0].value)
  assert.equal(choices[0].option.checklistVersion, 'v1')
})

test('NORMAL: project catalog stands alone, plan codes and checklist case remain distinct', () => {
  const own = { ...option, checklistVersion: 'V1', version: 'project-2' }
  assert.deepEqual(normalLotChoices([own]).map(c => c.option), [own])
  assert.equal(normalLotChoices([own, option, { ...own, methodCode: 'OTHER' }, { ...own, roadPart: 'OTHER' }]).length, 4)
  assert.deepEqual(normalLotChoices([]), [])
})

test('NORMAL: refreshed revisions and validity periods invalidate the old selection', () => {
  for (const delta of [{ version: 'next' }, { effectiveTo: '2028-01-01T00:00:00Z' }, { defectTypeCode: 'REPAIR_PATCH' }])
    assert.notEqual(normalLotChoices([option])[0].value, normalLotChoices([{ ...option, ...delta }])[0].value)
})

test('NORMAL: malformed responses do not become an empty or partial catalog', () => {
  for (const value of [null, {}, [null], [option, { ...option, version: '' }], [{ ...option, checklistVersion: undefined }]])
    assert.throws(() => normalLotChoices(value), /Danh mục/)
})
