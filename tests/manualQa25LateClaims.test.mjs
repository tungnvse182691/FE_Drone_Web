import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

async function loadTsModule(relPath, mocks = {}) {
  const src = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const mod = { exports: {} }
  const req = (id) => {
    if (id in mocks) return mocks[id]
    throw new Error(`Unexpected import in test: ${id}`)
  }
  new Function('exports', 'require', 'module', outputText)(mod.exports, req, mod)
  return mod.exports
}

const fakeAxios = { isAxiosError: (e) => Boolean(e && e.isAxiosError) }
const fakeAuth = {
  useAuthStore: {
    getState: () => ({
      isAuthenticated: true,
      authEpoch: 1,
      token: null,
      user: { id: 'pm-1', role: 'PROJECT_MANAGER' },
      ensureCsrfToken: async () => 'csrf-tok',
    }),
  },
}
const fakeEnums = { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } }

test('MANUAL-QA-25 behavior: normalizeStrongEtag rejects weak ETag and wraps raw version', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  assert.equal(svc.normalizeStrongEtag('"AAAAAAAAAAE="'), '"AAAAAAAAAAE="')
  assert.equal(svc.normalizeStrongEtag(null, 'AAAAAAAAAAE='), '"AAAAAAAAAAE="')
  assert.throws(() => svc.normalizeStrongEtag('W/"AAAAAAAAAAE="'), /strong claim ETag/i)
  assert.throws(() => svc.normalizeStrongEtag('', ''), /Thiếu strong ETag/i)
})

test('MANUAL-QA-25 behavior: buildLateClaimDecisionBody enforces 3 independent acks for ACCEPT_RESULT and forbids formal/V2 fields', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })

  assert.throws(
    () => svc.buildLateClaimDecisionBody({ decision: 'ACCEPT_RESULT', reason: 'ok', evidenceReviewed: true, originalTimeUnverifiedAcknowledged: true, noRetroactiveAuthorityAcknowledged: false }),
    /3 cam kết độc lập/,
  )
  assert.throws(
    () => svc.buildLateClaimDecisionBody({ decision: 'REJECT', reason: '   ' }),
    /bắt buộc/,
  )

  const acceptBody = svc.buildLateClaimDecisionBody({
    decision: 'ACCEPT_RESULT',
    reason: 'Đã đối soát ảnh AFTER VERIFIED',
    evidenceReviewed: true,
    originalTimeUnverifiedAcknowledged: true,
    noRetroactiveAuthorityAcknowledged: true,
  })
  assert.deepEqual(acceptBody, {
    decision: 'ACCEPT_RESULT',
    reason: 'Đã đối soát ảnh AFTER VERIFIED',
    evidenceReviewed: true,
    originalTimeUnverifiedAcknowledged: true,
    noRetroactiveAuthorityAcknowledged: true,
  })
  for (const forbidden of ['force', 'verifiedAt', 'fastTrackOfflineAcceptance', 'basis', 'timingExceptionAcknowledged']) {
    assert.equal(forbidden in acceptBody, false, `Payload must not include forbidden key ${forbidden}`)
  }

  const suppBody = svc.buildLateClaimDecisionBody({ decision: 'REQUEST_SUPPLEMENT', reason: 'Thiếu ảnh AFTER' })
  assert.deepEqual(suppBody, { decision: 'REQUEST_SUPPLEMENT', reason: 'Thiếu ảnh AFTER' })
})

test('MANUAL-QA-25 behavior: lateClaimBasePath, evidence path and ProblemDetails error mapping with correlationId', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': { apiClient: {} },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })
  const ctx = { projectId: 'p1', packageId: 'pkg1', itemId: 'it1', taskId: 't1' }
  assert.equal(svc.lateClaimBasePath(ctx), '/projects/p1/repair-packages/pkg1/items/it1/tasks/t1/late-claims')
  assert.equal(
    svc.lateClaimEvidenceBasePath(ctx, 'f1'),
    '/projects/p1/repair-packages/pkg1/items/it1/source-tasks/t1/evidence/f1',
  )

  const errMsg = svc.lateClaimErrorText({
    isAxiosError: true,
    response: { status: 409, data: { code: 'field_observation_online_start_required', correlationId: 'corr-99' } },
  })
  assert.ok(errMsg.includes('START trực tuyến'))
  assert.ok(errMsg.includes('corr-99'))
})

test('MANUAL-QA-25 UI contract: 3 separated statuses, 3 checkboxes default false, tab inside RepairSubmissionDetails, no Sidebar menu added', async () => {
  const detailSrc = await readFile(
    new URL('../src/pages/(pm)/repair-proposals/RepairLateClaimDetail.tsx', import.meta.url),
    'utf8',
  )
  const subSrc = await readFile(
    new URL('../src/pages/(pm)/repair-proposals/RepairSubmissionDetails.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(detailSrc.includes('data-testid="late-claim-three-states"'))
  assert.ok(detailSrc.includes('useState(false)'))
  assert.ok(detailSrc.includes('Tôi đã xem chứng cứ kết quả.'))
  assert.ok(detailSrc.includes('Tôi hiểu giờ START/FINISH gốc chưa được xác minh.'))
  assert.ok(detailSrc.includes('Tôi hiểu quyết định này không cấp quyền hồi tố hoặc tự hoàn tất sửa chữa chính thức.'))
  assert.ok(subSrc.includes('Hồ sơ khai báo muộn'))
  assert.ok(subSrc.includes('Sửa chữa chính thức'))
})

test('MANUAL-QA-25 recovery reads a received decision without a second POST', async (t) => {
  const storage = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor)
    else delete globalThis.sessionStorage
  })

  const ctx = { projectId: 'p1', packageId: 'pkg1', itemId: 'it1', taskId: 't1' }
  const claimId = 'claim1'
  const intent = { decision: 'REQUEST_SUPPLEMENT', reason: 'Thiếu ảnh AFTER' }
  const version = '"AAAAAAAAAAE="'
  const readbackFailure = Object.assign(new Error('GET unavailable'), {
    isAxiosError: true,
    response: { status: 503 },
  })
  let posts = 0
  let reads = 0
  const { repairLateClaimService: service } = await loadTsModule('../src/api/services/repairLateClaimService.ts', {
    axios: fakeAxios,
    '../client': {
      apiClient: {
        post: async () => { posts++; return { status: 201 } },
        get: async () => {
          if (++reads === 1) throw readbackFailure
          return { data: { id: claimId, state: 'SUPPLEMENT_REQUIRED', history: [] }, headers: { etag: version } }
        },
      },
    },
    '../../store/authStore': fakeAuth,
    '../../types/enums': fakeEnums,
  })

  await assert.rejects(service.decide(ctx, claimId, intent, version), readbackFailure)
  assert.equal(service.pendingDecision(ctx, claimId)?.received, true)
  const result = await service.decide(ctx, claimId, intent, version, { replayPending: true })
  assert.equal(posts, 1)
  assert.equal(reads, 2)
  assert.equal(result.detail.state, 'SUPPLEMENT_REQUIRED')
  assert.equal(service.pendingDecision(ctx, claimId), null)
})

test('P0 Late Claim errors stay Vietnamese and retain code/correlation without rewriting original data', async () => {
  const svc = await loadTsModule('../src/api/services/repairLateClaimService.ts', {axios:fakeAxios,'../client':{apiClient:{}},'../../store/authStore':fakeAuth,'../../types/enums':fakeEnums})
  for (const code of ['late_claim_source_invalid','late_claim_exists','late_claim_evidence_time_conflict','evidence_pending','evidence_version_mismatch']) {
    const error={isAxiosError:true,response:{status:409,data:{code,detail:'internal technical detail',correlationId:'p0-corr'}}}
    const text=svc.lateClaimErrorText(error)
    assert(!text.includes('internal technical detail'), code + ' needs a user-facing translation')
    assert(text.includes(code)); assert(text.includes('p0-corr'))
    assert.equal(error.response.data.detail,'internal technical detail')
  }
})
test('P0 before-expiry batch claim readback keeps signed source, waiting FINISH and result-only disposition', async () => {
  const ctx={projectId:'p1',packageId:'pkg1',itemId:'it1',taskId:'t1'}
  const source={startReceivedAt:'2026-12-10T01:58:00Z',originalWindowEnd:'2026-12-10T02:00:00Z',claimedStartAt:'2026-12-10T01:57:00Z',finishOriginId:'retained-finish',startOriginId:'retained-start'}
  // Server fixture represents BEFORE VERIFIED at 02:00:01, assessment ACK,
  // START CONFLICT/not activated/durableAcknowledgment=false, FINISH PENDING_DEPENDENCY.
  // Web reads the claim; it must not infer rejection from startReceivedAt < windowEnd.
  let state='PENDING_PM'
  const history=[{id:'sub',kind:'SUBMITTED',source,evidence:[],missingReasons:[]}]
  const svc=await loadTsModule('../src/api/services/repairLateClaimService.ts', {axios:fakeAxios,'../client':{apiClient:{
    get:async path=>({data:path.endsWith('/claim')?{id:'claim',version:'claim-v1',state,history,originalTimeVerified:false,executionAuthorizationCreated:false,formalRepairResolved:false}:{items:[{id:'claim',state,createdAt:'2026-12-10T02:01:00Z'}],nextAfterId:null},headers:{etag:'"claim-v1"'}})
  }},'../../store/authStore':fakeAuth,'../../types/enums':fakeEnums})
  assert.equal((await svc.repairLateClaimService.list(ctx)).items.length,1)
  const pending=await svc.repairLateClaimService.detail(ctx,'claim')
  assert.equal(pending.state,'PENDING_PM'); assert.deepEqual(pending.history[0].source,source)
  assert.equal(pending.etag,'"claim-v1"')
  state='ACCEPTED_RESULT_ONLY'
  const accepted=await svc.repairLateClaimService.detail(ctx,'claim')
  assert.equal(svc.LATE_CLAIM_STATE_LABEL[accepted.state],'Đã chấp nhận kết quả ngoại lệ')
  for(const flag of ['originalTimeVerified','executionAuthorizationCreated','formalRepairResolved']) assert.equal(accepted[flag],false)
})

test('P0 decisions preserve REJECT payload, CSRF and claim ETag; conflict cannot be replayed or opened to Supervisor', async (t) => {
  const storage = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', { configurable:true, value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)} })
  t.after(()=>{if(descriptor) Object.defineProperty(globalThis,'sessionStorage',descriptor);else delete globalThis.sessionStorage})
  let role='PROJECT_MANAGER', conflict=false
  const ctx={projectId:'p1',packageId:'pkg1',itemId:'it1',taskId:'t1'}, writes=[]
  const auth={useAuthStore:{getState:()=>({isAuthenticated:true,authEpoch:1,token:null,user:{id:'pm-1',role},ensureCsrfToken:async()=>'csrf-token'})}}
  const svc=await loadTsModule('../src/api/services/repairLateClaimService.ts', {axios:fakeAxios,'../client':{apiClient:{
    post:async(path,body,config)=>{writes.push({path,body:JSON.parse(body),headers:config.headers});if(conflict)throw {isAxiosError:true,response:{status:409,data:{code:'concurrency_conflict',correlationId:'conflict-1'}}};return {status:201}},
    get:async()=>({data:{id:'claim',state:'REJECTED',version:'v2',history:[]},headers:{etag:'"v2"'}})
  }},'../../store/authStore':auth,'../../types/enums':fakeEnums})
  const service=svc.repairLateClaimService, input={decision:'REJECT',reason:'  Nguồn không phù hợp  '}
  const result=await service.decide(ctx,'claim',input,'"v1"')
  assert.equal(result.detail.state,'REJECTED')
  assert.deepEqual(writes[0].body,{decision:'REJECT',reason:'Nguồn không phù hợp'})
  assert.equal(writes[0].headers['X-CSRF-TOKEN'],'csrf-token')
  assert.equal(writes[0].headers['If-Match'],'"v1"')
  assert.match(writes[0].headers['Idempotency-Key'],/^[a-f0-9-]{36}$/)
  conflict=true
  await assert.rejects(service.decide(ctx,'claim',input,'"v2"'),e=>e instanceof svc.LateClaimConflictError && e.code==='concurrency_conflict' && e.correlationId==='conflict-1')
  assert.equal(service.pendingDecision(ctx,'claim').conflict,true)
  await assert.rejects(service.decide(ctx,'claim',input,'"v2"',{replayPending:true}),/đọc lại/)
  assert.equal(writes.length,2)
  assert.equal((await service.detail(ctx,'claim')).etag,'"v2"')
  role='SUPERVISOR'
  await assert.rejects(service.decide(ctx,'claim',input,'"v2"'),/Chỉ Chỉ huy trưởng/)
  assert.equal(writes.length,2)
})
