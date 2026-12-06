import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function load(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name])
  return module.exports
}

test('project warranty window reports missing or ambiguous dates without picking another scope', async () => {
  const dates = { warrantyId: 'warranty', scope: 'PROJECT', roadSectionId: null,
    handoverDate: '2026-10-01', warrantyStartDate: '2026-10-02', warrantyEndDate: '2027-10-02' }
  const facts = await load('api/services/projectServerFacts.ts', {
    '../../utils/projectWarranty': await load('utils/projectWarranty.ts', {}),
  })
  const readWindow = facts.projectWarrantyWindow
  assert.deepEqual(readWindow([dates]), { status: 'ready', startDate: dates.warrantyStartDate, endDate: dates.warrantyEndDate })
  assert.match(readWindow([dates, { ...dates, warrantyId: 'another-warranty' }]).note, /Nhiều hồ sơ bảo hành/)
  assert.match(readWindow([{ ...dates, scope: 'ROAD_SECTION', roadSectionId: 'road' }]).note, /Chưa có hồ sơ bảo hành cấp dự án/)
  assert.match(readWindow([null]).note, /thiếu danh sách/)
  assert.match(readWindow([{ ...dates, warrantyEndDate: '2026-02-30' }]).note, /thiếu ID hoặc thời hạn hợp lệ/)
})
