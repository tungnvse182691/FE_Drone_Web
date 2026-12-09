import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadAuthRateLimit() {
  const src = await readFile(new URL('../src/api/authRateLimit.ts', import.meta.url), 'utf8')
  const { code } = await transform(src, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

test('authRateLimit parses retryAfterSeconds from body, falls back to Retry-After header, and never hardcodes 60s', async () => {
  const rl = await loadAuthRateLimit()

  // 1. Body retryAfterSeconds takes priority over header
  const errBody = {
    response: {
      status: 429,
      data: { code: 'rate_limited', retryAfterSeconds: 42 },
      headers: { 'retry-after': '90' },
    },
  }
  assert.equal(rl.isAuthRateLimitError(errBody), true)
  assert.equal(rl.parseRetryAfterSeconds(errBody), 42)
  assert.equal(
    rl.formatLoginRateLimitMessage(42),
    'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 42 giây.',
  )
  assert.equal(rl.formatRetryButtonLabel(42), 'Thử lại sau 42 giây')

  // 2. Fallback to Retry-After header (delta-seconds)
  const errHeaderSec = {
    response: {
      status: 429,
      data: { code: 'rate_limited' },
      headers: { 'Retry-After': '17' },
    },
  }
  assert.equal(rl.parseRetryAfterSeconds(errHeaderSec), 17)

  // 3. Fallback to Retry-After header (HTTP-date)
  const now = Date.parse('2026-12-10T00:00:00Z')
  const errHeaderDate = {
    response: {
      status: 429,
      data: { code: 'rate_limited' },
      headers: { 'retry-after': 'Thu, 10 Dec 2026 00:00:25 GMT' },
    },
  }
  assert.equal(rl.parseRetryAfterSeconds(errHeaderDate, now), 25)

  // 4. Invalid / missing / non-positive retry duration -> returns null (NO hardcoded 60s)
  for (const bad of [
    { response: { status: 429, data: { code: 'rate_limited' }, headers: {} } },
    { response: { status: 429, data: { retryAfterSeconds: 0 }, headers: { 'retry-after': '-5' } } },
    { response: { status: 429, data: { retryAfterSeconds: 'abc' }, headers: { 'retry-after': 'invalid' } } },
    { response: { status: 401, data: { retryAfterSeconds: 30 }, headers: { 'retry-after': '30' } } },
  ]) {
    assert.equal(rl.parseRetryAfterSeconds(bad, now), null)
  }

  // 5. Fallback messages when duration is null contain NO raw HTTP 429 or rate_limited
  const loginFallback = rl.formatLoginRateLimitMessage(null)
  assert.doesNotMatch(loginFallback, /429|rate_limited|60/)
  const recoveryFallback = rl.formatRecoveryRateLimitMessage(null)
  assert.doesNotMatch(recoveryFallback, /429|rate_limited|60/)
  assert.equal(
    rl.formatRecoveryRateLimitMessage(15),
    'Bạn đã gửi yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 giây.',
  )
})

test('Auth screens use HOÀNG HẢI WARRANTY SYSTEM branding, guard Enter submit during cooldown, and keep HTTP 401 intact', async () => {
  const [loginSrc, formSrc, headerSrc, forceSrc, inviteSrc, indexHtml, authSrc, hookSrc] = await Promise.all([
    readFile(new URL('../src/pages/(auth)/Login.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(auth)/login/LoginForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(auth)/login/LoginHeader.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(auth)/ForceChangePassword.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(auth)/AcceptInvitation.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/auth.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(auth)/login/useRateLimitCooldown.ts', import.meta.url), 'utf8'),
  ])

  // Branding updated everywhere in Auth area
  for (const [name, src] of [
    ['Login.tsx', loginSrc],
    ['LoginHeader.tsx', headerSrc],
    ['ForceChangePassword.tsx', forceSrc],
    ['index.html', indexHtml],
  ]) {
    assert.match(src, /HOÀNG HẢI WARRANTY SYSTEM/, `${name} must display HOÀNG HẢI WARRANTY SYSTEM`)
    assert.doesNotMatch(src, /HOÀNG HẢI ROADGUARD|Hoàng Hải RoadGuard/i, `${name} must not keep old brand name`)
  }
  assert.match(inviteSrc, /HOÀNG HẢI WARRANTY SYSTEM/)

  // Enter-key / cooldown submit guards & timer cleanup
  assert.match(loginSrc, /if \(isLoading \|\| loginCooldown\.isCoolingDown\) return/)
  assert.match(formSrc, /disabled=\{isLoading \|\| cooldownSeconds > 0\}/)
  assert.match(formSrc, /recoveryCooldown\.isCoolingDown/)
  assert.match(hookSrc, /window\.clearInterval\(id\)/)

  // HTTP 401 unchanged
  assert.match(authSrc, /case 401:\s*return 'Email hoặc mật khẩu chưa chính xác\.'/)
})
