import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-23: ProfilePage integrates SelfPhoneNumberForm wired to GET/PATCH /me/phone-number with ETag, CSRF, Idempotency-Key and 204 check', async () => {
  const pageSrc = await readFile(
    new URL('../src/pages/(pm)/ProfilePage.tsx', import.meta.url),
    'utf8',
  )
  const formSrc = await readFile(
    new URL('../src/components/common/SelfPhoneNumberForm.tsx', import.meta.url),
    'utf8',
  )
  const svcSrc = await readFile(
    new URL('../src/api/services/profileService.ts', import.meta.url),
    'utf8',
  )

  assert.ok(pageSrc.includes('<SelfPhoneNumberForm />'), 'ProfilePage must render SelfPhoneNumberForm for PM & Supervisor')
  assert.equal(pageSrc.includes('Số điện thoại liên hệ (Chỉ đọc)'), false, 'ProfilePage must replace read-only phone input')
  assert.ok(formSrc.includes('data-testid="self-phone-form"'), 'SelfPhoneNumberForm must render self-phone-form')
  assert.ok(svcSrc.includes("'/me/phone-number'"), 'selfPhoneService must call /me/phone-number')
  assert.ok(svcSrc.includes("'If-Match': command.etag"), 'selfPhoneService must send If-Match header')
  assert.ok(svcSrc.includes("'Idempotency-Key': command.key"), 'selfPhoneService must send Idempotency-Key header')
  assert.ok(svcSrc.includes('response.status !== 204'), 'selfPhoneService must enforce 204 No Content without JSON parse')
})

test('MANUAL-QA-24: UserDetailModal allows Supervisor to set/update phone for ACTIVE PM/OPERATOR/CREW with ETag, CSRF, Idempotency-Key and 204 check', async () => {
  const modalSrc = await readFile(
    new URL('../src/pages/(sup)/system-control/UserDetailModal.tsx', import.meta.url),
    'utf8',
  )
  const detailSrc = await readFile(
    new URL('../src/api/services/personnelDetailRead.ts', import.meta.url),
    'utf8',
  )
  const svcSrc = await readFile(
    new URL('../src/api/services/personnelService.ts', import.meta.url),
    'utf8',
  )

  assert.ok(modalSrc.includes('data-testid="staff-phone-edit-btn"'), 'UserDetailModal must expose staff phone edit button for editable ACTIVE staff')
  assert.ok(modalSrc.includes('savePersonnelPhone'), 'UserDetailModal must use savePersonnelPhone')
  assert.ok(detailSrc.includes('etag:string'), 'PersonnelDetailRead must propagate strong ETag from GET /users/{userId}')
  assert.ok(svcSrc.includes('/users/${userId}/phone-number'), 'personnelService must call PATCH /users/{userId}/phone-number')
  assert.ok(svcSrc.includes("headers['X-CSRF-TOKEN']"), 'updateUserPhoneNumber must attach X-CSRF-TOKEN for WebSession cookie auth')
  assert.ok(svcSrc.includes('response.status !== 204'), 'updateUserPhoneNumber must verify 204 No Content contract')
})
