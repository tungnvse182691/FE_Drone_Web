import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/utils/pmValidation.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
})
const {
  validatePmText, parsePmThreshold, validatePmDeadline, pmDeadlineDefaults,
  validatePmDateRange, validatePmGeoJsonPreviewSize, normalizePmSearch,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

test('search trims text, omits blank values and rejects an overlong query', () => {
  assert.deepEqual(normalizePmSearch('   '), {})
  assert.deepEqual(normalizePmSearch('  Đội A  '), { value: 'Đội A' })
  assert.deepEqual(normalizePmSearch('x'.repeat(255)), { value: 'x'.repeat(255) })
  assert.ok(normalizePmSearch('x'.repeat(256)).error)
})

test('text limits apply to the selected action and explain blank content', () => {
  for (const limit of [500, 1000, 2000]) {
    assert.ok(validatePmText('', limit))
    assert.ok(validatePmText('   ', limit))
    assert.equal(validatePmText('x'.repeat(limit), limit), undefined)
    assert.ok(validatePmText('x'.repeat(limit + 1), limit))
    assert.equal(validatePmText(' ' + 'x'.repeat(limit), limit), limit === 500
      ? 'Tối đa 500 ký tự.' : undefined)
  }
})

test('numeric fields preserve the approved decimal precision and integer bounds', () => {
  assert.deepEqual(parsePmThreshold(' 0003,0001 ', 'crackOpening'), { value: '3.0001' })
  assert.deepEqual(parsePmThreshold('0,000000001', 'potholeVolume'), { value: '0.000000001' })
  assert.deepEqual(parsePmThreshold('9'.repeat(28), 'crackOpening'), { value: '9'.repeat(28) })
  assert.deepEqual(parsePmThreshold('2147483647', 'potholeDimension'), { value: 2147483647 })
  for (const invalid of ['', ' ', '0', '-1', 'Infinity', '3e2', '3,1.5']) {
    assert.ok(parsePmThreshold(invalid, 'crackOpening').error, invalid)
  }
  assert.ok(parsePmThreshold('9'.repeat(29), 'crackOpening').error)
  assert.ok(parsePmThreshold('0.' + '0'.repeat(28) + '1', 'crackOpening').error)
  assert.ok(parsePmThreshold('0,0000000001', 'potholeVolume').error)
  assert.ok(parsePmThreshold('2147483648', 'potholeDimension').error)
  assert.ok(parsePmThreshold('1.01', 'potholeDimension').error)
  assert.deepEqual(parsePmThreshold('0,01', 'segmentWidth'), { value: 0.01 })
  assert.deepEqual(parsePmThreshold('4,00', 'segmentWidth', 4), { value: 4 })
  assert.match(parsePmThreshold('4.01', 'segmentWidth', 4).error, /bề rộng khảo sát/)
  assert.ok(parsePmThreshold('0.001', 'segmentWidth').error)
  assert.ok(parsePmThreshold('999999999999999.99', 'segmentWidth').error)
  assert.equal(parsePmThreshold('9999', 'segmentWidth').value, 9999)
  assert.deepEqual(parsePmThreshold('100', 'segmentEnd', 100), { value: 100 })
  assert.ok(parsePmThreshold('101', 'segmentEnd', 100).error)
})

test('deadline uses Vietnam field time and revalidates against the submit clock', () => {
  const now = Date.parse('2026-12-31T16:59:30Z')
  assert.deepEqual(pmDeadlineDefaults(now), { min: '2027-01-01T00:00', value: '2027-01-02T17:00' })
  const input = '2027-01-01T00:00'
  assert.equal(validatePmDeadline(input, now), undefined)
  assert.ok(validatePmDeadline(input, now + 30_000))
  assert.ok(validatePmDeadline(input, now + 60_000))
  assert.ok(validatePmDeadline(' ', now))
  assert.ok(validatePmDeadline('2027-02-29T12:00', now))
  assert.equal(validatePmDeadline('2028-02-29T17:00+07:00', now), undefined)
})

test('date ranges report the first invalid field and require an exclusive end', () => {
  assert.equal(validatePmDateRange('', '').field, 'from')
  assert.equal(validatePmDateRange('2028-02-29', '2028-02-30').field, 'to')
  assert.equal(validatePmDateRange('2028-02-29', '2028-02-29').field, 'to')
  assert.equal(validatePmDateRange('2028-02-29', '2028-02-28').field, 'to')
  assert.equal(validatePmDateRange('2028-02-29', '2028-03-01'), undefined)
})

test('GeoJSON preview size counts UTF-8 bytes', () => {
  const exact = 'ứ'.repeat(5_592_405) + 'x'
  assert.equal(validatePmGeoJsonPreviewSize(exact), undefined)
  assert.ok(validatePmGeoJsonPreviewSize(exact + 'x'))
})
