import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/utils/shortDisplayCodes.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { shortDisplayCode, shortDisplayCodes } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('shortens only canonical UUIDs and generated task codes', () => {
  assert.equal(shortDisplayCode('0012abCd-0000-4000-8000-000000000001', 'DEF'), 'DEF-0012ABCD')
  assert.equal(shortDisplayCode('field-0012abcd000040008000000000000001'), 'FIELD-0012ABCD')
  assert.equal(shortDisplayCode('REPAIR-0012ABCD000040008000000000000001'), 'REPAIR-0012ABCD')
  for (const input of [undefined, null, '', 'DRONE-20261204-00125', 'FIELD-0012', 'Long project name']) {
    assert.equal(shortDisplayCode(input), input)
  }
})

test('shows original values for shared labels within the current scope', () => {
  const first = 'FIELD-0012abcd000040008000000000000001'
  const second = 'field-0012ABCD000040008000000000000002'
  const third = 'FIELD-0012abce000040008000000000000003'
  const businessCode = 'field-0012abce'
  assert.deepEqual([...shortDisplayCodes([first, second, third, businessCode, first])], [
    [first, first], [second, second], [third, third], [businessCode, businessCode],
  ])
  assert.equal(shortDisplayCodes([first, first]).get(first), 'FIELD-0012ABCD')
})
