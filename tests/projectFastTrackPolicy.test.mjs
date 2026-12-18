import { businessLabel } from '../src/lib/businessLabel.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

async function load(path, dependencies = {}) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: path.endsWith('.tsx') ? 'tsx' : 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'require', 'React', code)(module, name => {
    if (name === '../../../lib/businessLabel') return { businessLabel }
    assert.ok(name in dependencies, 'Missing test adapter for ' + name)
    return dependencies[name]
  }, React)
  return module.exports
}

const policyDir = 'pages/(pm)/policy/'
const dates = await load('utils/fieldDueAt.ts')
const form = await load(policyDir + 'fastTrackPolicyForm.ts', { '../../../utils/fieldDueAt': dates })

function baseline() {
  const value = form.initializePolicy(null)
  for (const rule of value.rules) rule.mode ||= 'NORMAL_ONLY'
  return value
}

test('W03 requires an explicit mode where there is a choice and serializes exactly six rules', () => {
  const empty = form.initializePolicy(null)
  assert.equal(form.policyDraftBody(empty, new Map()).body, null)
  const { body } = form.policyDraftBody(baseline(), new Map())
  assert.deepEqual(body, {
    baseRevisionId: null, rules: form.policyCodes.map(code => ({
      code, mode: code === 'REPAIR_PATCH' ? 'OBSERVE' : 'NORMAL_ONLY',
    })), methods: [], validUntil: null,
  })
  assert.equal(form.matchesPolicyCatalog(body.rules), true)
  assert.equal(form.matchesPolicyCatalog([...body.rules, body.rules[0]]), false)
  assert.equal(form.matchesPolicyCatalog(body.rules.slice(1)), false)
})

test('W03 preserves decimal precision and drops old limits when the processing mode changes', () => {
  const value = baseline()
  value.baseRevisionId = 'head'
  value.methods = [{ ref: 'PATCH', text: 'Vá ổ gà' }]
  const rule = value.rules.find(rule => rule.code === 'POTHOLE')
  Object.assign(rule, {
    mode: 'CONDITIONAL', maxLengthMm: '500', maxWidthMm: '300', maxDepthMm: '40',
    maxVolumeM3: '0,006000000', checkIds: 'SAFE\nSTABLE', methodRef: 'PATCH',
  })
  const crack = value.rules.find(rule => rule.code === 'LONGITUDINAL_CRACK')
  Object.assign(crack, { mode: 'CONDITIONAL', maxOpeningMmExclusive: '0.1234567890123456789012345678', checkIds: 'SAFE', methodRef: 'PATCH' })
  const { body } = form.policyDraftBody(value, new Map())
  assert.equal(body.baseRevisionId, 'head')
  assert.deepEqual(body.rules[0], {
    code: 'POTHOLE', mode: 'CONDITIONAL', methodRef: 'PATCH', checkIds: ['SAFE', 'STABLE'],
    maxLengthMm: 500, maxWidthMm: 300, maxDepthMm: 40, maxVolumeM3: '0.006000000',
  })
  assert.equal(body.rules[1].maxOpeningMmExclusive, '0.1234567890123456789012345678')
  const restored = form.initializePolicy('next-head', body)
  restored.rules[0].mode = 'OBSERVE'
  assert.deepEqual(form.policyDraftBody(restored, new Map()).body.rules[0], { code: 'POTHOLE', mode: 'OBSERVE' })
  for (const field of ['maxLengthMm', 'maxVolumeM3', 'checkIds', 'methodRef']) {
    const original = rule[field]
    rule[field] = { maxLengthMm: '2147483648', maxVolumeM3: '0.1234567891', checkIds: 'SAFE\nSAFE', methodRef: 'MISSING' }[field]
    assert.equal(form.policyDraftBody(value, new Map()).body, null, field)
    rule[field] = original
  }
})

test('W03 sends a real future expiry with its explicit offset', () => {
  const value = baseline()
  for (const invalid of ['2099-02-30T17:00+07:00', '2099-01-31T17:00', '2000-01-01T00:00Z']) {
    value.validUntil = invalid
    assert.equal(form.policyDraftBody(value, new Map()).body, null)
  }
  value.validUntil = '2099-12-31T17:00:00.1234567+07:00'
  assert.equal(form.policyDraftBody(value, new Map()).body.validUntil, value.validUntil)
})

const servicePath = 'api/services/projectFastTrackPolicyService.ts'
test('W02–W06 use project fast-track paths and W05 sends the W04 ETag unchanged', async () => {
  const root = '/projects/project/fast-track-policies'
  const draftRoute = root + '/drafts/draft'
  const revisionRoute = root + '/revisions/old'
  const input = form.policyDraftBody(baseline(), new Map()).body
  const expired = {
    projectId: 'project', ready: false, current: null, missingCodes: [], headRevisionId: 'old',
    latestDraftId: 'draft', editLocked: false,
  }
  const reads = {
    [root + '/current']: expired,
    [draftRoute]: { ...input, draftId: 'draft', version: 'different-body-value' },
    [revisionRoute]: { ...input, revisionId: 'old', revisionNo: 1 },
  }
  const calls = []
  const { projectFastTrackPolicyService: service } = await load(servicePath, {
    '../client': { apiClient: {
      get: async (path, options) => {
        calls.push(['GET', path, options])
        return { data: reads[path], headers: { etag: '"actual-W04-etag"' } }
      },
      post: async (path, body, options) => {
        calls.push(['POST', path, body, options])
        return { data: path.endsWith('/publish') ? { revisionId: 'new' } : { draftId: 'draft' } }
      },
    } },
  })
  const signal = new AbortController().signal
  assert.deepEqual(await service.current('project', signal), expired)
  const receipt = await service.createDraft('project', { body: input, key: 'w03-key' })
  const { draft, etag } = await service.draft('project', receipt.draftId, signal)
  const publication = { baseRevisionId: draft.baseRevisionId, reason: 'Publish baseline' }
  await assert.rejects(service.publish('project', draft.draftId, { body: publication, key: 'w05-key' }), /phiên bản/)
  await service.publish('project', draft.draftId, { body: publication, key: 'w05-key', etag })
  assert.equal((await service.revision('project', 'old', signal)).revisionId, 'old')
  assert.deepEqual(calls, [
    ['GET', root + '/current', { signal }],
    ['POST', root + '/drafts', input, { headers: { 'Idempotency-Key': 'w03-key' } }],
    ['GET', draftRoute, { signal }],
    ['POST', draftRoute + '/publish', publication, { headers: { 'Idempotency-Key': 'w05-key', 'If-Match': '"actual-W04-etag"' } }],
    ['GET', revisionRoute, { signal }],
  ])
})

test('W04 keeps a draft readable without an ETag and rejects a mismatched draft ID', async () => {
  let draftId = 'draft'
  const { projectFastTrackPolicyService: service } = await load(servicePath, {
    '../client': { apiClient: { get: async () => ({ data: { draftId, rules: [], methods: [] }, headers: {} }) } },
  })
  assert.equal((await service.draft('project', 'draft')).etag, undefined)
  draftId = 'another-draft'
  await assert.rejects(service.draft('project', 'draft'), /không hợp lệ/)
})

function findElement(element, predicate) {
  if (Array.isArray(element)) {
    for (const child of element) {
      const found = findElement(child, predicate)
      if (found) return found
    }
  } else if (React.isValidElement(element)) {
    return predicate(element) ? element : findElement(element.props.children, predicate)
  }
}

test('W05 refreshes W02 after publish and requires reconfirmation after a 412', async () => {
  const events = []
  const props = { projectId: 'project', scope: '4:actor', draftId: 'draft', revisionId: '', editing: false }
  const draft = { draftId: 'draft', baseRevisionId: 'head', rules: [], methods: [], validUntil: null }
  let fail = false
  let done
  const queryClient = {
    fetchQuery: async ({ queryKey }) => { events.push(queryKey.at(-1)) },
    invalidateQueries: async ({ queryKey }) => { events.push(queryKey.at(-1)) },
  }
  const { FastTrackPolicy } = await load(policyDir + 'FastTrackPolicy.tsx', {
    './policy.css': {},
    react: { useState: () => [true, value => { events.push(['confirm', value]) }] },
    'lucide-react': await import('lucide-react'),
    './PolicyDialog': { PolicyDialog: 'dialog', PolicyDialogActions: 'footer' },
    'react-router-dom': {
      Link: 'a', useLocation: () => ({ state: {} }), useSearchParams: () => [new URLSearchParams(props)],
      useNavigate: () => () => { events.push('navigate') },
    },
    '@tanstack/react-query': {
      useQueryClient: () => queryClient,
      useQuery: ({ queryKey }) => {
        const kind = queryKey[0] === 'project-fast-track-catalog' ? 'catalog' : queryKey[3]
        return {
          data: {
            current: { missingCodes: [], latestDraftId: 'draft', headRevisionId: 'head' },
            draft: { draft, etag: '"wire-tag"' }, catalog: form.policyCodes.map(code => ({ code, name: code })),
          }[kind],
          refetch: async () => { events.push('refetch:' + kind) },
        }
      },
    },
    '../../../api/services/surveyService': { DEFECT_TYPE_LABELS: { POTHOLE: 'Ổ gà mặt đường' } },
    '../../../api/services/defectTypeCatalog': { defectTypeCatalog: {} },
    '../../../api/services/crewTaskService': { crewProblem: error => error },
    '../../../api/services/projectFastTrackPolicyService': { projectFastTrackPolicyService: {
      publish: async (projectId, draftId, command) => {
        events.push({ projectId, draftId, command })
        if (fail) throw { status: 412 }
        return { revisionId: 'v2' }
      },
    } },
    './fastTrackPolicyForm': form,
    '../field-tasks/crewWorkflow': {
      CrewError: 'p', CrewProjectSelect: 'select', crewPolicyUrl: () => '/policy', crewTaskUrl: () => '/tasks',
      useCrewProjects: () => ({ allowed: true, catalog: {}, projects: [], scope: props.scope }),
      useCrewSession: () => ({ value: 'publish reason', clear: () => events.push('clear') }),
      useCrewCommand: scope => ({ run: async (request, send, readback) => {
        assert.equal(scope, 'fast-track-policy:publish:actor:project:draft')
        try {
          const receipt = await send({ ...request, key: 'one-key' })
          const finish = await readback(receipt)
          finish()
        } finally {
          setImmediate(done)
        }
      } }),
    },
  })
  const root = FastTrackPolicy()
  const screen = findElement(root, element => element.type.name === 'ProjectPolicy')
  const publish = findElement(screen.type(screen.props), element => element.type.name === 'PublishPolicy')
  const submit = () => new Promise(resolve => {
    done = resolve
    publish.type(publish.props).props.children(() => {}).props.onSubmit({ preventDefault() {} })
  })
  await submit()
  const sent = { projectId: 'project', draftId: 'draft', command: {
    body: { baseRevisionId: 'head', reason: 'publish reason' }, etag: '"wire-tag"', key: 'one-key',
  } }
  assert.deepEqual(events.splice(0), [sent, 'current', 'policy', 'clear', 'navigate'])
  fail = true
  await submit()
  assert.deepEqual(events, [sent, ['confirm', false], 'refetch:current', 'refetch:catalog', 'refetch:draft'])
})

test('a pinned task revision opens W06 read-only and does not enable W02 or W04', async () => {
  const queries = []
  const revision = { revisionId: 'pinned', revisionNo: 1, rules: [
    { code: 'POTHOLE', mode: 'CONDITIONAL', maxLengthMm: 412, maxWidthMm: 123, maxDepthMm: 24,
      maxVolumeM3: '0.000000123', checkIds: ['SAFE', 'CHECK_A'], methodRef: 'METHOD_A' },
    { code: 'LONGITUDINAL_CRACK', mode: 'OBSERVE' },
    { code: 'TRANSVERSE_CRACK', mode: 'CONDITIONAL', maxOpeningMmExclusive: '1.23', checkIds: ['SAFE'], methodRef: 'METHOD_B' },
  ], methods: [], effectiveAt: '2027-01-01T00:00:00Z' }
  const { FastTrackPolicy } = await load(policyDir + 'FastTrackPolicy.tsx', {
    './policy.css': {},
    react: {},
    'lucide-react': await import('lucide-react'),
    './PolicyDialog': { PolicyDialog: 'dialog', PolicyDialogActions: 'footer' },
    'react-router-dom': {
      Link: 'a', useLocation: () => ({}), useSearchParams: () => [new URLSearchParams('view=policy&projectId=p&revisionId=pinned')],
      useNavigate: () => () => { throw new Error('Unexpected navigation') },
    },
    '@tanstack/react-query': {
      useQueryClient: () => ({}),
      useQuery: options => {
        queries.push(options)
        return { data: options.queryKey[3] === 'revision' ? revision : undefined }
      },
    },
    '../../../api/services/surveyService': { DEFECT_TYPE_LABELS: { POTHOLE: 'Ổ gà mặt đường' } },
    '../../../api/services/defectTypeCatalog': { defectTypeCatalog: {} },
    '../../../api/services/crewTaskService': {},
    '../../../api/services/projectFastTrackPolicyService': { projectFastTrackPolicyService: {
      revision: async (...args) => args,
    } },
    './fastTrackPolicyForm': form,
    '../field-tasks/crewWorkflow': {
      CrewError: 'p', CrewProjectSelect: 'select', crewPolicyUrl: () => '/policy', crewTaskUrl: () => '/tasks',
      crewTime: date => date, useCrewProjects: () => ({ allowed: true, catalog: {}, projects: [], scope: '0:actor' }),
    },
  })
  const screen = findElement(FastTrackPolicy(), element => element.type.name === 'ProjectPolicy')
  const view = screen.type(screen.props)
  const markup = renderToStaticMarkup(findElement(view, element => element.type.name === 'PolicyRules'))
  for (const value of ['412 mm', '123 mm', '24 mm', '0,000000123 m³', '1,23 mm', 'SAFE, CHECK_A', 'METHOD_A', 'METHOD_B']) {
    assert.ok(markup.includes(value), value)
  }
  assert.match(markup, /Theo dõi.*LONGITUDINAL_CRACK/)
  assert.doesNotMatch(markup, /<input|<button|<select/)
  assert.equal(findElement(view, element => ['PolicyEditor', 'PublishPolicy'].includes(element.type.name)), undefined)
  assert.equal(queries.find(query => query.queryKey[3] === 'current').enabled, false)
  assert.equal(queries.find(query => query.queryKey[3] === 'draft').enabled, false)
  const pinned = queries.find(query => query.queryKey[3] === 'revision')
  assert.equal(pinned.enabled, true)
  const signal = new AbortController().signal
  assert.deepEqual(await pinned.queryFn({ signal }), ['p', 'pinned', signal])
})

test('all-project policy cards fetch W02 only in view and distinguish missing, draft, active, locked and failed reads', async () => {
  let visible = false
  let current = { data: { ready: false, missingCodes: form.policyCodes, current: null, editLocked: false } }
  let request
  const { FastTrackPolicy } = await load(policyDir + 'FastTrackPolicy.tsx', {
    './policy.css': {}, './PolicyDialog': {}, './fastTrackPolicyForm': form,
    react: { useRef: () => ({ current: null }), useEffect: () => {}, useState: () => [visible] },
    'lucide-react': await import('lucide-react'),
    'react-router-dom': { Link: 'a', useLocation: () => ({}), useSearchParams: () => [new URLSearchParams('view=policy')] },
    '@tanstack/react-query': { useQuery: options => { request = options; return current } },
    '../../../api/services/surveyService': {}, '../../../api/services/defectTypeCatalog': {},
    '../../../api/services/crewTaskService': {}, '../../../api/services/projectFastTrackPolicyService': {},
    '../field-tasks/crewWorkflow': {
      CrewError: 'p', crewPolicyUrl: id => '/policy/' + id,
      useCrewProjects: () => ({ allowed: false, catalog: {}, projects: [{ id: 'p', name: 'Dự án A' }], scope: '4:actor' }),
    },
  })
  const card = findElement(FastTrackPolicy(), element => element.type.name === 'PolicyCard')
  const render = () => renderToStaticMarkup(card)
  assert.match(render(), /Thiếu 6 loại.*Thiết lập chính sách/)
  assert.equal(request.enabled, false)
  visible = true
  current.data.latestDraftId = 'draft'
  assert.match(render(), /Có bản nháp/)
  assert.equal(request.enabled, true)
  assert.deepEqual(request.queryKey, ['project-fast-track-policy', '4:actor', 'p', 'current'])
  current.data = { ready: true, current: { revisionNo: 3 }, missingCodes: [] }
  assert.match(render(), /Đang áp dụng V3.*Đủ 6 loại hư hỏng/)
  current.data.editLocked = true
  assert.match(render(), /Đang khóa chỉnh sửa/)
  current.isError = true
  assert.match(render(), /Không đọc được chính sách/)
  assert.doesNotMatch(render(), /Thiếu|Đang áp dụng/)
})
