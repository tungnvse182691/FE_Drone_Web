import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInThisContext } from 'node:vm'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pages/(pm)/projects/ProjectListFilters.tsx'
      export * from './src/pages/(pm)/alignment/operationsMapGeometry.ts'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  outdir: 'test-output',
  packages: 'external',
  jsx: 'automatic',
  bundle: true,
  format: 'cjs',
  write: false,
})
const module = { exports: {} }
runInThisContext('(function (require, module, exports) {' + outputFiles.find(file => file.path.endsWith('.js')).text + '\n})')(
  createRequire(import.meta.url), module, module.exports,
)
const { ProjectListFilters, operationsRouteGeometry, publishedSectionRange } = module.exports

test('catalog exposes extra lifecycle filters through a named dialog trigger', () => {
  const html = renderToStaticMarkup(createElement(ProjectListFilters, {
    filterTab: 'NEAR_EXPIRY',
    searchQuery: 'Hoàng Hải',
    catalogStatus: 'ACTIVE',
    viewMode: 'grid',
  }))
  assert.match(html, /<button[^>]+aria-haspopup="dialog"[^>]*>.*?Bộ lọc/)
  assert.doesNotMatch(html, />Chờ duyệt tuyến</)
  assert.match(html, /<select[^>]+aria-label="Tình trạng dự án"/)
})

test('a historical section must match both identifiers in the selected W39 response', () => {
  const widths = [
    { sectionId: 'section', roadSectionVersionId: 'v2', fromM: 0, toM: 45, widthM: 4 },
    { sectionId: 'section', roadSectionVersionId: 'v2', fromM: 45, toM: 100, widthM: 6 },
    { sectionId: 'other', roadSectionVersionId: 'v2', fromM: 100, toM: 130, widthM: 3 },
  ]
  assert.equal(typeof publishedSectionRange, 'function')
  assert.equal(publishedSectionRange(widths, 'section', 'v1'), undefined)
  assert.equal(publishedSectionRange(widths, 'section', undefined), undefined)
  assert.deepEqual(publishedSectionRange(widths, 'section', 'v2'), { fromM: 0, toM: 100 })
})

test('missing route coordinates cannot draw a W39 line or either edge', () => {
  const result = operationsRouteGeometry([], [{ sectionId: 's1', fromM: 0, toM: 100, widthM: 4 }])
  assert.equal(result.canDrawEdges, false)
  assert.deepEqual(result.data.features, [])
})
