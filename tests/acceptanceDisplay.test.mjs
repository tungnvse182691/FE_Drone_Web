import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

async function loadComponent(name, dependencies) {
  const source = await readFile(new URL(`../src/pages/(sup)/evidence-closeout/${name}.tsx`, import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  new Function('module', 'React', 'useState', 'useRef', 'useId', ...Object.keys(dependencies), code)(
    module, React, React.useState, React.useRef, React.useId, ...Object.values(dependencies),
  )
  return module.exports[name]
}

const NO_DATA = 'Chưa có dữ liệu'
const BeforeViewer = await loadComponent('BeforeViewer', { EvidencePhoto: () => null, NO_DATA })
const DeclareConstructionModal = await loadComponent('DeclareConstructionModal', {
  AppDialog: ({ open, children }) => open ? children : null,
  PanelButton: () => null, offlineReviewOptions: () => [],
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

test('acceptance list distinguishes loading, failed and empty reads', async () => {
  const path = new URL('../src/pages/(sup)/AcceptanceList.tsx', import.meta.url)
  const source = await readFile(path, 'utf8')
  const { code } = await transform(source.replace(/^import[\s\S]*?from ['"][^'"]+['"]$/gm, ''), { loader: 'tsx', format: 'cjs' })
  const module = { exports: {} }
  let query
  new Function('module', 'React', 'useMemo', 'useQuery', 'useAuthStore', 'useNavigate', 'useSearchParams',
    'RoleCode', 'Icon', 'projectCatalogQuery', 'repairPackageRowsQuery', code)(
    module, React, React.useMemo, ({ queryKey }) => queryKey[0] === 'acceptance-packages' ? query : { data: [] },
    selector => {
      const state = { user: { id: 'actor', role: 'PROJECT_MANAGER' }, authEpoch: 1 }
      return selector ? selector(state) : state
    },
    () => () => {}, () => [new URLSearchParams(), () => {}], { SUPERVISOR: 'SUPERVISOR' }, () => null,
    () => ({ queryKey: ['project-catalog'] }), () => ({ queryKey: ['repair-packages'] }),
  )
  const List = module.exports.AcceptanceList
  query = { isLoading: true }
  let html = render(List)
  assert.match(html, /Đang tải danh sách gói nghiệm thu/)
  assert.doesNotMatch(html, />0<|Không tìm thấy gói/)
  query = { isError: true, error: new Error('HTTP 500 debug-only') }
  html = render(List)
  assert.match(html, /Không thể tải danh sách nghiệm thu/)
  assert.match(html, /Thử lại/)
  assert.doesNotMatch(html, /HTTP 500|debug-only|Không tìm thấy gói/)
  query = { isSuccess: true, data: [] }
  html = render(List)
  assert.match(html, />0</)
  assert.match(html, /Chưa có gói nghiệm thu/)
  query = { isFetching: true, data: [] }
  html = render(List)
  assert.match(html, /Chưa có gói nghiệm thu/)
  assert.doesNotMatch(html, /Đang tải danh sách gói nghiệm thu/)
  query = { isError: true, error: new Error('HTTP 503'), data: [] }
  html = render(List)
  assert.match(html, /Đang hiển thị dữ liệu lần tải trước/)
  assert.match(html, /Chưa có gói nghiệm thu/)
})
