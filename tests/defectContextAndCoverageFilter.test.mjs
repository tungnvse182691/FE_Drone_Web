import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const scope = (obligationId, from, to) => ({
  obligationId,
  roadSectionId: 'road-1',
  locationVersion: 'rv-1',
  from,
  to,
  offsetFrom: 0,
  offsetTo: 5,
  scopeHash: `hash-${obligationId}`,
})

test('classifyCoverageScopes covers all 6 business scenarios and fails safe on API error', async () => {
  const src = await readFile(new URL('../src/api/services/fastTrackCoverageScopeFilter.ts', import.meta.url), 'utf8')
  const { code } = await transform(src.replace(/^import .+$/gm, ''), { loader: 'ts', format: 'esm' })
  const { classifyCoverageScopes } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  const sNormal = scope('obl-normal', 100, 200)
  const sFT = scope('obl-ft', 300, 400)
  const sUnassigned = scope('obl-shared', 500, 600)
  const sNormalConfirmed = scope('obl-normal-confirmed', 700, 800)

  const historyForConfirmed = [{
    id: 'h1',
    roadSectionId: 'road-1',
    locationVersion: 'rv-1',
    from: 700,
    to: 800,
    offsetFrom: 0,
    offsetTo: 5,
  }]

  // 1. Project with ONLY Normal (unconfirmed) -> hidden from Fast Track dropdown
  const onlyNormal = classifyCoverageScopes([sNormal], [], [{ obligationId: 'obl-normal', mode: 'Normal' }], false)
  assert.equal(onlyNormal.visibleScopes.length, 0)

  // 2. Project with ONLY Fast Track (unconfirmed) -> kept & labeled
  const onlyFT = classifyCoverageScopes([sFT], [], [{ obligationId: 'obl-ft', mode: 'FastTrack' }], false)
  assert.deepEqual(onlyFT.visibleScopes.map(s => s.obligationId), ['obl-ft'])
  assert.equal(onlyFT.scopeModeLabels['obl-ft'], 'Xử lý nhanh')

  // 3. Project with BOTH Normal and Fast Track -> only Fast Track kept, Normal hidden
  const mixed = classifyCoverageScopes(
    [sNormal, sFT],
    [],
    [
      { obligationId: 'obl-normal', mode: 'Normal' },
      { obligationId: 'obl-ft', mode: 'FastTrack' },
    ],
    false,
  )
  assert.deepEqual(mixed.visibleScopes.map(s => s.obligationId), ['obl-ft'])

  // 4. Shared / unassigned obligation (0 RepairItems) -> kept & labeled
  const shared = classifyCoverageScopes([sUnassigned], [], [], false)
  assert.deepEqual(shared.visibleScopes.map(s => s.obligationId), ['obl-shared'])
  assert.equal(shared.scopeModeLabels['obl-shared'], 'Nghĩa vụ chưa gán hạng mục')

  // 5. Previously confirmed Normal scope -> kept so historical approval is preserved
  const confirmedNormal = classifyCoverageScopes(
    [sNormalConfirmed],
    historyForConfirmed,
    [{ obligationId: 'obl-normal-confirmed', mode: 'Normal' }],
    false,
  )
  assert.deepEqual(confirmedNormal.visibleScopes.map(s => s.obligationId), ['obl-normal-confirmed'])
  assert.equal(confirmedNormal.scopeModeLabels['obl-normal-confirmed'], 'Đã xác nhận trước đó')

  // 6. Fail-safe: if RepairItem read fails, keep ALL scopes (never assume Normal!)
  const failed = classifyCoverageScopes([sNormal, sFT], [], null, true)
  assert.deepEqual(failed.visibleScopes.map(s => s.obligationId), ['obl-normal', 'obl-ft'])
})

test('Reporter defect link preserves ai-inbox sidebar context and DefectDetailVerify removes fake 100% AI confidence', async () => {
  const [intakeSrc, verifySrc, navSrc, appSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/ai-review/ReportDefectIntake.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/DefectDetailVerify.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/config/navigationCore.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/App.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(intakeSrc, /\/pm\/ai-inbox\/defects\//)
  assert.doesNotMatch(intakeSrc, /\/pm\/defects\/\$\{recordedResult\.defect\.id\}\/verify/)
  assert.match(appSrc, /path="ai-inbox\/defects\/:id"/)
  assert.match(navSrc, /id: 'pm-ai-inbox-defect'[\s\S]*sidebarItemId: 'pm-ai-inbox'/)
  assert.doesNotMatch(verifySrc, /confidence_score:\s*1\.0/)
  assert.match(verifySrc, /data-testid="recorded-defect-dossier"/)
  // Execute the status projection as written in the component, independent of local variable names.
  const statusProjection = verifySrc.match(/const (\w+) = \(defect\.lifecycle_status[\s\S]*?const recordedStatusLabel = \(\(\) => \{([\s\S]*?)\}\)\(\)/)
  assert.ok(statusProjection, 'recorded dossier must derive a status label from its actual status')
  const prefix = statusProjection[0].split('  const recordedStatusLabel =')[0]
  const label = new Function('defect', `${prefix}; return (() => {${statusProjection[2]}})()` )
  for (const [status, expected] of Object.entries({OPEN: 'Đang mở', VERIFIED: 'Đã xác minh', RESOLVED: 'Đã xử lý', CLOSED: 'Đã đóng', REJECTED: 'Đã từ chối'})) {
    assert.equal(label({lifecycle_status: status.toLowerCase()}), expected)
  }
  assert.equal(label({verification_status: 'OPEN'}), 'Đang mở')
  assert.equal(label({status: 'OPEN'}), 'Đang mở')
  assert.equal(label({lifecycle_status: 'CLOSED', status: 'OPEN'}), 'Đã đóng')
  assert.equal(label({}), 'Chưa xác định')
  assert.match(verifySrc, /\{recordedStatusLabel\}/)
})
