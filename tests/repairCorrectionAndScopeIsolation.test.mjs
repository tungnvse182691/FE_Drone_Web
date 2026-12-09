import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

test('RepairItemActionTrigger removes default panel and enforces strict role/state eligibility', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/repair-proposals/RepairItemActions.tsx', import.meta.url), 'utf8')
  const start = src.indexOf('export function eligibleActionsForItem')
  const end = src.indexOf('export interface RepairItemActionTriggerProps')
  const { code } = await transform(src.slice(start, end), { loader: 'ts', format: 'esm' })
  const { eligibleActionsForItem } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  // SUP on Normal item with effectiveDecisionId in Confirmed -> ONLY ['correct']
  assert.deepEqual(
    eligibleActionsForItem({ mode: 'Normal', state: 'Confirmed', effectiveDecisionId: 'dec-1' }, false, true),
    ['correct'],
  )
  // SUP on Normal item WITHOUT effectiveDecisionId -> []
  assert.deepEqual(
    eligibleActionsForItem({ mode: 'Normal', state: 'AwaitingApproval', effectiveDecisionId: null }, false, true),
    [],
  )
  // PM on Normal item in Confirmed -> NO 'correct' (only review)
  assert.deepEqual(
    eligibleActionsForItem({ mode: 'Normal', state: 'Confirmed', effectiveDecisionId: 'dec-1' }, true, false),
    ['review'],
  )
  // PM on FastTrack item with effectiveDecisionId in Confirmed -> includes 'correct'
  assert.ok(
    eligibleActionsForItem({ mode: 'FastTrack', state: 'Confirmed', effectiveDecisionId: 'dec-2' }, true, false).includes('correct'),
  )
  // SUP on FastTrack item -> []
  assert.deepEqual(
    eligibleActionsForItem({ mode: 'FastTrack', state: 'Confirmed', effectiveDecisionId: 'dec-2' }, false, true),
    [],
  )

  // UI cleanup assertions
  assert.doesNotMatch(src, /data-testid="repair-item-actions"/)
  assert.doesNotMatch(src, /Xử lý ngoại lệ và hiệu chỉnh/)
  assert.doesNotMatch(src, /Gửi thao tác/)
  assert.doesNotMatch(src, /Số quyết định trong lịch sử/)
  assert.match(src, /Xác nhận hiệu chỉnh/)
  assert.match(src, /actions\.length > 1/)
})

test('TechnicalCriteriaCard omits blue AFTER_ATTEMPT_BINDING_UNAVAILABLE technical banner', async () => {
  const src = await readFile(new URL('../src/pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /Lưu ý đối chiếu ảnh sau thi công/)
  assert.match(src, /code !== 'AFTER_ATTEMPT_BINDING_UNAVAILABLE'/)
})

test('Normal obligation scope returned by road-coverage remains UNCONFIRMED and never grants Fast Track eligibility', async () => {
  const src = await readFile(new URL('../src/api/services/fastTrackCoverage.ts', import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { coverageScopeView } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  const view = coverageScopeView(
    {
      projectId: 'proj-1',
      version: 'v1',
      scopes: [
        {
          obligationId: 'obl-normal-1',
          roadSectionId: 'road-1',
          locationVersion: 'rv-1',
          from: 480,
          to: 550,
          offsetFrom: 5,
          offsetTo: 10,
          scopeHash: 'hash-1',
        },
      ],
      sources: [],
      history: [],
    },
    '"v1"',
    'obl-normal-1',
  )
  assert.equal(view.status, 'PENDING')
  assert.equal(view.coverageStatus, 'UNCONFIRMED')
})
