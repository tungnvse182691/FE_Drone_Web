import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/triageService.ts', import.meta.url), 'utf8')
const etagSource = await readFile(new URL('../src/api/versionEtag.ts', import.meta.url), 'utf8')
const moduleSource = source.replace(/^import .+$/gm, '')
const bindings = 'const { apiClient, useAuthStore, RoleCode, readEligibleTriageProjects, saveToStorage, STORAGE_KEYS, isCancel, caseReportService } = globalThis.caseVersionTest;'
const id = 'd071df5a-f584-4970-bf38-9fa3fb4c4080'
const projectId = '00000000-0000-4000-8000-000000000001'
const version = 'AAAAAAAAAAE='
const nextVersion = 'AAAAAAAAAAI='
const headers = { etag: `W/"${version}"` }
const unassigned = { id, status: 'UNASSIGNED', version, reportIds: [] }
const assigned = { ...unassigned, projectId, status: 'OPEN', version: nextVersion, verificationMethod: 'EXISTING_EVIDENCE' }
const state = { authEpoch: 1, isAuthenticated: true, user: { id: 'supervisor', role: 'SUPERVISOR' } }
let get, post
globalThis.caseVersionTest = {
  apiClient: { get: (...args) => get(...args), post: (...args) => post(...args) },
  useAuthStore: { getState: () => state, subscribe() {} },
  RoleCode: { SUPERVISOR: 'SUPERVISOR', PROJECT_MANAGER: 'PROJECT_MANAGER' },
  readEligibleTriageProjects: async () => [{ id: projectId }],
}
const store = new Map()
globalThis.sessionStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
const { code } = await transform(`${bindings}\n${etagSource}\n${moduleSource}`, { loader: 'ts', format: 'esm' })
const { triageService } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('a matching weak GET ETag opens the case with an unchanged version and a strong command tag', async () => {
  get = async () => ({ data: unassigned, headers })
  const result = await triageService.getCaseById(id)
  assert.equal(result.version, version)
  assert.equal(result.etag, `"${version}"`)
})

test('rejects wrong case ID, unknown status, missing version, missing or mismatched ETag', async () => {
  for (const [data, responseHeaders] of [
    [{ ...unassigned, id: projectId }, headers],
    [{ ...unassigned, status: 'UNKNOWN' }, headers],
    [{ ...unassigned, version: null }, headers],
    [unassigned, {}],
    [unassigned, { etag: `W/"${nextVersion}"` }],
  ]) {
    get = async () => ({ data, headers: responseHeaders })
    await assert.rejects(triageService.getCaseById(id), /ID\/status\/version\/ETag/)
  }
})

test('case classification retains successful defect reads when another linked defect fails', async () => {
  const defect = { id: 'readable', projectId, version, defectTypeCode: 'CRACK', severity: 'LOW', status: 'OPEN' }
  const serverError = Object.assign(new Error('Internal server error'), { response: { status: 500 } })
  let caseReads = 0
  get = async path => {
    if (path === `/cases/${id}`) {
      caseReads++
      return { data: { ...assigned, defectIds: [defect.id, 'unavailable', 'wrong-project'] }, headers: { etag: `W/"${nextVersion}"` } }
    }
    if (path.endsWith('/unavailable')) throw serverError
    if (path.endsWith('/wrong-project')) return { data: { ...defect, id: 'wrong-project', projectId: 'other' } }
    return { data: defect }
  }
  const snapshot = await triageService.getCaseById(id)
  const result = await triageService.readCaseClassifications(snapshot)
  assert.equal(caseReads, 1)
  assert.deepEqual(result.rows.map(row => row.id), [defect.id])
  assert.equal(result.errors.length, 2)
  assert.deepEqual(result.errors.map(failure => failure.defectId), ['unavailable', 'wrong-project'])
  assert.equal(result.errors[0].error, serverError)
})

test('case classification rechecks Case after a session change and preserves access errors', async () => {
  get = async () => ({ data: { ...assigned, defectIds: ['previous-defect'] }, headers: { etag: `"${nextVersion}"` } })
  const snapshot = await triageService.getCaseById(id)
  const denied = Object.assign(new Error('Forbidden'), { response: { status: 403 } })
  state.authEpoch++
  try {
    get = async path => {
      assert.equal(path, `/cases/${id}`)
      throw denied
    }
    await assert.rejects(triageService.readCaseClassifications(snapshot), error => error === denied)
  } finally {
    state.authEpoch--
  }
})

test('triage uses strong If-Match and confirms a matching weak GET after the command', async () => {
  let sent = false
  get = async () => sent
    ? { data: assigned, headers: { etag: `W/"${nextVersion}"` } }
    : { data: unassigned, headers }
  post = async (path, body, config) => {
    assert.equal(path, `/cases/${id}/triage`)
    assert.equal(config.headers['If-Match'], `"${version}"`)
    assert.ok(config.headers['Idempotency-Key'])
    sent = true
    return { data: assigned }
  }
  const result = await triageService.triageCase(id, { projectId, verificationMethod: 'EXISTING_EVIDENCE', reason: 'Đã đối chiếu', version })
  assert.equal(result.etag, `"${nextVersion}"`)
  assert.equal(store.size, 0)
})
