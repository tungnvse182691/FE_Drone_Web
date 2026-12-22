import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const acceptanceSource = await readFile(new URL('../src/api/services/acceptanceService.ts', import.meta.url), 'utf8')
const {code} = await transform(acceptanceSource, {loader:'ts', format:'cjs'})
const module = {exports:{}}
new Function('module','require',code)(module, name => name === '../../store/authStore'
  ? {useAuthStore:{subscribe:()=>{},getState:()=>({})}} : {})

const bases = [
  ['NORMAL_OFFLINE_EVIDENCE_V1', 'Normal', 'normalOfflineAcceptance', 3],
  ['FT_SIGNED_EVIDENCE_REVIEW_V1', 'FastTrack', 'fastTrackOfflineAcceptance', 4],
  ['FT_RECONCILED_EVIDENCE_REVIEW_V2', 'FastTrack', 'fastTrackOfflineAcceptance', 5],
]
const executionTime = {
  normalOfflineReview:{eligible:true},
  fastTrack:{offlineReview:{eligible:true},reconciledReview:{eligible:true}},
}
for (const [basis, mode, field, count] of bases) {
  test(basis + ' requires each acknowledgement and serializes only its own fields', () => {
    const build = module.exports.buildRepairReviewInput
    const valid = Array(count).fill(true)
    const options = {basis, acknowledgements:valid}
    const reason = 'Đã đọc đủ hồ sơ'
    for (let index = 0; index < count; index++) {
      const acknowledgements = valid.map((value, i) => i === index ? false : value)
      assert.throws(() => build('effective', mode, executionTime, 'ACCEPT', reason, {basis, acknowledgements}), /xác nhận/)
    }
    const body = build('effective', mode, executionTime, 'ACCEPT', reason, options)
    assert.equal(body.fieldSubmissionId, 'effective')
    assert.equal(body[field].basis, basis)
    assert.equal(Object.values(body[field]).filter(value => value === true).length, count)
    assert.equal(Object.hasOwn(body[field], 'timingExceptionAcknowledged'), count === 5)
    assert.throws(() => build('effective', mode, {}, 'ACCEPT', reason, options), /điều kiện/)
    assert.throws(() => build('effective', mode, executionTime, 'ACCEPT', '... !!!', options), /10/)
    assert.throws(() => build('effective', mode, executionTime, 'ACCEPT', 'a'.repeat(2001), options), /2.000/)
    assert.throws(() => build('effective', mode, executionTime, 'SUPPLEMENT', reason, options))
  })
}

test('ordinary review preserves its legacy body and rejects an overlong reason', () => {
  const build = module.exports.buildRepairReviewInput
  assert.deepEqual(build('effective', 'Normal', executionTime, 'ACCEPT', ' Đã đối chiếu '), {fieldSubmissionId:'effective', decision:'ACCEPT', reason:'Đã đối chiếu'})
  assert.throws(() => build('effective', 'Normal', executionTime, 'ACCEPT', ' '), /lý do/)
  assert.throws(() => build('effective', 'Normal', executionTime, 'ACCEPT', 'a'.repeat(2001)), /2.000/)
})

test('repair review requires the current binding and one effective intake for that task', () => {
  const effective = module.exports.currentRepairIntake
  const link = { taskId: 'task', attemptId: 'attempt', submissionId: 'latest', effective: true }
  const item = { currentBinding: { taskId: 'task' } }
  assert.deepEqual(effective({item, intakeSubmissions:[link]}, 'task'), link)
  assert.equal(effective({item: {}, intakeSubmissions:[link]}, 'task'), null)
  assert.equal(effective({item, intakeSubmissions:[{...link, effective:false}]}, 'task'), null)
  assert.equal(effective({item, intakeSubmissions:[{...link, taskId:'old-task'}]}, 'task'), null)
  assert.equal(effective({item, intakeSubmissions:[link, {...link,submissionId:'replacement'}]}, 'task'), null)
})
