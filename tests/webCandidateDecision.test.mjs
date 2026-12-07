import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/surveyService.ts', import.meta.url), 'utf8')
const concurrency = await readFile(new URL('../src/utils/mapConcurrent.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const { code } = await transform(source
  .replace("import { verifiedVersionEtag } from '../versionEtag'", etagSource)
  .replace("import { mapConcurrent } from '../../utils/mapConcurrent'", concurrency)
  .replace("import { apiClient } from '../client'", 'const apiClient = globalThis.testCandidateClient')
  .replace("import { webQueryClient } from '../queryClient'", 'const webQueryClient = {}')
  .replace("import { useAuthStore } from '../../store/authStore'", 'const useAuthStore = globalThis.testCandidateAuth')
  .replace("import { defectRecurrenceService, type RecurrenceInput } from './defectRecurrenceService'", 'const defectRecurrenceService = globalThis.testRecurrenceReadback')
  .replace("import { SEVERITY_LABEL } from '../../utils/severity'", 'const SEVERITY_LABEL = {}')
  .replace("import { aiApiErrorText } from './aiRunDetailService'", 'const aiApiErrorText = e => e.message')
  .replace("import { projectService } from './projectService'", 'const projectService = {}'), { loader: 'ts', format: 'esm' })
const receipt = { id: 'decision', sourceId: 'source', sourceKind: 'AI_DETECTION', decision: 'LINK_EXISTING', defectId: 'target', version: 'version', supersedesDecisionId: null }
const request = { sourceId: 'source', sourceKind: 'AI_DETECTION', decision: 'LINK_EXISTING', targetDefectId: 'target', targetVersion: 'target-version', sourceVersion: 'source-version', geometryVersion: 'geometry-version', reason: '[TEST-FE] Link' }
const base = '/projects/project/candidate-decisions'
const calls = [], store = new Map()
const getHead = ['GET', base]
let readback = receipt
let postedBody, postReceipt = receipt, lifecycleReady = false, head, readError
let posted = false
const reset = () => { calls.length = 0; store.clear(); posted = false; head = undefined; readError = undefined }
Object.assign(globalThis, {
  sessionStorage: { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) },
  testCandidateAuth: { getState: () => ({ authEpoch: 1, user: { id: 'pm', role: 'PROJECT_MANAGER' } }) },
  testCandidateClient: {
    async post(path, body) { calls.push(['POST', path]); postedBody = body; posted = true; return { data: postReceipt } },
    async get(path, { params }) {
      calls.push(['GET', path])
      assert.equal(path, base)
      assert.deepEqual(params, { sourceKind: 'AI_DETECTION', sourceId: 'source' })
      if (readError) throw readError
      const decision = posted ? readback : head
      return { data: decision
        ? { ...decision, status: 'DECIDED', decisionId: decision.id }
        : { ...params, status: 'UNDECIDED' } }
    },
  },
  testRecurrenceReadback: { async confirm(project, defect, input) {
    assert.deepEqual([project, defect, input], ['project', 'new-defect', postedBody.recurrence])
    if (!lifecycleReady) throw new Error('lifecycle not yet verified')
  } },
})
const { surveyService } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
surveyService.getAiCandidateFacts = async () => ({ projectId: 'project', detectionId: 'source', routeVersionId: 'real-route', segmentId: null, sourceVersion: 'source-version', geometryVersion: 'geometry-version' })

test('Web PM verifies the committed AI decision after candidate source validation', async () => {
  const result = await surveyService.decideCandidate('project', request)
  assert.equal(result.id, receipt.id)
  assert.equal(result.defectId, receipt.defectId)
  assert.deepEqual(calls, [getHead, ['POST', base], getHead])
  assert.equal(store.size, 0)
})

test('a mismatched target is not accepted, and a known receipt is retried without another POST', async () => {
  reset(); readback = { ...receipt, defectId: 'wrong-target' }
  await assert.rejects(surveyService.decideCandidate('project', request), /không khớp/)
  assert.equal(store.size, 1)
  readback = receipt
  await surveyService.decideCandidate('project', request)
  assert.deepEqual(calls, [getHead, ['POST', base], getHead, getHead])
  assert.equal(store.size, 0)
})

test('recurrence is submitted atomically and a failed lifecycle readback does not repeat POST', async () => {
  reset()
  readback = postReceipt = { ...receipt, decision: 'KEEP_NEW', defectId: 'new-defect' }
  const recurrence = { previousDefectId: 'old-defect', priorRepairDecisionId: 'repair-decision', evidenceFileIds: ['file'], expectedLifecycleVersion: 'a'.repeat(64) }
  const payload = { ...request, decision: 'KEEP_NEW', defectTypeCode: 'POTHOLE', severity: 'LOW', roadSectionVersionId: 'route', recurrence }
  await assert.rejects(surveyService.decideCandidate('project', payload), /lifecycle not yet verified/)
  assert.deepEqual(postedBody.recurrence, recurrence)
  assert.equal(postedBody.decision, 'KEEP_NEW')
  lifecycleReady = true
  await surveyService.decideCandidate('project', payload)
  assert.deepEqual(calls, [getHead, ['POST', base], getHead, getHead])
  assert.equal(store.size, 0)
})


test('FT95 KEEP_NEW derives route from candidate facts and blocks stale snapshots before POST', async () => {
  reset(); lifecycleReady = false
  readback = postReceipt = { ...receipt, decision: 'KEEP_NEW', defectId: 'new-defect' }
  const payload = { ...request, decision: 'KEEP_NEW', defectTypeCode: 'TRANSVERSE_CRACK', severity: 'LOW', runId: 'real-work-id' }
  await surveyService.decideCandidate('project', payload)
  assert.equal(postedBody.classification.roadSectionVersionId, 'real-route')
  assert.equal(calls.some(c => c[1].includes('ai-mock-runs')), false)
  reset()
  await assert.rejects(surveyService.decideCandidate('project', { ...payload, sourceVersion: 'stale' }), /Nguồn AI đã thay đổi/)
  assert.equal(calls.some(c => c[0] === 'POST'), false)
})

test('FT95 REJECT reads its receipt without creating a defect', async () => {
  reset()
  readback = postReceipt = { ...receipt, decision: 'REJECT', defectId: null }
  await surveyService.decideCandidate('project', { ...request, decision: 'REJECT' })
  assert.equal(postedBody.classification, null)
  assert.deepEqual(calls, [getHead, ['POST', base], getHead])
})

test('a prior decision or a failed read prevents a new mutation', async () => {
  reset(); head = receipt
  await assert.rejects(surveyService.decideCandidate('project', request), /Quyết định hiện hành đã thay đổi/)
  readError = new Error('Network Error')
  await assert.rejects(surveyService.decideCandidate('project', request), /Network Error/)
  assert.deepEqual(calls, [getHead, getHead])
  assert.equal(store.size, 0)
})

test('a correction with the current decision ID and version keeps its preconditions', async () => {
  reset(); head = receipt
  readback = postReceipt = { ...receipt, id: 'correction', version: 'new-version', supersedesDecisionId: receipt.id }
  const result = await surveyService.decideCandidate('project', {
    ...request, supersedesDecisionId: receipt.id, previousDecisionVersion: receipt.version,
  })
  assert.equal(result.id, 'correction')
  assert.equal(postedBody.supersedesDecisionId, receipt.id)
  assert.equal(postedBody.previousDecisionVersion, receipt.version)
  assert.deepEqual(calls, [getHead, ['POST', base], getHead])
})

test('a confirmed rejection updates only its source without rereading the frame or a defect', async () => {
  reset()
  const item = { id: 'source', projectId: 'project', status: 'PENDING', frameFileId: 'frame', timestampMs: 126001 }
  const decision = { ...receipt, decision: 'REJECT', defectId: null }
  const updates = []
  await surveyService.applyDetectionDecision(item, decision, update => updates.push(update))
  assert.equal(updates.length, 1)
  assert.equal(updates[0].status, 'REJECTED')
  assert.equal(updates[0].frameFileId, item.frameFileId)
  assert.equal(updates[0].timestampMs, item.timestampMs)
  assert.deepEqual(calls, [])
  await assert.rejects(surveyService.applyDetectionDecision(item, { ...decision, sourceId: 'other' }, () => {
    assert.fail('unrelated decision must not change this detection')
  }), /không khớp/)
})

test('a linked defect read failure preserves the confirmed acceptance', async () => {
  const item = { id: 'source', projectId: 'project', status: 'PENDING', frameFileId: 'frame' }
  const decision = { ...receipt, decision: 'KEEP_NEW' }
  const read = surveyService.getDefectById
  const updates = []
  surveyService.getDefectById = async (projectId, defectId) => {
    assert.deepEqual([projectId, defectId], ['project', 'target'])
    assert.equal(updates[0].status, 'APPROVED')
    throw new Error('detail unavailable')
  }
  try {
    await assert.rejects(surveyService.applyDetectionDecision(item, decision, update => updates.push(update)), /detail unavailable/)
    assert.equal(updates.length, 1)
    assert.equal(updates[0].decisionKind, 'KEEP_NEW')
    assert.equal(updates[0].frameFileId, item.frameFileId)
  } finally {
    surveyService.getDefectById = read
  }
})
