import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('group 5 flight ledger follows the priority legs and keeps each leg link unique', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/surveys/FlightOperationsList.tsx', import.meta.url), 'utf8')
  assert.ok(src.indexOf('<aside className="rg-panel pm-flight-priority"') < src.indexOf('<section className="rg-panel pm-flight-ledger"'))
  assert.equal([...src.matchAll(/detailHref\(row\.missionId, leg\.legId\)/g)].length, 1)
  assert.match(src, /leg\.state === 'GPS_GAP' \|\| leg\.state === 'SUPPLEMENT_REQUIRED'/)
  assert.match(src, /new URLSearchParams\(\{ mode: 'b6', projectId, \.\.\.\(leg \? \{ leg \}/)
})

test('flight list keeps AI status inline and stages the other criteria', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/surveys/FlightOperationsList.tsx', import.meta.url), 'utf8')
  assert.match(src, /className="pm-flight-filters"[\s\S]*?changeFilters\(\{ missionAi: event.target.value \}\)[\s\S]*?<FlightFilters/)
  assert.doesNotMatch(src, /draft\.missionAi/)
})

test('flight priority counts and numbers the real action legs', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/surveys/FlightOperationsList.tsx', import.meta.url), 'utf8')
  assert.match(src, /\{priorityLegCount\} chặng/)
  assert.match(src, /legs\.map\(\(leg, index\) => <li/)
  assert.match(src, /\{index \+ 1\}/)
})
