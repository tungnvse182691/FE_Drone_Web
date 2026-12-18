import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build, transform } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/pages/(pm)/pmDefectRecords.ts'], bundle: true, write: false, format: 'esm',
})
const { defectRequest, projectDefects } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('PM gallery keeps map filters but never implicitly selects a route or reuses a cursor', () => {
  const params = new URLSearchParams('projectId=other&defectSearch=+ABC+&severity=HIGH&sort=fromMAsc&cursor=old&defectId=x')
  const input = defectRequest('p', params)
  assert.equal(input.projectId, 'p')
  assert.equal(input.routeId, undefined)
  assert.equal(input.search, 'ABC')
  assert.equal(input.severity, 'HIGH')
  assert.equal(input.sort, 'codeAsc')
  assert.equal('cursor' in input, false)
  assert.equal('defectId' in input, false)
  params.set('routeId', 'route')
  params.set('roadSectionId', 'section')
  assert.equal(defectRequest('p', params).sort, 'fromMAsc')
  assert.equal(defectRequest('p', params).roadSectionId, 'section')
})

test('PM gallery binds each unique defect to its own project and latest evidence pair', () => {
  const photo = { fileId: 'image', sourceId: 'report' }
  const records = projectDefects('p', [
    { projectId: 'P', defectId: 'D' },
    { projectId: 'p', defectId: 'd', previewEvidence: photo },
    { projectId: 'other', defectId: 'd', previewEvidence: { fileId: 'other', sourceId: 'foreign' } },
    { projectId: 'p' }, { defectId: 'missing-project' },
  ])
  assert.equal(records.size, 1)
  assert.deepEqual(records.get('d').previewEvidence, photo)
})

const source = await readFile(new URL('../src/pages/(pm)/PmDefects.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.trimStart().replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function render(params, role = 'PM', empty = false, supervisor = false) {
  const module = { exports: {} }
  const item = { projectId: 'p', defectId: 'd', defectCode: 'DEF-A', coordinates: [105, 21] }
  const fixture = {
    React, useState: React.useState, useShallow: x => x, selectPm12Session: null,
    useAuthStore: () => [1, 'actor', role], RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUP' },
    useSearchParams: () => [new URLSearchParams(params)], Link: ({ to, children }) => React.createElement('a', { href: to }, children),
    projectCatalogQuery: () => ({ queryKey: ['catalog'] }),
    useQuery: ({ queryKey }) => queryKey[0] === 'catalog' ? { data: [{ id: 'p' }] } : {},
    pm12InfiniteQueryOptions: (_, operation) => operation,
    useInfiniteQuery: operation => {
      assert.equal(role, supervisor ? 'SUP' : 'PM')
      return operation === 'SearchOperationsDefects' ? { data: { pages: [{ items: empty ? [] : [item] }] }, hasNextPage: !empty } : {}
    },
    CrewPreview: () => null, Route: () => null, MapPin: () => null, ArrowLeft: () => null, ArrowUpRight: () => null,
    useBlobUrl: () => undefined, isMapPosition: Array.isArray, projectDefects, defectRequest,
  }
  new Function('module', ...Object.keys(fixture), code)(module, ...Object.values(fixture))
  return renderToStaticMarkup(React.createElement(supervisor ? module.exports.DefectGalleryPage : module.exports.default, { supervisor }))
}

test('PM gallery denies other roles and projects outside the active catalog', () => {
  assert.equal(render('projectId=p', 'SUP'), '')
  assert.doesNotMatch(render('projectId=outside'), /DEF-A/)
})

test('PM gallery links to the exact record, keeps filters and shows no substitute image', () => {
  assert.match(render('projectId=p&severity=HIGH'), /href="\?projectId=p&amp;severity=HIGH&amp;defectId=d"/)
  const html = render('projectId=p&defectId=d')
  assert.match(html, /defect-photo/)
  assert.match(html, /Chưa có ảnh hiện trường/)
  assert.match(html, /defect-facts/)
  assert.match(html, /\/pm\/map\?projectId=p&amp;defectId=d/)
  assert.match(html, /\/pm\/defects\/d\/verify\?projectId=p/)
  const unloaded = render('projectId=p&defectId=other')
  assert.match(unloaded, /Tải thêm lỗi/)
  assert.doesNotMatch(unloaded, /DEF-A|defect-photo/)
})

test('PM gallery distinguishes an empty project from an empty filter result', () => {
  assert.match(render('projectId=p&sort=codeDesc', 'PM', true), /Dự án chưa có điểm lỗi đã xác nhận/)
  for (const filter of ['severity=HIGH', 'routeId=r', 'defectSearch=x', 'typeCode=t', 'roadSectionId=s', 'status=OPEN']) {
    assert.match(render('projectId=p&' + filter, 'PM', true), /Không tìm thấy lỗi phù hợp/)
  }
})

test('SUP gallery keeps project and defect scope without PM verification actions', () => {
  const sup = (params, empty = false) => render(params, 'SUP', empty, true)
  assert.equal(render('projectId=p', 'PM', false, true), '')
  assert.match(sup(''), /Chọn dự án/)
  assert.match(sup('projectId=p', true), /Dự án chưa có điểm lỗi/)
  assert.match(sup('projectId=p&status=OPEN', true), /Không tìm thấy lỗi phù hợp/)
  const html = sup('projectId=p&defectId=d&severity=HIGH')
  assert.match(html, /\/sup\/map\?projectId=p&amp;defectId=d&amp;severity=HIGH/)
  assert.doesNotMatch(html, /\/pm\/|\/verify/)
})

test('SUP sort follows server options and restricts chainage to a route', () => {
  const sup = query => render(query, 'SUP', true, true)
  assert.match(sup('projectId=p&sort=severityDesc'), /value="severityDesc" selected/)
  assert.doesNotMatch(sup('projectId=p'), /fromMAsc/)
  assert.match(sup('projectId=p&routeId=r'), /fromMAsc/)
  assert.doesNotMatch(render('projectId=p'), /name="sort"/)
})
