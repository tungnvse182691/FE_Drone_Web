import test from 'node:test'
import assert from 'node:assert/strict'
import { businessLabel } from '../src/lib/businessLabel.ts'

test('prefer server name and code, support legacy codes and never slice UUID', () => {
  const id = '01234567-0123-0123-0123-0123456789ab'
  for (const routeCode of ['RG234', 'RG2345']) {
    assert.equal(businessLabel(id, { routeName: 'Kênh Đông', routeCode }, 'routeId'), 'Kênh Đông · ' + routeCode)
  }
  assert.equal(businessLabel(id, { code: 'OTHER' }, 'routeId'), 'Chưa có mã')
  assert.equal(businessLabel('Tuyến ' + id), 'Chưa có mã')
  assert.equal(businessLabel('RG2345'), 'RG2345')
})
