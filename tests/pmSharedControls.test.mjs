import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('..', import.meta.url))
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './src/components/ui/DataTable'; export * from './src/components/ui/PmListControls'; export * from './src/components/ui/PmFormControls'; export * from './src/components/ui/PmDetailControls'",
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  jsx: 'automatic',
  plugins: [{
    name: 'omit-styles',
    setup(build) {
      build.onLoad({ filter: /\.css$/ }, () => ({ contents: 'export default {}', loader: 'js' }))
    },
  }],
  format: 'cjs',
  packages: 'external',
  write: false,
})
const module = { exports: {} }
new Function('module', 'require', outputFiles[0].text)(module, require)
const {
  createPmCursor, movePmCursor, resetPmCursor, TableSttHeading, TableSttCell, SortableTh,
  PmListToolbar, PmCursorPagination, PmThresholdField, PmDeadlineField, PmReasonField,
  PmContact, PmEvidenceGallery,
} = module.exports

test('cursor advances with actual returned rows and restores earlier offsets', () => {
  const first = createPmCursor('PM:project-a:search:sort')
  const second = movePmCursor(first, first, 'next', { cursor: ' a+/==', rowCount: 2 })
  assert.equal(second.cursor, ' a+/==')
  assert.equal(second.offset, 2)
  const third = movePmCursor(second, second, 'next', { cursor: 'b', rowCount: 1 })
  assert.equal(third.offset, 3)
  assert.equal(movePmCursor(third, third, 'previous'), second)
  assert.equal(movePmCursor(second, second, 'previous'), first)
  assert.equal(movePmCursor(third, third, 'next', { cursor: second.cursor, rowCount: 1 }), third)
  assert.equal(movePmCursor(third, third, 'next', { cursor: null, rowCount: 1 }), third)
})

test('query changes clear cursor, history and STT before any new request', () => {
  const first = createPmCursor('PM:project-a:all:oldest')
  const second = movePmCursor(first, first, 'next', { cursor: 'page-2', rowCount: 2 })
  for (const key of ['PM:project-b:all:oldest', 'PM:project-a:search:oldest', 'PM:project-a:all:newest', 'SUP:project-a:all:oldest']) {
    const fresh = resetPmCursor(second, key)
    assert.deepEqual(fresh, createPmCursor(key))
    assert.equal(movePmCursor(fresh, second, 'next', { cursor: 'late', rowCount: 2 }), fresh)
  }
  assert.equal(resetPmCursor(second, second.queryKey), second)
})

test('STT has a separate column and active sort exposes its direction', () => {
  const html = renderToStaticMarkup(h('table', null,
    h('thead', null, h('tr', null, h(TableSttHeading), h(SortableTh, {
      label: 'Hạn hoàn thành', active: true, direction: 'desc', onSort() {},
    }))),
    h('tbody', null, h('tr', null, h(TableSttCell, { index: 0, offset: 2 }), h('td', null, 'CV-001')))))
  assert.match(html, /scope="col"[^>]*>STT<\/th>/)
  assert.match(html, /aria-sort="descending"/)
  assert.match(html, />03<\/span><\/td><td>CV-001/)
})

test('rendered list, contact and photo controls expose their names', () => {
  for (const role of ['PM', 'SUP']) {
    const cursor = createPmCursor(role)
    const html = renderToStaticMarkup(h('div', null,
      h(PmListToolbar, {
        search: { label: 'Tìm hồ sơ', value: '', onValueChange() {} },
        sort: { value: 'oldest', options: [{ value: 'oldest', label: 'Cũ nhất' }], onValueChange() {} },
      }),
      h(PmCursorPagination, { state: cursor, rowCount: 2, nextCursor: 'next', onChange() {} }),
      h(PmContact, { name: 'Trần Văn A', context: role, phone: '0901 234 567' }),
      h(PmEvidenceGallery, { label: 'Ảnh đối chứng', photos: [{ id: '1', src: '/demo.webp', label: 'Mặt đường' }] }),
    ))
    assert.match(html, /<label[^>]*>Tìm hồ sơ<\/label>/)
    assert.match(html, /Sắp xếp/)
    assert.match(html, /aria-label="Phân trang bảng"/)
    assert.match(html, /href="tel:0901234567"/)
    assert.match(html, /aria-label="Mặt đường"/)
  }
})

test('form controls associate a single inline error with their labeled input', () => {
  for (const [Control, props] of [
    [PmThresholdField, { kind: 'potholeVolume' }],
    [PmDeadlineField, { min: '2026-12-17T18:00' }],
    [PmReasonField, {}],
  ]) {
    const html = renderToStaticMarkup(h(Control, {
      id: 'check', label: 'Kiểm tra', value: '', onValueChange() {}, error: 'Lỗi tại ô', ...props,
    }))
    assert.match(html, /for="check"[^>]*>Kiểm tra \*/)
    assert.match(html, /aria-invalid="true"[^>]*aria-describedby="check-error"/)
    assert.equal(Array.from(html.matchAll(/role="alert"/g)).length, 1)
    assert.match(html, /id="check-error"/)
  }
})
