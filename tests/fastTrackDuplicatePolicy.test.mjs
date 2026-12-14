import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('P0 regression: FastTrackDispatch assigns distinct sibling keys to PolicySection, FastTrackModals, and RoadCoverageConfirmModal', async () => {
  const src = await readFile(new URL('../src/pages/(pm)/FastTrackDispatch.tsx', import.meta.url), 'utf8')
  const policyKeyMatch = src.match(/<PolicySection[\s\S]*?key=\{([^}]+)\}/)
  const modalsKeyMatch = src.match(/<FastTrackModals[\s\S]*?key=\{([^}]+)\}/)
  const coverageKeyMatch = src.match(/<RoadCoverageConfirmModal[\s\S]*?key=\{([^}]+)\}/)

  assert.ok(policyKeyMatch, 'PolicySection must have an explicit key')
  assert.ok(modalsKeyMatch, 'FastTrackModals must have an explicit key')
  assert.ok(coverageKeyMatch, 'RoadCoverageConfirmModal must have an explicit key')
  assert.notEqual(
    policyKeyMatch[1].trim(),
    modalsKeyMatch[1].trim(),
    'PolicySection and FastTrackModals must NEVER share the same sibling React key (causes orphaned DOM duplicates on project switch)',
  )
  assert.notEqual(policyKeyMatch[1].trim(), coverageKeyMatch[1].trim())
  assert.notEqual(modalsKeyMatch[1].trim(), coverageKeyMatch[1].trim())
})

test('P0 regression: FastTrackHeader does not duplicate PolicySection action button, and PolicySection guards loading & multi-scope states', async () => {
  const [headerSrc, policySrc, hookSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/fast-track/FastTrackHeader.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/PolicySection.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/useFastTrackPolicy.ts', import.meta.url), 'utf8'),
  ])

  assert.doesNotMatch(headerSrc, /Điều chỉnh chính sách/)
  assert.match(policySrc, /data-testid="fasttrack-policy-section"/)
  assert.match(policySrc, /policyReadStatus === 'loading'[\s\S]*Đang tải thông tin độ phủ/)
  // Scope dropdown binds to selected scope and suppresses status icon when multi-scope has no selection
  assert.match(policySrc, /data-testid="fasttrack-scope-select"[\s\S]*value=\{roadCoverage\.scopeObligationId\}/)
  assert.match(policySrc, /if \(hasScopes && !roadCoverage\.scopeObligationId\) return null/)
  // SUP confirmation icon distinguishes valid confirmation, expiry, and unapproved states
  assert.match(policySrc, /rawState === 'CONFIRMED' && roadCoverage\.status === 'CONFIRMED'[\s\S]*Đã xác nhận và còn hiệu lực/)
  assert.match(policySrc, /rawState === 'OUTSIDE_PERIOD' \|\| rawState === 'EXPIRED'[\s\S]*Xác nhận đã hết hiệu lực/)
  assert.match(policySrc, /rawState === 'UNCONFIRMED' \|\| roadCoverage\.status === 'PENDING'[\s\S]*Chưa được SUP phê duyệt/)
  assert.match(hookSrc, /if\(!selectedProjectId\)\{setPolicyRead\(\{project:'',epoch,status:'ready'\}\)/)
})
