import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

async function loadComponent(name, dependencies, folder = 'pages/(sup)/evidence-closeout') {
  const source = await readFile(new URL(`../src/${folder}/${name}.tsx`, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'React', 'useState', ...Object.keys(dependencies), code)(
    module, React, React.useState, ...Object.values(dependencies),
  )
  return module.exports[name]
}

const NO_DATA = 'Chưa có dữ liệu'
const BeforeViewer = await loadComponent('BeforeViewer', { EvidencePhoto: () => null, NO_DATA })
const DeclareConstructionModal = await loadComponent('DeclareConstructionModal', {
  NO_DATA, fmtTime: () => NO_DATA, missingReasonText: reason => reason, repairStateLabel: () => 'Đã nộp',
})
const PackageThumbs = await loadComponent('PackageThumbs', {
  EvidencePhoto: () => assert.fail('Closed preview must not render images'),
  groupSubmissionPhotos: () => assert.fail('Closed preview must not read photo groups'),
})
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props))

test('original dimensions are absent when empty and keep a measured zero', () => {
  const item = { depth_cm: null, area_m2: null }
  assert.doesNotMatch(render(BeforeViewer, { currentItem: item }), /Kích thước ban đầu/)
  const html = render(BeforeViewer, { currentItem: { ...item, depth_cm: 0 } })
  assert.match(html, /Sâu 0 cm/)
  assert.doesNotMatch(html, /S =/)
})

test('acceptance confirmation omits an absent package code and retains other evidence warnings', () => {
  const currentItem = { title: 'Hạng mục thử', missing_reasons: ['AFTER_ATTEMPT_BINDING_UNAVAILABLE', 'AFTER_EVIDENCE_MISSING'] }
  const props = { currentItem, isOpen: true }
  const html = render(DeclareConstructionModal, props)
  assert.doesNotMatch(html, /Gói:|AFTER_ATTEMPT_BINDING_UNAVAILABLE/)
  assert.match(html, /AFTER_EVIDENCE_MISSING/)
  assert.match(render(DeclareConstructionModal, { ...props, currentPackage: { code: 'G-01' } }), /G-01/)
})

test('Supervisor confirmation uses the evidence checklist without technical contract copy', () => {
  const html = render(DeclareConstructionModal, {
    variant: 'supervisor-final', isOpen: true, currentItem: { title: 'Hạng mục thử' },
  })
  assert.doesNotMatch(html, /Contract review|fieldSubmissionId/)
  assert.match(html, /Tôi đã đối chiếu hồ sơ PM đã chấp nhận/)
})

test('acceptance cards render an unopened evidence disclosure without mounting photos', () => {
  const html = render(PackageThumbs, { projectId: 'project', packageId: 'package', itemId: 'item' })
  assert.match(html, /<details><summary/)
  assert.match(html, /Ảnh minh chứng hạng mục đại diện/)
  assert.doesNotMatch(html, /<img|Đang tải ảnh/)
})

test('acceptance queue distinguishes loading, failed, filtered and empty reads', async () => {
  const RepairQueue = await loadComponent('RepairQueue', {
    useSearchParams: () => [params, () => {}],
    useLocation: () => ({ pathname: '/pm/acceptance' }),
    useRef: React.useRef,
    useLayoutEffect: () => {},
    repairId: value => typeof value === 'string' && value === project,
    pm12QueryOptions: (_session, _operation, input) => ({ input }),
    useQuery: options => {
      if (!options.input) return {}
      input = options.input
      return query
    },
    createPmCursor: () => ({}),
    resetPmCursor: state => state,
    readPackageSort: () => undefined,
    PackageSortSelect: () => null,
    Failure: ({ error }) => React.createElement('p', { role: 'alert' }, error.message),
    NoSearchResultsState: () => React.createElement('p', null, 'Không tìm thấy gói phù hợp'),
    EmptyState: ({ title }) => React.createElement('p', null, title),
    PmCursorPagination: () => null,
    control: '',
  }, 'features/repairs-v2')
  const project = '00000000-0000-4000-8000-000000000001'
  const params = new URLSearchParams({ projectId: project })
  const props = { view: 'acceptance', session: [1, 'pm', 'PROJECT_MANAGER'] }
  let query = { isPending: true }
  let input
  let html = render(RepairQueue, props)
  assert.equal(input.state, 'DISPATCHED')
  assert.equal(input.kind, 'NORMAL')
  assert.match(html, /Đang tải gói sửa chữa/)
  assert.doesNotMatch(html, /Chưa có|Không tìm thấy/)
  query = { isError: true, error: new Error('HTTP 500') }
  html = render(RepairQueue, props)
  assert.match(html, /role="alert"/)
  assert.doesNotMatch(html, /Chưa có|Không tìm thấy/)
  query = { isSuccess: true, data: { items: [] } }
  assert.match(render(RepairQueue, props), /Dự án chưa có gói chờ nghiệm thu/)
  params.set('search', 'K7M3P')
  html = render(RepairQueue, props)
  assert.match(html, /Không tìm thấy gói phù hợp/)
  assert.doesNotMatch(html, /Dự án chưa có/)
  params.delete('search')
  const sup = { ...props, session: [1, 'sup', 'SUPERVISOR'] }
  render(RepairQueue, sup)
  assert.equal(input.queue, 'pendingAcceptance')
  params.set('state', 'SUBMITTED')
  render(RepairQueue, sup)
  assert.equal(input.queue, undefined)
  assert.equal(input.kind, 'FAST_TRACK_ONLY')
  render(RepairQueue, { ...sup, view: 'history' })
  assert.equal(input.state, 'CLOSED')
})
